import { useCallback, useEffect, useRef, useState } from 'react';

interface TouchPadProps {
  onVectorChange: (x: number, y: number) => void;
  disabled?: boolean;
  size?: number;
}

export function TouchPad({ onVectorChange, disabled = false, size = 128 }: TouchPadProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);
  const activeTouchId = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false });

  const onVectorRef = useRef(onVectorChange);
  onVectorRef.current = onVectorChange;

  const maxRadius = size * 0.34;

  const applyClientPoint = useCallback(
    (clientX: number, clientY: number) => {
      const el = baseRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      const clampedDist = Math.min(dist, maxRadius);
      const angle = Math.atan2(dy, dx);
      const kx = dist > 0 ? Math.cos(angle) * clampedDist : 0;
      const ky = dist > 0 ? Math.sin(angle) * clampedDist : 0;

      // Full direction kick even on short taps near the arrows
      const norm = dist > 4 ? Math.max(0.55, clampedDist / maxRadius) : 0;
      const vx = dist > 4 ? Math.cos(angle) * norm : 0;
      const vy = dist > 4 ? Math.sin(angle) * norm : 0;

      setKnob({ x: kx, y: ky, active: true });
      onVectorRef.current(vx, vy);
    },
    [maxRadius],
  );

  const resetStick = useCallback(() => {
    activePointerId.current = null;
    activeTouchId.current = null;
    setKnob({ x: 0, y: 0, active: false });
    onVectorRef.current(0, 0);
  }, []);

  // Window-level fallback ensures drag keeps tracking even outside the circle or inside iframes
  useEffect(() => {
    const onWindowPointerMove = (e: PointerEvent) => {
      if (activePointerId.current === null || e.pointerId !== activePointerId.current) return;
      applyClientPoint(e.clientX, e.clientY);
    };
    const onWindowPointerUp = (e: PointerEvent) => {
      if (activePointerId.current === null || e.pointerId !== activePointerId.current) return;
      resetStick();
    };
    const onWindowTouchMove = (e: TouchEvent) => {
      if (activeTouchId.current === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === activeTouchId.current) {
          applyClientPoint(t.clientX, t.clientY);
          break;
        }
      }
    };
    const onWindowTouchEnd = (e: TouchEvent) => {
      if (activeTouchId.current === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === activeTouchId.current) {
          resetStick();
          break;
        }
      }
    };
    const onBlur = () => resetStick();

    window.addEventListener('pointermove', onWindowPointerMove, { passive: true });
    window.addEventListener('pointerup', onWindowPointerUp, { passive: true });
    window.addEventListener('pointercancel', onWindowPointerUp, { passive: true });
    window.addEventListener('touchmove', onWindowTouchMove, { passive: true });
    window.addEventListener('touchend', onWindowTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onWindowTouchEnd, { passive: true });
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', onWindowPointerUp);
      window.removeEventListener('touchmove', onWindowTouchMove);
      window.removeEventListener('touchend', onWindowTouchEnd);
      window.removeEventListener('touchcancel', onWindowTouchEnd);
      window.removeEventListener('blur', onBlur);
    };
  }, [applyClientPoint, resetStick]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (activeTouchId.current !== null) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors inside restricted mobile iframes; window listeners handle tracking
    }
    activePointerId.current = e.pointerId;
    applyClientPoint(e.clientX, e.clientY);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (disabled) return;
    const t = e.changedTouches[0];
    if (!t) return;
    e.stopPropagation();
    activeTouchId.current = t.identifier;
    activePointerId.current = null;
    applyClientPoint(t.clientX, t.clientY);
  };

  return (
    <div
      ref={baseRef}
      role="application"
      aria-label="Movement thumbstick"
      onPointerDown={handlePointerDown}
      onTouchStart={handleTouchStart}
      style={{ width: size, height: size, touchAction: 'none' }}
      className={`game-surface relative flex shrink-0 select-none items-center justify-center rounded-full border-2 bg-[#0e0c22] shadow-[inset_0_4px_14px_rgba(0,0,0,0.65)] transition-colors ${
        knob.active ? 'border-[#38d9c0]' : 'border-[#4a4285]'
      } ${disabled ? 'opacity-40' : 'opacity-100'}`}
    >
      {/* Subtle cross groove */}
      <div className="pointer-events-none absolute inset-x-4 top-1/2 h-7 -translate-y-1/2 rounded-sm bg-[#1c1838]" />
      <div className="pointer-events-none absolute inset-y-4 left-1/2 w-7 -translate-x-1/2 rounded-sm bg-[#1c1838]" />

      {/* Crisp directional ticks */}
      <span className="pointer-events-none absolute top-2 text-[10px] font-bold text-[#9892bd]">▲</span>
      <span className="pointer-events-none absolute bottom-2 text-[10px] font-bold text-[#9892bd]">▼</span>
      <span className="pointer-events-none absolute left-2 text-[10px] font-bold text-[#9892bd]">◀</span>
      <span className="pointer-events-none absolute right-2 text-[10px] font-bold text-[#9892bd]">▶</span>

      {/* Movable electric-teal analog thumb puck */}
      <div
        style={{
          transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
        }}
        className={`pointer-events-none relative z-10 flex h-12 w-12 items-center justify-center rounded-full border-2 transition-colors ${
          knob.active
            ? 'border-[#f6f1e7] bg-[#38d9c0] shadow-[0_0_20px_rgba(56,217,192,0.75)]'
            : 'border-[#38d9c0] bg-[#2a2557]'
        }`}
      >
        <div
          className={`h-4 w-4 rounded-full ${
            knob.active ? 'bg-[#0c0b1d]' : 'bg-[#f5b841]'
          }`}
        />
      </div>
    </div>
  );
}
