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
  minScale = 0.5,
  maxScale = 2.5,
}: GestureCallbacks) {
  const touchStart = useRef<{ x: number; y: number; time: number } | null>(null);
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
      if (now - lastTap.current < 280 && onDoubleTap) {
        onDoubleTap();
        lastTap.current = 0;
        return;
      }
      lastTap.current = now;
      touchStart.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        time: now,
      };
    }
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchStart.current && onPinchZoom) {
      const dist = getDistance(e.touches[0], e.touches[1]);
      if (pinchStart.current.dist > 10) {
        const ratio = dist / pinchStart.current.dist;
        const clamped = Math.max(minScale, Math.min(maxScale, Number((pinchStart.current.scale * ratio).toFixed(2))));
        onPinchZoom(clamped);
      }
    }
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length < 2) {
      pinchStart.current = null;
    }
    if (touchStart.current && e.changedTouches.length === 1) {
      const dx = e.changedTouches[0].clientX - touchStart.current.x;
      const dy = e.changedTouches[0].clientY - touchStart.current.y;
      const dt = Date.now() - touchStart.current.time;
      // Intentional horizontal swipe: >= 65px horizontal, < 45px vertical drift, < 420ms
      if (dt < 420 && Math.abs(dx) > 65 && Math.abs(dy) < 45) {
        if (dx < 0) onSwipeLeft?.();
        else onSwipeRight?.();
      }
      touchStart.current = null;
    }
  };

  const onWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey && onPinchZoom) {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      const next = Math.max(minScale, Math.min(maxScale, Number((getCurrentScale() + delta).toFixed(2))));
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
