import { useRef } from 'react';

interface GestureCallbacks {
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  onSwipeDownTop?: () => void;
  onPinchLive?: (liveScaleRatio: number) => void;
  onPinchEnd?: (finalScale: number) => void;
  onPinchZoom?: (newScale: number) => void;
  onDoubleTap?: () => void;
  getCurrentScale?: () => number;
  minScale?: number;
  maxScale?: number;
}

export function useGestures({
  onSwipeLeft,
  onSwipeRight,
  onSwipeDownTop,
  onPinchLive,
  onPinchEnd,
  onPinchZoom,
  onDoubleTap,
  getCurrentScale = () => 1,
  minScale = 0.6,
  maxScale = 2.8,
}: GestureCallbacks) {
  const touchStart = useRef<{ x: number; y: number; time: number; multi: boolean } | null>(null);
  const pinchStart = useRef<{ dist: number; scale: number; lastRatio: number } | null>(null);
  const lastTap = useRef<number>(0);

  const getDistance = (t1: React.Touch, t2: React.Touch) => {
    const dx = t1.clientX - t2.clientX;
    const dy = t1.clientY - t2.clientY;
    return Math.hypot(dx, dy);
  };

  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      pinchStart.current = {
        dist: getDistance(e.touches[0], e.touches[1]),
        scale: getCurrentScale(),
        lastRatio: 1,
      };
      if (touchStart.current) touchStart.current.multi = true;
      else touchStart.current = { x: 0, y: 0, time: Date.now(), multi: true };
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
    if (e.touches.length === 2 && pinchStart.current) {
      const dist = getDistance(e.touches[0], e.touches[1]);
      if (pinchStart.current.dist > 12) {
        const rawRatio = dist / pinchStart.current.dist;
        const clampedFinal = Math.max(minScale, Math.min(maxScale, pinchStart.current.scale * rawRatio));
        const clampedRatio = clampedFinal / pinchStart.current.scale;
        pinchStart.current.lastRatio = clampedRatio;
        if (onPinchLive) {
          onPinchLive(clampedRatio);
        } else if (onPinchZoom) {
          onPinchZoom(Math.round(clampedFinal * 20) / 20);
        }
      }
    }
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    if (pinchStart.current && e.touches.length < 2) {
      const finalScale = Math.max(
        minScale,
        Math.min(maxScale, Math.round(pinchStart.current.scale * pinchStart.current.lastRatio * 20) / 20)
      );
      pinchStart.current = null;
      if (onPinchEnd) {
        onPinchEnd(finalScale);
      } else if (onPinchZoom) {
        onPinchZoom(finalScale);
      }
      return;
    }

    const scale = getCurrentScale();
    if (touchStart.current && !touchStart.current.multi && e.changedTouches.length === 1) {
      const dx = e.changedTouches[0].clientX - touchStart.current.x;
      const dy = e.changedTouches[0].clientY - touchStart.current.y;
      const dt = Date.now() - touchStart.current.time;

      if (dt < 400 && touchStart.current.y < 110 && dy > 70 && Math.abs(dx) < 45) {
        onSwipeDownTop?.();
      } else if (scale <= 1.08 && dt < 380 && Math.abs(dx) > 75 && Math.abs(dy) < 42) {
        if (dx < 0) onSwipeLeft?.();
        else onSwipeRight?.();
      }
    }
    touchStart.current = null;
  };

  const onWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey && (onPinchZoom || onPinchEnd)) {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      const next = Math.max(
        minScale,
        Math.min(maxScale, Math.round((getCurrentScale() + delta) * 20) / 20)
      );
      if (onPinchEnd) onPinchEnd(next);
      else onPinchZoom?.(next);
    }
  };

  return {
    onTouchStart,
    onTouchMove,
    onTouchEnd,
    onWheel,
  };
}
