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
}

type ToolMode = 'pan' | 'ink' | 'highlight' | 'rect' | 'note';

export const PdfStudio: React.FC<PdfStudioProps> = ({
  doc,
  powerProfile,
  onUpdate,
  onCreateExtractedDoc,
}) => {
  const [pdfProxy, setPdfProxy] = useState<PDFDocumentProxy | null>(null);
  const [totalPages, setTotalPages] = useState(doc.pageCount || 1);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [tool, setTool] = useState<ToolMode>('pan');
  const [inkColor, setInkColor] = useState('#2563EB');
  const [showOrganizer, setShowOrganizer] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [loading, setLoading] = useState(true);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<SVGSVGElement>(null);
  const mergeInputRef = useRef<HTMLInputElement>(null);
  const activeDraftRef = useRef<PdfAnnotation | null>(null);
  const [draftAnnot, setDraftAnnot] = useState<PdfAnnotation | null>(null);

  const annotations = doc.pdfAnnotations || [];
  const rotations = doc.pageRotations || {};
  const deletedPages = doc.deletedPages || [];

  // Visible active page indices (excluding deleted)
  const activePageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1).filter(
    (num) => !deletedPages.includes(num - 1)
  );
  const effectivePageNum = activePageNumbers.includes(currentPage)
    ? currentPage
    : activePageNumbers[0] || 1;
  const zeroIdx = effectivePageNum - 1;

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
      // Immediately free canvas GPU allocation on unmount (1GB RAM safety)
      if (canvasRef.current) {
        canvasRef.current.width = 0;
        canvasRef.current.height = 0;
      }
    };
  }, [doc.id, doc.pdfBytes]);

  // Memory-pooled single active page render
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
        const dprCap = powerProfile === 'ultra_saver' ? 1 : Math.min(window.devicePixelRatio || 1, 1.75);
        const viewport = page.getViewport({
          scale: zoom * 1.25 * dprCap,
          rotation: (page.rotate + extraRotation) % 360,
        });

        const canvas = canvasRef.current;
        if (!canvas) {
          page.cleanup();
          return;
        }
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) {
          page.cleanup();
          return;
        }

        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(viewport.width / dprCap)}px`;
        canvas.style.height = `${Math.floor(viewport.height / dprCap)}px`;

        renderTask = page.render({ canvasContext: ctx, viewport, canvas });
        await renderTask.promise;
        page.cleanup(); // Free page operator list immediately after paint
      } catch {
        // Ignore cancelled renders on rapid zoom/page flips
      }
    }

    renderActivePage();
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfProxy, effectivePageNum, zoom, rotations, zeroIdx, powerProfile]);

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

    if (tool === 'note') {
      const noteText = window.prompt('Enter sticky note text:') || '';
      if (!noteText.trim()) return;
      const note: PdfAnnotation = {
        id: `ann_${Date.now().toString(36)}`,
        pageIndex: zeroIdx,
        type: 'note',
        color: '#D97706',
        x: pt.x,
        y: pt.y,
        text: noteText.trim(),
      };
      onUpdate({ pdfAnnotations: [...annotations, note] });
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
      const updated = {
        ...cur,
        w: pt.x - cur.x,
        h: pt.y - cur.y,
      };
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
      const flattened = await saveAnnotatedPdfBytes(
        doc.pdfBytes,
        annotations,
        rotations,
        deletedPages
      );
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
    setStatusMsg('Created editable document');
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

  const gestureHandlers = useGestures({
    getCurrentScale: () => zoom,
    onPinchZoom: (s) => setZoom(s),
    onSwipeLeft: tool === 'pan' ? goNext : undefined,
    onSwipeRight: tool === 'pan' ? goPrev : undefined,
    onDoubleTap: tool === 'pan' ? () => setZoom((z) => (z > 1.15 ? 1 : 1.5)) : undefined,
    minScale: 0.6,
    maxScale: 2.4,
  });

  const pageAnnotations = [...annotations, ...(draftAnnot ? [draftAnnot] : [])].filter(
    (a) => a.pageIndex === zeroIdx
  );

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* PDF Studio Toolbar */}
      <div className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-neutral-950 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 overflow-x-auto max-w-full">
          {(
            [
              { id: 'pan', icon: Hand, label: 'Read / Pan' },
              { id: 'ink', icon: PenTool, label: 'Draw' },
              { id: 'highlight', icon: Highlighter, label: 'Highlight' },
              { id: 'rect', icon: Square, label: 'Box' },
              { id: 'note', icon: StickyNote, label: 'Note' },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTool(item.id)}
                className={`min-h-[40px] px-2.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'hover:bg-slate-100 dark:hover:bg-neutral-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}

          {tool === 'ink' || tool === 'rect' ? (
            <input
              type="color"
              value={inkColor}
              onChange={(e) => setInkColor(e.target.value)}
              title="Stroke Color"
              className="w-8 h-8 rounded-md cursor-pointer border border-slate-200 dark:border-slate-700 ml-1 shrink-0"
            />
          ) : null}

          <button
            type="button"
            onClick={undoAnnotation}
            title="Undo Annotation"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
          >
            <Undo2 className="w-4 h-4" />
          </button>

          <span className="w-px h-5 bg-slate-200 dark:bg-slate-800 mx-1 shrink-0" />

          <button
            type="button"
            onClick={rotateCurrentPage}
            title="Rotate Page 90°"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-neutral-800 shrink-0"
          >
            <RotateCw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowOrganizer((v) => !v)}
            className={`min-h-[40px] px-2.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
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
            className="min-h-[40px] px-2.5 rounded-lg text-xs font-medium hover:bg-slate-100 dark:hover:bg-neutral-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FilePlus2 className="w-4 h-4" />
            <span className="hidden md:inline">Merge PDF</span>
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
            className="min-h-[40px] px-2.5 rounded-lg text-xs font-medium hover:bg-slate-100 dark:hover:bg-neutral-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FileText className="w-4 h-4" />
            <span className="hidden md:inline">Extract Text</span>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-neutral-800"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-xs font-code tabular-nums w-12 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.15).toFixed(2))))}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-neutral-800"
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

      {/* Main Split: Page Organizer + Active PDF Canvas */}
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
                  className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs ${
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
          className="flex-1 overflow-auto bg-slate-100/80 dark:bg-black p-4 sm:p-8 flex flex-col items-center"
          {...gestureHandlers}
        >
          {loading ? (
            <div className="my-auto text-sm text-slate-500">Hydrating PDF page buffer...</div>
          ) : !doc.pdfBytes ? (
            <div className="my-auto text-sm text-slate-500">No PDF payload found.</div>
          ) : (
            <div className="relative inline-block shadow-md rounded-lg overflow-hidden bg-white border border-slate-200 dark:border-slate-800">
              <canvas ref={canvasRef} className="block max-w-full h-auto" />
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
                  if (ann.type === 'note') {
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
                          fill="#FEF08A"
                          stroke="#D97706"
                          strokeWidth={1.5}
                        />
                        <text x={nx + 10} y={ny} fontSize={14} fill="#0F172A" fontWeight="600">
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
          {annotations.length} annotations · {powerProfile === 'ultra_saver' ? '1.0x Low-Power Canvas' : 'HiDPI Canvas'}
        </span>
      </div>
    </div>
  );
};
