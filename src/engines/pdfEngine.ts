import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import { PdfAnnotation, SlideData } from '../types/document';
import { htmlToPlainText } from './textFormats';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export { pdfjsLib };

function hexToRgb(hex: string) {
  const clean = (hex || '#2563EB').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const r = parseInt(full.slice(0, 2), 16) / 255 || 0;
  const g = parseInt(full.slice(2, 4), 16) / 255 || 0;
  const b = parseInt(full.slice(4, 6), 16) / 255 || 0;
  return rgb(r, g, b);
}

// Replace unsupported WinAnsi glyphs cleanly so pdf-lib StandardFonts never throw
function sanitizeWinAnsi(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2013|\u2014/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF\n\t]/g, ' ');
}

export async function createSamplePdfBytes(): Promise<ArrayBuffer> {
  const pdf = await PDFDocument.create();
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);

  const pagesContent = [
    {
      heading: 'FolioPro Engineering Specification',
      sub: 'Memory-Pooled Document Pipeline for 1 GB RAM & 1000 mAh Devices',
      body: [
        '1. Windowed Canvas Virtualization',
        'Only pages within the active viewport (+/- 1 buffer) retain an allocated 2D canvas surface. Off-screen pages release their GPU backing store immediately via width=0 reset and page.cleanup().',
        '',
        '2. Power-Aware Rendering Profile',
        'When Ultra Saver mode is enabled, devicePixelRatio scaling caps at 1.0x, OLED black pixels shut down on AMOLED panels, and background timers are eliminated.',
        '',
        '3. Interactive Annotations & Page Studio',
        'Draw freehand ink, highlight clauses, pin sticky text notes, rotate pages, reorder sequences, or merge external PDF documents locally with zero cloud upload.',
      ],
    },
    {
      heading: 'Gesture & Thumb-Zone Ergonomics',
      sub: 'Designed for One-Handed Mobile Reading and Tablet Annotation',
      body: [
        '• Pinch-to-Zoom: Smooth two-finger scale gesture with crisp canvas re-rasterization upon finger lift.',
        '• Swipe Navigation: Horizontal swipe turns pages in Single Page mode and advances slides in Presenter mode.',
        '• Double-Tap Zoom: Instant toggle between Fit-Width and 150% detail inspection.',
        '• Export Fidelity: Annotations, rotations, and deletions flatten cleanly into standard ISO 32000-1 PDF bytes.',
      ],
    },
  ];

  pagesContent.forEach((p, idx) => {
    const page = pdf.addPage([595.28, 841.89]); // A4
    const { height } = page.getSize();
    page.drawRectangle({ x: 0, y: height - 96, width: 595.28, height: 96, color: rgb(0.06, 0.09, 0.16) });
    page.drawText(sanitizeWinAnsi(p.heading), {
      x: 48,
      y: height - 50,
      size: 20,
      font: bold,
      color: rgb(1, 1, 1),
    });
    page.drawText(sanitizeWinAnsi(p.sub), {
      x: 48,
      y: height - 74,
      size: 10.5,
      font: regular,
      color: rgb(0.75, 0.85, 0.99),
    });

    let y = height - 138;
    for (const para of p.body) {
      if (!para) {
        y -= 12;
        continue;
      }
      const words = sanitizeWinAnsi(para).split(' ');
      let line = '';
      const isHeading = /^\d\./.test(para);
      const font = isHeading ? bold : regular;
      const size = isHeading ? 12.5 : 11;
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(test, size) > 498) {
          page.drawText(line, { x: 48, y, size, font, color: rgb(0.12, 0.16, 0.23) });
          y -= 17;
          line = word;
        } else {
          line = test;
        }
      }
      if (line) {
        page.drawText(line, { x: 48, y, size, font, color: rgb(0.12, 0.16, 0.23) });
        y -= 20;
      }
    }

    page.drawText(`Page ${idx + 1} of ${pagesContent.length}`, {
      x: 48,
      y: 34,
      size: 9.5,
      font: regular,
      color: rgb(0.45, 0.5, 0.58),
    });
  });

  const bytes = await pdf.save();
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

