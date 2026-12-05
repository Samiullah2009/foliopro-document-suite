import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BatteryCharging,
  Download,
  FilePlus,
  FolderOpen,
  Library,
  Plus,
  SlidersHorizontal,
} from 'lucide-react';
import { DataSheetEditor } from './components/DataSheetEditor';
import { LibraryView } from './components/LibraryView';
import { CreateDocumentModal, DisplayPowerModal, ExportModal } from './components/Modals';
import { PdfStudio } from './components/PdfStudio';
import { RichDocEditor } from './components/RichDocEditor';
import { SlideStudio } from './components/SlideStudio';
import { exportDocumentAs, importFileToDocument } from './engines/importExport';
import { createSamplePdfBytes } from './engines/pdfEngine';
import { createDefaultSlide } from './engines/pptxEngine';
import {
  AppSettings,
  deleteDocument,
  loadSettings,
  saveDocument,
  saveSettings,
  seedStarterDocumentsIfEmpty,
} from './engines/storage';
import { markdownToHtml } from './engines/textFormats';
import {
  countWordsFromHtml,
  countWordsFromText,
  DocCategory,
  DocFormat,
  DocumentRecord,
  FORMAT_META,
} from './types/document';

declare global {
  interface Window {
    __folioOpenExternalFile?: (name: string, mime: string, base64: string) => Promise<void>;
    __folioPendingExternalFile?: { name: string; mime: string; base64: string };
    FolioNative?: { consumePendingFile?: () => string };
    launchQueue?: {
      setConsumer: (
        consumer: (launchParams: { files?: Array<{ getFile: () => Promise<File> }> }) => void
      ) => void;
    };
  }
}

