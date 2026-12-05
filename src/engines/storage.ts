import {
  countWordsFromHtml,
  countWordsFromText,
  DocumentRecord,
  PowerProfile,
  ThemeMode,
} from '../types/document';
import { createSamplePdfBytes } from './pdfEngine';
import { createDefaultSlide } from './pptxEngine';

const DB_NAME = 'FolioProVaultDB';
const DB_VERSION = 1;
const STORE_DOCS = 'documents';
const SETTINGS_KEY = 'foliopro_settings_v1';

export interface AppSettings {
  theme: ThemeMode;
  powerProfile: PowerProfile;
  fontSizePx: number;
  readerSerif: boolean;
}

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'daylight',
  powerProfile: 'balanced',
  fontSizePx: 16,
  readerSerif: false,
};

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore quota errors
  }
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_DOCS)) {
        db.createObjectStore(STORE_DOCS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

let memoryFallback: DocumentRecord[] = [];

export async function listDocuments(): Promise<DocumentRecord[]> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_DOCS, 'readonly');
      const store = tx.objectStore(STORE_DOCS);
      const req = store.getAll();
      req.onsuccess = () => {
        const docs = (req.result as DocumentRecord[]).sort((a, b) => b.updatedAt - a.updatedAt);
        resolve(docs);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [...memoryFallback].sort((a, b) => b.updatedAt - a.updatedAt);
  }
}

export async function saveDocument(doc: DocumentRecord): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_DOCS, 'readwrite');
      const store = tx.objectStore(STORE_DOCS);
      const req = store.put(doc);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    const idx = memoryFallback.findIndex((d) => d.id === doc.id);
    if (idx >= 0) memoryFallback[idx] = doc;
    else memoryFallback.unshift(doc);
  }
}

export async function deleteDocument(id: string): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_DOCS, 'readwrite');
      const store = tx.objectStore(STORE_DOCS);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    memoryFallback = memoryFallback.filter((d) => d.id !== id);
  }
}

