import * as XLSX from 'xlsx';
import { SheetCell, SheetData } from '../types/document';

export function colIndexToLetter(col: number): string {
  let n = col;
  let out = '';
  while (n >= 0) {
    out = String.fromCharCode((n % 26) + 65) + out;
    n = Math.floor(n / 26) - 1;
  }
  return out;
}

export function cellRefToCoords(ref: string): { r: number; c: number } | null {
  const m = /^([A-Z]+)(\d+)$/i.exec(ref.trim());
  if (!m) return null;
  const letters = m[1].toUpperCase();
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return { r: parseInt(m[2], 10) - 1, c: col - 1 };
}

function expandRange(rangeStr: string): Array<{ r: number; c: number }> {
  const parts = rangeStr.split(':');
  if (parts.length !== 2) {
    const single = cellRefToCoords(rangeStr);
    return single ? [single] : [];
  }
  const start = cellRefToCoords(parts[0]);
  const end = cellRefToCoords(parts[1]);
  if (!start || !end) return [];
  const out: Array<{ r: number; c: number }> = [];
  const rMin = Math.min(start.r, end.r);
  const rMax = Math.max(start.r, end.r);
  const cMin = Math.min(start.c, end.c);
  const cMax = Math.max(start.c, end.c);
  for (let r = rMin; r <= rMax && out.length < 2000; r++) {
    for (let c = cMin; c <= cMax && out.length < 2000; c++) {
      out.push({ r, c });
    }
  }
  return out;
}

export function evaluateCellFormula(
  sheet: SheetData,
  r: number,
  c: number,
  visited = new Set<string>()
): string {
  const key = `${r},${c}`;
  const cell = sheet.cells[key];
  if (!cell) return '';
  const raw = cell.formula || cell.value;
  if (!raw || !raw.startsWith('=')) return cell.value;
  if (visited.has(key)) return '#REF!';
  visited.add(key);

  try {
    let expr = raw.slice(1).trim();

    const getNum = (cr: number, cc: number): number => {
      const val = evaluateCellFormula(sheet, cr, cc, new Set(visited));
      const num = parseFloat(val.replace(/[$,%]/g, ''));
      return Number.isFinite(num) ? num : 0;
    };

    const getRangeNums = (argStr: string): number[] => {
      const nums: number[] = [];
      for (const part of argStr.split(',')) {
        for (const coord of expandRange(part.trim())) {
          const v = evaluateCellFormula(sheet, coord.r, coord.c, new Set(visited));
          const n = parseFloat(v.replace(/[$,%]/g, ''));
          if (Number.isFinite(n)) nums.push(n);
        }
      }
      return nums;
    };

    expr = expr.replace(/\b(SUM|AVERAGE|AVG|MIN|MAX|COUNT)\(([^)]+)\)/gi, (_, fn, args) => {
      const nums = getRangeNums(args);
      const name = fn.toUpperCase();
      if (name === 'COUNT') return String(nums.length);
      if (nums.length === 0) return '0';
      if (name === 'SUM') return String(nums.reduce((a, b) => a + b, 0));
      if (name === 'AVERAGE' || name === 'AVG') {
        return String(nums.reduce((a, b) => a + b, 0) / nums.length);
      }
      if (name === 'MIN') return String(Math.min(...nums));
      if (name === 'MAX') return String(Math.max(...nums));
      return '0';
    });

    // Replace remaining cell references (e.g., B2)
    expr = expr.replace(/\b([A-Z]+\d+)\b/gi, (match) => {
      const coord = cellRefToCoords(match);
      if (!coord) return '0';
      return String(getNum(coord.r, coord.c));
    });

    // Safe arithmetic-only evaluator (no eval of arbitrary identifiers)
    if (!/^[0-9+\-*/().\s<>!=]+$/.test(expr)) {
      return '#ERR';
    }
    const result = Function(`"use strict"; return (${expr});`)();
    if (typeof result === 'number') {
      if (!Number.isFinite(result)) return '#DIV/0!';
      return Number.isInteger(result) ? String(result) : result.toFixed(2);
    }
    return String(result);
  } catch {
    return '#ERR';
  }
}