export default function App() {
  const [docs, setDocs] = useState<DocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | DocCategory>('all');
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());

  const [createOpen, setCreateOpen] = useState(false);
  const [powerOpen, setPowerOpen] = useState(false);
  const [exportTarget, setExportTarget] = useState<DocumentRecord | null>(null);
  const [toast, setToast] = useState('');

  const saveTimerRef = useRef<number | null>(null);
  const mobileImportRef = useRef<HTMLInputElement>(null);

  const showNotice = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2600);
  };

  const openImportedFile = async (file: File) => {
    try {
      const doc = await importFileToDocument(file);
      await saveDocument(doc);
      setDocs((prev) => [doc, ...prev]);
      setActiveDocId(doc.id);
      showNotice(`Opened ${file.name}`);
    } catch {
      showNotice(`Could not open ${file.name}`);
    }
  };

  useEffect(() => {
    seedStarterDocumentsIfEmpty()
      .then((initial) => setDocs(initial))
      .finally(() => setLoading(false));
  }, []);

  // Register Android Intent + PWA LaunchQueue file handlers ("Always open with FolioPro")
  useEffect(() => {
    const openFromPayload = async (name: string, mime: string, base64: string) => {
      try {
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        const file = new File([bytes], name || 'document.pdf', {
          type: mime || 'application/octet-stream',
        });
        await openImportedFile(file);
      } catch {
        showNotice(`Unable to read incoming file ${name}`);
      }
    };

    window.__folioOpenExternalFile = openFromPayload;

    if (window.__folioPendingExternalFile) {
      const pending = window.__folioPendingExternalFile;
      delete window.__folioPendingExternalFile;
      openFromPayload(pending.name, pending.mime, pending.base64);
    }

    const pollNative = () => {
      try {
        const raw = window.FolioNative?.consumePendingFile?.();
        if (raw) {
          const parsed = JSON.parse(raw) as { name: string; mime: string; base64: string };
          if (parsed?.base64) {
            openFromPayload(parsed.name, parsed.mime, parsed.base64);
          }
        }
      } catch {
        // ignore
      }
    };
    pollNative();
    const timer = window.setTimeout(pollNative, 600);

    if (window.launchQueue) {
      window.launchQueue.setConsumer(async (launchParams) => {
        if (!launchParams.files?.length) return;
        for (const handle of launchParams.files) {
          const file = await handle.getFile();
          await openImportedFile(file);
        }
      });
    }

    return () => {
      window.clearTimeout(timer);
      delete window.__folioOpenExternalFile;
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', settings.theme === 'oled');
    root.classList.toggle('theme-paper', settings.theme === 'paper');
    root.classList.toggle('low-power', settings.powerProfile === 'ultra_saver');
    saveSettings(settings);
  }, [settings]);

  const activeDoc = docs.find((d) => d.id === activeDocId) || null;

  const updateDoc = (id: string, patch: Partial<DocumentRecord>) => {
    setDocs((prev) => {
      const next = prev.map((d) =>
        d.id === id ? { ...d, ...patch, updatedAt: Date.now() } : d
      );
      const updated = next.find((d) => d.id === id);
      if (updated) {
        if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
        const delay = settings.powerProfile === 'ultra_saver' ? 2000 : 450;
        saveTimerRef.current = window.setTimeout(() => {
          saveDocument(updated).catch(() => {});
        }, delay);
      }
      return next;
    });
  };

  const handleCreateDocument = async (
    title: string,
    format: DocFormat,
    template = 'blank'
  ) => {
    const now = Date.now();
    const id = `doc_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const meta = FORMAT_META[format];

    let newDoc: DocumentRecord;

    if (format === 'pdf') {
      const bytes = await createSamplePdfBytes();
      newDoc = {
        id,
        title,
        format: 'pdf',
        category: 'pdf',
        createdAt: now,
        updatedAt: now,
        sizeBytes: bytes.byteLength,
        pdfBytes: bytes,
        pdfAnnotations: [],
        pageRotations: {},
        deletedPages: [],
        wordCount: 0,
        pageCount: 2,
      };
    } else if (format === 'pptx') {
      const slides =
        template === 'report'
          ? [
              createDefaultSlide('title', title, 'Quarterly Performance & Roadmap'),
              createDefaultSlide('metric', 'Key Results', '• 42% faster page load\n• 65% lower battery draw'),
              createDefaultSlide('split', 'Next Quarter Priorities', '• Ship offline sync\n• Expand mobile gestures'),
            ]
          : [
              createDefaultSlide('title', title, 'Tap to add subtitle'),
              createDefaultSlide('content', 'Key Takeaways', '• Point one\n• Point two\n• Point three'),
              createDefaultSlide('quote', 'Clarity precedes mastery.', title),
            ];
      newDoc = {
        id,
        title,
        format: 'pptx',
        category: 'presentation',
        createdAt: now,
        updatedAt: now,
        sizeBytes: JSON.stringify(slides).length,
        slides,
        wordCount: 30,
        pageCount: slides.length,
      };
    } else if (format === 'csv') {
      const csv =
        template === 'budget'
          ? 'Date,Description,Category,Amount\n2026-12-01,Cloud Hosting,Infrastructure,48.00\n2026-12-03,Domain Renewal,Operations,14.00'
          : 'Column A,Column B,Column C\nItem 1,Value 1,Notes\nItem 2,Value 2,Notes';
      newDoc = {
        id,
        title,
        format: 'csv',
        category: 'data',
        createdAt: now,
        updatedAt: now,
        sizeBytes: csv.length,
        plainContent: csv,
        wordCount: countWordsFromText(csv),
        pageCount: 1,
      };
    } else if (format === 'json') {
      const json = JSON.stringify({ title, version: 1, items: [] }, null, 2);
      newDoc = {
        id,
        title,
        format: 'json',
        category: 'data',
        createdAt: now,
        updatedAt: now,
        sizeBytes: json.length,
        plainContent: json,
        wordCount: countWordsFromText(json),
        pageCount: 1,
      };
    } else {
      let html = `<h1>${title}</h1><p>Start writing here...</p>`;
      if (template === 'report') {
        html = `<h1>${title}</h1><h2>Executive Summary</h2><p>Summarize the key findings, milestones, and strategic impact below.</p><h2>Key Metrics</h2><table><thead><tr><th>Metric</th><th>Target</th><th>Actual</th></tr></thead><tbody><tr><td>Efficiency</td><td>95%</td><td>98%</td></tr><tr><td>Battery Draw</td><td>Low</td><td>Minimal</td></tr></tbody></table><h2>Recommendations</h2><ul><li>Adopt incremental rollout across target devices.</li><li>Verify offline export fidelity.</li></ul>`;
      } else if (template === 'meeting') {
        html = `<h1>${title}</h1><p><strong>Date:</strong> ${new Date().toLocaleDateString()} · <strong>Attendees:</strong> Team</p><h2>Agenda</h2><ul><li>Project status review</li><li>Blockers &amp; risks</li></ul><h2>Action Items</h2><ol><li>Finalize deliverables by Friday</li><li>Share exported PDF summary</li></ol>`;
      } else if (template === 'invoice') {
        html = `<h1>${title}</h1><p><strong>Bill To:</strong> Client Name<br /><strong>Invoice #:</strong> INV-1042</p><table><thead><tr><th>Service</th><th>Qty</th><th>Rate</th><th>Total</th></tr></thead><tbody><tr><td>Document Engineering</td><td>1</td><td>$1,200</td><td>$1,200</td></tr><tr><td>Mobile Optimization</td><td>1</td><td>$800</td><td>$800</td></tr></tbody></table><p><strong>Total Due:</strong> $2,000</p>`;
      }
      const md = `# ${title}\n\nStart writing in Markdown...\n`;
      newDoc = {
        id,
        title,
        format,
        category: meta.category,
        createdAt: now,
        updatedAt: now,
        sizeBytes: html.length,
        htmlContent: format === 'md' ? markdownToHtml(md) : html,
        plainContent: format === 'md' ? md : undefined,
        wordCount: countWordsFromHtml(html),
        pageCount: 1,
      };
    }

    await saveDocument(newDoc);
    setDocs((prev) => [newDoc, ...prev]);
    setActiveDocId(newDoc.id);
  };

  const handleImportFiles = async (fileList: FileList) => {
    const imported: DocumentRecord[] = [];
    for (const file of Array.from(fileList)) {
      try {
        const doc = await importFileToDocument(file);
        await saveDocument(doc);
        imported.push(doc);
      } catch {
        showNotice(`Could not parse ${file.name}`);
      }
    }
    if (imported.length > 0) {
      setDocs((prev) => [...imported, ...prev]);
      setActiveDocId(imported[0].id);
      showNotice(`Imported ${imported.length} file${imported.length > 1 ? 's' : ''}`);
    }
  };

  const handleDeleteDoc = async (id: string) => {
    await deleteDocument(id);
    setDocs((prev) => prev.filter((d) => d.id !== id));
    if (activeDocId === id) setActiveDocId(null);
    showNotice('Document deleted');
  };

  const handleDuplicateDoc = async (doc: DocumentRecord) => {
    const now = Date.now();
    const copy: DocumentRecord = {
      ...doc,
      id: `doc_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      title: `${doc.title} (Copy)`,
      createdAt: now,
      updatedAt: now,
      starred: false,
      pdfBytes: doc.pdfBytes ? doc.pdfBytes.slice(0) : undefined,
    };
    await saveDocument(copy);
    setDocs((prev) => [copy, ...prev]);
    showNotice('Duplicated document');
  };

  const handleCreateExtracted = async (title: string, html: string) => {
    const now = Date.now();
    const extracted: DocumentRecord = {
      id: `doc_${now.toString(36)}`,
      title,
      format: 'docx',
      category: 'document',
      createdAt: now,
      updatedAt: now,
      sizeBytes: html.length,
      htmlContent: html,
      wordCount: countWordsFromHtml(html),
      pageCount: Math.max(1, Math.ceil(countWordsFromHtml(html) / 300)),
    };
    await saveDocument(extracted);
    setDocs((prev) => [extracted, ...prev]);
    setActiveDocId(extracted.id);
  };

  const handleTitleChange = (title: string) => {
    if (!activeDoc) return;
    updateDoc(activeDoc.id, { title });
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-black dark:text-slate-100">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-black/95 backdrop-blur-md flex items-center justify-between gap-4 sm:gap-8">
        {activeDoc ? (
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setActiveDocId(null)}
              aria-label="Back to Library"
              className="min-h-[40px] min-w-[40px] -ml-2 flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-900 shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <input
              type="text"
              value={activeDoc.title}
              onChange={(e) => handleTitleChange(e.target.value)}
              aria-label="Document Title"
              className="font-display font-semibold text-sm sm:text-base bg-transparent outline-none truncate max-w-[170px] sm:max-w-xs md:max-w-md border-b border-transparent focus:border-blue-600"
            />
          </div>
        ) : (
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setFilter('all');
            }}
            className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            <img src="/icon.svg" alt="" className="w-7 h-7 rounded-lg" />
            <span>FolioPro</span>
          </a>
        )}

        {!activeDoc ? (
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400">
            {(
              [
                { id: 'all', label: 'All Files' },
                { id: 'document', label: 'Documents' },
                { id: 'presentation', label: 'Presentations' },
                { id: 'pdf', label: 'PDFs' },
                { id: 'data', label: 'Data' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  filter === item.id
                    ? 'border-blue-600 text-slate-900 dark:text-white'
                    : 'border-transparent hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        ) : (
          <div className="hidden md:flex items-center gap-3 text-xs font-code text-slate-500 whitespace-nowrap shrink-0">
            <span>{FORMAT_META[activeDoc.format].label}</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setPowerOpen(true)}
              className="hover:text-blue-600 flex items-center gap-1"
            >
              <BatteryCharging className="w-3.5 h-3.5" />
              {settings.powerProfile === 'ultra_saver' ? 'Ultra Saver' : settings.theme}
            </button>
          </div>
        )}

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setPowerOpen(true)}
            title="Display & Battery Saver"
            className="hidden sm:flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-900 text-slate-600 dark:text-slate-300"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>

          {activeDoc ? (
            <button
              type="button"
              onClick={() => setExportTarget(activeDoc)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              Export
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              New Document
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 flex flex-col min-h-0">
        {loading ? (
          <div className="flex-1 flex items-center justify-center text-sm text-slate-500">
            Initializing offline vault...
          </div>
        ) : activeDoc ? (
          <div className="flex-1 flex flex-col min-h-0 h-[calc(100vh-3.5rem)]">
            {activeDoc.category === 'pdf' ? (
              <PdfStudio
                doc={activeDoc}
                powerProfile={settings.powerProfile}
                onUpdate={(patch) => updateDoc(activeDoc.id, patch)}
                onCreateExtractedDoc={handleCreateExtracted}
              />
            ) : activeDoc.category === 'presentation' ? (
              <SlideStudio
                doc={activeDoc}
                onUpdate={(patch) => updateDoc(activeDoc.id, patch)}
              />
            ) : activeDoc.category === 'data' ? (
              <DataSheetEditor
                doc={activeDoc}
                onUpdate={(patch) => updateDoc(activeDoc.id, patch)}
              />
            ) : (
              <RichDocEditor
                doc={activeDoc}
                theme={settings.theme}
                baseFontSize={settings.fontSizePx}
                readerSerif={settings.readerSerif}
                onUpdate={(patch) => updateDoc(activeDoc.id, patch)}
              />
            )}
          </div>
        ) : (
          <LibraryView
            docs={docs}
            activeFilter={filter}
            onSelectFilter={setFilter}
            onOpenDoc={(d) => setActiveDocId(d.id)}
            onDeleteDoc={handleDeleteDoc}
            onDuplicateDoc={handleDuplicateDoc}
            onToggleStar={(id) => {
              const target = docs.find((d) => d.id === id);
              if (target) updateDoc(id, { starred: !target.starred });
            }}
            onExportDoc={(d) => setExportTarget(d)}
            onImportFiles={handleImportFiles}
            onQuickCreate={(fmt) =>
              handleCreateDocument(`Untitled ${FORMAT_META[fmt].label}`, fmt, 'blank')
            }
            onOpenCreateModal={() => setCreateOpen(true)}
          />
        )}
      </main>

      {!activeDoc && (
        <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 pb-safe bg-white/95 dark:bg-neutral-950/95 border-t border-slate-200 dark:border-slate-800 grid grid-cols-4 items-center">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`flex flex-col items-center justify-center h-full text-[10px] font-medium ${
              filter === 'all' ? 'text-blue-600' : 'text-slate-500'
            }`}
          >
            <Library className="w-5 h-5" />
            <span className="mt-0.5">Library</span>
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="flex flex-col items-center justify-center h-full text-[10px] font-medium text-slate-600 dark:text-slate-300"
          >
            <FilePlus className="w-5 h-5" />
            <span className="mt-0.5">Create</span>
          </button>
          <button
            type="button"
            onClick={() => mobileImportRef.current?.click()}
            className="flex flex-col items-center justify-center h-full text-[10px] font-medium text-slate-600 dark:text-slate-300"
          >
            <FolderOpen className="w-5 h-5" />
            <span className="mt-0.5">Import</span>
          </button>
          <button
            type="button"
            onClick={() => setPowerOpen(true)}
            className="flex flex-col items-center justify-center h-full text-[10px] font-medium text-slate-600 dark:text-slate-300"
          >
            <BatteryCharging className="w-5 h-5" />
            <span className="mt-0.5">Power</span>
          </button>
          <input
            ref={mobileImportRef}
            type="file"
            multiple
            accept=".pdf,.docx,.doc,.pptx,.ppt,.txt,.md,.markdown,.html,.htm,.rtf,.csv,.tsv,.json,.odt,.epub"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) handleImportFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </nav>
      )}

      <CreateDocumentModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreate={handleCreateDocument}
      />
      <ExportModal
        doc={exportTarget}
        onClose={() => setExportTarget(null)}
        onExport={async (doc, fmt) => {
          await exportDocumentAs(doc, fmt);
          showNotice(`Exported ${doc.title}.${fmt}`);
        }}
      />
      <DisplayPowerModal
        open={powerOpen}
        settings={settings}
        onUpdate={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
        onClose={() => setPowerOpen(false)}
      />

      {toast && (
        <div className="fixed bottom-16 md:bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
