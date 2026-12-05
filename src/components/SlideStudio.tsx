import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  ChevronLeft,
  ChevronRight,
  Copy,
  Italic,
  Maximize2,
  Minimize2,
  Plus,
  Presentation,
  StickyNote,
  Trash2,
  Type,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { createDefaultSlide } from '../engines/pptxEngine';
import { countWordsFromText, DocumentRecord, SlideData, SlideElement } from '../types/document';
import { useGestures } from '../hooks/useGestures';

interface SlideStudioProps {
  doc: DocumentRecord;
  onUpdate: (patch: Partial<DocumentRecord>) => void;
  onSwipeDownTop?: () => void;
}

const SLIDE_THEMES = [
  { label: 'Pure White', bg: '#FFFFFF', text: '#0F172A' },
  { label: 'Cool Mist', bg: '#F1F5F9', text: '#0F172A' },
  { label: 'Midnight', bg: '#0F172A', text: '#FFFFFF' },
  { label: 'Cobalt Deep', bg: '#1E3A8A', text: '#FFFFFF' },
  { label: 'Emerald Dark', bg: '#064E3B', text: '#FFFFFF' },
  { label: 'Warm Paper', bg: '#F6F1E7', text: '#1F2421' },
];

export const SlideStudio: React.FC<SlideStudioProps> = ({ doc, onUpdate, onSwipeDownTop }) => {
  const slides = doc.slides && doc.slides.length ? doc.slides : [createDefaultSlide('title')];
  const [activeIdx, setActiveIdx] = useState(0);
  const [selectedElId, setSelectedElId] = useState<string | null>(null);
  const [showNotes, setShowNotes] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const [layoutMenuOpen, setLayoutMenuOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [stageWidth, setStageWidth] = useState(760);

  const stageWrapRef = useRef<HTMLDivElement>(null);
  const gpuSlideRef = useRef<HTMLDivElement>(null);
  const presentSlideRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = stageWrapRef.current;
    if (!el) return;
    const measure = () => {
      const avail = Math.max(280, el.clientWidth - (window.innerWidth < 640 ? 24 : 56));
      setStageWidth(Math.min(880, avail));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const safeIdx = Math.min(activeIdx, slides.length - 1);
  const currentSlide = slides[safeIdx];
  const selectedEl = currentSlide.elements.find((e) => e.id === selectedElId) || null;

  const commitSlides = (nextSlides: SlideData[]) => {
    const words = nextSlides.reduce(
      (acc, s) => acc + s.elements.reduce((a, e) => a + countWordsFromText(e.text), 0),
      0
    );
    onUpdate({
      slides: nextSlides,
      pageCount: nextSlides.length,
      wordCount: words,
      sizeBytes: JSON.stringify(nextSlides).length,
    });
  };

  const updateCurrentSlide = (patch: Partial<SlideData>) => {
    const next = slides.map((s, i) => (i === safeIdx ? { ...s, ...patch } : s));
    commitSlides(next);
  };

  const updateElement = (elId: string, patch: Partial<SlideElement>) => {
    updateCurrentSlide({
      elements: currentSlide.elements.map((e) => (e.id === elId ? { ...e, ...patch } : e)),
    });
  };

  const addSlide = (layout: SlideData['layout']) => {
    const created = createDefaultSlide(layout);
    const next = [...slides.slice(0, safeIdx + 1), created, ...slides.slice(safeIdx + 1)];
    commitSlides(next);
    setActiveIdx(safeIdx + 1);
    setSelectedElId(created.elements[0]?.id || null);
    setLayoutMenuOpen(false);
  };

  const duplicateSlide = () => {
    const copy: SlideData = {
      ...currentSlide,
      id: `slide_${Date.now().toString(36)}`,
      elements: currentSlide.elements.map((e) => ({
        ...e,
        id: `${e.id}_c_${Math.random().toString(36).slice(2, 5)}`,
      })),
    };
    const next = [...slides.slice(0, safeIdx + 1), copy, ...slides.slice(safeIdx + 1)];
    commitSlides(next);
    setActiveIdx(safeIdx + 1);
  };

  const deleteSlide = () => {
    if (slides.length <= 1) return;
    const next = slides.filter((_, i) => i !== safeIdx);
    commitSlides(next);
    setActiveIdx(Math.max(0, safeIdx - 1));
    setSelectedElId(null);
  };

  const addElement = (kind: 'title' | 'body' | 'metric') => {
    const id = `el_${Date.now().toString(36)}`;
    const newEl: SlideElement =
      kind === 'metric'
        ? {
            id,
            type: 'metric',
            text: '99.4%',
            x: 30,
            y: 35,
            w: 40,
            h: 28,
            fontSize: 40,
            color: currentSlide.accentColor,
            bgColor: currentSlide.background === '#FFFFFF' ? '#EFF6FF' : undefined,
            align: 'center',
            bold: true,
          }
        : {
            id,
            type: kind,
            text: kind === 'title' ? 'New Heading' : 'Tap to edit text block',
            x: 12,
            y: kind === 'title' ? 14 : 42,
            w: 76,
            h: kind === 'title' ? 16 : 30,
            fontSize: kind === 'title' ? 32 : 20,
            color: currentSlide.textColor,
            align: 'left',
            bold: kind === 'title',
          };
    updateCurrentSlide({ elements: [...currentSlide.elements, newEl] });
    setSelectedElId(id);
  };

  const deleteSelectedElement = () => {
    if (!selectedEl) return;
    updateCurrentSlide({
      elements: currentSlide.elements.filter((e) => e.id !== selectedEl.id),
    });
    setSelectedElId(null);
  };

  const presentGestures = useGestures({
    getCurrentScale: () => zoom,
    onPinchLive: (ratio) => {
      if (gpuSlideRef.current) gpuSlideRef.current.style.transform = `scale(${ratio})`;
      if (presentSlideRef.current) presentSlideRef.current.style.transform = `scale(${ratio})`;
    },
    onPinchEnd: (finalScale) => {
      if (gpuSlideRef.current) gpuSlideRef.current.style.transform = '';
      if (presentSlideRef.current) presentSlideRef.current.style.transform = '';
      setZoom(finalScale);
    },
    onSwipeLeft: () => setActiveIdx((i) => Math.min(slides.length - 1, i + 1)),
    onSwipeRight: () => setActiveIdx((i) => Math.max(0, i - 1)),
    onSwipeDownTop,
    minScale: 0.75,
    maxScale: 2,
  });

  // Explicit 16:9 proportional pixel box so zooming scales width & height together cleanly
  const slideW = Math.round(stageWidth * zoom);
  const slideH = Math.round((slideW * 9) / 16);
  const fontFactor = slideW / 960;

  if (presenting) {
    return (
      <div
        className="fixed inset-0 z-50 bg-black flex flex-col items-center justify-center select-none overflow-auto"
        {...presentGestures}
      >
        <div
          ref={presentSlideRef}
          className="w-full max-w-6xl aspect-video relative shadow-2xl overflow-hidden"
          style={{
            background: currentSlide.background,
            transformOrigin: 'center center',
            willChange: 'transform',
          }}
        >
          {currentSlide.elements.map((el) => (
            <div
              key={el.id}
              style={{
                position: 'absolute',
                left: `${el.x}%`,
                top: `${el.y}%`,
                width: `${el.w}%`,
                height: `${el.h}%`,
                color: el.color,
                backgroundColor: el.bgColor,
                fontSize: `clamp(11px, ${el.fontSize * 0.1}vw, ${el.fontSize}px)`,
                textAlign: el.align,
                fontWeight: el.bold ? 700 : 400,
                fontStyle: el.italic ? 'italic' : 'normal',
              }}
              className="p-3 rounded-lg whitespace-pre-wrap flex items-center overflow-hidden"
            >
              <div className="w-full">{el.text}</div>
            </div>
          ))}
        </div>

        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 flex items-center gap-3 bg-neutral-900/95 text-white px-4 py-2 rounded-xl border border-neutral-800">
          <button
            type="button"
            disabled={safeIdx === 0}
            onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center disabled:opacity-30"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <span className="text-xs font-code tabular-nums px-2">
            {safeIdx + 1} / {slides.length}
          </span>
          <button
            type="button"
            disabled={safeIdx >= slides.length - 1}
            onClick={() => setActiveIdx((i) => Math.min(slides.length - 1, i + 1))}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center disabled:opacity-30"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
          <span className="w-px h-5 bg-neutral-700" />
          <button
            type="button"
            onClick={() => setPresenting(false)}
            className="min-h-[40px] px-3 text-xs font-medium flex items-center gap-1.5 hover:text-blue-400"
          >
            <Minimize2 className="w-4 h-4" />
            Exit
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Studio Toolbar */}
      <div className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto max-w-full">
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setLayoutMenuOpen((v) => !v)}
              className="min-h-[40px] px-3 rounded-xl bg-blue-600 text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-blue-700 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              New Slide
            </button>
            {layoutMenuOpen && (
              <div className="absolute left-0 top-full mt-1 z-30 w-44 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-neutral-900 shadow-lg p-1.5">
                {(['title', 'content', 'split', 'metric', 'quote', 'blank'] as SlideData['layout'][]).map(
                  (layout) => (
                    <button
                      key={layout}
                      type="button"
                      onClick={() => addSlide(layout)}
                      className="w-full text-left px-3 py-2 text-xs font-medium rounded-lg hover:bg-slate-100 dark:hover:bg-neutral-800 capitalize"
                    >
                      {layout} Layout
                    </button>
                  )
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => addElement('body')}
            className="min-h-[40px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-neutral-900 whitespace-nowrap shrink-0"
          >
            <Type className="w-3.5 h-3.5" />
            Add Text
          </button>

          <button
            type="button"
            onClick={() => addElement('metric')}
            className="min-h-[40px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-neutral-900 whitespace-nowrap shrink-0"
          >
            + Metric
          </button>

          <button
            type="button"
            onClick={duplicateSlide}
            title="Duplicate Slide"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
          >
            <Copy className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={deleteSlide}
            disabled={slides.length <= 1}
            title="Delete Slide"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 disabled:opacity-30 shrink-0"
          >
            <Trash2 className="w-4 h-4" />
          </button>

          <span className="w-px h-5 bg-slate-200 dark:bg-slate-800 mx-1 shrink-0" />

          <div className="flex items-center gap-1 shrink-0" title="Slide Background">
            {SLIDE_THEMES.map((st) => (
              <button
                key={st.bg}
                type="button"
                aria-label={st.label}
                onClick={() => {
                  updateCurrentSlide({
                    background: st.bg,
                    textColor: st.text,
                    elements: currentSlide.elements.map((el) =>
                      el.type !== 'metric' ? { ...el, color: st.text } : el
                    ),
                  });
                }}
                style={{ backgroundColor: st.bg }}
                className={`w-6 h-6 rounded-md border ${
                  currentSlide.background.toUpperCase() === st.bg
                    ? 'ring-2 ring-blue-600 border-white'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="hidden sm:flex items-center gap-0.5 bg-slate-100 dark:bg-neutral-900 px-1 py-0.5 rounded-xl">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.75, Math.round((z - 0.1) * 20) / 20))}
              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="text-xs font-code tabular-nums w-11 text-center"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2, Math.round((z + 0.1) * 20) / 20))}
              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowNotes((v) => !v)}
            className={`min-h-[40px] px-2.5 rounded-xl text-xs font-medium flex items-center gap-1.5 ${
              showNotes
                ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                : 'hover:bg-slate-100 dark:hover:bg-neutral-800'
            }`}
          >
            <StickyNote className="w-4 h-4" />
            <span className="hidden sm:inline">Notes</span>
          </button>
          <button
            type="button"
            onClick={() => setPresenting(true)}
            className="min-h-[40px] px-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Presentation className="w-4 h-4" />
            Present
          </button>
        </div>
      </div>

      {/* Selected Element Quick Inspector */}
      {selectedEl && (
        <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-neutral-950 px-3 py-1.5 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-medium text-slate-500">Block:</span>
          <button
            type="button"
            onClick={() => updateElement(selectedEl.id, { bold: !selectedEl.bold })}
            className={`min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg ${
              selectedEl.bold
                ? 'bg-blue-600 text-white'
                : 'bg-white dark:bg-neutral-900 border border-slate-200 dark:border-slate-700'
            }`}
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => updateElement(selectedEl.id, { italic: !selectedEl.italic })}
            className={`min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg ${
              selectedEl.italic
                ? 'bg-blue-600 text-white'
                : 'bg-white dark:bg-neutral-900 border border-slate-200 dark:border-slate-700'
            }`}
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => updateElement(selectedEl.id, { align: 'left' })}
            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-white dark:bg-neutral-900 border border-slate-200 dark:border-slate-700"
          >
            <AlignLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => updateElement(selectedEl.id, { align: 'center' })}
            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-white dark:bg-neutral-900 border border-slate-200 dark:border-slate-700"
          >
            <AlignCenter className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => updateElement(selectedEl.id, { align: 'right' })}
            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-white dark:bg-neutral-900 border border-slate-200 dark:border-slate-700"
          >
            <AlignRight className="w-3.5 h-3.5" />
          </button>
          <label className="flex items-center gap-1 ml-1">
            <span className="text-slate-500">Size</span>
            <input
              type="number"
              min={12}
              max={64}
              value={selectedEl.fontSize}
              onChange={(e) =>
                updateElement(selectedEl.id, {
                  fontSize: Math.max(12, Math.min(64, Number(e.target.value) || 20)),
                })
              }
              className="w-14 h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-neutral-900 font-code tabular-nums"
            />
          </label>
          <label className="flex items-center gap-1">
            <span className="text-slate-500">Color</span>
            <input
              type="color"
              value={selectedEl.color}
              onChange={(e) => updateElement(selectedEl.id, { color: e.target.value })}
              className="w-7 h-7 rounded cursor-pointer border-0"
            />
          </label>
          <button
            type="button"
            onClick={() =>
              updateElement(selectedEl.id, {
                bgColor: selectedEl.bgColor ? undefined : 'rgba(37, 99, 235, 0.12)',
              })
            }
            className={`h-8 px-2.5 rounded-lg border ${
              selectedEl.bgColor
                ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-neutral-900'
            }`}
          >
            Card Tint
          </button>
          <button
            type="button"
            onClick={deleteSelectedElement}
            className="ml-auto h-8 px-2.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-1"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Remove
          </button>
        </div>
      )}

      {/* Main Split: Filmstrip + Proportional 16:9 Stage */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        <aside className="order-2 lg:order-1 lg:w-56 border-t lg:border-t-0 lg:border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-neutral-950 p-2.5 flex lg:flex-col gap-2 overflow-x-auto lg:overflow-y-auto shrink-0">
          {slides.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setActiveIdx(idx);
                setSelectedElId(null);
              }}
              className={`w-36 lg:w-full shrink-0 text-left rounded-xl p-1.5 border transition-colors ${
                idx === safeIdx
                  ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-900 hover:border-slate-300'
              }`}
            >
              <div
                className="aspect-video w-full rounded-lg border border-slate-200/60 dark:border-slate-700/60 p-2 overflow-hidden flex flex-col justify-center"
                style={{ backgroundColor: s.background, color: s.textColor }}
              >
                <div className="text-[10px] font-semibold truncate">
                  {s.elements[0]?.text || `Slide ${idx + 1}`}
                </div>
                <div className="text-[8px] opacity-70 truncate mt-0.5">
                  {s.elements[1]?.text || ''}
                </div>
              </div>
              <div className="mt-1 px-1 flex items-center justify-between text-[11px] text-slate-500 font-code tabular-nums">
                <span>Slide {idx + 1}</span>
                <span className="capitalize">{s.layout}</span>
              </div>
            </button>
          ))}
        </aside>

        <div
          ref={stageWrapRef}
          className="order-1 lg:order-2 flex-1 overflow-auto p-3 sm:p-7 flex flex-col bg-slate-200/60 dark:bg-black"
          {...presentGestures}
        >
          <div
            ref={gpuSlideRef}
            style={{
              width: `${slideW}px`,
              height: `${slideH}px`,
              backgroundColor: currentSlide.background,
              transformOrigin: 'center center',
              willChange: 'transform',
            }}
            className="shrink-0 mx-auto my-auto rounded-2xl border border-slate-300/70 dark:border-slate-800 relative overflow-hidden shadow-md"
            onClick={() => setSelectedElId(null)}
          >
            {currentSlide.elements.map((el) => {
              const isSelected = el.id === selectedElId;
              return (
                <div
                  key={el.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedElId(el.id);
                  }}
                  style={{
                    position: 'absolute',
                    left: `${el.x}%`,
                    top: `${el.y}%`,
                    width: `${el.w}%`,
                    height: `${el.h}%`,
                    backgroundColor: el.bgColor,
                  }}
                  className={`rounded-lg p-2 ${
                    isSelected ? 'ring-2 ring-blue-500 ring-offset-1' : 'hover:ring-1 hover:ring-blue-400/50'
                  }`}
                >
                  <textarea
                    value={el.text}
                    onChange={(e) => updateElement(el.id, { text: e.target.value })}
                    onFocus={() => setSelectedElId(el.id)}
                    style={{
                      color: el.color,
                      fontSize: `${Math.max(10, Math.round(el.fontSize * fontFactor))}px`,
                      textAlign: el.align,
                      fontWeight: el.bold ? 700 : 400,
                      fontStyle: el.italic ? 'italic' : 'normal',
                    }}
                    className="w-full h-full bg-transparent resize-none outline-none leading-snug"
                  />
                </div>
              );
            })}
          </div>

          <div className="mt-4 mx-auto flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400 shrink-0">
            <button
              type="button"
              onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
              disabled={safeIdx === 0}
              className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-900 disabled:opacity-40"
            >
              Previous
            </button>
            <span className="font-code tabular-nums">
              Slide {safeIdx + 1} of {slides.length}
            </span>
            <button
              type="button"
              onClick={() => setActiveIdx((i) => Math.min(slides.length - 1, i + 1))}
              disabled={safeIdx >= slides.length - 1}
              className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-900 disabled:opacity-40"
            >
              Next
            </button>
            <button
              type="button"
              onClick={() => setPresenting(true)}
              className="hidden sm:flex min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-900 items-center gap-1"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              Fullscreen
            </button>
          </div>
        </div>
      </div>

      {showNotes && (
        <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950 p-3">
          <label className="block text-xs font-medium text-slate-500 mb-1">
            Speaker Notes — Slide {safeIdx + 1}
          </label>
          <textarea
            value={currentSlide.notes}
            onChange={(e) => updateCurrentSlide({ notes: e.target.value })}
            rows={2}
            placeholder="Add presenter talking points..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-neutral-900 px-3 py-2 text-sm outline-none resize-none"
          />
        </div>
      )}
    </div>
  );
};
