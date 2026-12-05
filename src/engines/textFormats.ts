import JSZip from 'jszip';

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function htmlToPlainText(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const lines: string[] = [];
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      lines.push(node.textContent || '');
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (tag === 'br') {
      lines.push('\n');
      return;
    }
    if (['p', 'h1', 'h2', 'h3', 'h4', 'li', 'blockquote', 'tr', 'div'].includes(tag)) {
      if (tag === 'li') lines.push('• ');
      el.childNodes.forEach(walk);
      lines.push('\n');
      return;
    }
    if (tag === 'td' || tag === 'th') {
      el.childNodes.forEach(walk);
      lines.push('\t');
      return;
    }
    el.childNodes.forEach(walk);
  };
  doc.body.childNodes.forEach(walk);
  return lines.join('').replace(/\n{3,}/g, '\n\n').trim();
}

export function plainTextToHtml(text: string): string {
  if (!text.trim()) return '<p></p>';
  return text
    .split(/\r?\n\r?\n/)
    .map((block) => `<p>${escapeHtml(block).replace(/\r?\n/g, '<br />')}</p>`)
    .join('');
}

export function markdownToHtml(md: string): string {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let inCode = false;
  let codeBuf: string[] = [];
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) {
      out.push('</ul>');
      inUl = false;
    }
    if (inOl) {
      out.push('</ol>');
      inOl = false;
    }
  };

  const inline = (s: string) =>
    escapeHtml(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/__([^_]+)__/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/_([^_]+)_/g, '<em>$1</em>')
      .replace(/~~([^~]+)~~/g, '<s>$1</s>')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');

  for (const raw of lines) {
    if (raw.trim().startsWith('```')) {
      closeLists();
      if (!inCode) {
        inCode = true;
        codeBuf = [];
      } else {
        out.push(`<pre><code>${escapeHtml(codeBuf.join('\n'))}</code></pre>`);
        inCode = false;
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(raw);
      continue;
    }

    const line = raw.trimEnd();
    if (!line.trim()) {
      closeLists();
      continue;
    }
    if (/^---+$/.test(line.trim())) {
      closeLists();
      out.push('<hr />');
      continue;
    }
    const hMatch = /^(#{1,4})\s+(.*)$/.exec(line);
    if (hMatch) {
      closeLists();
      const lvl = hMatch[1].length;
      out.push(`<h${lvl}>${inline(hMatch[2])}</h${lvl}>`);
      continue;
    }
    if (line.startsWith('> ')) {
      closeLists();
      out.push(`<blockquote><p>${inline(line.slice(2))}</p></blockquote>`);
      continue;
    }
    const ulMatch = /^[-*+]\s+(.*)$/.exec(line.trim());
    if (ulMatch) {
      if (inOl) {
        out.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        out.push('<ul>');
        inUl = true;
      }
      out.push(`<li>${inline(ulMatch[1])}</li>`);
      continue;
    }
    const olMatch = /^\d+\.\s+(.*)$/.exec(line.trim());
    if (olMatch) {
      if (inUl) {
        out.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        out.push('<ol>');
        inOl = true;
      }
      out.push(`<li>${inline(olMatch[1])}</li>`);
      continue;
    }
    closeLists();
    out.push(`<p>${inline(line)}</p>`);
  }
  closeLists();
  if (inCode && codeBuf.length) {
    out.push(`<pre><code>${escapeHtml(codeBuf.join('\n'))}</code></pre>`);
  }
  return out.join('') || '<p></p>';
}

export function htmlToMarkdown(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent || '';
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    const inner = Array.from(el.childNodes).map(walk).join('');
    switch (tag) {
      case 'h1':
        return `# ${inner.trim()}\n\n`;
      case 'h2':
        return `## ${inner.trim()}\n\n`;
      case 'h3':
        return `### ${inner.trim()}\n\n`;
      case 'h4':
        return `#### ${inner.trim()}\n\n`;
      case 'p':
        return inner.trim() ? `${inner.trim()}\n\n` : '';
      case 'br':
        return '\n';
      case 'strong':
      case 'b':
        return `**${inner}**`;
      case 'em':
      case 'i':
        return `*${inner}*`;
      case 's':
      case 'strike':
      case 'del':
        return `~~${inner}~~`;
      case 'code':
        return el.parentElement?.tagName.toLowerCase() === 'pre' ? inner : `\`${inner}\``;
      case 'pre':
        return `\`\`\`\n${inner.trim()}\n\`\`\`\n\n`;
      case 'blockquote':
        return `> ${inner.trim().replace(/\n/g, '\n> ')}\n\n`;
      case 'ul':
        return (
          Array.from(el.children)
            .map((li) => `- ${walk(li).trim()}`)
            .join('\n') + '\n\n'
        );
      case 'ol':
        return (
          Array.from(el.children)
            .map((li, idx) => `${idx + 1}. ${walk(li).trim()}`)
            .join('\n') + '\n\n'
        );
      case 'hr':
        return '---\n\n';
      case 'a':
        return `[${inner}](${el.getAttribute('href') || ''})`;
      default:
        return inner;
    }
  };
  return Array.from(doc.body.childNodes).map(walk).join('').trim();
}

