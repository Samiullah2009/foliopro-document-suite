import {
  countWordsFromHtml,
  countWordsFromText,
  DocFormat,
  DocumentRecord,
  FORMAT_META,
  SheetData,
} from '../types/document';
import { exportHtmlToDocxBlob, importDocxToHtml } from './docxEngine';
import { exportSheetsToWorkbookBlob, importWorkbookToSheets } from './excelEngine';
import {
  exportRichHtmlToPdfBytes,
  exportSlidesToPdfBytes,
  getPdfPageCount,
  saveAnnotatedPdfBytes,
} from './pdfEngine';
import { exportSlidesToPptxBlob, importPptxToSlides } from './pptxEngine';
import {
  htmlToMarkdown,
  htmlToPlainText,
  htmlToRtf,
  importEpubToHtml,
  importOdtToHtml,
  markdownToHtml,
  parseCsv,
  plainTextToHtml,
  rtfToHtml,
} from './textFormats';

export function detectFormatFromFilename(filename: string): DocFormat {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  switch (ext) {
    case 'pdf':
      return 'pdf';
    case 'docx':
    case 'doc':
      return 'docx';
    case 'pptx':
    case 'ppt':
      return 'pptx';
    case 'xlsx':
      return 'xlsx';
    case 'xls':
      return 'xls';
    case 'ods':
      return 'ods';
    case 'md':
    case 'markdown':
      return 'md';
    case 'html':
    case 'htm':
      return 'html';
    case 'rtf':
      return 'rtf';
    case 'csv':
    case 'tsv':
      return 'csv';
    case 'json':
      return 'json';
    case 'odt':
      return 'odt';
    case 'epub':
      return 'epub';
    default:
      return 'txt';
  }
}

