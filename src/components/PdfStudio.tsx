import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FilePlus2,
  FileText,
  Hand,
  Highlighter,
  Layers,
  PenTool,
  RotateCw,
  Square,
  Stamp,
  StickyNote,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  extractPdfAllText,
  mergePdfBuffers,
  pdfjsLib,
  saveAnnotatedPdfBytes,
} from '../engines/pdfEngine';
import { plainTextToHtml } from '../engines/textFormats';
import { DocumentRecord, PdfAnnotation, PowerProfile } from '../types/document';
import { useGestures } from '../hooks/useGestures';

interface PdfStudioProps {
  doc: DocumentRecord;
  powerProfile: PowerProfile;
  onUpdate: (patch: Partial<DocumentRecord>) => void;
  onCreateExtractedDoc: (title: string, html: string) => void;
  onSwipeDownTop?: () => void;
}

type ToolMode = 'pan' | 'ink' | 'highlight' | 'rect' | 'note' | 'stamp';

export const PdfStudio: React.FC<PdfStudioProps> = ({
  doc,
  powerProfile,
  onUpdate,
  onCreateExtractedDoc,
  onSwipeDownTop,
}) => {
  const [pdfProxy, setPdfProxy] = useState<PDFDocumentProxy | null>(null);
  const [totalPages, setTotalPages] = useState(doc.pageCount || 1);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [containerWidth, setContainerWidth] = useState(820);
  const [basePageDims, setBasePageDims] = useState<{ w: number; h: number }>({ w: 595, h: 842 });
  const [tool, setTool] = useState<ToolMode>('pan');
  const [inkColor, setInkColor] = useState('#2563EB');
  const [stampLabel, setStampLabel] = useState('APPROVED');
  const [showOrganizer, setShowOrganizer] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [loading, setLoading] = useState(true);

  const scrollWrapRef = useRef<HTMLDivElement>(null);
  const gpuBoxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<SVGSVGElement>(null);
  const mergeInputRef = useRef<HTMLInputElement>(null);
  const activeDraftRef = useRef<PdfAnnotation | null>(null);
  const [draftAnnot, setDraftAnnot] = useState<PdfAnnotation | null>(null);

  const annotations = doc.pdfAnnotations || [];
  const rotations = doc.pageRotations || {};
  const deletedPages = doc.deletedPages || [];

  const activePageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1).filter(
    (num) => !deletedPages.includes(num - 1)
  );
  const effectivePageNum = activePageNumbers.includes(currentPage)
    ? currentPage
    : activePageNumbers[0] || 1;
  const zeroIdx = effectivePageNum - 1;

  useEffect(() => {
    const el = scrollWrapRef.current;
    if (!el) return;
    const measure = () => {
      const avail = Math.max(280, el.clientWidth - (window.innerWidth < 640 ? 20 : 56));
      setContainerWidth(Math.min(920, avail));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [showOrganizer]);

  useEffect(() => {
    let cancelled = false;
    let loadedDoc: PDFDocumentProxy | null = null;

    async function openPdf() {
      if (!doc.pdfBytes) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const task = pdfjsLib.getDocument({ data: doc.pdfBytes.slice(0) });
        loadedDoc = await task.promise;
        if (cancelled) {
          await (loadedDoc as unknown as { destroy?: () => Promise<void> }).destroy?.();
          return;
        }
        setPdfProxy(loadedDoc);
        setTotalPages(loadedDoc.numPages);
        setCurrentPage(1);
      } catch (err) {
        setStatusMsg(err instanceof Error ? err.message : 'Unable to parse PDF');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    openPdf();
    return () => {
      cancelled = true;
      if (loadedDoc) {
        (loadedDoc as unknown as { destroy?: () => Promise<void> }).destroy?.().catch(() => {});
      }
      if (canvasRef.current) {
        canvasRef.current.width = 0;
        canvasRef.current.height = 0;
      }
    };
  }, [doc.id, doc.pdfBytes]);

  // Synchronous proportional display size so zoom commits never lag behind CSS dimensions
  const fitScale = containerWidth / Math.max(1, basePageDims.w);
  const cssScale = fitScale * zoom;
  const displaySize = {
    w: Math.round(basePageDims.w * cssScale),
    h: Math.round(basePageDims.h * cssScale),
  };

  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    async function renderActivePage() {
      if (!pdfProxy || !canvasRef.current) return;
      try {
        const page = await pdfProxy.getPage(effectivePageNum);
        if (cancelled) {
          page.cleanup();
          return;
        }
        const extraRotation = rotations[zeroIdx] || 0;
        const finalRotation = (page.rotate + extraRotation) % 360;
        const baseViewport = page.getViewport({ scale: 1, rotation: finalRotation });
        setBasePageDims((prev) =>
          Math.abs(prev.w - baseViewport.width) > 0.5 || Math.abs(prev.h - baseViewport.height) > 0.5
            ? { w: baseViewport.width, h: baseViewport.height }
            : prev
        );

        const localFitScale = containerWidth / baseViewport.width;
        const localCssScale = localFitScale * zoom;
        const dprCap = powerProfile === 'ultra_saver' ? 1 : Math.min(window.devicePixelRatio || 1, 2);

        const renderViewport = page.getViewport({
          scale: localCssScale * dprCap,
          rotation: finalRotation,
        });

        // Double-buffer offscreen render so visible canvas NEVER flashes white on zoom
        if (!offscreenCanvasRef.current) {
          offscreenCanvasRef.current = document.createElement('canvas');
        }
        const buffer = offscreenCanvasRef.current;
        const bufCtx = buffer.getContext('2d', { alpha: false });
        if (!bufCtx) {
          page.cleanup();
          return;
        }
        buffer.width = Math.max(1, Math.floor(renderViewport.width));
        buffer.height = Math.max(1, Math.floor(renderViewport.height));

        renderTask = page.render({ canvasContext: bufCtx, viewport: renderViewport, canvas: buffer });
        await renderTask.promise;

        if (!cancelled && canvasRef.current) {
          const visible = canvasRef.current;
          const vCtx = visible.getContext('2d', { alpha: false });
          if (vCtx) {
            visible.width = buffer.width;
            visible.height = buffer.height;
            vCtx.drawImage(buffer, 0, 0);
          }
        }
        page.cleanup();
      } catch {
        // ignore cancelled render
      }
    }

    renderActivePage();
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfProxy, effectivePageNum, zoom, rotations, zeroIdx, powerProfile, containerWidth]);

  const toNorm = (clientX: number, clientY: number) => {
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return { x: 0, y: 0 };
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (tool === 'pan') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toNorm(e.clientX, e.clientY);

    if (tool === 'note' || tool === 'stamp') {
      const label =
        tool === 'stamp'
          ? stampLabel
          : window.prompt('Enter sticky note text:') || '';
      if (!label.trim()) return;
      const item: PdfAnnotation = {
        id: `ann_${Date.now().toString(36)}`,
        pageIndex: zeroIdx,
        type: tool === 'stamp' ? 'note' : 'note',
        color: tool === 'stamp' ? '#E11D48' : '#D97706',
        x: pt.x,
        y: pt.y,
        text: label.trim(),
      };
      onUpdate({ pdfAnnotations: [...annotations, item] });
      return;
    }

    const base: PdfAnnotation = {
      id: `ann_${Date.now().toString(36)}`,
      pageIndex: zeroIdx,
      type: tool,
      color: tool === 'highlight' ? '#FACC15' : inkColor,
      strokeWidth: tool === 'ink' ? 3 : 2,
      points: tool === 'ink' ? [pt] : undefined,
      x: pt.x,
      y: pt.y,
      w: 0,
      h: 0,
    };
    activeDraftRef.current = base;
    setDraftAnnot(base);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const cur = activeDraftRef.current;
    if (!cur) return;
    const pt = toNorm(e.clientX, e.clientY);
    if (cur.type === 'ink' && cur.points) {
      const updated = { ...cur, points: [...cur.points, pt] };
      activeDraftRef.current = updated;
      setDraftAnnot(updated);
    } else if (cur.x !== undefined && cur.y !== undefined) {
      const updated = { ...cur, w: pt.x - cur.x, h: pt.y - cur.y };
      activeDraftRef.current = updated;
      setDraftAnnot(updated);
    }
  };

  const handlePointerUp = () => {
    const cur = activeDraftRef.current;
    if (!cur) return;
    activeDraftRef.current = null;
    setDraftAnnot(null);

    if (cur.type === 'ink' && (!cur.points || cur.points.length < 2)) return;
    if (cur.type !== 'ink') {
      const nx = Math.min(cur.x || 0, (cur.x || 0) + (cur.w || 0));
      const ny = Math.min(cur.y || 0, (cur.y || 0) + (cur.h || 0));
      const nw = Math.abs(cur.w || 0);
      const nh = Math.abs(cur.h || 0);
      if (nw < 0.01 && nh < 0.01) return;
      onUpdate({
        pdfAnnotations: [...annotations, { ...cur, x: nx, y: ny, w: nw, h: nh }],
      });
    } else {
      onUpdate({ pdfAnnotations: [...annotations, cur] });
    }
  };

  const undoAnnotation = () => {
    const idxFromEnd = [...annotations].reverse().findIndex((a) => a.pageIndex === zeroIdx);
    if (idxFromEnd < 0) return;
    const targetIdx = annotations.length - 1 - idxFromEnd;
    onUpdate({ pdfAnnotations: annotations.filter((_, i) => i !== targetIdx) });
  };

  const rotateCurrentPage = () => {
    const nextRot = ((rotations[zeroIdx] || 0) + 90) % 360;
    onUpdate({ pageRotations: { ...rotations, [zeroIdx]: nextRot } });
  };

  const deletePageAt = (pageZeroIdx: number) => {
    if (activePageNumbers.length <= 1) return;
    onUpdate({
      deletedPages: [...deletedPages, pageZeroIdx],
      pageCount: activePageNumbers.length - 1,
    });
  };

  const handleMergePdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !doc.pdfBytes) return;
    try {
      setStatusMsg('Merging PDF...');
      const flattened = await saveAnnotatedPdfBytes(doc.pdfBytes, annotations, rotations, deletedPages);
      const extra = await file.arrayBuffer();
      const merged = await mergePdfBuffers(flattened, extra);
      onUpdate({
        pdfBytes: merged,
        pdfAnnotations: [],
        pageRotations: {},
        deletedPages: [],
        sizeBytes: merged.byteLength,
      });
      setStatusMsg('Merged PDF successfully');
    } catch {
      setStatusMsg('Merge failed — ensure file is a valid PDF');
    } finally {
      e.target.value = '';
      setTimeout(() => setStatusMsg(''), 3000);
    }
  };

  const handleExtractToDocx = async () => {
    if (!doc.pdfBytes) return;
    setStatusMsg('Extracting text...');
    const txt = await extractPdfAllText(doc.pdfBytes);
    onCreateExtractedDoc(`${doc.title} (Extracted)`, plainTextToHtml(txt || 'No selectable text found.'));
    setStatusMsg('Created editable Word document');
    setTimeout(() => setStatusMsg(''), 2500);
  };

  const pagePos = activePageNumbers.indexOf(effectivePageNum);
  const goPrev = () => {
    if (pagePos > 0) setCurrentPage(activePageNumbers[pagePos - 1]);
  };
  const goNext = () => {
    if (pagePos >= 0 && pagePos < activePageNumbers.length - 1) {
      setCurrentPage(activePageNumbers[pagePos + 1]);
    }
  };

  // Native vsync-locked focal pinch-to-zoom with seamless layout handoff
  useGestures({
    containerRef: scrollWrapRef,
    targetRef: gpuBoxRef,
    scale: zoom,
    onScaleCommit: setZoom,
    onSwipeLeft: tool === 'pan' ? goNext : undefined,
    onSwipeRight: tool === 'pan' ? goPrev : undefined,
    onSwipeDownTop,
    onDoubleTap: tool === 'pan' ? () => setZoom((z) => (z > 1.15 ? 1 : 1.65)) : undefined,
    minScale: 0.6,
    maxScale: 2.8,
  });

  const pageAnnotations = [...annotations, ...(draftAnnot ? [draftAnnot] : [])].filter(
    (a) => a.pageIndex === zeroIdx
  );

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Pro PDF Toolbar */}
      <div className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 overflow-x-auto max-w-full">
          <div className="flex items-center bg-slate-100 dark:bg-neutral-900 p-0.5 rounded-xl mr-1.5 shrink-0">
            {(
              [
                { id: 'pan', icon: Hand, label: 'Read' },
                { id: 'ink', icon: PenTool, label: 'Draw' },
                { id: 'highlight', icon: Highlighter, label: 'Highlight' },
                { id: 'rect', icon: Square, label: 'Box' },
                { id: 'note', icon: StickyNote, label: 'Note' },
                { id: 'stamp', icon: Stamp, label: 'Stamp' },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tool === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTool(item.id)}
                  className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{item.label}</span>
                </button>
              );
            })}
          </div>

          {tool === 'stamp' && (
            <select
              value={stampLabel}
              onChange={(e) => setStampLabel(e.target.value)}
              className="h-9 px-2 text-xs font-semibold rounded-xl border border-rose-300 text-rose-700 bg-rose-50 dark:bg-rose-950/40 dark:text-rose-300 shrink-0"
            >
              <option value="APPROVED">APPROVED</option>
              <option value="CONFIDENTIAL">CONFIDENTIAL</option>
              <option value="REVIEWED">REVIEWED</option>
              <option value="DRAFT">DRAFT</option>
            </select>
          )}

          {(tool === 'ink' || tool === 'rect') && (
            <input
              type="color"
              value={inkColor}
              onChange={(e) => setInkColor(e.target.value)}
              title="Stroke Color"
              className="w-8 h-8 rounded-lg cursor-pointer border border-slate-200 dark:border-slate-700 shrink-0"
            />
          )}

          <button
            type="button"
            onClick={undoAnnotation}
            title="Undo Annotation"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
          >
            <Undo2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={rotateCurrentPage}
            title="Rotate Page 90°"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
          >
            <RotateCw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowOrganizer((v) => !v)}
            className={`min-h-[40px] px-2.5 rounded-xl text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              showOrganizer
                ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                : 'hover:bg-slate-100 dark:hover:bg-neutral-800'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span className="hidden md:inline">Pages</span>
          </button>

          <button
            type="button"
            onClick={() => mergeInputRef.current?.click()}
            className="min-h-[40px] px-2.5 rounded-xl text-xs font-medium hover:bg-slate-100 dark:hover:bg-neutral-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FilePlus2 className="w-4 h-4" />
            <span className="hidden md:inline">Merge</span>
          </button>
          <input
            ref={mergeInputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={handleMergePdf}
          />

          <button
            type="button"
            onClick={handleExtractToDocx}
            className="min-h-[40px] px-2.5 rounded-xl text-xs font-medium hover:bg-slate-100 dark:hover:bg-neutral-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FileText className="w-4 h-4" />
            <span className="hidden md:inline">To Word</span>
          </button>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-neutral-900 px-1.5 py-0.5 rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, Math.round((z - 0.15) * 20) / 20))}
            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg hover:bg-white dark:hover:bg-neutral-800"
            title="Zoom Out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            title="Reset Fit Width"
            className="text-xs font-code tabular-nums px-1.5 min-w-[46px] text-center font-medium hover:text-blue-600"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.8, Math.round((z + 0.15) * 20) / 20))}
            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg hover:bg-white dark:hover:bg-neutral-800"
            title="Zoom In"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-200 px-4 py-1.5 text-xs font-medium text-center">
          {statusMsg}
        </div>
      )}

      {/* Main Split: Page Organizer + GPU-Accelerated Viewport */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {showOrganizer && (
          <aside className="w-56 border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-neutral-950 p-3 overflow-y-auto shrink-0">
            <div className="text-xs font-semibold text-slate-500 mb-2">
              Page Organizer ({activePageNumbers.length})
            </div>
            <div className="space-y-1.5">
              {activePageNumbers.map((num, idx) => (
                <div
                  key={num}
                  className={`flex items-center justify-between px-3 py-2 rounded-xl border text-xs ${
                    num === effectivePageNum
                      ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 font-semibold'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-900'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setCurrentPage(num)}
                    className="flex-1 text-left font-code tabular-nums"
                  >
                    Page {idx + 1} (src #{num})
                  </button>
                  <button
                    type="button"
                    disabled={activePageNumbers.length <= 1}
                    onClick={() => deletePageAt(num - 1)}
                    title="Delete Page"
                    className="text-rose-600 disabled:opacity-30 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </aside>
        )}

        <div
          ref={scrollWrapRef}
          className="flex-1 overflow-auto bg-slate-200/70 dark:bg-black p-3 sm:p-7 flex flex-col scroll-smooth-touch"
        >
          {loading ? (
            <div className="m-auto text-sm text-slate-500">Hydrating PDF page buffer...</div>
          ) : !doc.pdfBytes ? (
            <div className="m-auto text-sm text-slate-500">No PDF payload found.</div>
          ) : (
            <div
              ref={gpuBoxRef}
              style={{
                width: `${displaySize.w}px`,
                height: `${displaySize.h}px`,
              }}
              className="relative shrink-0 mx-auto my-auto shadow-lg rounded-md overflow-hidden bg-white border border-slate-300/70 dark:border-slate-800 gpu-zoom-surface"
            >
              <canvas
                ref={canvasRef}
                style={{ width: `${displaySize.w}px`, height: `${displaySize.h}px` }}
                className="block"
              />
              <svg
                ref={overlayRef}
                viewBox="0 0 1000 1000"
                preserveAspectRatio="none"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                className={`absolute inset-0 w-full h-full ${
                  tool === 'pan' ? 'pointer-events-none' : 'cursor-crosshair touch-none'
                }`}
              >
                {pageAnnotations.map((ann) => {
                  if (ann.type === 'ink' && ann.points && ann.points.length > 1) {
                    const d = ann.points
                      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x * 1000} ${p.y * 1000}`)
                      .join(' ');
                    return (
                      <path
                        key={ann.id}
                        d={d}
                        fill="none"
                        stroke={ann.color}
                        strokeWidth={ann.strokeWidth || 3}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    );
                  }
                  if (ann.type === 'highlight') {
                    return (
                      <rect
                        key={ann.id}
                        x={(ann.x || 0) * 1000}
                        y={(ann.y || 0) * 1000}
                        width={Math.abs(ann.w || 0) * 1000}
                        height={Math.abs(ann.h || 0) * 1000}
                        fill={ann.color}
                        fillOpacity={0.35}
                      />
                    );
                  }
                  if (ann.type === 'rect') {
                    return (
                      <rect
                        key={ann.id}
                        x={(ann.x || 0) * 1000}
                        y={(ann.y || 0) * 1000}
                        width={Math.abs(ann.w || 0) * 1000}
                        height={Math.abs(ann.h || 0) * 1000}
                        fill="none"
                        stroke={ann.color}
                        strokeWidth={3}
                      />
                    );
                  }
                  if (ann.type === 'note' || ann.type === 'stamp') {
                    const nx = (ann.x || 0) * 1000;
                    const ny = (ann.y || 0) * 1000;
                    return (
                      <g key={ann.id}>
                        <rect
                          x={nx}
                          y={ny - 18}
                          width={Math.min(340, (ann.text?.length || 4) * 10 + 24)}
                          height={28}
                          rx={6}
                          fill={ann.color === '#E11D48' ? '#FFE4E6' : '#FEF08A'}
                          stroke={ann.color}
                          strokeWidth={1.5}
                        />
                        <text x={nx + 10} y={ny} fontSize={14} fill={ann.color === '#E11D48' ? '#9F1239' : '#0F172A'} fontWeight="700">
                          {ann.text}
                        </text>
                      </g>
                    );
                  }
                  return null;
                })}
              </svg>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Page Turn Bar */}
      <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950 px-4 py-1.5 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={goPrev}
            disabled={pagePos <= 0}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 disabled:opacity-30"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-code tabular-nums text-slate-600 dark:text-slate-300">
            Page {pagePos + 1} / {activePageNumbers.length}
          </span>
          <button
            type="button"
            onClick={goNext}
            disabled={pagePos < 0 || pagePos >= activePageNumbers.length - 1}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 disabled:opacity-30"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <span className="text-slate-500 font-code tabular-nums">
          {annotations.length} annotations · {powerProfile === 'ultra_saver' ? '1.0x Battery Saver' : '60fps GPU Zoom'}
        </span>
      </div>
    </div>
  );
};