export function rtfToHtml(rtf: string): string {
  // Lightweight RTF reader for low-RAM devices
  let text = rtf
    .replace(/\{\\\*\\[^}]*\}/g, '')
    .replace(/\{\\fonttbl[^}]*\}/g, '')
    .replace(/\{\\colortbl[^}]*\}/g, '')
    .replace(/\{\\stylesheet[^}]*\}/g, '')
    .replace(/\\par\b/g, '\n')
    .replace(/\\line\b/g, '\n')
    .replace(/\\tab\b/g, '\t')
    .replace(/\\'([0-9a-fA-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\u(-?\d+)\??/g, (_, code) => {
      const n = parseInt(code, 10);
      return String.fromCharCode(n < 0 ? n + 65536 : n);
    })
    .replace(/\\[a-zA-Z]+-?\d*\s?/g, '')
    .replace(/[{}]/g, '')
    .trim();
  return plainTextToHtml(text);
}

export function htmlToRtf(title: string, html: string): string {
  const plain = htmlToPlainText(html);
  const escaped = plain
    .replace(/\\/g, '\\\\')
    .replace(/\{/g, '\\{')
    .replace(/\}/g, '\\}')
    .replace(/\r?\n/g, '\\par\n');
  return `{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0\\fnil\\fcharset0 Arial;}}{\\info{\\title ${title.replace(/[{}]/g, '')}}}\\viewkind4\\uc1\\pard\\f0\\fs22 ${escaped}\\par}`;
}

export function parseCsv(raw: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  const src = raw.replace(/\r\n/g, '\n');

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.length ? rows : [['Column A', 'Column B'], ['', '']];
}

export function serializeCsv(rows: string[][]): string {
  return rows
    .map((r) =>
      r
        .map((c) => {
          const val = c ?? '';
          if (val.includes(',') || val.includes('"') || val.includes('\n')) {
            return `"${val.replace(/"/g, '""')}"`;
          }
          return val;
        })
        .join(',')
    )
    .join('\n');
}

export async function importOdtToHtml(buffer: ArrayBuffer): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  const contentFile = zip.file('content.xml');
  if (!contentFile) return '<p>Unable to read ODT content.xml</p>';
  const xmlText = await contentFile.async('text');
  const xml = new DOMParser().parseFromString(xmlText, 'application/xml');
  const paragraphs = Array.from(xml.getElementsByTagName('*')).filter(
    (el) => el.localName === 'p' || el.localName === 'h'
  );
  if (!paragraphs.length) return '<p></p>';
  return paragraphs
    .map((el) => {
      const txt = (el.textContent || '').trim();
      if (!txt) return '';
      if (el.localName === 'h') {
        const lvl = el.getAttribute('text:outline-level') || '2';
        const hTag = ['1', '2', '3'].includes(lvl) ? `h${lvl}` : 'h2';
        return `<${hTag}>${escapeHtml(txt)}</${hTag}>`;
      }
      return `<p>${escapeHtml(txt)}</p>`;
    })
    .filter(Boolean)
    .join('');
}

export async function importEpubToHtml(buffer: ArrayBuffer): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  const htmlFiles = Object.keys(zip.files)
    .filter((name) => /\.(xhtml|html|htm)$/i.test(name) && !name.includes('toc'))
    .sort();
  if (!htmlFiles.length) return '<p>No readable chapters found in EPUB.</p>';

  // Cap initial chapter batch for 1GB RAM safety
  const chunks: string[] = [];
  for (const name of htmlFiles.slice(0, 25)) {
    const raw = await zip.file(name)!.async('text');
    const parsed = new DOMParser().parseFromString(raw, 'text/html');
    if (parsed.body?.innerHTML?.trim()) {
      chunks.push(parsed.body.innerHTML);
    }
  }
  return chunks.join('<hr class="doc-page-break" />') || '<p></p>';
}
