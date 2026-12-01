'use client';

import { useEffect, useRef } from 'react';

export interface WindVector {
  /** Normalized cursor X in viewport (0..1) */
  x: number;
  /** Normalized cursor Y in viewport (0..1) */
  y: number;
  /** Pixel X in viewport */
  px: number;
  /** Pixel Y in viewport */
  py: number;
  /** Smoothed horizontal air current velocity */
  vx: number;
  /** Smoothed vertical air current velocity */
  vy: number;
  /** Mobile tilt X (-1..1) */
  tiltX: number;
  /** Mobile tilt Y (-1..1) */
  tiltY: number;
  /** Whether pointer is currently active inside viewport */
  active: boolean;
}

/**
 * Custom hook providing 60fps air-current physics from cursor velocity and mobile device tilt.
 * Uses a mutable ref to avoid React re-renders on pointer movement; consumers read `windRef.current`
 * inside their own requestAnimationFrame loop.
 */
export function useWindPhysics() {
  const windRef = useRef<WindVector>({
    x: 0.5,
    y: 0.5,
    px: typeof window !== 'undefined' ? window.innerWidth * 0.5 : 600,
    py: typeof window !== 'undefined' ? window.innerHeight * 0.5 : 400,
    vx: 0,
    vy: 0,
    tiltX: 0,
    tiltY: 0,
    active: false,
  });

  useEffect(() => {
    let lastX = window.innerWidth * 0.5;
    let lastY = window.innerHeight * 0.5;
    let rafId = 0;

    const handlePointerMove = (e: PointerEvent) => {
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      const w = windRef.current;
      w.px = e.clientX;
      w.py = e.clientY;
      w.x = e.clientX / Math.max(1, window.innerWidth);
      w.y = e.clientY / Math.max(1, window.innerHeight);
      // Gentle air impulse with clamped peak so motion never snaps
      w.vx = Math.max(-18, Math.min(18, w.vx * 0.65 + dx * 0.35));
      w.vy = Math.max(-18, Math.min(18, w.vy * 0.65 + dy * 0.35));
      w.active = true;
    };

    const handlePointerLeave = () => {
      windRef.current.active = false;
    };

    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (e.gamma === null || e.beta === null) return;
      // Map gentle tilt (-30..30 deg) to (-1..1)
      windRef.current.tiltX = Math.max(-1, Math.min(1, e.gamma / 30));
      windRef.current.tiltY = Math.max(-1, Math.min(1, (e.beta - 35) / 30));
    };

    // High air-resistance decay loop
    const decay = () => {
      const w = windRef.current;
      w.vx *= 0.92;
      w.vy *= 0.92;
      if (Math.abs(w.vx) < 0.01) w.vx = 0;
      if (Math.abs(w.vy) < 0.01) w.vy = 0;
      rafId = requestAnimationFrame(decay);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeave);
    window.addEventListener('deviceorientation', handleOrientation, { passive: true });
    rafId = requestAnimationFrame(decay);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('mouseleave', handlePointerLeave);
      window.removeEventListener('deviceorientation', handleOrientation);
      cancelAnimationFrame(rafId);
    };
  }, []);

  return windRef;
}
