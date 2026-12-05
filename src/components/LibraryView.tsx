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
  Sparkles,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { PRO_TEMPLATES, ProTemplate } from '../engines/templates';
import { htmlToPlainText } from '../engines/textFormats';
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
  onSelectFilter: (f: 'all' | DocCategory) => void;
  onOpenDoc: (doc: DocumentRecord) => void;
  onDeleteDoc: (id: string) => void;
  onDuplicateDoc: (doc: DocumentRecord) => void;
  onToggleStar: (id: string) => void;
  onExportDoc: (doc: DocumentRecord) => void;
  onImportFiles: (files: FileList) => void;
  onQuickCreate: (format: DocFormat) => void;
  onCreateFromTemplate: (template: ProTemplate) => void;
  onOpenCreateModal: () => void;
}

function getFormatIcon(format: DocFormat) {
  switch (format) {
    case 'pptx':
      return Presentation;
    case 'xlsx':
    case 'xls':
    case 'ods':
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

function getExcerpt(doc: DocumentRecord): string {
  if (doc.category === 'presentation' && doc.slides?.length) {
    const firstSlide = doc.slides[0];
    return firstSlide.elements.map((e) => e.text).join(' — ').slice(0, 90);
  }
  if (doc.category === 'spreadsheet' && doc.sheets?.length) {
    const sheetCount = doc.sheets.length;
    const cellCount = Object.keys(doc.sheets[0].cells).length;
    return `${sheetCount} worksheet${sheetCount > 1 ? 's' : ''} · ${cellCount} cells · Live formulas`;
  }
  if (doc.category === 'pdf') {
    return `${doc.pageCount} page PDF · Tap to read, stamp, or annotate`;
  }
  if (doc.plainContent) {
    return doc.plainContent.replace(/[#*`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 96);
  }
  if (doc.htmlContent) {
    return htmlToPlainText(doc.htmlContent).replace(/\s+/g, ' ').trim().slice(0, 96);
  }
  return 'Tap to open';
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  docs,
  activeFilter,
  onSelectFilter,
  onOpenDoc,
  onDeleteDoc,
  onDuplicateDoc,
  onToggleStar,
  onExportDoc,
  onImportFiles,
  onQuickCreate,
  onCreateFromTemplate,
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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 pb-24 md:pb-12 space-y-7">
      {/* Vibrant Sapphire Studio Hero + Device File Opener */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 rounded-3xl bg-gradient-to-br from-[#0B1E59] via-[#14338C] to-[#1D4ED8] text-white p-5 sm:p-7 flex flex-col justify-between shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white text-balance">
                Every document format, smooth on 1 GB RAM
              </h1>
              <p className="mt-2 text-sm text-blue-100/90 max-w-xl leading-relaxed">
                Full Word, Excel with formulas, PowerPoint slides, and annotated PDFs offline with 60fps gesture zoom and battery-first engineering.
              </p>
            </div>
            <img
              src="/icon.svg"
              alt="FolioPro emblem"
              className="hidden sm:block w-14 h-14 rounded-2xl shadow-md shrink-0"
            />
          </div>

          <div className="mt-6 grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {(
              [
                { label: 'Word Doc', ext: '.docx', format: 'docx', color: '#2563EB' },
                { label: 'Excel Sheet', ext: '.xlsx', format: 'xlsx', color: '#059669' },
                { label: 'Slide Deck', ext: '.pptx', format: 'pptx', color: '#D97706' },
                { label: 'New PDF', ext: '.pdf', format: 'pdf', color: '#E11D48' },
                { label: 'Markdown', ext: '.md', format: 'md', color: '#0284C7' },
              ] as const
            ).map((tpl) => {
              const Icon = getFormatIcon(tpl.format);
              return (
                <button
                  key={tpl.format}
                  type="button"
                  onClick={() => onQuickCreate(tpl.format)}
                  className="min-h-[68px] rounded-2xl bg-white/95 hover:bg-white text-slate-900 p-3 text-left transition-transform active:scale-[0.98] flex flex-col justify-between shadow-xs"
                >
                  <div className="flex items-center justify-between w-full">
                    <Icon className="w-4 h-4" style={{ color: tpl.color }} />
                    <span className="text-[11px] font-code font-medium text-slate-400">
                      {tpl.ext}
                    </span>
                  </div>
                  <span className="mt-2 text-xs font-bold text-slate-900 whitespace-nowrap">
                    {tpl.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Open Local Files Card */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`lg:col-span-4 rounded-3xl border-2 border-dashed p-5 sm:p-6 flex flex-col items-center justify-center text-center transition-colors ${
            isDragging
              ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
              : 'border-slate-300 dark:border-slate-800 bg-white dark:bg-neutral-950'
          }`}
        >
          <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <Upload className="w-5 h-5" />
          </div>
          <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
            Open from device
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-[230px]">
            PDF, DOCX, XLSX, PPTX, ODS, TXT, MD, HTML, RTF, CSV, ODT, or EPUB
          </p>
          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <FolderOpen className="w-4 h-4" />
              Browse Files
            </button>
            <button
              type="button"
              onClick={onOpenCreateModal}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-neutral-900 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              New File
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.docx,.doc,.pptx,.ppt,.xlsx,.xls,.ods,.txt,.md,.markdown,.html,.htm,.rtf,.csv,.tsv,.json,.odt,.epub"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) onImportFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>
      </section>

      {/* Ready-to-Use Pro Templates Strip */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">
              Ready-to-Use Pro Templates
            </h2>
          </div>
          <span className="text-xs text-slate-500 font-code hidden sm:inline">
            1-tap create &amp; edit
          </span>
        </div>
        <div className="flex items-stretch gap-3 overflow-x-auto pb-1">
          {PRO_TEMPLATES.map((tpl) => {
            const Icon = getFormatIcon(tpl.format);
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onCreateFromTemplate(tpl)}
                className="w-60 shrink-0 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950 p-3.5 text-left hover:border-blue-500/70 transition-transform active:scale-[0.98] flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Icon className="w-4 h-4" style={{ color: tpl.badgeColor }} />
                    <span
                      className="text-[11px] font-code font-semibold uppercase"
                      style={{ color: tpl.badgeColor }}
                    >
                      .{tpl.format}
                    </span>
                  </div>
                  <div className="mt-2 text-xs font-bold text-slate-900 dark:text-white truncate">
                    {tpl.title}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-snug">
                    {tpl.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Filter, Search & Vault Summary */}
      <section className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Mobile-friendly Category Segmented Bar */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-neutral-900 overflow-x-auto max-w-full">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'document', label: 'Docs' },
                { id: 'spreadsheet', label: 'Sheets' },
                { id: 'presentation', label: 'Slides' },
                { id: 'pdf', label: 'PDFs' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectFilter(tab.id)}
                className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  activeFilter === tab.id
                    ? 'bg-white dark:bg-neutral-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-1 lg:justify-end">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search title or format..."
                className="w-full h-10 pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950 text-sm outline-none focus:border-blue-600"
              />
            </div>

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
              <option value="updated">Recent</option>
              <option value="title">Title</option>
              <option value="size">Size</option>
            </select>

            <span className="text-xs font-code tabular-nums text-slate-500 pl-1 hidden sm:inline">
              {docs.length} files · {formatFileSize(totalBytes)}
            </span>
          </div>
        </div>

        {/* Document Cards with Miniature Live Sheet Thumbnails */}
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950 py-14 px-6 text-center">
            <p className="text-base font-semibold text-slate-800 dark:text-slate-200">
              No matching documents
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Create a document from a template or open a file from your device.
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
              const excerpt = getExcerpt(doc);
              return (
                <article
                  key={doc.id}
                  className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950 p-4 hover:border-blue-500/70 transition-colors flex flex-col justify-between"
                >
                  <div className="flex items-start gap-3.5">
                    {/* Tactile Miniature Page Cover Preview */}
                    <button
                      type="button"
                      onClick={() => onOpenDoc(doc)}
                      aria-label={`Open ${doc.title}`}
                      className="w-12 h-15 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-neutral-900 relative overflow-hidden flex flex-col items-center justify-center shrink-0"
                    >
                      <span
                        className="absolute top-0 left-0 right-0 h-1.5"
                        style={{ backgroundColor: meta.color }}
                      />
                      <Icon className="w-5 h-5 mt-1" style={{ color: meta.color }} />
                      <span className="mt-0.5 text-[9px] font-code font-bold text-slate-500 uppercase">
                        {doc.format}
                      </span>
                    </button>

                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onOpenDoc(doc)}
                        className="text-left w-full font-semibold text-sm text-slate-900 dark:text-white truncate hover:text-blue-600 dark:hover:text-blue-400"
                      >
                        {doc.title}
                      </button>

                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {excerpt}
                      </p>

                      <div className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-code tabular-nums truncate">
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
                            : doc.category === 'spreadsheet'
                            ? `${doc.sheets?.length || 1} sheets · ${doc.wordCount} cells`
                            : `${doc.wordCount} words`}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleStar(doc.id)}
                      aria-label={doc.starred ? 'Unstar document' : 'Star document'}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-900 shrink-0"
                    >
                      <Star
                        className={`w-4 h-4 ${
                          doc.starred ? 'fill-amber-400 text-amber-400' : 'text-slate-400'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="mt-3.5 pt-2.5 border-t border-slate-100 dark:border-slate-900 flex items-center justify-between">
                    <span className="text-xs text-slate-400 font-code tabular-nums">
                      {formatRelativeDate(doc.updatedAt)}
                    </span>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onExportDoc(doc)}
                        title="Export / Convert"
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 text-slate-600 dark:text-slate-300"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDuplicateDoc(doc)}
                        title="Duplicate"
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 text-slate-600 dark:text-slate-300"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteDoc(doc.id)}
                        title="Delete"
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenDoc(doc)}
                        className="ml-1 min-h-[38px] px-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 hover:bg-blue-600 hover:text-white text-xs font-semibold transition-colors"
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
