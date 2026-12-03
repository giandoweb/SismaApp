import React, { useEffect, useRef } from 'react';
import { getMagnitudeSeverity } from '../services/seismicService';

interface SeismogramCanvasProps {
  magnitude: number;
  depthKm: number;
  eventId: string;
}

export const SeismogramCanvas: React.FC<SeismogramCanvasProps> = ({
  magnitude,
  depthKm,
  eventId,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let animId = 0;
    let phase = 0;
    const severity = getMagnitudeSeverity(magnitude);

    // Deterministic seed from eventId
    let seed = 0;
    for (let i = 0; i < eventId.length; i++) {
      seed = (seed * 31 + eventId.charCodeAt(i)) % 997;
    }

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const midY = height / 2;

      // Subtle calibration grid lines
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 36) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(width, midY);
      ctx.stroke();

      // P-wave & S-wave envelope
      const pStart = 0.14;
      const sStart = Math.min(0.55, 0.28 + Math.min(depthKm, 300) / 1400);
      const ampScale = Math.min(0.9, 0.22 + (magnitude / 8) * 0.72);

      ctx.strokeStyle = severity.color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();

      for (let x = 0; x < width; x++) {
        const t = x / width;
        let envelope = 0.03;

        if (t >= pStart && t < sStart) {
          const local = (t - pStart) / (sStart - pStart);
          envelope = 0.22 * Math.sin(local * Math.PI) * ampScale + 0.04;
        } else if (t >= sStart) {
          const decay = Math.exp(-(t - sStart) * 5.2);
          envelope = Math.max(0.03, decay * ampScale);
        }

        const highFreq = Math.sin(x * 0.45 - phase * 2.4 + seed) * 0.65;
        const midFreq = Math.sin(x * 0.19 - phase * 1.4 + seed * 0.5) * 0.35;
        const y = midY + (highFreq + midFreq) * envelope * (height * 0.44);

        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Phase markers (P-wave and S-wave onset labels)
      ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.fillText('Onda P', width * pStart + 3, 12);
      ctx.fillText('Onda S', width * sStart + 3, 12);

      ctx.restore();

      if (!prefersReducedMotion) {
        phase += 0.045;
        animId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      if (animId) cancelAnimationFrame(animId);
    };
  }, [magnitude, depthKm, eventId]);

  return (
    <div className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-[#07090E] overflow-hidden">
      <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
        <span>Traccia sismica simulata (P / S)</span>
        <span className="font-mono">M {magnitude.toFixed(1)} · {depthKm} km</span>
      </div>
      <canvas ref={canvasRef} className="w-full h-20 block" />
    </div>
  );
};
