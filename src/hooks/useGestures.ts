import { RefObject, useEffect, useLayoutEffect, useRef } from 'react';

interface GestureCallbacks {
  containerRef: RefObject<HTMLElement | null>;
  targetRef: RefObject<HTMLElement | null>;
  scale: number;
  onScaleCommit: (finalScale: number) => void;
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  onSwipeDownTop?: () => void;
  onDoubleTap?: () => void;
  enabled?: boolean;
  minScale?: number;
  maxScale?: number;
}

interface PendingAnchor {
  ox: number;
  oy: number;
  ratio: number;
  prevScreenX: number;
  prevScreenY: number;
}

function getTouchDist(t1: Touch, t2: Touch): number {
  return Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
}

function getTouchMid(t1: Touch, t2: Touch): { x: number; y: number } {
  return {
    x: (t1.clientX + t2.clientX) * 0.5,
    y: (t1.clientY + t2.clientY) * 0.5,
  };
}

/**
 * Hardware-composited, vsync-locked pinch-to-zoom & gesture hook.
 * Uses native { passive: false } listeners so e.preventDefault() cleanly stops Android WebView
 * scroll/zoom fighting during 2-finger pinch (zero jitter, zero shivering), while keeping normal
 * 1-finger scrolling 100% passive and native.
 */
