import { useEffect, useRef } from 'react';
import type { ListenerMood } from '../game/types';

interface OscilloscopeCanvasProps {
  tunedFreq: number;
  targetFreq: number | null;
  mood: ListenerMood | null;
  active: boolean;
}

export function OscilloscopeCanvas({
  tunedFreq,
  targetFreq,
  mood,
  active,
}: OscilloscopeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;

    const render = () => {
      phase += active ? 0.095 : 0.035;
      const w = canvas.width;
      const h = canvas.height;
      const mid = Math.floor(h / 2);

      // Midnight indigo scope bed
      ctx.fillStyle = '#0c0b1d';
      ctx.fillRect(0, 0, w, h);

      // Crisp retro gridlines
      ctx.fillStyle = '#1e1b3d';
      for (let x = 0; x < w; x += 18) {
        ctx.fillRect(x, 0, 1, h);
      }
      ctx.fillRect(0, mid, w, 1);

      // Target listener wave (lavender looping / mint calm / coral agitated)
      if (targetFreq !== null) {
        const targetCycles = 1.6 + ((targetFreq - 88) / 20) * 5.0;
        const jagged = mood === 'AGITATED';
        const waveColor =
          mood === 'PACIFIED'
            ? '#4de09d'
            : mood === 'AGITATED'
            ? '#ff5c6c'
            : '#a78bfa';

        ctx.fillStyle = waveColor;
        for (let x = 0; x < w; x += 2) {
          const norm = x / w;
          let wave = Math.sin(norm * Math.PI * 2 * targetCycles + phase * (jagged ? 1.9 : 1.0));
          if (jagged) {
            wave = Math.sign(wave) * (0.65 + 0.35 * Math.abs(Math.sin(x * 0.45 + phase * 3)));
          }
          const y = Math.round(mid + wave * (h * 0.32));
          ctx.fillRect(x, y - 1, 2, 2);
        }
      }

      // Player dialed wave (electric teal normally, glowing amber-mint when locked!)
      const playerCycles = 1.6 + ((tunedFreq - 88) / 20) * 5.0;
      const locked = targetFreq !== null && Math.abs(tunedFreq - targetFreq) <= 0.8;
      const playerColor = locked ? '#4de09d' : '#38d9c0';

      // Soft glow band behind locked wave
      if (locked) {
        ctx.fillStyle = 'rgba(77, 224, 157, 0.25)';
        for (let x = 0; x < w; x += 2) {
          const norm = x / w;
          const wave = Math.sin(norm * Math.PI * 2 * playerCycles + phase);
          const y = Math.round(mid + wave * (h * 0.32));
          ctx.fillRect(x, y - 3, 2, 6);
        }
      }

      ctx.fillStyle = playerColor;
      for (let x = 0; x < w; x += 2) {
        const norm = x / w;
        const wave = Math.sin(norm * Math.PI * 2 * playerCycles + phase);
        const y = Math.round(mid + wave * (h * 0.32));
        ctx.fillRect(x, y - 1, 2, locked ? 3 : 2);
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [tunedFreq, targetFreq, mood, active]);

  return (
    <canvas
      ref={canvasRef}
      width={256}
      height={44}
      className="pixel-canvas block h-[44px] w-full rounded-md border border-[#332e5c] bg-[#0c0b1d]"
      aria-label="Radio frequency oscilloscope"
    />
  );
}