export function formatCellDisplay(sheet: SheetData, r: number, c: number): string {
  const cell = sheet.cells[`${r},${c}`];
  if (!cell) return '';
  const rawVal = cell.formula ? evaluateCellFormula(sheet, r, c) : cell.value;
  if (!rawVal) return '';
  if (cell.numFormat === 'currency') {
    const n = parseFloat(rawVal);
    if (Number.isFinite(n)) return `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (cell.numFormat === 'percent') {
    const n = parseFloat(rawVal);
    if (Number.isFinite(n)) return `${(n * 100).toFixed(1)}%`;
  }
  return rawVal;
}

export function importWorkbookToSheets(buffer: ArrayBuffer): SheetData[] {
  const wb = XLSX.read(buffer, { type: 'array', cellFormula: true });
  return wb.SheetNames.map((name, idx) => {
    const ws = wb.Sheets[name];
    const ref = ws['!ref'] || 'A1:H20';
    const range = XLSX.utils.decode_range(ref);
    const rows = Math.max(20, Math.min(200, range.e.r + 6));
    const cols = Math.max(8, Math.min(26, range.e.c + 3));
    const cells: Record<string, SheetCell> = {};

    for (let r = range.s.r; r <= Math.min(range.e.r, 199); r++) {
      for (let c = range.s.c; c <= Math.min(range.e.c, 25); c++) {
        const addr = XLSX.utils.encode_cell({ r, c });
        const rawCell = ws[addr];
        if (!rawCell) continue;
        const val = rawCell.v !== undefined ? String(rawCell.v) : '';
        const formula = rawCell.f ? `=${rawCell.f}` : undefined;
        cells[`${r},${c}`] = {
          value: val,
          formula,
          bold: r === 0,
        };
      }
    }

    return {
      id: `sheet_${idx}_${Date.now().toString(36)}`,
      name,
      rows,
      cols,
      freezeHeader: true,
      cells,
    };
  });
}

export function exportSheetsToWorkbookBlob(
  sheets: SheetData[],
  bookType: 'xlsx' | 'ods' | 'csv'
): Blob {
  const wb = XLSX.utils.book_new();
  sheets.forEach((sheet) => {
    const aoa: string[][] = [];
    for (let r = 0; r < sheet.rows; r++) {
      const rowArr: string[] = [];
      let hasData = false;
      for (let c = 0; c < sheet.cols; c++) {
        const cell = sheet.cells[`${r},${c}`];
        if (cell && (cell.value || cell.formula)) hasData = true;
        rowArr.push(cell?.formula ? evaluateCellFormula(sheet, r, c) : cell?.value || '');
      }
      if (hasData || r < 5) aoa.push(rowArr);
    }
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    // Preserve formulas in xlsx/ods export
    Object.entries(sheet.cells).forEach(([key, cell]) => {
      if (cell.formula) {
        const [rs, cs] = key.split(',').map(Number);
        const addr = XLSX.utils.encode_cell({ r: rs, c: cs });
        ws[addr] = { t: 'n', f: cell.formula.slice(1), v: parseFloat(evaluateCellFormula(sheet, rs, cs)) || 0 };
      }
    });
    XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31) || 'Sheet');
  });

  if (bookType === 'csv') {
    const csv = XLSX.utils.sheet_to_csv(wb.Sheets[wb.SheetNames[0]]);
    return new Blob([csv], { type: 'text/csv;charset=utf-8' });
  }

  const out = XLSX.write(wb, { bookType, type: 'array' });
  const mime =
    bookType === 'ods'
      ? 'application/vnd.oasis.opendocument.spreadsheet'
      : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  return new Blob([out], { type: mime });
}

export function createBudgetTemplateSheets(): SheetData[] {
  const cells: Record<string, SheetCell> = {
    '0,0': { value: 'Category', bold: true, bgColor: '#ECFDF5' },
    '0,1': { value: 'Planned ($)', bold: true, bgColor: '#ECFDF5', align: 'right' },
    '0,2': { value: 'Actual ($)', bold: true, bgColor: '#ECFDF5', align: 'right' },
    '0,3': { value: 'Variance ($)', bold: true, bgColor: '#ECFDF5', align: 'right' },
    '1,0': { value: 'Infrastructure & Cloud' },
    '1,1': { value: '1200', align: 'right', numFormat: 'currency' },
    '1,2': { value: '980', align: 'right', numFormat: 'currency' },
    '1,3': { value: '', formula: '=B2-C2', align: 'right', numFormat: 'currency' },
    '2,0': { value: 'Software Licenses' },
    '2,1': { value: '650', align: 'right', numFormat: 'currency' },
    '2,2': { value: '620', align: 'right', numFormat: 'currency' },
    '2,3': { value: '', formula: '=B3-C3', align: 'right', numFormat: 'currency' },
    '3,0': { value: 'Marketing & Design' },
    '3,1': { value: '1800', align: 'right', numFormat: 'currency' },
    '3,2': { value: '1640', align: 'right', numFormat: 'currency' },
    '3,3': { value: '', formula: '=B4-C4', align: 'right', numFormat: 'currency' },
    '4,0': { value: 'Operations' },
    '4,1': { value: '900', align: 'right', numFormat: 'currency' },
    '4,2': { value: '850', align: 'right', numFormat: 'currency' },
    '4,3': { value: '', formula: '=B5-C5', align: 'right', numFormat: 'currency' },
    '5,0': { value: 'TOTAL', bold: true, bgColor: '#F8FAFC' },
    '5,1': { value: '', formula: '=SUM(B2:B5)', bold: true, align: 'right', numFormat: 'currency', bgColor: '#F8FAFC' },
    '5,2': { value: '', formula: '=SUM(C2:C5)', bold: true, align: 'right', numFormat: 'currency', bgColor: '#F8FAFC' },
    '5,3': { value: '', formula: '=SUM(D2:D5)', bold: true, align: 'right', numFormat: 'currency', bgColor: '#F8FAFC' },
  };
  return [
    {
      id: `sheet_budget_${Date.now().toString(36)}`,
      name: 'Monthly Budget',
      rows: 24,
      cols: 8,
      freezeHeader: true,
      cells,
    },
  ];
}