export function useGestures({
  containerRef,
  targetRef,
  scale,
  onScaleCommit,
  onSwipeLeft,
  onSwipeRight,
  onSwipeDownTop,
  onDoubleTap,
  enabled = true,
  minScale = 0.6,
  maxScale = 2.8,
}: GestureCallbacks): void {
  const latestRef = useRef({
    scale,
    onScaleCommit,
    onSwipeLeft,
    onSwipeRight,
    onSwipeDownTop,
    onDoubleTap,
    enabled,
    minScale,
    maxScale,
  });
  latestRef.current = {
    scale,
    onScaleCommit,
    onSwipeLeft,
    onSwipeRight,
    onSwipeDownTop,
    onDoubleTap,
    enabled,
    minScale,
    maxScale,
  };

  const pendingAnchorRef = useRef<PendingAnchor | null>(null);

  // Seamless focal-point handoff: runs right after React resizes targetRef to the committed scale.
  useLayoutEffect(() => {
    const anchor = pendingAnchorRef.current;
    if (!anchor) return;
    pendingAnchorRef.current = null;

    const container = containerRef.current;
    const target = targetRef.current;
    if (!target) return;

    target.style.transform = '';
    target.style.transformOrigin = '';
    target.style.willChange = 'auto';

    if (container) {
      const newRect = target.getBoundingClientRect();
      const deltaX = newRect.left + anchor.ox * anchor.ratio - anchor.prevScreenX;
      const deltaY = newRect.top + anchor.oy * anchor.ratio - anchor.prevScreenY;
      if (Math.abs(deltaX) > 0.5) container.scrollLeft += deltaX;
      if (Math.abs(deltaY) > 0.5) container.scrollTop += deltaY;
    }
  }, [scale, containerRef, targetRef]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let pinch: {
      startDist: number;
      startScale: number;
      startMidX: number;
      startMidY: number;
      ox: number;
      oy: number;
      smoothedRatio: number;
      smoothedTx: number;
      smoothedTy: number;
    } | null = null;

    let singleTouch: { x: number; y: number; time: number; multi: boolean } | null = null;
    let lastTapTime = 0;
    let lastPinchEndTime = 0;
    let rafId: number | null = null;

    const flushFrame = () => {
      rafId = null;
      const target = targetRef.current;
      if (!target || !pinch) return;
      target.style.transform = `translate3d(${pinch.smoothedTx.toFixed(1)}px, ${pinch.smoothedTy.toFixed(1)}px, 0) scale(${pinch.smoothedRatio.toFixed(4)})`;
    };

    const handleTouchStart = (e: TouchEvent) => {
      const cfg = latestRef.current;
      if (!cfg.enabled) return;

      if (e.touches.length === 2) {
        if (e.cancelable) e.preventDefault();
        const target = targetRef.current;
        if (!target) return;

        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const dist = Math.max(24, getTouchDist(t1, t2));
        const mid = getTouchMid(t1, t2);
        const rect = target.getBoundingClientRect();

        target.style.transition = 'none';
        target.style.transformOrigin = '0 0';
        target.style.willChange = 'transform';

        pinch = {
          startDist: dist,
          startScale: cfg.scale,
          startMidX: mid.x,
          startMidY: mid.y,
          ox: mid.x - rect.left,
          oy: mid.y - rect.top,
          smoothedRatio: 1,
          smoothedTx: 0,
          smoothedTy: 0,
        };
        singleTouch = { x: 0, y: 0, time: Date.now(), multi: true };
        return;
      }

      if (e.touches.length === 1 && !pinch) {
        const now = Date.now();
        if (
          now - lastTapTime < 260 &&
          now - lastPinchEndTime > 360 &&
          cfg.onDoubleTap
        ) {
          cfg.onDoubleTap();
          lastTapTime = 0;
          singleTouch = null;
          return;
        }
        lastTapTime = now;
        singleTouch = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
          time: now,
          multi: false,
        };
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      const cfg = latestRef.current;
      if (!cfg.enabled) return;

      if (e.touches.length === 2 && pinch) {
        if (e.cancelable) e.preventDefault();
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const dist = Math.max(24, getTouchDist(t1, t2));
        const mid = getTouchMid(t1, t2);

        const rawFinal = pinch.startScale * (dist / pinch.startDist);
        const clampedFinal = Math.max(cfg.minScale, Math.min(cfg.maxScale, rawFinal));
        const targetRatio = clampedFinal / pinch.startScale;

        const targetTx = mid.x - pinch.startMidX + pinch.ox * (1 - targetRatio);
        const targetTy = mid.y - pinch.startMidY + pinch.oy * (1 - targetRatio);

        // Low-pass filter dampens capacitive touchscreen finger-micro-shiver without adding lag
        const alpha = 0.72;
        pinch.smoothedRatio += alpha * (targetRatio - pinch.smoothedRatio);
        pinch.smoothedTx += alpha * (targetTx - pinch.smoothedTx);
        pinch.smoothedTy += alpha * (targetTy - pinch.smoothedTy);

        if (rafId === null) {
          rafId = requestAnimationFrame(flushFrame);
        }
      }
    };

    const finishPinch = () => {
      if (!pinch) return;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }

      const cfg = latestRef.current;
      const target = targetRef.current;
      const finalScale = Math.max(
        cfg.minScale,
        Math.min(cfg.maxScale, Math.round(pinch.startScale * pinch.smoothedRatio * 50) / 50)
      );
      const actualRatio = finalScale / pinch.startScale;

      if (target) {
        const rect = target.getBoundingClientRect();
        pendingAnchorRef.current = {
          ox: pinch.ox,
          oy: pinch.oy,
          ratio: actualRatio,
          prevScreenX: rect.left + pinch.ox * pinch.smoothedRatio,
          prevScreenY: rect.top + pinch.oy * pinch.smoothedRatio,
        };
      }

      pinch = null;
      lastPinchEndTime = Date.now();

      if (Math.abs(finalScale - cfg.scale) < 0.005) {
        pendingAnchorRef.current = null;
        if (target) {
          target.style.transform = '';
          target.style.transformOrigin = '';
          target.style.willChange = 'auto';
        }
      } else {
        cfg.onScaleCommit(finalScale);
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (pinch && e.touches.length < 2) {
        finishPinch();
        return;
      }

      const cfg = latestRef.current;
      const now = Date.now();
      if (
        singleTouch &&
        !singleTouch.multi &&
        now - lastPinchEndTime > 360 &&
        e.changedTouches.length === 1
      ) {
        const dx = e.changedTouches[0].clientX - singleTouch.x;
        const dy = e.changedTouches[0].clientY - singleTouch.y;
        const dt = now - singleTouch.time;

        if (dt < 400 && singleTouch.y < 105 && dy > 65 && Math.abs(dx) < 45) {
          cfg.onSwipeDownTop?.();
        } else if (cfg.scale <= 1.08 && dt < 380 && Math.abs(dx) > 78 && Math.abs(dy) < 42) {
          if (dx < 0) cfg.onSwipeLeft?.();
          else cfg.onSwipeRight?.();
        }
      }
      if (e.touches.length === 0) singleTouch = null;
    };

    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const cfg = latestRef.current;
      const step = e.deltaY > 0 ? -0.12 : 0.12;
      const next = Math.max(
        cfg.minScale,
        Math.min(cfg.maxScale, Math.round((cfg.scale + step) * 50) / 50)
      );
      cfg.onScaleCommit(next);
    };

    container.addEventListener('touchstart', handleTouchStart, { passive: false });
    container.addEventListener('touchmove', handleTouchMove, { passive: false });
    container.addEventListener('touchend', handleTouchEnd, { passive: true });
    container.addEventListener('touchcancel', finishPinch, { passive: true });
    container.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      container.removeEventListener('touchstart', handleTouchStart);
      container.removeEventListener('touchmove', handleTouchMove);
      container.removeEventListener('touchend', handleTouchEnd);
      container.removeEventListener('touchcancel', finishPinch);
      container.removeEventListener('wheel', handleWheel);
    };
  }, [containerRef, targetRef]);
}