export async function seedStarterDocumentsIfEmpty(): Promise<DocumentRecord[]> {
  const existing = await listDocuments();
  if (existing.length > 0) return existing;

  const now = Date.now();
  const sampleHtml = `
<h1>Q4 Mobile Efficiency &amp; Architecture Brief</h1>
<p>Welcome to <strong>FolioPro</strong> — an offline-first document studio engineered to run fluidly on 1 GB RAM and 1000 mAh battery devices without sacrificing pro typography, tables, or multi-format export.</p>
<h2>1. Core Design Principles</h2>
<ul>
  <li><strong>Windowed Memory Pooling:</strong> Only active pages and visible slides stay hydrated in RAM.</li>
  <li><strong>Pure OLED Power Saver:</strong> Switches surfaces to true <code>#000000</code> and suspends GPU blurs.</li>
  <li><strong>True Binary Exports:</strong> Export straight to real <code>.docx</code>, <code>.pptx</code>, <code>.pdf</code>, <code>.rtf</code>, and <code>.md</code> locally.</li>
</ul>
<h2>2. Device Performance Budget</h2>
<table>
  <thead>
    <tr><th>Subsystem</th><th>Target Budget</th><th>Optimization Strategy</th></tr>
  </thead>
  <tbody>
    <tr><td>PDF Page Canvas</td><td>&lt; 18 MB</td><td>Lazy IntersectionObserver + offscreen canvas disposal</td></tr>
    <tr><td>Autosave Disk I/O</td><td>Zero idle wakeups</td><td>Debounced IndexedDB writes on user input only</td></tr>
    <tr><td>UI Animations</td><td>0 ms in Saver mode</td><td>CSS compositor transforms with reduced-motion toggle</td></tr>
  </tbody>
</table>
<blockquote><p>Great software respects hardware limits. Every kilobyte saved translates directly into longer battery life.</p></blockquote>
<p>Try editing this document, inserting a new table or page break, switching to <em>Reflow Reader</em>, or exporting to <strong>Word (.docx)</strong> or <strong>PDF</strong>.</p>
`.trim();

  const sampleSlides = [
    createDefaultSlide(
      'title',
      'FolioPro Presentation Studio',
      'Ultra-lightweight OOXML slide creation & gesture deck playback'
    ),
    createDefaultSlide(
      'metric',
      'Engineered for 1 GB RAM',
      '• Zero background telemetry\n• Instant offline IndexedDB storage\n• Direct .pptx & .pdf binary export\n• Pinch-to-zoom & swipe playback'
    ),
    createDefaultSlide(
      'split',
      'Why FolioPro Stands Apart',
      '• Fullspeaker notes drawer\n• Reorder, duplicate, and style slides\n• Works smoothly on entry-level Android phones'
    ),
    createDefaultSlide(
      'quote',
      'Simplicity is about subtracting the obvious and adding the meaningful.',
      'FolioPro Design System'
    ),
  ];

  const sampleMd = `# FolioPro Markdown Notes

Write clean **Markdown** with live split preview, instant word statistics, and one-tap export to HTML, DOCX, or PDF.

## Quick Shortcuts
- **Swipe Left / Right** in Reader or Presenter mode to flip pages
- **Pinch** with two fingers to zoom smoothly
- **Power Menu** in the top bar activates OLED Pitch-Black mode

\`\`\`ts
// Zero-allocation word counter
export const countWords = (s: string) => s.trim() ? s.trim().split(/\\s+/).length : 0;
\`\`\`
`;

  const sampleCsv = `Item,Category,Memory_KB,Battery_Impact,Status
PDF Canvas Pool,Renderer,14200,Low,Verified
DOCX Binary Packer,Exporter,380,Minimal,Verified
PPTX OOXML Builder,Exporter,290,Minimal,Verified
IndexedDB Vault,Storage,64,Zero Idle,Verified`;

  let samplePdfBytes: ArrayBuffer | undefined;
  try {
    samplePdfBytes = await createSamplePdfBytes();
  } catch {
    samplePdfBytes = undefined;
  }

  const starters: DocumentRecord[] = [
    {
      id: 'starter_docx_brief',
      title: 'Q4 Mobile Efficiency Brief',
      format: 'docx',
      category: 'document',
      createdAt: now - 3600_000,
      updatedAt: now - 120_000,
      sizeBytes: sampleHtml.length * 2,
      starred: true,
      htmlContent: sampleHtml,
      wordCount: countWordsFromHtml(sampleHtml),
      pageCount: 1,
    },
    ...(samplePdfBytes
      ? [
          {
            id: 'starter_pdf_spec',
            title: 'FolioPro Engineering Spec',
            format: 'pdf' as const,
            category: 'pdf' as const,
            createdAt: now - 7200_000,
            updatedAt: now - 300_000,
            sizeBytes: samplePdfBytes.byteLength,
            starred: true,
            pdfBytes: samplePdfBytes,
            pdfAnnotations: [],
            pageRotations: {},
            deletedPages: [],
            wordCount: 168,
            pageCount: 2,
          },
        ]
      : []),
    {
      id: 'starter_pptx_deck',
      title: 'Product Launch Deck',
      format: 'pptx',
      category: 'presentation',
      createdAt: now - 10800_000,
      updatedAt: now - 600_000,
      sizeBytes: 18400,
      slides: sampleSlides,
      wordCount: 74,
      pageCount: sampleSlides.length,
    },
    {
      id: 'starter_md_notes',
      title: 'Architecture & Gestures',
      format: 'md',
      category: 'document',
      createdAt: now - 14400_000,
      updatedAt: now - 900_000,
      sizeBytes: sampleMd.length,
      plainContent: sampleMd,
      wordCount: countWordsFromText(sampleMd),
      pageCount: 1,
    },
    {
      id: 'starter_csv_budget',
      title: 'Memory & Power Audit',
      format: 'csv',
      category: 'data',
      createdAt: now - 18000_000,
      updatedAt: now - 1800_000,
      sizeBytes: sampleCsv.length,
      plainContent: sampleCsv,
      wordCount: countWordsFromText(sampleCsv),
      pageCount: 1,
    },
  ];

  for (const doc of starters) {
    await saveDocument(doc);
  }
  return starters;
}
