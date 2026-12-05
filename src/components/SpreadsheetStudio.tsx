import React, { useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownAZ,
  ArrowUpZA,
  Bold,
  DollarSign,
  Italic,
  Lock,
  Percent,
  Plus,
  Sigma,
  Trash2,
} from 'lucide-react';
import {
  colIndexToLetter,
  formatCellDisplay,
} from '../engines/excelEngine';
import { useGestures } from '../hooks/useGestures';
import { countWordsFromText, DocumentRecord, SheetCell, SheetData } from '../types/document';

interface SpreadsheetStudioProps {
  doc: DocumentRecord;
  onUpdate: (patch: Partial<DocumentRecord>) => void;
  onSwipeDownTop?: () => void;
}

export const SpreadsheetStudio: React.FC<SpreadsheetStudioProps> = ({
  doc,
  onUpdate,
  onSwipeDownTop,
}) => {
  const isJson = doc.format === 'json';
  const [jsonErr, setJsonErr] = useState('');
  const gpuTableRef = useRef<HTMLTableElement>(null);

  const sheets: SheetData[] = useMemo(() => {
    if (doc.sheets && doc.sheets.length) return doc.sheets;
    return [
      {
        id: 'sheet_default',
        name: 'Sheet 1',
        rows: 24,
        cols: 8,
        freezeHeader: true,
        cells: {},
      },
    ];
  }, [doc.sheets]);

  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [selected, setSelected] = useState<{ r: number; c: number }>({ r: 0, c: 0 });
  const [cellScale, setCellScale] = useState(1);

  if (isJson) {
    const formatJson = () => {
      try {
        const parsed = JSON.parse(doc.plainContent || '{}');
        const next = JSON.stringify(parsed, null, 2);
        onUpdate({
          plainContent: next,
          wordCount: countWordsFromText(next),
          sizeBytes: new Blob([next]).size,
        });
        setJsonErr('');
      } catch (err) {
        setJsonErr(err instanceof Error ? err.message : 'Invalid JSON');
      }
    };
    return (
      <div className="flex flex-col h-full min-h-0">
        <div className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950 px-3 py-2 flex items-center justify-between">
          <button
            type="button"
            onClick={formatJson}
            className="min-h-[38px] px-3.5 rounded-xl bg-blue-600 text-white text-xs font-semibold"
          >
            Format &amp; Validate JSON
          </button>
          <span className="text-xs font-code text-slate-500">JSON Studio</span>
        </div>
        {jsonErr && (
          <div className="bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 px-4 py-1.5 text-xs">
            {jsonErr}
          </div>
        )}
        <textarea
          value={doc.plainContent || ''}
          onChange={(e) =>
            onUpdate({
              plainContent: e.target.value,
              wordCount: countWordsFromText(e.target.value),
              sizeBytes: new Blob([e.target.value]).size,
            })
          }
          spellCheck={false}
          className="flex-1 w-full p-5 font-code text-sm bg-white dark:bg-black text-slate-900 dark:text-slate-100 outline-none resize-none leading-relaxed"
        />
      </div>
    );
  }

  const safeIdx = Math.min(activeSheetIdx, sheets.length - 1);
  const sheet = sheets[safeIdx];
  const selKey = `${selected.r},${selected.c}`;
  const selCell: SheetCell = sheet.cells[selKey] || { value: '' };
  const formulaBarValue = selCell.formula ?? selCell.value;

  const commitSheets = (nextSheets: SheetData[]) => {
    const cellTotal = nextSheets.reduce((acc, s) => acc + Object.keys(s.cells).length, 0);
    onUpdate({
      sheets: nextSheets,
      pageCount: nextSheets.length,
      wordCount: cellTotal,
      sizeBytes: JSON.stringify(nextSheets).length,
    });
  };

  const updateCurrentSheet = (patch: Partial<SheetData>) => {
    commitSheets(sheets.map((s, i) => (i === safeIdx ? { ...s, ...patch } : s)));
  };

  const setCellRaw = (r: number, c: number, input: string) => {
    const key = `${r},${c}`;
    const prev = sheet.cells[key] || { value: '' };
    const nextCells = { ...sheet.cells };
    if (!input && !prev.bgColor && !prev.bold) {
      delete nextCells[key];
    } else if (input.startsWith('=')) {
      nextCells[key] = { ...prev, value: '', formula: input };
    } else {
      nextCells[key] = { ...prev, value: input, formula: undefined };
    }
    updateCurrentSheet({ cells: nextCells });
  };

  const patchSelectedCell = (patch: Partial<SheetCell>) => {
    const prev = sheet.cells[selKey] || { value: '' };
    updateCurrentSheet({
      cells: {
        ...sheet.cells,
        [selKey]: { ...prev, ...patch },
      },
    });
  };

  const insertAutoSum = () => {
    if (selected.r === 0) return;
    const colLetter = colIndexToLetter(selected.c);
    setCellRaw(selected.r, selected.c, `=SUM(${colLetter}2:${colLetter}${selected.r})`);
  };

  const sortBySelectedColumn = (asc: boolean) => {
    const startRow = sheet.freezeHeader ? 1 : 0;
    const dataRows: Array<Record<number, SheetCell>> = [];
    for (let r = startRow; r < sheet.rows; r++) {
      const rowObj: Record<number, SheetCell> = {};
      let hasAny = false;
      for (let c = 0; c < sheet.cols; c++) {
        const cell = sheet.cells[`${r},${c}`];
        if (cell) {
          rowObj[c] = cell;
          if (cell.value || cell.formula) hasAny = true;
        }
      }
      if (hasAny) dataRows.push(rowObj);
    }

    dataRows.sort((a, b) => {
      const av = a[selected.c]?.value || '';
      const bv = b[selected.c]?.value || '';
      const an = parseFloat(av);
      const bn = parseFloat(bv);
      if (Number.isFinite(an) && Number.isFinite(bn)) return asc ? an - bn : bn - an;
      return asc ? av.localeCompare(bv) : bv.localeCompare(av);
    });

    const nextCells: Record<string, SheetCell> = {};
    if (sheet.freezeHeader) {
      for (let c = 0; c < sheet.cols; c++) {
        const hdr = sheet.cells[`0,${c}`];
        if (hdr) nextCells[`0,${c}`] = hdr;
      }
    }
    dataRows.forEach((rowObj, idx) => {
      const targetR = startRow + idx;
      Object.entries(rowObj).forEach(([cStr, cell]) => {
        nextCells[`${targetR},${cStr}`] = cell;
      });
    });
    updateCurrentSheet({ cells: nextCells });
  };

  const addSheet = () => {
    const next: SheetData = {
      id: `sheet_${Date.now().toString(36)}`,
      name: `Sheet ${sheets.length + 1}`,
      rows: 24,
      cols: 8,
      freezeHeader: true,
      cells: {},
    };
    commitSheets([...sheets, next]);
    setActiveSheetIdx(sheets.length);
  };

  const deleteSheet = (idx: number) => {
    if (sheets.length <= 1) return;
    commitSheets(sheets.filter((_, i) => i !== idx));
    setActiveSheetIdx(Math.max(0, safeIdx - 1));
  };

  const cellWidth = Math.round(118 * cellScale);

  const gridGestures = useGestures({
    getCurrentScale: () => cellScale,
    onPinchLive: (ratio) => {
      if (gpuTableRef.current) gpuTableRef.current.style.transform = `scale(${ratio})`;
    },
    onPinchEnd: (finalScale) => {
      if (gpuTableRef.current) gpuTableRef.current.style.transform = '';
      setCellScale(finalScale);
    },
    onSwipeDownTop,
    minScale: 0.75,
    maxScale: 1.75,
  });

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Pro Spreadsheet Formatting Ribbon */}
      <div className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950 px-3 py-1.5 flex items-center justify-between gap-2 overflow-x-auto">
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => patchSelectedCell({ bold: !selCell.bold })}
            title="Bold"
            className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg ${
              selCell.bold ? 'bg-blue-600 text-white' : 'hover:bg-slate-100 dark:hover:bg-neutral-800'
            }`}
          >
            <Bold className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => patchSelectedCell({ italic: !selCell.italic })}
            title="Italic"
            className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg ${
              selCell.italic ? 'bg-blue-600 text-white' : 'hover:bg-slate-100 dark:hover:bg-neutral-800'
            }`}
          >
            <Italic className="w-4 h-4" />
          </button>

          <span className="w-px h-5 bg-slate-200 dark:bg-slate-800 mx-1" />

          <button
            type="button"
            onClick={() => patchSelectedCell({ align: 'left' })}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-neutral-800"
          >
            <AlignLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => patchSelectedCell({ align: 'center' })}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-neutral-800"
          >
            <AlignCenter className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => patchSelectedCell({ align: 'right' })}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-neutral-800"
          >
            <AlignRight className="w-4 h-4" />
          </button>

          <span className="w-px h-5 bg-slate-200 dark:bg-slate-800 mx-1" />

          <button
            type="button"
            onClick={() =>
              patchSelectedCell({
                numFormat: selCell.numFormat === 'currency' ? 'general' : 'currency',
              })
            }
            title="Currency ($)"
            className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg ${
              selCell.numFormat === 'currency'
                ? 'bg-emerald-600 text-white'
                : 'hover:bg-slate-100 dark:hover:bg-neutral-800'
            }`}
          >
            <DollarSign className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() =>
              patchSelectedCell({
                numFormat: selCell.numFormat === 'percent' ? 'general' : 'percent',
              })
            }
            title="Percent (%)"
            className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg ${
              selCell.numFormat === 'percent'
                ? 'bg-emerald-600 text-white'
                : 'hover:bg-slate-100 dark:hover:bg-neutral-800'
            }`}
          >
            <Percent className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={insertAutoSum}
            title="AutoSum Column"
            className="min-h-[36px] px-2.5 flex items-center gap-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold"
          >
            <Sigma className="w-4 h-4" />
            SUM
          </button>

          <span className="w-px h-5 bg-slate-200 dark:bg-slate-800 mx-1" />

          <button
            type="button"
            onClick={() => sortBySelectedColumn(true)}
            title="Sort A-Z"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-neutral-800"
          >
            <ArrowDownAZ className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => sortBySelectedColumn(false)}
            title="Sort Z-A"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-neutral-800"
          >
            <ArrowUpZA className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => updateCurrentSheet({ freezeHeader: !sheet.freezeHeader })}
            className={`min-h-[36px] px-2.5 rounded-lg text-xs font-medium flex items-center gap-1 ${
              sheet.freezeHeader
                ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                : 'hover:bg-slate-100 dark:hover:bg-neutral-800'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            Freeze Row 1
          </button>

          <button
            type="button"
            onClick={() => updateCurrentSheet({ rows: sheet.rows + 5 })}
            className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium whitespace-nowrap"
          >
            +5 Rows
          </button>
          <button
            type="button"
            onClick={() => updateCurrentSheet({ cols: Math.min(26, sheet.cols + 2) })}
            className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium whitespace-nowrap"
          >
            +2 Cols
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setCellScale((s) => Math.max(0.8, Number((s - 0.1).toFixed(1))))}
            className="min-h-[32px] px-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs"
          >
            -
          </button>
          <span className="text-xs font-code tabular-nums w-10 text-center">
            {Math.round(cellScale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setCellScale((s) => Math.min(1.5, Number((s + 0.1).toFixed(1))))}
            className="min-h-[32px] px-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs"
          >
            +
          </button>
        </div>
      </div>

      {/* Formula Bar */}
      <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-neutral-950 px-3 py-1.5 flex items-center gap-2">
        <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-neutral-900 border border-slate-200 dark:border-slate-800 text-xs font-code font-semibold tabular-nums min-w-[48px] text-center">
          {colIndexToLetter(selected.c)}
          {selected.r + 1}
        </span>
        <span className="text-xs font-code italic text-slate-400">fx</span>
        <input
          type="text"
          value={formulaBarValue}
          onChange={(e) => setCellRaw(selected.r, selected.c, e.target.value)}
          placeholder="Enter value or formula (=SUM(B2:B5), =AVERAGE(...), =B2*C2)"
          className="flex-1 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-900 text-xs font-code outline-none focus:border-blue-600"
        />
      </div>

      {/* Scrollable Spreadsheet Grid */}
      <div
        className="flex-1 overflow-auto bg-slate-100 dark:bg-black"
        {...gridGestures}
      >
        <table
          ref={gpuTableRef}
          style={{ transformOrigin: '0 0', willChange: 'transform' }}
          className="border-collapse table-fixed bg-white dark:bg-neutral-950"
        >
          <thead className="sticky top-0 z-20 bg-slate-100 dark:bg-neutral-900">
            <tr>
              <th className="w-11 border border-slate-200 dark:border-slate-800 text-[11px] font-code text-slate-400 py-1.5" />
              {Array.from({ length: sheet.cols }, (_, c) => (
                <th
                  key={c}
                  style={{ width: `${cellWidth}px` }}
                  className={`border border-slate-200 dark:border-slate-800 text-[11px] font-code font-semibold py-1.5 ${
                    selected.c === c
                      ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                      : 'text-slate-500'
                  }`}
                >
                  {colIndexToLetter(c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: sheet.rows }, (_, r) => {
              const isFrozen = r === 0 && sheet.freezeHeader;
              return (
                <tr
                  key={r}
                  className={isFrozen ? 'sticky top-[29px] z-10 shadow-2xs' : undefined}
                >
                  <td
                    className={`border border-slate-200 dark:border-slate-800 text-center text-[11px] font-code tabular-nums py-1.5 select-none ${
                      selected.r === r
                        ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 font-semibold'
                        : 'bg-slate-50 dark:bg-neutral-900 text-slate-400'
                    }`}
                  >
                    {r + 1}
                  </td>
                  {Array.from({ length: sheet.cols }, (_, c) => {
                    const cell = sheet.cells[`${r},${c}`];
                    const isSel = selected.r === r && selected.c === c;
                    const displayVal = formatCellDisplay(sheet, r, c);
                    return (
                      <td
                        key={c}
                        onClick={() => setSelected({ r, c })}
                        style={{
                          width: `${cellWidth}px`,
                          backgroundColor: cell?.bgColor,
                        }}
                        className={`border border-slate-200 dark:border-slate-800 p-0 ${
                          isSel ? 'ring-2 ring-inset ring-blue-600' : ''
                        }`}
                      >
                        <input
                          type="text"
                          value={isSel ? cell?.formula ?? cell?.value ?? '' : displayVal}
                          onFocus={() => setSelected({ r, c })}
                          onChange={(e) => setCellRaw(r, c, e.target.value)}
                          style={{
                            fontSize: `${Math.round(13 * cellScale)}px`,
                            textAlign: cell?.align || 'left',
                            fontWeight: cell?.bold ? 700 : 400,
                            fontStyle: cell?.italic ? 'italic' : 'normal',
                            color: cell?.color || (cell?.bgColor ? '#0F172A' : undefined),
                          }}
                          className="w-full px-2 py-1.5 bg-transparent outline-none tabular-nums"
                        />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Multi-Sheet Bottom Bar */}
      <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950 px-3 py-1.5 flex items-center gap-1.5 overflow-x-auto">
        <button
          type="button"
          onClick={addSheet}
          title="Add Sheet"
          className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium flex items-center gap-1 shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Sheet
        </button>
        {sheets.map((s, idx) => (
          <div
            key={s.id}
            className={`flex items-center rounded-lg border text-xs shrink-0 ${
              idx === safeIdx
                ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/50 font-semibold text-emerald-800 dark:text-emerald-200'
                : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setActiveSheetIdx(idx);
                setSelected({ r: 0, c: 0 });
              }}
              className="px-3 py-1.5 whitespace-nowrap"
            >
              {s.name}
            </button>
            {sheets.length > 1 && (
              <button
                type="button"
                onClick={() => deleteSheet(idx)}
                className="pr-2 text-slate-400 hover:text-rose-600"
                title="Delete sheet"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
