import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  BookOpen,
  Code,
  Edit3,
  FileText,
  Highlighter,
  Image as ImageIcon,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Replace,
  Search,
  SeparatorHorizontal,
  Strikethrough,
  Subscript,
  Superscript,
  Table as TableIcon,
  Underline,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { countWordsFromHtml, countWordsFromText, DocumentRecord, ThemeMode } from '../types/document';
import { htmlToMarkdown, markdownToHtml, plainTextToHtml } from '../engines/textFormats';
import { useGestures } from '../hooks/useGestures';

interface RichDocEditorProps {
  doc: DocumentRecord;
  theme: ThemeMode;
  baseFontSize: number;
  readerSerif: boolean;
  onUpdate: (patch: Partial<DocumentRecord>) => void;
  onSwipeDownTop?: () => void;
}

interface HeadingItem {
  id: string;
  level: number;
  text: string;
}

export const RichDocEditor: React.FC<RichDocEditorProps> = ({
  doc,
  theme,
  baseFontSize,
  readerSerif,
  onUpdate,
  onSwipeDownTop,
}) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<'edit' | 'read' | 'source'>('edit');
  const [zoom, setZoom] = useState(1);
  const [lineSpacing, setLineSpacing] = useState<'1.45' | '1.7' | '2.0'>('1.7');
  const [showFind, setShowFind] = useState(false);
  const [showOutline, setShowOutline] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [findStatus, setFindStatus] = useState('');
  const [fontChoice, setFontChoice] = useState<'sans' | 'serif' | 'mono'>(
    readerSerif ? 'serif' : doc.format === 'txt' ? 'mono' : 'sans'
  );
  const [textColor, setTextColor] = useState('#0F172A');
  const [highlightColor, setHighlightColor] = useState('#FEF08A');

  const isMarkdown = doc.format === 'md';
  const [mdText, setMdText] = useState(() => doc.plainContent || '');

  useEffect(() => {
    if (doc.format === 'md') {
      setMdText(doc.plainContent || '');
    }
    if (editorRef.current && mode !== 'source') {
      const initial =
        doc.htmlContent ||
        (doc.format === 'md'
          ? markdownToHtml(doc.plainContent || '')
          : plainTextToHtml(doc.plainContent || ''));
      if (editorRef.current.innerHTML !== initial) {
        editorRef.current.innerHTML = initial;
      }
    }
  }, [doc.id, mode]);

  const headings: HeadingItem[] = useMemo(() => {
    const html = doc.htmlContent || (isMarkdown ? markdownToHtml(mdText) : '');
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    return Array.from(parsed.querySelectorAll('h1, h2, h3')).map((el, idx) => ({
      id: `h_${idx}`,
      level: parseInt(el.tagName[1], 10),
      text: (el.textContent || '').trim() || `Section ${idx + 1}`,
    }));
  }, [doc.htmlContent, isMarkdown, mdText]);

  const syncFromEditor = () => {
    if (!editorRef.current) return;
    const html = editorRef.current.innerHTML;
    const words = countWordsFromHtml(html);
    if (isMarkdown) {
      const md = htmlToMarkdown(html);
      setMdText(md);
      onUpdate({
        htmlContent: html,
        plainContent: md,
        wordCount: words,
        pageCount: Math.max(1, Math.ceil(words / 300)),
        sizeBytes: new Blob([md]).size,
      });
    } else {
      onUpdate({
        htmlContent: html,
        wordCount: words,
        pageCount: Math.max(1, Math.ceil(words / 300)),
        sizeBytes: new Blob([html]).size,
      });
    }
  };

  const handleMdChange = (val: string) => {
    setMdText(val);
    const html = markdownToHtml(val);
    const words = countWordsFromText(val);
    onUpdate({
      plainContent: val,
      htmlContent: html,
      wordCount: words,
      pageCount: Math.max(1, Math.ceil(words / 300)),
      sizeBytes: new Blob([val]).size,
    });
  };

  const exec = (command: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    syncFromEditor();
  };

  const insertLink = () => {
    const url = window.prompt('Enter URL (https://...):');
    if (url && /^https?:\/\//i.test(url.trim())) {
      exec('createLink', url.trim());
    }
  };

  const insertTable = () => {
    const html = `<table><thead><tr><th>Column 1</th><th>Column 2</th><th>Column 3</th></tr></thead><tbody><tr><td>Item A</td><td>Value</td><td>Notes</td></tr><tr><td>Item B</td><td>Value</td><td>Notes</td></tr></tbody></table><p></p>`;
    exec('insertHTML', html);
  };

  const insertPageBreak = () => {
    exec('insertHTML', `<div class="doc-page-break" contenteditable="false">— Page Break —</div><p></p>`);
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        exec('insertHTML', `<img src="${reader.result}" alt="${file.name}" /><p></p>`);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleFindNext = () => {
    if (!findQuery) return;
    const found = (window as unknown as { find?: (s: string) => boolean }).find?.(findQuery);
    setFindStatus(found ? 'Match highlighted' : 'No more matches');
  };

  const handleReplaceAll = () => {
    if (!findQuery || !editorRef.current) return;
    const escaped = findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'g');
    const walker = document.createTreeWalker(editorRef.current, NodeFilter.SHOW_TEXT);
    let replacements = 0;
    let node: Node | null;
    while ((node = walker.nextNode())) {
      if (node.textContent && regex.test(node.textContent)) {
        const matches = node.textContent.match(regex);
        replacements += matches ? matches.length : 0;
        node.textContent = node.textContent.replace(regex, replaceQuery);
      }
    }
    syncFromEditor();
    setFindStatus(`Replaced ${replacements} occurrence${replacements === 1 ? '' : 's'}`);
  };

  const scrollToHeading = (index: number) => {
    if (!editorRef.current) return;
    const els = editorRef.current.querySelectorAll('h1, h2, h3');
    els[index]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setShowOutline(false);
  };

  // 2-Phase GPU pinch zoom: fluid 60fps CSS scale on fingers, crisp typographic reflow on lift
  const gestureHandlers = useGestures({
    getCurrentScale: () => zoom,
    onPinchLive: (ratio) => {
      if (sheetRef.current) {
        sheetRef.current.style.transform = `scale(${ratio})`;
      }
    },
    onPinchEnd: (finalScale) => {
      if (sheetRef.current) {
        sheetRef.current.style.transform = '';
      }
      setZoom(finalScale);
    },
    onSwipeDownTop,
    onDoubleTap: () => {
      if (mode === 'read') setZoom((z) => (z > 1.1 ? 1 : 1.35));
    },
    minScale: 0.75,
    maxScale: 2,
  });

  const fontClass =
    fontChoice === 'serif'
      ? 'font-editorial'
      : fontChoice === 'mono'
      ? 'font-code'
      : 'font-sans';

  const surfaceBg =
    theme === 'oled'
      ? 'bg-neutral-950 text-slate-100 border-slate-800'
      : theme === 'paper'
      ? 'paper-surface'
      : 'bg-white text-slate-900 border-slate-200';

  const effectiveFontSize = Math.round(baseFontSize * zoom);
  const sheetMaxWidth = Math.round(780 * Math.max(1, Math.min(1.35, zoom)));

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Pro Word Processor Toolbar */}
      <div className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 overflow-x-auto max-w-full pb-1 sm:pb-0">
          <div className="flex items-center bg-slate-100 dark:bg-neutral-900 p-0.5 rounded-xl mr-2 shrink-0">
            <button
              type="button"
              onClick={() => setMode('edit')}
              className={`min-h-[36px] px-3 py-1 text-xs font-semibold rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                mode === 'edit'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              Edit
            </button>
            <button
              type="button"
              onClick={() => setMode('read')}
              className={`min-h-[36px] px-3 py-1 text-xs font-semibold rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                mode === 'read'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Reader
            </button>
            {isMarkdown && (
              <button
                type="button"
                onClick={() => setMode('source')}
                className={`min-h-[36px] px-3 py-1 text-xs font-semibold rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  mode === 'source'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Code className="w-3.5 h-3.5" />
                Split MD
              </button>
            )}
          </div>

          {mode === 'edit' && (
            <>
              <button
                type="button"
                onClick={() => exec('undo')}
                title="Undo"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => exec('redo')}
                title="Redo"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
              >
                <Redo2 className="w-4 h-4" />
              </button>

              <span className="w-px h-5 bg-slate-200 dark:bg-slate-800 mx-1 shrink-0" />

              <select
                aria-label="Block format"
                onChange={(e) => {
                  if (e.target.value) exec('formatBlock', e.target.value);
                  e.target.value = '';
                }}
                defaultValue=""
                className="h-9 px-2.5 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent shrink-0"
              >
                <option value="" disabled>
                  Style
                </option>
                <option value="P">Body Text</option>
                <option value="H1">Heading 1</option>
                <option value="H2">Heading 2</option>
                <option value="H3">Heading 3</option>
                <option value="BLOCKQUOTE">Quote</option>
                <option value="PRE">Code Block</option>
              </select>

              <button
                type="button"
                onClick={() => exec('bold')}
                title="Bold"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
              >
                <Bold className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => exec('italic')}
                title="Italic"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
              >
                <Italic className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => exec('underline')}
                title="Underline"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
              >
                <Underline className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => exec('strikeThrough')}
                title="Strikethrough"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
              >
                <Strikethrough className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => exec('subscript')}
                title="Subscript"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
              >
                <Subscript className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => exec('superscript')}
                title="Superscript"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
              >
                <Superscript className="w-4 h-4" />
              </button>

              <label
                title="Text Color"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 cursor-pointer shrink-0"
              >
                <span className="text-xs font-bold border-b-2 px-1" style={{ borderColor: textColor }}>
                  A
                </span>
                <input
                  type="color"
                  value={textColor}
                  onChange={(e) => {
                    setTextColor(e.target.value);
                    exec('foreColor', e.target.value);
                  }}
                  className="sr-only"
                />
              </label>

              <label
                title="Highlight"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 cursor-pointer shrink-0"
              >
                <Highlighter
                  className="w-4 h-4"
                  style={{ color: highlightColor === '#FEF08A' ? '#CA8A04' : highlightColor }}
                />
                <input
                  type="color"
                  value={highlightColor}
                  onChange={(e) => {
                    setHighlightColor(e.target.value);
                    exec('hiliteColor', e.target.value);
                  }}
                  className="sr-only"
                />
              </label>

              <span className="w-px h-5 bg-slate-200 dark:bg-slate-800 mx-1 shrink-0" />

              <button
                type="button"
                onClick={() => exec('justifyLeft')}
                title="Align Left"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
              >
                <AlignLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => exec('justifyCenter')}
                title="Align Center"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
              >
                <AlignCenter className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => exec('justifyRight')}
                title="Align Right"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
              >
                <AlignRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => exec('justifyFull')}
                title="Justify"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
              >
                <AlignJustify className="w-4 h-4" />
              </button>

              <span className="w-px h-5 bg-slate-200 dark:bg-slate-800 mx-1 shrink-0" />

              <button
                type="button"
                onClick={() => exec('insertUnorderedList')}
                title="Bullet List"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
              >
                <List className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => exec('insertOrderedList')}
                title="Numbered List"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
              >
                <ListOrdered className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => exec('indent')}
                title="Increase Indent"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
              >
                <IndentIncrease className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => exec('outdent')}
                title="Decrease Indent"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
              >
                <IndentDecrease className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => exec('formatBlock', 'BLOCKQUOTE')}
                title="Quote"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
              >
                <Quote className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={insertTable}
                title="Insert Table"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
              >
                <TableIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={insertLink}
                title="Insert Link"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
              >
                <Link2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                title="Insert Image"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
              >
                <ImageIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => exec('insertHorizontalRule')}
                title="Divider"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
              >
                <Minus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={insertPageBreak}
                title="Page Break"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
              >
                <SeparatorHorizontal className="w-4 h-4" />
              </button>
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleImagePick}
              />
            </>
          )}
        </div>

        {/* Right Utility Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <select
            aria-label="Typography"
            value={fontChoice}
            onChange={(e) => setFontChoice(e.target.value as 'sans' | 'serif' | 'mono')}
            className="h-9 px-2.5 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent"
          >
            <option value="sans">Sans</option>
            <option value="serif">Serif</option>
            <option value="mono">Mono</option>
          </select>

          <select
            aria-label="Line Spacing"
            value={lineSpacing}
            onChange={(e) => setLineSpacing(e.target.value as '1.45' | '1.7' | '2.0')}
            className="h-9 px-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent hidden sm:block"
          >
            <option value="1.45">Compact</option>
            <option value="1.7">1.7x</option>
            <option value="2.0">Double</option>
          </select>

          <button
            type="button"
            onClick={() => setShowOutline((v) => !v)}
            title="Document Outline"
            className={`min-h-[40px] px-2.5 flex items-center gap-1.5 rounded-xl text-xs font-medium ${
              showOutline
                ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                : 'hover:bg-slate-100 dark:hover:bg-neutral-800'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span className="hidden md:inline">Outline</span>
          </button>

          <button
            type="button"
            onClick={() => setShowFind((v) => !v)}
            title="Find & Replace"
            className={`min-h-[40px] px-2.5 flex items-center gap-1.5 rounded-xl text-xs font-medium ${
              showFind
                ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                : 'hover:bg-slate-100 dark:hover:bg-neutral-800'
            }`}
          >
            <Search className="w-4 h-4" />
            <span className="hidden md:inline">Find</span>
          </button>

          <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-neutral-900 px-1 py-0.5 rounded-xl">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.75, Math.round((z - 0.1) * 20) / 20))}
              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg hover:bg-white dark:hover:bg-neutral-800"
              title="Zoom Out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="text-xs font-code tabular-nums w-11 text-center font-medium"
              title="Reset Zoom"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2, Math.round((z + 0.1) * 20) / 20))}
              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg hover:bg-white dark:hover:bg-neutral-800"
              title="Zoom In"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {showFind && (
        <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-neutral-950 px-4 py-2.5 flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={findQuery}
            onChange={(e) => setFindQuery(e.target.value)}
            placeholder="Find text..."
            className="h-9 px-3 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-neutral-900 min-w-[160px]"
          />
          <input
            type="text"
            value={replaceQuery}
            onChange={(e) => setReplaceQuery(e.target.value)}
            placeholder="Replace with..."
            className="h-9 px-3 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-neutral-900 min-w-[160px]"
          />
          <button
            type="button"
            onClick={handleFindNext}
            className="h-9 px-3 text-xs font-medium rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900"
          >
            Find Next
          </button>
          {mode === 'edit' && (
            <button
              type="button"
              onClick={handleReplaceAll}
              className="h-9 px-3 text-xs font-medium rounded-xl border border-slate-300 dark:border-slate-700 flex items-center gap-1"
            >
              <Replace className="w-3.5 h-3.5" />
              Replace All
            </button>
          )}
          {findStatus && <span className="text-xs text-slate-500">{findStatus}</span>}
          <button
            type="button"
            onClick={() => setShowFind(false)}
            className="ml-auto min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl hover:bg-slate-200 dark:hover:bg-neutral-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        {showOutline && (
          <aside className="w-64 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950 p-4 overflow-y-auto shrink-0">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-slate-500">Document Outline</h3>
              <button
                type="button"
                onClick={() => setShowOutline(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {headings.length === 0 ? (
              <p className="text-xs text-slate-500">
                Add headings (H1–H3) to generate an interactive outline.
              </p>
            ) : (
              <ul className="space-y-1">
                {headings.map((h, idx) => (
                  <li key={h.id}>
                    <button
                      type="button"
                      onClick={() => scrollToHeading(idx)}
                      style={{ paddingLeft: `${(h.level - 1) * 12 + 8}px` }}
                      className="w-full text-left py-2 pr-2 rounded-lg text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-neutral-800 truncate"
                    >
                      {h.text}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        )}

        {mode === 'source' && isMarkdown ? (
          <div className="flex-1 grid grid-cols-1 md:grid-cols-2 min-h-0 overflow-hidden">
            <textarea
              value={mdText}
              onChange={(e) => handleMdChange(e.target.value)}
              spellCheck={false}
              className="w-full h-full p-5 sm:p-8 font-code text-sm bg-slate-50 dark:bg-black text-slate-900 dark:text-slate-100 border-r border-slate-200 dark:border-slate-800 resize-none outline-none leading-relaxed"
              placeholder="Write Markdown here..."
            />
            <div className={`h-full overflow-y-auto p-6 sm:p-10 ${surfaceBg}`}>
              <div
                className={`doc-prose max-w-2xl mx-auto ${fontClass}`}
                style={{ fontSize: `${effectiveFontSize}px`, lineHeight: lineSpacing }}
                dangerouslySetInnerHTML={{ __html: markdownToHtml(mdText) }}
              />
            </div>
          </div>
        ) : (
          <div
            className="flex-1 overflow-y-auto bg-slate-200/60 dark:bg-black p-3 sm:p-6 md:p-10"
            {...gestureHandlers}
          >
            <div
              ref={sheetRef}
              style={{
                maxWidth: `${sheetMaxWidth}px`,
                transformOrigin: 'center top',
                willChange: 'transform',
              }}
              className={`w-full mx-auto min-h-[78vh] rounded-2xl border p-5 sm:p-10 md:p-14 shadow-sm ${surfaceBg}`}
            >
              <div
                ref={editorRef}
                contentEditable={mode === 'edit'}
                suppressContentEditableWarning
                onInput={syncFromEditor}
                className={`doc-prose ${fontClass}`}
                style={{ fontSize: `${effectiveFontSize}px`, lineHeight: lineSpacing }}
              />
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950 px-4 py-1.5 flex items-center justify-between text-xs text-slate-500">
        <div className="flex items-center gap-2 font-code tabular-nums">
          <span>{doc.wordCount} words</span>
          <span aria-hidden="true">·</span>
          <span>{Math.max(1, Math.ceil(doc.wordCount / 220))} min read</span>
          <span aria-hidden="true">·</span>
          <span>~{doc.pageCount} {doc.pageCount === 1 ? 'page' : 'pages'}</span>
        </div>
        <span className="hidden sm:inline text-slate-400">
          {mode === 'read' ? '60fps pinch zoom · Swipe down from top for bars' : 'Offline autosave active'}
        </span>
      </div>
    </div>
  );
};
