'use client';

import React, { useEffect, useRef } from 'react';
import { AppuppanTaadi3D } from './AppuppanTaadi3D';

/**
 * Replaces the native browser scrollbar on the home page with a Dandelion-Clock
 * Section Bloom: a branch-anchored Calotropis pod at the top and a delicate
 * dashed wind-stitch flight path that fades softly at the bottom.
 */
export function ScrollSeedIndicator() {
  const trackRef = useRef<HTMLDivElement>(null);
  const progressPathRef = useRef<SVGPathElement>(null);
  const podRef = useRef<HTMLDivElement>(null);
  const podImgRef = useRef<HTMLImageElement>(null);
  const seedRef = useRef<HTMLDivElement>(null);

  const handlePodClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const podEl = podRef.current;
    if (!podEl) return;
    const rect = podEl.getBoundingClientRect();
    // Mouth of the Calotropis pod where the seeds emerge
    const originX = rect.left + rect.width * 0.42;
    const originY = rect.top + rect.height * 0.72;
    window.dispatchEvent(
      new CustomEvent('appuppan:burst', {
        detail: { x: originX, y: originY, count: 7 },
      })
    );

    const img = podImgRef.current;
    if (img) {
      img.animate(
        [
          { transform: 'scale(1) rotate(0deg)' },
          { transform: 'scale(1.07) rotate(-4deg)' },
          { transform: 'scale(0.97) rotate(2deg)' },
          { transform: 'scale(1) rotate(0deg)' },
        ],
        { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      );
    }
  };

  useEffect(() => {
    const htmlEl = document.documentElement;
    htmlEl.classList.add('no-scrollbar');

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let currentY = 0;
    let targetY = 0;
    let fallTime = 0;
    let initialized = false;

    const getScrollProgress = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      return Math.max(0, Math.min(1, window.scrollY / maxScroll));
    };

    const updateVisuals = (smoothedProgress: number, yPx: number, tiltDeg: number) => {
      const track = trackRef.current;
      const progressPath = progressPathRef.current;
      const seed = seedRef.current;
      const pod = podRef.current;

      let offsetX = 0;

      if (progressPath) {
        const totalLen = progressPath.getTotalLength();
        progressPath.style.clipPath = `inset(0 0 ${((1 - smoothedProgress) * 100).toFixed(2)}% 0)`;
        if (totalLen > 0 && track) {
          const pt = progressPath.getPointAtLength(smoothedProgress * totalLen);
          offsetX = (pt.x - 60) * (track.clientWidth / 120);
        }
      }

      // Smooth emergence from inside the pod (0% -> 5.5% scroll) and tucking back in at top
      const emergeRaw = Math.max(0, Math.min(1, smoothedProgress / 0.055));
      const emerge = emergeRaw * emergeRaw * (3 - 2 * emergeRaw);
      const seedOpacity = Math.max(0, Math.min(1, smoothedProgress / 0.025));
      const seedScale = 0.35 + 0.65 * emerge;
      const tuckOffsetY = (1 - emerge) * -22;

      if (seed) {
        seed.style.opacity = seedOpacity.toFixed(3);
        seed.style.transform = `translate3d(calc(-50% + ${offsetX.toFixed(1)}px), ${(yPx + tuckOffsetY).toFixed(1)}px, 0) translateY(-50%) scale(${seedScale.toFixed(3)}) rotate(${tiltDeg.toFixed(1)}deg)`;
      }

      if (pod) {
        // Pod gently pulses open as the seed emerges, then settles
        const pulse = Math.sin(emergeRaw * Math.PI) * 0.055;
        const detached = Math.min(1, smoothedProgress * 12);
        pod.style.transform = `scale(${(1 + pulse - detached * 0.04).toFixed(3)})`;
        pod.style.opacity = `${(1 - detached * 0.14).toFixed(2)}`;
      }
    };

    const tick = () => {
      rafId = 0;
      const track = trackRef.current;
      if (!track) return;

      const progress = getScrollProgress();
      const trackHeight = track.clientHeight;
      // Stop ~44px above the bottom of the track so the entire 3D seed remains inside the viewport at 100%
      const maxTravelY = Math.max(1, trackHeight - 44);
      targetY = progress * maxTravelY;

      if (!initialized) {
        currentY = targetY;
        initialized = true;
      }

      if (prefersReducedMotion) {
        currentY = targetY;
        updateVisuals(progress, currentY, 0);
        return;
      }

      // Smooth parachute-like damping toward scroll target along the wind-stitch path
      const diffY = targetY - currentY;
      currentY += diffY * 0.1;
      const smoothedProgress = Math.max(0, Math.min(1, currentY / Math.max(1, trackHeight)));
      const velocity = (progress - smoothedProgress) * 120;
      fallTime += 0.025;

      const settled = Math.abs(diffY) < 0.35;
      if (settled) {
        currentY = targetY;
      }

      const bobY = settled ? 0 : Math.sin(fallTime * 1.5) * 1.5;
      const curveSlopeTilt = Math.cos(smoothedProgress * Math.PI * 2) * 5;
      const tilt = settled
        ? curveSlopeTilt
        : Math.max(
          -22,
          Math.min(22, Math.sin(fallTime * 1.1 + smoothedProgress * Math.PI * 2) * 8 - velocity * 5 + curveSlopeTilt)
        );
      const clampedY = Math.max(0, Math.min(trackHeight, currentY + bobY));

      updateVisuals(smoothedProgress, clampedY, tilt);

      if (!settled && document.visibilityState === 'visible') {
        rafId = requestAnimationFrame(tick);
      }
    };

    const syncLoop = () => {
      if (document.visibilityState === 'visible' && !rafId) {
        rafId = requestAnimationFrame(tick);
      } else if (document.visibilityState !== 'visible' && rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onScroll = () => {
      if (prefersReducedMotion) {
        tick();
      } else if (!rafId && document.visibilityState === 'visible') {
        rafId = requestAnimationFrame(tick);
      }
    };

    tick();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    document.addEventListener('visibilitychange', syncLoop);

    return () => {
      htmlEl.classList.remove('no-scrollbar');
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      document.removeEventListener('visibilitychange', syncLoop);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  const scrubToClientY = (clientY: number) => {
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    window.scrollTo({ top: ratio * maxScroll, behavior: 'auto' });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    scrubToClientY(e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1) return;
    scrubToClientY(e.clientY);
  };

  // Expressive sweeping S-curve starting directly under the hanging seeds in the pod mouth
  const mainWindCurve =
    'M -18 0 C -26 165, 88 330, 56 500 C 14 670, 102 830, 60 1000';
  // Companion dotted breeze thread weaving across the main path with tiny endpoint motes
  const echoWindCurve =
    'M -22 22 C -20 195, 80 315, 76 465 M 32 560 C 12 700, 96 815, 70 935';

  return (
    <div
      aria-hidden="true"
      className="fixed right-0 sm:right-2 md:right-3 top-0 bottom-2 sm:bottom-3 z-[5] sm:z-30 w-10 sm:w-24 md:w-28 flex flex-col items-center pointer-events-none"
    >
      {/* Top Calotropis branch, leaves & pod artwork anchored flush to the top-right corner */}
      <div
        ref={podRef}
        onClick={handlePodClick}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handlePodClick(e as unknown as React.MouseEvent<HTMLDivElement>);
          }
        }}
        title="Click to release Appuppan Taadi seeds!"
        aria-label="Release Appuppan Taadi seeds from pod"
        className="relative z-20 shrink-0 flex items-center justify-end w-full -mt-1 -mr-2 sm:-mr-5 md:-mr-6 transition-transform duration-300 origin-top-right pointer-events-auto cursor-pointer group"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={podImgRef}
          src="/images/calotropis-pod.png"
          alt=""
          draggable={false}
          className="w-24 sm:w-52 md:w-64 max-w-none h-auto select-none pointer-events-none drop-shadow-[0_4px_12px_rgba(120,53,15,0.2)] transition-transform duration-200 group-hover:scale-[1.03]"
        />
      </div>

      {/* Dual-strand sweeping wind-stitch flight track */}
      <div
        ref={trackRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        className="relative z-10 -mt-4 sm:-mt-6 flex-1 min-h-0 w-full flex justify-center pointer-events-none sm:pointer-events-auto sm:cursor-pointer sm:touch-none"
      >
        <svg
          viewBox="0 0 120 1000"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full overflow-visible drop-shadow-[0_1px_2px_rgba(146,64,14,0.18)]"
        >
          <defs>
            <linearGradient id="windGuideGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFDF5" stopOpacity="0.46" />
              <stop offset="80%" stopColor="#FFFDF5" stopOpacity="0.46" />
              <stop offset="100%" stopColor="#FFFDF5" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="windStitchGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFDF5" stopOpacity="0.92" />
              <stop offset="78%" stopColor="#FFFDF5" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#FFFDF5" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Companion fine dotted breeze thread */}
          <path
            d={echoWindCurve}
            fill="none"
            stroke="url(#windGuideGrad)"
            strokeWidth="1.4"
            strokeDasharray="2 7"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />

          {/* Subtle unvisited main dashed flight guide */}
          <path
            d={mainWindCurve}
            fill="none"
            stroke="url(#windGuideGrad)"
            strokeWidth="1.9"
            strokeDasharray="6 8"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />

          {/* Active wind-stitch trail drawn behind the falling seed */}
          <path
            ref={progressPathRef}
            d={mainWindCurve}
            fill="none"
            stroke="url(#windStitchGrad)"
            strokeWidth="2.4"
            strokeDasharray="6 8"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            style={{ clipPath: 'inset(0 0 100% 0)' }}
          />

          {/* Tiny floating pollen dots at the ends of the companion breeze arcs */}
          <circle cx="76" cy="465" r="2.2" fill="#FFFDF5" fillOpacity="0.8" />
          <circle cx="70" cy="935" r="2.2" fill="#FFFDF5" fillOpacity="0.8" />
        </svg>

        {/* Falling 3D Appuppan Taadi seed synced to the S-curve */}
        <div
          ref={seedRef}
          className="absolute top-0 left-1/2 pointer-events-none will-change-transform"
          style={{ transform: 'translate3d(-50%, 0px, 0) translateY(-50%)' }}
        >
          <div className="relative flex items-center justify-center">
            <div className="absolute w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#FFFBEB]/15 blur-md pointer-events-none" />
            <AppuppanTaadi3D
              hairCount={550}
              cameraDistance={26}
              autoRotateSpeed={0.008}
              className="w-16 h-20 sm:w-20 sm:h-24 md:w-22 md:h-26"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
