import { useEffect, useRef } from 'react';

interface SpeedLinesOverlayProps {
  factor: number;
  time: number;
}

/**
 * Software-GL DOM fallback for display-space vignette and overcharge speed-line
 * filaments (on hardware WebGL, DemoGradePipeline executes these in a single
 * GPU ShaderPass).
 */
export function SpeedLinesOverlay({ factor, time }: SpeedLinesOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (factor <= 0.02) {
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const outerR = Math.hypot(cx, cy);
    const innerR = outerR * 0.62;
    const alpha = Math.min(1, Math.max(0, factor)) * 0.24;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const rays = 44;
    for (let i = 0; i < rays; i++) {
      const ang = (i / rays) * Math.PI * 2 + Math.sin(time * 22 + i * 1.7) * 0.025;
      const wave = 0.5 + 0.5 * Math.sin(i * 3.1 + time * 26);
      if (wave < 0.45) continue;
      const rayAlpha = alpha * ((wave - 0.45) / 0.55);
      const r0 = innerR + (1 - wave) * outerR * 0.14;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      const grad = ctx.createLinearGradient(
        cx + cos * r0,
        cy + sin * r0,
        cx + cos * outerR,
        cy + sin * outerR,
      );
      const cyan = i % 3 === 0;
      grad.addColorStop(0, cyan ? 'rgba(56, 189, 248, 0)' : 'rgba(255, 92, 20, 0)');
      grad.addColorStop(
        1,
        cyan ? `rgba(56, 189, 248, ${rayAlpha.toFixed(3)})` : `rgba(255, 92, 20, ${rayAlpha.toFixed(3)})`,
      );
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx + cos * r0, cy + sin * r0);
      ctx.lineTo(cx + cos * outerR, cy + sin * outerR);
      ctx.stroke();
    }
    ctx.restore();
  }, [factor, time]);

  return (
    <div className="pointer-events-none fixed inset-0 z-[2]">
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(0,0,0,0) 56%, rgba(0,0,0,0.22) 100%)',
        }}
      />
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}
