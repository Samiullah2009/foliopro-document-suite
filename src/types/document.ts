export type DocFormat =
  | 'docx'
  | 'pdf'
  | 'pptx'
  | 'xlsx'
  | 'xls'
  | 'ods'
  | 'md'
  | 'txt'
  | 'html'
  | 'rtf'
  | 'csv'
  | 'json'
  | 'odt'
  | 'epub';

export type DocCategory = 'document' | 'presentation' | 'spreadsheet' | 'pdf';

export type ThemeMode = 'daylight' | 'paper' | 'oled';

export type PowerProfile = 'balanced' | 'ultra_saver';

export interface SlideElement {
  id: string;
  type: 'title' | 'body' | 'metric' | 'quote' | 'shape';
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  fontSize: number;
  color: string;
  bgColor?: string;
  align: 'left' | 'center' | 'right';
  bold?: boolean;
  italic?: boolean;
}

export interface SlideData {
  id: string;
  layout: 'title' | 'content' | 'split' | 'metric' | 'quote' | 'blank';
  background: string;
  textColor: string;
  accentColor: string;
  notes: string;
  elements: SlideElement[];
}

export interface SheetCell {
  value: string;
  formula?: string;
  bold?: boolean;
  italic?: boolean;
  align?: 'left' | 'center' | 'right';
  color?: string;
  bgColor?: string;
  numFormat?: 'general' | 'currency' | 'percent';
}

export interface SheetData {
  id: string;
  name: string;
  rows: number;
  cols: number;
  freezeHeader?: boolean;
  cells: Record<string, SheetCell>; // key: "R,C" (0-indexed)
}

export interface PdfAnnotation {
  id: string;
  pageIndex: number;
  type: 'ink' | 'highlight' | 'note' | 'rect' | 'stamp';
  color: string;
  strokeWidth?: number;
  points?: Array<{ x: number; y: number }>;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  text?: string;
}

export interface DocumentRecord {
  id: string;
  title: string;
  format: DocFormat;
  category: DocCategory;
  createdAt: number;
  updatedAt: number;
  sizeBytes: number;
  starred?: boolean;
  htmlContent?: string;
  plainContent?: string;
  slides?: SlideData[];
  sheets?: SheetData[];
  pdfBytes?: ArrayBuffer;
  pdfAnnotations?: PdfAnnotation[];
  pageRotations?: Record<number, number>;
  deletedPages?: number[];
  pageOrder?: number[];
  wordCount: number;
  pageCount: number;
}

export const FORMAT_META: Record<
  DocFormat,
  { label: string; ext: string; category: DocCategory; color: string; bgTint: string }
> = {
  docx: {
    label: 'Word Document',
    ext: '.docx',
    category: 'document',
    color: '#2563EB',
    bgTint: 'rgba(37, 99, 235, 0.1)',
  },
  pdf: {
    label: 'PDF Document',
    ext: '.pdf',
    category: 'pdf',
    color: '#E11D48',
    bgTint: 'rgba(225, 29, 72, 0.1)',
  },
  pptx: {
    label: 'PowerPoint',
    ext: '.pptx',
    category: 'presentation',
    color: '#D97706',
    bgTint: 'rgba(217, 119, 6, 0.1)',
  },
  xlsx: {
    label: 'Excel Workbook',
    ext: '.xlsx',
    category: 'spreadsheet',
    color: '#059669',
    bgTint: 'rgba(5, 150, 105, 0.1)',
  },
  xls: {
    label: 'Excel Legacy',
    ext: '.xls',
    category: 'spreadsheet',
    color: '#059669',
    bgTint: 'rgba(5, 150, 105, 0.1)',
  },
  ods: {
    label: 'OpenDocument Sheet',
    ext: '.ods',
    category: 'spreadsheet',
    color: '#0D9488',
    bgTint: 'rgba(13, 148, 136, 0.1)',
  },
  md: {
    label: 'Markdown',
    ext: '.md',
    category: 'document',
    color: '#0284C7',
    bgTint: 'rgba(2, 132, 199, 0.1)',
  },
  txt: {
    label: 'Plain Text',
    ext: '.txt',
    category: 'document',
    color: '#475569',
    bgTint: 'rgba(71, 85, 105, 0.1)',
  },
  html: {
    label: 'HTML Document',
    ext: '.html',
    category: 'document',
    color: '#0284C7',
    bgTint: 'rgba(2, 132, 199, 0.1)',
  },
  rtf: {
    label: 'Rich Text',
    ext: '.rtf',
    category: 'document',
    color: '#4F46E5',
    bgTint: 'rgba(79, 70, 229, 0.1)',
  },
  csv: {
    label: 'CSV Table',
    ext: '.csv',
    category: 'spreadsheet',
    color: '#0D9488',
    bgTint: 'rgba(13, 148, 136, 0.1)',
  },
  json: {
    label: 'JSON Data',
    ext: '.json',
    category: 'spreadsheet',
    color: '#7C3AED',
    bgTint: 'rgba(124, 58, 237, 0.1)',
  },
  odt: {
    label: 'OpenDocument Text',
    ext: '.odt',
    category: 'document',
    color: '#2563EB',
    bgTint: 'rgba(37, 99, 235, 0.1)',
  },
  epub: {
    label: 'EPUB eBook',
    ext: '.epub',
    category: 'document',
    color: '#059669',
    bgTint: 'rgba(5, 150, 105, 0.1)',
  },
};

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function countWordsFromHtml(html: string): number {
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return 0;
  return text.split(' ').length;
}

export function countWordsFromText(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}
