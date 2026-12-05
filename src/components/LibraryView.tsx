import React, { useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Plus,
  Presentation,
  Search,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DocCategory,
  DocFormat,
  DocumentRecord,
  FORMAT_META,
  formatFileSize,
} from '../types/document';

interface LibraryViewProps {
  docs: DocumentRecord[];
  activeFilter: 'all' | DocCategory;
  onOpenDoc: (doc: DocumentRecord) => void;
  onDeleteDoc: (id: string) => void;
  onDuplicateDoc: (doc: DocumentRecord) => void;
  onToggleStar: (id: string) => void;
  onExportDoc: (doc: DocumentRecord) => void;
  onImportFiles: (files: FileList) => void;
  onQuickCreate: (format: DocFormat, templateKey?: string) => void;
  onOpenCreateModal: () => void;
}

function getFormatIcon(format: DocFormat) {
  switch (format) {
    case 'pptx':
      return Presentation;
    case 'csv':
    case 'json':
      return FileSpreadsheet;
    case 'md':
    case 'html':
      return FileCode2;
    default:
      return FileText;
  }
}

function formatRelativeDate(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return 'Just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  docs,
  activeFilter,
  onOpenDoc,
  onDeleteDoc,
  onDuplicateDoc,
  onToggleStar,
  onExportDoc,
  onImportFiles,
  onQuickCreate,
  onOpenCreateModal,
}) => {
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'updated' | 'title' | 'size'>('updated');
  const [starredOnly, setStarredOnly] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return docs
      .filter((d) => (activeFilter === 'all' ? true : d.category === activeFilter))
      .filter((d) => (starredOnly ? !!d.starred : true))
      .filter((d) => (q ? d.title.toLowerCase().includes(q) || d.format.includes(q) : true))
      .sort((a, b) => {
        if (sortBy === 'title') return a.title.localeCompare(b.title);
        if (sortBy === 'size') return b.sizeBytes - a.sizeBytes;
        return b.updatedAt - a.updatedAt;
      });
  }, [docs, activeFilter, starredOnly, query, sortBy]);

  const totalBytes = useMemo(() => docs.reduce((acc, d) => acc + d.sizeBytes, 0), [docs]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      onImportFiles(e.dataTransfer.files);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 md:pb-10 space-y-8">
      {/* Hero Create & Import Strip */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950 p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
              Create, read, and convert any document offline
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-xl leading-relaxed">
              Engineered for 1 GB RAM and low-battery devices. Open PDF, Word, PowerPoint, Markdown, RTF, CSV, ODT, and EPUB locally with gesture navigation.
            </p>
          </div>

          <div className="mt-5 grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {(
              [
                { label: 'Word Doc', format: 'docx', color: '#2563EB' },
                { label: 'Slide Deck', format: 'pptx', color: '#D97706' },
                { label: 'New PDF', format: 'pdf', color: '#E11D48' },
                { label: 'Markdown', format: 'md', color: '#059669' },
                { label: 'CSV Sheet', format: 'csv', color: '#0D9488' },
              ] as const
            ).map((tpl) => {
              const Icon = getFormatIcon(tpl.format);
              return (
                <button
                  key={tpl.format}
                  type="button"
                  onClick={() => onQuickCreate(tpl.format)}
                  className="min-h-[56px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-neutral-900/70 hover:border-blue-500/60 hover:bg-blue-50/40 dark:hover:bg-blue-950/30 p-3 text-left transition-colors flex flex-col justify-between"
                >
                  <Icon className="w-4 h-4" style={{ color: tpl.color }} />
                  <span className="mt-2 text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                    {tpl.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Drag & Drop File Importer */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`lg:col-span-5 rounded-2xl border-2 border-dashed p-5 sm:p-6 flex flex-col items-center justify-center text-center transition-colors ${
            isDragging
              ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
              : 'border-slate-300 dark:border-slate-800 bg-white dark:bg-neutral-950'
          }`}
        >
          <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <Upload className="w-5 h-5" />
          </div>
          <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
            Open local files
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-xs">
            Drop or browse PDF, DOCX, PPTX, TXT, MD, HTML, RTF, CSV, ODT, or EPUB
          </p>
          <div className="mt-4 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <FolderOpen className="w-4 h-4" />
              Browse Device
            </button>
            <button
              type="button"
              onClick={onOpenCreateModal}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-neutral-900 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Templates
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.docx,.doc,.pptx,.ppt,.txt,.md,.markdown,.html,.htm,.rtf,.csv,.tsv,.json,.odt,.epub"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) onImportFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>
      </section>

      {/* Search, Filter & Vault Summary Bar */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search documents by title or format..."
              className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950 text-sm outline-none focus:border-blue-600"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setStarredOnly((v) => !v)}
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors ${
                starredOnly
                  ? 'border-amber-400 bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${starredOnly ? 'fill-amber-500 text-amber-500' : ''}`} />
              Starred
            </button>

            <select
              aria-label="Sort documents"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'updated' | 'title' | 'size')}
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950 text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              <option value="updated">Sort: Recent</option>
              <option value="title">Sort: Title</option>
              <option value="size">Sort: Size</option>
            </select>

            <span className="text-xs font-code tabular-nums text-slate-500 pl-2">
              {docs.length} files · {formatFileSize(totalBytes)}
            </span>
          </div>
        </div>

        {/* Document List */}
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950 py-14 px-6 text-center">
            <p className="text-base font-semibold text-slate-800 dark:text-slate-200">
              No matching documents
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Create a fresh document from a template or import files from your device.
            </p>
            <button
              type="button"
              onClick={onOpenCreateModal}
              className="mt-4 min-h-[44px] px-5 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
            >
              Create First Document
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map((doc) => {
              const meta = FORMAT_META[doc.format];
              const Icon = getFormatIcon(doc.format);
              return (
                <article
                  key={doc.id}
                  className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950 p-4 hover:border-blue-500/60 transition-colors flex flex-col justify-between"
                >
                  <div className="flex items-start gap-3.5">
                    <button
                      type="button"
                      onClick={() => onOpenDoc(doc)}
                      aria-label={`Open ${doc.title}`}
                      style={{ backgroundColor: meta.bgTint, color: meta.color }}
                      className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                    >
                      <Icon className="w-5 h-5" />
                    </button>

                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onOpenDoc(doc)}
                        className="text-left w-full font-semibold text-sm text-slate-900 dark:text-white truncate hover:text-blue-600 dark:hover:text-blue-400"
                      >
                        {doc.title}
                      </button>

                      {/* Zero-pill clean unboxed metadata */}
                      <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-code tabular-nums truncate">
                        <span className="font-semibold" style={{ color: meta.color }}>
                          {doc.format.toUpperCase()}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatFileSize(doc.sizeBytes)}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {doc.category === 'presentation'
                            ? `${doc.pageCount} slides`
                            : doc.category === 'pdf'
                            ? `${doc.pageCount} pages`
                            : `${doc.wordCount} words`}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleStar(doc.id)}
                      aria-label={doc.starred ? 'Unstar document' : 'Star document'}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-neutral-900 shrink-0"
                    >
                      <Star
                        className={`w-4 h-4 ${
                          doc.starred ? 'fill-amber-400 text-amber-400' : 'text-slate-400'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-900 flex items-center justify-between">
                    <span className="text-xs text-slate-400 font-code tabular-nums">
                      Edited {formatRelativeDate(doc.updatedAt)}
                    </span>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onExportDoc(doc)}
                        title="Export / Convert"
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-neutral-800 text-slate-600 dark:text-slate-300"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDuplicateDoc(doc)}
                        title="Duplicate"
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-neutral-800 text-slate-600 dark:text-slate-300"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteDoc(doc.id)}
                        title="Delete"
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenDoc(doc)}
                        className="ml-1 min-h-[38px] px-3 rounded-lg bg-slate-100 dark:bg-neutral-900 hover:bg-blue-600 hover:text-white text-xs font-semibold transition-colors"
                      >
                        Open
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
