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
    <div className="w-full max-w-7xl mx-auto min-w-0 px-3.5 sm:px-6 lg:px-8 py-4 sm:py-8 pb-24 md:pb-12 space-y-6">
      {/* Vibrant Sapphire Hero + Responsive Device Opener */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch min-w-0 w-full">
        <div className="lg:col-span-8 min-w-0 w-full rounded-2xl sm:rounded-3xl bg-gradient-to-br from-[#0A1E5E] via-[#16389B] to-[#2563EB] text-white p-4 sm:p-7 flex flex-col justify-between shadow-sm">
          <div className="flex items-start justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-white leading-snug">
                Your pocket studio for every format
              </h1>
              <p className="mt-1.5 text-xs sm:text-sm text-blue-100/90 max-w-xl leading-relaxed">
                Word, Excel formulas, PowerPoint slides, and annotated PDFs offline with zero-lag pinch zoom.
              </p>
            </div>
            <img
              src="/icon.svg"
              alt="FolioPro emblem"
              className="hidden sm:block w-14 h-14 rounded-2xl shadow-md shrink-0"
            />
          </div>

          <div className="mt-4 sm:mt-6 grid grid-cols-2 sm:grid-cols-5 gap-2 sm:gap-2.5">
            {(
              [
                { label: 'Word Doc', ext: '.docx', format: 'docx', color: '#2563EB' },
                { label: 'Excel Sheet', ext: '.xlsx', format: 'xlsx', color: '#059669' },
                { label: 'Slide Deck', ext: '.pptx', format: 'pptx', color: '#D97706' },
                { label: 'New PDF', ext: '.pdf', format: 'pdf', color: '#E11D48' },
                { label: 'Markdown', ext: '.md', format: 'md', color: '#0284C7' },
              ] as const
            ).map((tpl, idx) => {
              const Icon = getFormatIcon(tpl.format);
              return (
                <button
                  key={tpl.format}
                  type="button"
                  onClick={() => onQuickCreate(tpl.format)}
                  className={`min-h-[58px] sm:min-h-[68px] rounded-xl sm:rounded-2xl bg-white hover:bg-blue-50/40 text-slate-900 p-3 text-left transition-transform active:scale-[0.98] flex sm:flex-col items-center sm:items-start justify-between gap-2 shadow-xs min-w-0 ${
                    idx === 4 ? 'col-span-2 sm:col-span-1' : ''
                  }`}
                >
                  <div className="flex items-center sm:justify-between gap-2 sm:w-full min-w-0">
                    <Icon className="w-4 h-4 shrink-0" style={{ color: tpl.color }} />
                    <span className="text-[11px] font-code font-medium text-slate-400 hidden sm:inline">
                      {tpl.ext}
                    </span>
                  </div>
                  <div className="flex items-center justify-between w-full sm:block min-w-0">
                    <span className="text-xs font-bold text-slate-900 truncate block">
                      {tpl.label}
                    </span>
                    <span className="text-[11px] font-code font-medium text-slate-400 sm:hidden">
                      {tpl.ext}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sleek Compact Device File Opener (No Awkward Empty Box on Mobile) */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`lg:col-span-4 min-w-0 w-full rounded-2xl sm:rounded-3xl border p-4 sm:p-6 flex flex-col justify-center gap-3.5 transition-colors shadow-xs ${
            isDragging
              ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950'
          }`}
        >
          <div className="flex lg:flex-col items-center lg:text-center gap-3.5 min-w-0">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Upload className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1 lg:flex-none">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                Open from device
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-snug">
                PDF, DOCX, XLSX, PPTX, ODS, TXT, MD, HTML, RTF, CSV, ODT, EPUB
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:flex lg:items-center lg:justify-center gap-2 w-full">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <FolderOpen className="w-4 h-4 shrink-0" />
              Browse Files
            </button>
            <button
              type="button"
              onClick={onOpenCreateModal}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-neutral-900 flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              All Formats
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

      {/* Ready-to-Use Pro Templates Carousel (Strictly Bounded Width) */}
      <section className="space-y-3 min-w-0 w-full">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-blue-600 shrink-0" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight truncate">
              Ready-to-Use Pro Templates
            </h2>
          </div>
          <span className="text-xs text-slate-500 font-code shrink-0">1-tap start</span>
        </div>

        <div className="w-full min-w-0 overflow-x-auto no-scrollbar pb-1 snap-x snap-mandatory">
          <div className="flex items-stretch gap-2.5 w-max">
            {PRO_TEMPLATES.map((tpl) => {
              const Icon = getFormatIcon(tpl.format);
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onCreateFromTemplate(tpl)}
                  className="w-52 sm:w-60 shrink-0 snap-start rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950 p-3.5 text-left hover:border-blue-500/70 transition-transform active:scale-[0.98] flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Icon className="w-4 h-4 shrink-0" style={{ color: tpl.badgeColor }} />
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
        </div>
      </section>

      {/* Filter, Search & Vault Summary */}
      <section className="space-y-4 min-w-0 w-full">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 min-w-0 w-full">
          <div className="w-full lg:w-auto min-w-0 overflow-x-auto no-scrollbar">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-neutral-900 min-w-full sm:min-w-0">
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
                  className={`flex-1 sm:flex-none min-h-[36px] px-3 sm:px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    activeFilter === tab.id
                      ? 'bg-white dark:bg-neutral-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-1 lg:justify-end min-w-0">
            <div className="relative flex-1 min-w-[160px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search files..."
                className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950 text-sm outline-none focus:border-blue-600"
              />
            </div>

            <button
              type="button"
              onClick={() => setStarredOnly((v) => !v)}
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors shrink-0 ${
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
              className="h-10 px-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950 text-xs font-medium text-slate-700 dark:text-slate-300 shrink-0"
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

        {/* Document Cards */}
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950 py-12 px-5 text-center">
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
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 min-w-0 w-full">
            {filtered.map((doc) => {
              const meta = FORMAT_META[doc.format];
              const Icon = getFormatIcon(doc.format);
              const excerpt = getExcerpt(doc);
              return (
                <article
                  key={doc.id}
                  className="group min-w-0 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950 p-4 hover:border-blue-500/70 transition-colors flex flex-col justify-between"
                >
                  <div className="flex items-start gap-3 min-w-0">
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
                        className="text-left w-full font-semibold text-sm text-slate-900 dark:text-white truncate hover:text-blue-600 dark:hover:text-blue-400 block"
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
                        <span className="truncate">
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

                  <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-900 flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-400 font-code tabular-nums truncate">
                      {formatRelativeDate(doc.updatedAt)}
                    </span>

                    <div className="flex items-center gap-1 shrink-0">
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
