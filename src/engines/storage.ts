import {
  countWordsFromHtml,
  countWordsFromText,
  DocumentRecord,
  PowerProfile,
  ThemeMode,
} from '../types/document';
import { createBudgetTemplateSheets } from './excelEngine';
import { createSamplePdfBytes } from './pdfEngine';
import { PRO_TEMPLATES } from './templates';

const DB_NAME = 'FolioProVaultDB';
const DB_VERSION = 1;
const STORE_DOCS = 'documents';
const SETTINGS_KEY = 'foliopro_settings_v2';

export interface AppSettings {
  theme: ThemeMode;
  powerProfile: PowerProfile;
  fontSizePx: number;
  readerSerif: boolean;
  immersiveAutoHide: boolean;
}

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'daylight',
  powerProfile: 'balanced',
  fontSizePx: 16,
  readerSerif: false,
  immersiveAutoHide: true,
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
    // ignore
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

export async function purgeTransientCaches(): Promise<number> {
  let cleared = 0;
  if (typeof caches !== 'undefined') {
    const keys = await caches.keys();
    for (const k of keys) {
      await caches.delete(k);
      cleared++;
    }
  }
  return cleared;
}

export async function seedStarterDocumentsIfEmpty(): Promise<DocumentRecord[]> {
  const existing = await listDocuments();
  if (existing.length > 0) return existing;

  const now = Date.now();
  const proposalTpl = PRO_TEMPLATES[0];
  const pitchTpl = PRO_TEMPLATES.find((t) => t.id === 'pptx_startup')!;
  const mdTpl = PRO_TEMPLATES.find((t) => t.id === 'md_spec')!;
  const budgetSheets = createBudgetTemplateSheets();

  let samplePdfBytes: ArrayBuffer | undefined;
  try {
    samplePdfBytes = await createSamplePdfBytes();
  } catch {
    samplePdfBytes = undefined;
  }

  const starters: DocumentRecord[] = [
    {
      id: 'starter_docx_proposal',
      title: proposalTpl.title,
      format: 'docx',
      category: 'document',
      createdAt: now - 3600_000,
      updatedAt: now - 120_000,
      sizeBytes: (proposalTpl.html || '').length * 2,
      starred: true,
      htmlContent: proposalTpl.html,
      wordCount: countWordsFromHtml(proposalTpl.html || ''),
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
      id: 'starter_xlsx_budget',
      title: 'Monthly Budget & Variance',
      format: 'xlsx',
      category: 'spreadsheet',
      createdAt: now - 9000_000,
      updatedAt: now - 450_000,
      sizeBytes: JSON.stringify(budgetSheets).length,
      starred: true,
      sheets: budgetSheets,
      wordCount: Object.keys(budgetSheets[0].cells).length,
      pageCount: 1,
    },
    {
      id: 'starter_pptx_pitch',
      title: 'Series A Investor Pitch Deck',
      format: 'pptx',
      category: 'presentation',
      createdAt: now - 10800_000,
      updatedAt: now - 600_000,
      sizeBytes: 19200,
      slides: pitchTpl.slides ? pitchTpl.slides() : [],
      wordCount: 82,
      pageCount: 5,
    },
    {
      id: 'starter_md_rfc',
      title: mdTpl.title,
      format: 'md',
      category: 'document',
      createdAt: now - 14400_000,
      updatedAt: now - 900_000,
      sizeBytes: (mdTpl.md || '').length,
      plainContent: mdTpl.md,
      wordCount: countWordsFromText(mdTpl.md || ''),
      pageCount: 1,
    },
  ];

  for (const doc of starters) {
    await saveDocument(doc);
  }
  return starters;
}