export async function importFileToDocument(file: File): Promise<DocumentRecord> {
  const format = detectFormatFromFilename(file.name);
  const title = file.name.replace(/\.[^.]+$/, '') || 'Untitled Document';
  const now = Date.now();
  const id = `doc_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  if (format === 'pdf') {
    const buffer = await file.arrayBuffer();
    const pageCount = await getPdfPageCount(buffer);
    return {
      id,
      title,
      format: 'pdf',
      category: 'pdf',
      createdAt: now,
      updatedAt: now,
      sizeBytes: buffer.byteLength,
      pdfBytes: buffer,
      pdfAnnotations: [],
      pageRotations: {},
      deletedPages: [],
      wordCount: 0,
      pageCount,
    };
  }

  if (format === 'pptx') {
    const buffer = await file.arrayBuffer();
    const slides = await importPptxToSlides(buffer);
    const words = slides.reduce(
      (acc, s) => acc + s.elements.reduce((a, e) => a + countWordsFromText(e.text), 0),
      0
    );
    return {
      id,
      title,
      format: 'pptx',
      category: 'presentation',
      createdAt: now,
      updatedAt: now,
      sizeBytes: buffer.byteLength,
      slides,
      wordCount: words,
      pageCount: slides.length,
    };
  }

  if (format === 'xlsx' || format === 'xls' || format === 'ods') {
    const buffer = await file.arrayBuffer();
    const sheets = importWorkbookToSheets(buffer);
    const cellCount = sheets.reduce((acc, s) => acc + Object.keys(s.cells).length, 0);
    return {
      id,
      title,
      format,
      category: 'spreadsheet',
      createdAt: now,
      updatedAt: now,
      sizeBytes: buffer.byteLength,
      sheets,
      wordCount: cellCount,
      pageCount: sheets.length,
    };
  }

  if (format === 'docx') {
    const buffer = await file.arrayBuffer();
    const html = await importDocxToHtml(buffer);
    const words = countWordsFromHtml(html);
    return {
      id,
      title,
      format: 'docx',
      category: 'document',
      createdAt: now,
      updatedAt: now,
      sizeBytes: buffer.byteLength,
      htmlContent: html,
      wordCount: words,
      pageCount: Math.max(1, Math.ceil(words / 300)),
    };
  }

  if (format === 'odt') {
    const buffer = await file.arrayBuffer();
    const html = await importOdtToHtml(buffer);
    const words = countWordsFromHtml(html);
    return {
      id,
      title,
      format: 'odt',
      category: 'document',
      createdAt: now,
      updatedAt: now,
      sizeBytes: buffer.byteLength,
      htmlContent: html,
      wordCount: words,
      pageCount: Math.max(1, Math.ceil(words / 300)),
    };
  }

  if (format === 'epub') {
    const buffer = await file.arrayBuffer();
    const html = await importEpubToHtml(buffer);
    const words = countWordsFromHtml(html);
    return {
      id,
      title,
      format: 'epub',
      category: 'document',
      createdAt: now,
      updatedAt: now,
      sizeBytes: buffer.byteLength,
      htmlContent: html,
      wordCount: words,
      pageCount: Math.max(1, Math.ceil(words / 300)),
    };
  }

  const text = await file.text();
  if (format === 'csv') {
    const parsed = parseCsv(text);
    const cells: SheetData['cells'] = {};
    parsed.forEach((row, r) =>
      row.forEach((val, c) => {
        if (val !== '') cells[`${r},${c}`] = { value: val, bold: r === 0 };
      })
    );
    const sheets: SheetData[] = [
      {
        id: `sheet_csv_${now.toString(36)}`,
        name: 'Sheet 1',
        rows: Math.max(20, parsed.length + 5),
        cols: Math.max(8, (parsed[0]?.length || 3) + 2),
        freezeHeader: true,
        cells,
      },
    ];
    return {
      id,
      title,
      format: 'csv',
      category: 'spreadsheet',
      createdAt: now,
      updatedAt: now,
      sizeBytes: file.size,
      plainContent: text,
      sheets,
      wordCount: Object.keys(cells).length,
      pageCount: 1,
    };
  }

  if (format === 'json') {
    return {
      id,
      title,
      format: 'json',
      category: 'spreadsheet',
      createdAt: now,
      updatedAt: now,
      sizeBytes: file.size,
      plainContent: text,
      wordCount: countWordsFromText(text),
      pageCount: 1,
    };
  }

  if (format === 'md') {
    const html = markdownToHtml(text);
    const words = countWordsFromText(text);
    return {
      id,
      title,
      format: 'md',
      category: 'document',
      createdAt: now,
      updatedAt: now,
      sizeBytes: file.size,
      plainContent: text,
      htmlContent: html,
      wordCount: words,
      pageCount: Math.max(1, Math.ceil(words / 300)),
    };
  }

  if (format === 'rtf') {
    const html = rtfToHtml(text);
    const words = countWordsFromHtml(html);
    return {
      id,
      title,
      format: 'rtf',
      category: 'document',
      createdAt: now,
      updatedAt: now,
      sizeBytes: file.size,
      htmlContent: html,
      wordCount: words,
      pageCount: Math.max(1, Math.ceil(words / 300)),
    };
  }

  if (format === 'html') {
    const parsed = new DOMParser().parseFromString(text, 'text/html');
    const html = parsed.body?.innerHTML || plainTextToHtml(text);
    const words = countWordsFromHtml(html);
    return {
      id,
      title,
      format: 'html',
      category: 'document',
      createdAt: now,
      updatedAt: now,
      sizeBytes: file.size,
      htmlContent: html,
      wordCount: words,
      pageCount: Math.max(1, Math.ceil(words / 300)),
    };
  }

  return {
    id,
    title,
    format: 'txt',
    category: 'document',
    createdAt: now,
    updatedAt: now,
    sizeBytes: file.size,
    plainContent: text,
    htmlContent: plainTextToHtml(text),
    wordCount: countWordsFromText(text),
    pageCount: Math.max(1, Math.ceil(countWordsFromText(text) / 300)),
  };
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function exportDocumentAs(doc: DocumentRecord, targetFormat: DocFormat): Promise<void> {
  const safeName = (doc.title || 'document').replace(/[\\/:*?"<>|]/g, '_');
  const ext = FORMAT_META[targetFormat].ext;

  if (doc.category === 'pdf' && doc.pdfBytes && targetFormat === 'pdf') {
    const outBytes = await saveAnnotatedPdfBytes(
      doc.pdfBytes,
      doc.pdfAnnotations || [],
      doc.pageRotations || {},
      doc.deletedPages || [],
      doc.pageOrder
    );
    triggerBlobDownload(new Blob([outBytes], { type: 'application/pdf' }), `${safeName}.pdf`);
    return;
  }

  if (doc.category === 'presentation' && doc.slides) {
    if (targetFormat === 'pptx') {
      const blob = await exportSlidesToPptxBlob(doc.title, doc.slides);
      triggerBlobDownload(blob, `${safeName}.pptx`);
      return;
    }
    if (targetFormat === 'pdf') {
      const bytes = await exportSlidesToPdfBytes(doc.slides);
      triggerBlobDownload(new Blob([bytes], { type: 'application/pdf' }), `${safeName}.pdf`);
      return;
    }
    if (targetFormat === 'txt' || targetFormat === 'md') {
      const text = doc.slides
        .map(
          (s, i) =>
            `# Slide ${i + 1}\n\n${s.elements.map((e) => e.text).join('\n\n')}${
              s.notes ? `\n\n> Notes: ${s.notes}` : ''
            }`
        )
        .join('\n\n---\n\n');
      triggerBlobDownload(new Blob([text], { type: 'text/plain;charset=utf-8' }), `${safeName}${ext}`);
      return;
    }
  }

  if (doc.category === 'spreadsheet') {
    if (doc.format === 'json' && targetFormat === 'json') {
      triggerBlobDownload(
        new Blob([doc.plainContent || '{}'], { type: 'application/json' }),
        `${safeName}.json`
      );
      return;
    }
    if (doc.sheets && (targetFormat === 'xlsx' || targetFormat === 'ods' || targetFormat === 'csv')) {
      const blob = exportSheetsToWorkbookBlob(doc.sheets, targetFormat);
      triggerBlobDownload(blob, `${safeName}${ext}`);
      return;
    }
    if (doc.sheets && targetFormat === 'pdf') {
      const htmlTable = doc.sheets
        .map((s) => {
          const rows: string[] = [];
          for (let r = 0; r < Math.min(40, s.rows); r++) {
            const cols: string[] = [];
            let any = false;
            for (let c = 0; c < Math.min(10, s.cols); c++) {
              const v = s.cells[`${r},${c}`]?.value || '';
              if (v) any = true;
              cols.push(v);
            }
            if (any) rows.push(cols.join('  |  '));
          }
          return `<h2>${s.name}</h2><pre>${rows.join('\n')}</pre>`;
        })
        .join('');
      const bytes = await exportRichHtmlToPdfBytes(doc.title, htmlTable);
      triggerBlobDownload(new Blob([bytes], { type: 'application/pdf' }), `${safeName}.pdf`);
      return;
    }
  }

  const html = doc.htmlContent || plainTextToHtml(doc.plainContent || '');
  if (targetFormat === 'docx') {
    const blob = await exportHtmlToDocxBlob(doc.title, html);
    triggerBlobDownload(blob, `${safeName}.docx`);
    return;
  }
  if (targetFormat === 'pdf') {
    const bytes = await exportRichHtmlToPdfBytes(doc.title, html);
    triggerBlobDownload(new Blob([bytes], { type: 'application/pdf' }), `${safeName}.pdf`);
    return;
  }
  if (targetFormat === 'md') {
    const md = doc.format === 'md' && doc.plainContent ? doc.plainContent : htmlToMarkdown(html);
    triggerBlobDownload(new Blob([md], { type: 'text/markdown;charset=utf-8' }), `${safeName}.md`);
    return;
  }
  if (targetFormat === 'rtf') {
    const rtf = htmlToRtf(doc.title, html);
    triggerBlobDownload(new Blob([rtf], { type: 'application/rtf' }), `${safeName}.rtf`);
    return;
  }
  if (targetFormat === 'html') {
    const fullHtml = `<!doctype html><html><head><meta charset="utf-8"><title>${doc.title}</title><style>body{font-family:system-ui,sans-serif;max-width:740px;margin:40px auto;padding:0 20px;line-height:1.65;color:#0f172a}</style></head><body>${html}</body></html>`;
    triggerBlobDownload(new Blob([fullHtml], { type: 'text/html;charset=utf-8' }), `${safeName}.html`);
    return;
  }
  const plain =
    doc.format === 'txt' && doc.plainContent !== undefined ? doc.plainContent : htmlToPlainText(html);
  triggerBlobDownload(new Blob([plain], { type: 'text/plain;charset=utf-8' }), `${safeName}.txt`);
}
