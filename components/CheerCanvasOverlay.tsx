'use client';

import React, { useEffect, useRef } from 'react';

export type BurstKind = 'cheer' | 'poll' | 'story' | 'confetti';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vRot: number;
  alpha: number;
  color: string;
  shape: 'circle' | 'star' | 'ribbon';
}

const BURST_EVENT = 'wafy-cheer-burst';

const COLORS = ['#059669', '#0D9488', '#F59E0B', '#EA580C', '#4F46E5', '#E11D48'];

/**
 * Triggers a 60fps particle burst on CheerCanvasOverlay at the given viewport coordinates.
 */
export function dispatchCheerBurst(
  x?: number,
  y?: number,
  kind: BurstKind = 'cheer'
) {
  if (typeof window === 'undefined') return;
  const cx = x ?? window.innerWidth * 0.5;
  const cy = y ?? window.innerHeight * 0.5;
  window.dispatchEvent(
    new CustomEvent(BURST_EVENT, { detail: { x: cx, y: cy, kind } })
  );
}

/**
 * Pointer-events-none transparent HTML5 Canvas overlay for 60fps celebratory bursts.
 * Automatically stops requestAnimationFrame when idle so CPU/battery usage is zero.
 */
export function CheerCanvasOverlay() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const particles: Particle[] = [];
    let rafId = 0;
    let running = false;

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const drawStar = (cx: number, cy: number, r: number, rot: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const angle = (i * Math.PI) / 4;
        const rad = i % 2 === 0 ? r : r * 0.45;
        const px = Math.cos(angle) * rad;
        const py = Math.sin(angle) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const tick = () => {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.14; // gentle gravity
        p.vx *= 0.985; // air drag
        p.rotation += p.vRot;
        p.alpha -= 0.018;

        if (p.alpha <= 0) {
          particles.splice(i, 1);
          continue;
        }

        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;

        if (p.shape === 'star') {
          drawStar(p.x, p.y, p.size, p.rotation);
        } else if (p.shape === 'ribbon') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillRect(-p.size, -p.size * 0.35, p.size * 2, p.size * 0.7);
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.65, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalAlpha = 1;

      if (particles.length > 0) {
        rafId = requestAnimationFrame(tick);
      } else {
        running = false;
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    };

    const handleBurst = (e: Event) => {
      const detail = (e as CustomEvent<{ x: number; y: number; kind: BurstKind }>).detail;
      const count = detail.kind === 'confetti' ? 38 : 20;
      const shapes: Particle['shape'][] = ['star', 'circle', 'ribbon'];

      for (let i = 0; i < count; i++) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.4;
        const speed = 3.2 + Math.random() * 5.8;
        particles.push({
          x: detail.x,
          y: detail.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.5,
          size: 4 + Math.random() * 4.5,
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.2,
          alpha: 1,
          color: COLORS[i % COLORS.length],
          shape: shapes[i % shapes.length],
        });
      }

      if (!running) {
        running = true;
        rafId = requestAnimationFrame(tick);
      }
    };

    window.addEventListener(BURST_EVENT, handleBurst);

    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener(BURST_EVENT, handleBurst);
      cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50"
    />
  );
}
