import {
  countWordsFromHtml,
  countWordsFromText,
  DocFormat,
  DocumentRecord,
  FORMAT_META,
} from '../types/document';
import { exportHtmlToDocxBlob, importDocxToHtml } from './docxEngine';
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
  if (format === 'csv' || format === 'json') {
    return {
      id,
      title,
      format,
      category: 'data',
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

  // Plain TXT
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

  if (doc.category === 'pdf' && doc.pdfBytes) {
    if (targetFormat === 'pdf') {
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

  // Data formats (CSV / JSON)
  if (doc.category === 'data') {
    const content = doc.plainContent || '';
    const mime = targetFormat === 'json' ? 'application/json' : 'text/csv;charset=utf-8';
    triggerBlobDownload(new Blob([content], { type: mime }), `${safeName}${ext}`);
    return;
  }

  // Document formats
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
  const plain = doc.format === 'txt' && doc.plainContent !== undefined ? doc.plainContent : htmlToPlainText(html);
  triggerBlobDownload(new Blob([plain], { type: 'text/plain;charset=utf-8' }), `${safeName}.txt`);
}