export async function exportRichHtmlToPdfBytes(title: string, html: string): Promise<ArrayBuffer> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const plain = sanitizeWinAnsi(htmlToPlainText(html));
  const linesRaw = plain.split('\n');
  const pageW = 595.28;
  const pageH = 841.89;
  const margin = 52;
  const maxWidth = pageW - margin * 2;

  let page = pdf.addPage([pageW, pageH]);
  let y = pageH - margin;

  page.drawText(sanitizeWinAnsi(title), {
    x: margin,
    y,
    size: 18,
    font: bold,
    color: rgb(0.06, 0.09, 0.16),
  });
  y -= 28;

  for (const rawLine of linesRaw) {
    if (!rawLine.trim()) {
      y -= 10;
      if (y < margin + 20) {
        page = pdf.addPage([pageW, pageH]);
        y = pageH - margin;
      }
      continue;
    }
    const words = rawLine.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, 11) > maxWidth) {
        page.drawText(current, { x: margin, y, size: 11, font, color: rgb(0.12, 0.16, 0.23) });
        y -= 16;
        if (y < margin + 20) {
          page = pdf.addPage([pageW, pageH]);
          y = pageH - margin;
        }
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) {
      page.drawText(current, { x: margin, y, size: 11, font, color: rgb(0.12, 0.16, 0.23) });
      y -= 18;
      if (y < margin + 20) {
        page = pdf.addPage([pageW, pageH]);
        y = pageH - margin;
      }
    }
  }

  const out = await pdf.save();
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
}

export async function exportSlidesToPdfBytes(slides: SlideData[]): Promise<ArrayBuffer> {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const w = 960;
  const h = 540;

  for (const slide of slides) {
    const page = pdf.addPage([w, h]);
    page.drawRectangle({ x: 0, y: 0, width: w, height: h, color: hexToRgb(slide.background) });

    for (const el of slide.elements) {
      const boxX = (el.x / 100) * w;
      const boxY = h - ((el.y + el.h) / 100) * h;
      const boxW = (el.w / 100) * w;
      const boxH = (el.h / 100) * h;

      if (el.bgColor) {
        page.drawRectangle({ x: boxX, y: boxY, width: boxW, height: boxH, color: hexToRgb(el.bgColor) });
      }
      const f = el.bold ? bold : regular;
      const size = Math.max(10, Math.min(48, el.fontSize * 0.85));
      let curY = boxY + boxH - size - 8;
      const lines = sanitizeWinAnsi(el.text).split('\n');
      for (const line of lines) {
        const words = line.split(/\s+/);
        let buf = '';
        for (const word of words) {
          const cand = buf ? `${buf} ${word}` : word;
          if (f.widthOfTextAtSize(cand, size) > boxW - 16) {
            page.drawText(buf, { x: boxX + 8, y: curY, size, font: f, color: hexToRgb(el.color) });
            curY -= size * 1.3;
            buf = word;
          } else {
            buf = cand;
          }
        }
        if (buf && curY > boxY) {
          page.drawText(buf, { x: boxX + 8, y: curY, size, font: f, color: hexToRgb(el.color) });
          curY -= size * 1.35;
        }
      }
    }
  }

  const out = await pdf.save();
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
}

