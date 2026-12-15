'use client';

import React, { useEffect, useRef } from 'react';
import { AppuppanTaadiSeedSVG } from './SunlitArtwork';

/**
 * Lightweight 60fps scroll-driven Appuppan Taadi seed indicator along the right edge.
 * Emerges from a top botanical pod and glides smoothly down the screen as the user scrolls
 * (pure GPU translate3d, zero WebGL overhead).
 */
export function ScrollSeedIndicator() {
  const trackRef = useRef<HTMLDivElement>(null);
  const seedRef = useRef<HTMLDivElement>(null);
  const podRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let currentY = 0;
    let targetY = 0;
    let currentProgress = 0;
    let initialized = false;

    const getScrollProgress = () => {
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      return Math.max(0, Math.min(1, window.scrollY / maxScroll));
    };

    const updateVisuals = (progress: number, yPx: number) => {
      const seed = seedRef.current;
      const pod = podRef.current;

      // Gentle sinusoidal drift left/right as the seed descends
      const offsetX = Math.sin(progress * Math.PI * 5) * 10;
      const tiltDeg = Math.cos(progress * Math.PI * 5) * 8;
      const emerge = Math.max(0, Math.min(1, progress / 0.05));
      const seedScale = 0.45 + 0.55 * emerge;

      if (seed) {
        seed.style.opacity = Math.max(0.25, Math.min(1, 0.35 + progress * 4)).toFixed(2);
        seed.style.transform = `translate3d(calc(-50% + ${offsetX.toFixed(1)}px), ${yPx.toFixed(
          1
        )}px, 0) scale(${seedScale.toFixed(2)}) rotate(${tiltDeg.toFixed(1)}deg)`;
      }

      if (pod) {
        const pulse = Math.sin(emerge * Math.PI) * 0.06;
        pod.style.transform = `scale(${(1 + pulse).toFixed(3)})`;
      }
    };

    const tick = () => {
      rafId = 0;
      const track = trackRef.current;
      if (!track) return;

      const progress = getScrollProgress();
      const maxTravelY = Math.max(1, track.clientHeight - 56);
      targetY = progress * maxTravelY;

      if (!initialized) {
        currentY = targetY;
        currentProgress = progress;
        initialized = true;
      }

      if (prefersReducedMotion) {
        currentY = targetY;
        currentProgress = progress;
        updateVisuals(currentProgress, currentY);
        return;
      }

      currentY += (targetY - currentY) * 0.14;
      currentProgress += (progress - currentProgress) * 0.14;
      updateVisuals(currentProgress, currentY);

      if (Math.abs(targetY - currentY) > 0.3) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const scheduleTick = () => {
      if (!rafId) rafId = requestAnimationFrame(tick);
    };

    scheduleTick();
    window.addEventListener('scroll', scheduleTick, { passive: true });
    window.addEventListener('resize', scheduleTick, { passive: true });

    return () => {
      window.removeEventListener('scroll', scheduleTick);
      window.removeEventListener('resize', scheduleTick);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed right-2 sm:right-4 top-24 bottom-8 z-30 w-12 flex flex-col items-center"
    >
      {/* Top Botanical Pod */}
      <div
        ref={podRef}
        className="w-5 h-5 rounded-full bg-[#FFF8E7]/85 border border-[#569E26]/45 shadow-sm flex items-center justify-center shrink-0"
      >
        <span className="w-2 h-2 rounded-full bg-[#569E26]" />
      </div>

      {/* Vertical Breeze Track + Gliding Seed */}
      <div ref={trackRef} className="relative flex-1 w-full">
        <div className="absolute left-1/2 -translate-x-1/2 top-0 bottom-0 w-px border-l border-dashed border-[#FFFDF5]/55" />
        <div
          ref={seedRef}
          className="absolute left-1/2 top-0 will-change-transform"
          style={{ opacity: 0.35 }}
        >
          <AppuppanTaadiSeedSVG
            className="w-11 h-14 drop-shadow-[0_0_12px_rgba(255,253,240,0.9)]"
            glow
            idSuffix="scroll-indicator"
          />
        </div>
      </div>
    </div>
  );
}
