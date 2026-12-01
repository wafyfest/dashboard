'use client';

import React, { useEffect, useRef } from 'react';
import { useWindPhysics } from '@/hooks/useWindPhysics';
import { AppuppanTaadiSeedSVG } from './SunlitArtwork';

interface SeedParticle {
  baseX: number; // percentage 0..100
  baseY: number; // percentage 0..100
  x: number;
  y: number;
  vx: number;
  vy: number;
  scale: number;
  opacity: number;
  phase: number;
  speed: number;
}

const SEED_CONFIGS: Omit<SeedParticle, 'x' | 'y' | 'vx' | 'vy'>[] = [
  { baseX: 12, baseY: 20, scale: 0.78, opacity: 0.65, phase: 0.2, speed: 0.9 },
  { baseX: 86, baseY: 18, scale: 0.92, opacity: 0.72, phase: 1.4, speed: 0.75 },
  { baseX: 22, baseY: 56, scale: 0.64, opacity: 0.52, phase: 2.6, speed: 1.05 },
  { baseX: 78, baseY: 48, scale: 0.84, opacity: 0.68, phase: 3.8, speed: 0.85 },
  { baseX: 90, baseY: 74, scale: 0.72, opacity: 0.58, phase: 0.9, speed: 0.95 },
  { baseX: 32, baseY: 82, scale: 0.68, opacity: 0.5, phase: 4.5, speed: 0.8 },
  { baseX: 64, baseY: 24, scale: 0.58, opacity: 0.48, phase: 5.1, speed: 1.1 },
  { baseX: 48, baseY: 72, scale: 0.62, opacity: 0.45, phase: 2.1, speed: 0.88 },
  { baseX: 8, baseY: 42, scale: 0.74, opacity: 0.56, phase: 3.2, speed: 0.92 },
  { baseX: 72, baseY: 84, scale: 0.8, opacity: 0.6, phase: 1.8, speed: 0.78 },
];

/**
 * Interactive ambient field of Appuppan Taadi seeds.
 * Uses GPU-accelerated translate3d + rotate at 60fps, reacting gently to cursor air currents
 * and mobile device tilt with high air resistance and ultra-low gravity.
 */
export function AppuppanTaadiField() {
  const windRef = useWindPhysics();
  const containerRef = useRef<HTMLDivElement>(null);
  const seedNodesRef = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const particles: SeedParticle[] = SEED_CONFIGS.map((cfg) => ({
      ...cfg,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
    }));

    let rafId = 0;
    let t = 0;

    const tick = () => {
      t += 0.016;
      const w = windRef.current;
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      particles.forEach((p, idx) => {
        const el = seedNodesRef.current[idx];
        if (!el) return;

        // Sinusoidal idle floating
        const idleX = Math.sin(t * p.speed + p.phase) * 14;
        const idleY = Math.cos(t * (p.speed * 0.85) + p.phase) * 10;

        // Anchor pixel position
        const anchorPx = (p.baseX / 100) * vw;
        const anchorPy = (p.baseY / 100) * vh;

        // Soft cursor repulsion / air-current swirl
        if (w.active) {
          const dx = anchorPx + p.x - w.px;
          const dy = anchorPy + p.y - w.py;
          const distSq = dx * dx + dy * dy;
          const radius = 210;
          if (distSq < radius * radius && distSq > 1) {
            const dist = Math.sqrt(distSq);
            const force = (1 - dist / radius) * 0.85;
            p.vx += (dx / dist) * force + w.vx * 0.04;
            p.vy += (dy / dist) * force + w.vy * 0.04;
          }
        }

        // Mobile tilt breeze
        p.vx += w.tiltX * 0.12;
        p.vy += w.tiltY * 0.08;

        // Spring return toward idle anchor + high air resistance damping
        p.vx += (idleX - p.x) * 0.012;
        p.vy += (idleY - p.y) * 0.012;
        p.vx *= 0.93;
        p.vy *= 0.93;

        p.x += p.vx;
        p.y += p.vy;

        const tiltAngle = Math.max(-18, Math.min(18, p.vx * 2.2 + Math.sin(t + p.phase) * 4));
        el.style.transform = `translate3d(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px, 0) scale(${p.scale}) rotate(${tiltAngle.toFixed(2)}deg)`;
      });

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [windRef]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden z-10"
    >
      {SEED_CONFIGS.map((cfg, idx) => (
        <div
          key={idx}
          ref={(el) => {
            seedNodesRef.current[idx] = el;
          }}
          style={{
            left: `${cfg.baseX}%`,
            top: `${cfg.baseY}%`,
            opacity: cfg.opacity,
            willChange: 'transform',
          }}
          className="absolute -translate-x-1/2 -translate-y-1/2"
        >
          <AppuppanTaadiSeedSVG className="w-14 h-16" glow idSuffix={`field-${idx}`} />
        </div>
      ))}
    </div>
  );
}
