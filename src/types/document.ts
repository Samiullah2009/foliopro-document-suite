export type DocFormat =
  | 'docx'
  | 'pdf'
  | 'pptx'
  | 'md'
  | 'txt'
  | 'html'
  | 'rtf'
  | 'csv'
  | 'json'
  | 'odt'
  | 'epub';

export type DocCategory = 'document' | 'presentation' | 'pdf' | 'data';

export type ThemeMode = 'daylight' | 'paper' | 'oled';

export type PowerProfile = 'balanced' | 'ultra_saver';

export interface SlideElement {
  id: string;
  type: 'title' | 'body' | 'metric' | 'quote' | 'shape';
  text: string;
  x: number; // percentage 0..100
  y: number; // percentage 0..100
  w: number; // percentage 0..100
  h: number; // percentage 0..100
  fontSize: number; // px at 960x540 base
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

export interface PdfAnnotation {
  id: string;
  pageIndex: number; // 0-based
  type: 'ink' | 'highlight' | 'note' | 'rect';
  color: string;
  strokeWidth?: number;
  points?: Array<{ x: number; y: number }>; // normalized 0..1
  x?: number; // normalized 0..1
  y?: number; // normalized 0..1
  w?: number; // normalized 0..1
  h?: number; // normalized 0..1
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
    label: 'Presentation',
    ext: '.pptx',
    category: 'presentation',
    color: '#D97706',
    bgTint: 'rgba(217, 119, 6, 0.1)',
  },
  md: {
    label: 'Markdown',
    ext: '.md',
    category: 'document',
    color: '#059669',
    bgTint: 'rgba(5, 150, 105, 0.1)',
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
    category: 'data',
    color: '#0D9488',
    bgTint: 'rgba(13, 148, 136, 0.1)',
  },
  json: {
    label: 'JSON Data',
    ext: '.json',
    category: 'data',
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
