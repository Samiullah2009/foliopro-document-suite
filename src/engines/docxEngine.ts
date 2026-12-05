import mammoth from 'mammoth';
import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  PageBreak,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';

export async function importDocxToHtml(buffer: ArrayBuffer): Promise<string> {
  const result = await mammoth.convertToHtml({ arrayBuffer: buffer });
  return result.value || '<p></p>';
}

function collectRuns(node: Node, style: { bold?: boolean; italics?: boolean; underline?: boolean; strike?: boolean } = {}): TextRun[] {
  if (node.nodeType === Node.TEXT_NODE) {
    const txt = node.textContent || '';
    if (!txt) return [];
    return [
      new TextRun({
        text: txt,
        bold: style.bold,
        italics: style.italics,
        underline: style.underline ? {} : undefined,
        strike: style.strike,
      }),
    ];
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return [];
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  if (tag === 'br') {
    return [new TextRun({ break: 1 })];
  }
  const nextStyle = {
    bold: style.bold || tag === 'strong' || tag === 'b',
    italics: style.italics || tag === 'em' || tag === 'i',
    underline: style.underline || tag === 'u',
    strike: style.strike || tag === 's' || tag === 'strike' || tag === 'del',
  };
  const runs: TextRun[] = [];
  el.childNodes.forEach((child) => {
    runs.push(...collectRuns(child, nextStyle));
  });
  return runs;
}

function parseAlignment(el: HTMLElement): (typeof AlignmentType)[keyof typeof AlignmentType] | undefined {
  const align = el.style?.textAlign || el.getAttribute('align') || '';
  switch (align.toLowerCase()) {
    case 'center':
      return AlignmentType.CENTER;
    case 'right':
      return AlignmentType.RIGHT;
    case 'justify':
      return AlignmentType.JUSTIFIED;
    case 'left':
      return AlignmentType.LEFT;
    default:
      return undefined;
  }
}

export async function exportHtmlToDocxBlob(title: string, html: string): Promise<Blob> {
  const dom = new DOMParser().parseFromString(html || '<p></p>', 'text/html');
  const children: Array<Paragraph | Table> = [];

  const processBlock = (el: HTMLElement) => {
    const tag = el.tagName.toLowerCase();
    if (el.classList.contains('doc-page-break')) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
      return;
    }

    if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
      const headingMap: Record<string, (typeof HeadingLevel)[keyof typeof HeadingLevel]> = {
        h1: HeadingLevel.HEADING_1,
        h2: HeadingLevel.HEADING_2,
        h3: HeadingLevel.HEADING_3,
        h4: HeadingLevel.HEADING_4,
      };
      children.push(
        new Paragraph({
          heading: headingMap[tag],
          alignment: parseAlignment(el),
          children: collectRuns(el),
        })
      );
      return;
    }

    if (tag === 'ul' || tag === 'ol') {
      const isOrdered = tag === 'ol';
      Array.from(el.children).forEach((li, idx) => {
        const prefix = isOrdered ? `${idx + 1}. ` : '• ';
        children.push(
          new Paragraph({
            indent: { left: 480 },
            children: [new TextRun(prefix), ...collectRuns(li)],
          })
        );
      });
      return;
    }

    if (tag === 'table') {
      const trs = Array.from(el.querySelectorAll('tr'));
      if (!trs.length) return;
      const rows = trs.map(
        (tr) =>
          new TableRow({
            children: Array.from(tr.children).map(
              (cell) =>
                new TableCell({
                  children: [
                    new Paragraph({
                      children: collectRuns(cell, {
                        bold: cell.tagName.toLowerCase() === 'th',
                      }),
                    }),
                  ],
                })
            ),
          })
      );
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows,
        })
      );
      return;
    }

    if (tag === 'blockquote') {
      children.push(
        new Paragraph({
          indent: { left: 540 },
          children: collectRuns(el, { italics: true }),
        })
      );
      return;
    }

    const runs = collectRuns(el);
    children.push(
      new Paragraph({
        alignment: parseAlignment(el),
        children: runs.length ? runs : [new TextRun('')],
      })
    );
  };

  Array.from(dom.body.childNodes).forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const txt = (node.textContent || '').trim();
      if (txt) children.push(new Paragraph({ children: [new TextRun(txt)] }));
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      processBlock(node as HTMLElement);
    }
  });

  if (!children.length) {
    children.push(new Paragraph({ children: [new TextRun('')] }));
  }

  const doc = new Document({
    title,
    creator: 'FolioPro',
    sections: [{ children }],
  });

  return Packer.toBlob(doc);
}
