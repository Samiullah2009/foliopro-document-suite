import { useRef } from 'react';

interface GestureCallbacks {
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  onPinchZoom?: (newScale: number) => void;
  onDoubleTap?: () => void;
  getCurrentScale?: () => number;
  minScale?: number;
  maxScale?: number;
}

export function useGestures({
  onSwipeLeft,
  onSwipeRight,
  onPinchZoom,
  onDoubleTap,
  getCurrentScale = () => 1,
  minScale = 0.6,
  maxScale = 2.6,
}: GestureCallbacks) {
  const touchStart = useRef<{ x: number; y: number; time: number; multi: boolean } | null>(null);
  const pinchStart = useRef<{ dist: number; scale: number } | null>(null);
  const lastTap = useRef<number>(0);

  const getDistance = (t1: React.Touch, t2: React.Touch) => {
    const dx = t1.clientX - t2.clientX;
    const dy = t1.clientY - t2.clientY;
    return Math.hypot(dx, dy);
  };

  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && onPinchZoom) {
      pinchStart.current = {
        dist: getDistance(e.touches[0], e.touches[1]),
        scale: getCurrentScale(),
      };
      touchStart.current = null;
      return;
    }

    if (e.touches.length === 1) {
      const now = Date.now();
      if (now - lastTap.current < 260 && onDoubleTap) {
        onDoubleTap();
        lastTap.current = 0;
        touchStart.current = null;
        return;
      }
      lastTap.current = now;
      touchStart.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        time: now,
        multi: false,
      };
    }
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchStart.current && onPinchZoom) {
      e.preventDefault();
      const dist = getDistance(e.touches[0], e.touches[1]);
      if (pinchStart.current.dist > 12) {
        const ratio = dist / pinchStart.current.dist;
        const clamped = Math.max(
          minScale,
          Math.min(maxScale, Math.round(pinchStart.current.scale * ratio * 20) / 20)
        );
        onPinchZoom(clamped);
      }
    }
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length < 2) {
      pinchStart.current = null;
    }
    // Only trigger swipe page-turn at normal unzoomed scale so panning zoomed pages never turns page
    const scale = getCurrentScale();
    if (touchStart.current && !touchStart.current.multi && e.changedTouches.length === 1 && scale <= 1.08) {
      const dx = e.changedTouches[0].clientX - touchStart.current.x;
      const dy = e.changedTouches[0].clientY - touchStart.current.y;
      const dt = Date.now() - touchStart.current.time;
      if (dt < 380 && Math.abs(dx) > 75 && Math.abs(dy) < 42) {
        if (dx < 0) onSwipeLeft?.();
        else onSwipeRight?.();
      }
    }
    touchStart.current = null;
  };

  const onWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey && onPinchZoom) {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      const next = Math.max(
        minScale,
        Math.min(maxScale, Math.round((getCurrentScale() + delta) * 20) / 20)
      );
      onPinchZoom(next);
    }
  };

  return {
    onTouchStart,
    onTouchMove,
    onTouchEnd,
    onWheel,
  };
}