export async function saveAnnotatedPdfBytes(
  sourceBytes: ArrayBuffer,
  annotations: PdfAnnotation[],
  rotations: Record<number, number> = {},
  deletedPages: number[] = [],
  pageOrder?: number[]
): Promise<ArrayBuffer> {
  const srcPdf = await PDFDocument.load(sourceBytes);
  const outPdf = await PDFDocument.create();
  const font = await outPdf.embedFont(StandardFonts.HelveticaBold);

  const total = srcPdf.getPageCount();
  const order = pageOrder && pageOrder.length ? pageOrder : Array.from({ length: total }, (_, i) => i);
  const keptIndices = order.filter((idx) => idx >= 0 && idx < total && !deletedPages.includes(idx));

  const copiedPages = await outPdf.copyPages(srcPdf, keptIndices);

  copiedPages.forEach((page, newIdx) => {
    const origIdx = keptIndices[newIdx];
    const rot = rotations[origIdx] || 0;
    if (rot % 360 !== 0) {
      const current = page.getRotation().angle;
      page.setRotation(degrees((current + rot) % 360));
    }
    const { width, height } = page.getSize();
    const pageAnnots = annotations.filter((a) => a.pageIndex === origIdx);

    for (const ann of pageAnnots) {
      const color = hexToRgb(ann.color);
      if (ann.type === 'highlight' && ann.x !== undefined && ann.y !== undefined && ann.w && ann.h) {
        page.drawRectangle({
          x: ann.x * width,
          y: height - (ann.y + ann.h) * height,
          width: ann.w * width,
          height: ann.h * height,
          color,
          opacity: 0.32,
        });
      } else if (ann.type === 'rect' && ann.x !== undefined && ann.y !== undefined && ann.w && ann.h) {
        page.drawRectangle({
          x: ann.x * width,
          y: height - (ann.y + ann.h) * height,
          width: ann.w * width,
          height: ann.h * height,
          borderColor: color,
          borderWidth: 2,
        });
      } else if (ann.type === 'note' && ann.x !== undefined && ann.y !== undefined && ann.text) {
        const nx = ann.x * width;
        const ny = height - ann.y * height;
        page.drawRectangle({
          x: nx - 4,
          y: ny - 6,
          width: Math.min(220, ann.text.length * 6.5 + 16),
          height: 22,
          color: rgb(1, 0.96, 0.72),
          borderColor: color,
          borderWidth: 1,
        });
        page.drawText(sanitizeWinAnsi(ann.text), {
          x: nx + 4,
          y: ny + 1,
          size: 10,
          font,
          color: rgb(0.08, 0.1, 0.15),
        });
      } else if (ann.type === 'ink' && ann.points && ann.points.length > 1) {
        for (let i = 1; i < ann.points.length; i++) {
          const p0 = ann.points[i - 1];
          const p1 = ann.points[i];
          page.drawLine({
            start: { x: p0.x * width, y: height - p0.y * height },
            end: { x: p1.x * width, y: height - p1.y * height },
            thickness: ann.strokeWidth || 2.5,
            color,
          });
        }
      }
    }

    outPdf.addPage(page);
  });

  const saved = await outPdf.save();
  return saved.buffer.slice(saved.byteOffset, saved.byteOffset + saved.byteLength) as ArrayBuffer;
}

export async function mergePdfBuffers(first: ArrayBuffer, second: ArrayBuffer): Promise<ArrayBuffer> {
  const base = await PDFDocument.load(first);
  const extra = await PDFDocument.load(second);
  const copied = await base.copyPages(extra, extra.getPageIndices());
  copied.forEach((p) => base.addPage(p));
  const merged = await base.save();
  return merged.buffer.slice(merged.byteOffset, merged.byteOffset + merged.byteLength) as ArrayBuffer;
}

export async function getPdfPageCount(bytes: ArrayBuffer): Promise<number> {
  const task = pdfjsLib.getDocument({ data: bytes.slice(0) });
  const doc = await task.promise;
  const count = doc.numPages;
  await (doc as unknown as { destroy?: () => Promise<void> }).destroy?.();
  return count;
}

export async function extractPdfAllText(bytes: ArrayBuffer): Promise<string> {
  const task = pdfjsLib.getDocument({ data: bytes.slice(0) });
  const doc = await task.promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    const txt = tc.items
      .map((it) => ('str' in it ? it.str : ''))
      .join(' ')
      .trim();
    if (txt) pages.push(`--- Page ${i} ---\n${txt}`);
    page.cleanup();
  }
  await (doc as unknown as { destroy?: () => Promise<void> }).destroy?.();
  return pages.join('\n\n');
}
