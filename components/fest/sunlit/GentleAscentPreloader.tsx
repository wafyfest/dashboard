'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { AppuppanTaadi3D } from './AppuppanTaadi3D';

const PRELOADER_SESSION_KEY = 'wsf_preloader_seen';

interface GentleAscentPreloaderProps {
  onComplete: () => void;
}

const EASE_SILK: [number, number, number, number] = [0.22, 1, 0.36, 1];

const POLLEN_PARTICLES = Array.from({ length: 20 }, (_, i) => {
  const angle = (i / 20) * Math.PI * 2;
  const dist = 42 + (i % 5) * 26;
  return {
    id: i,
    dx: Math.cos(angle) * dist,
    dy: Math.sin(angle) * (dist * 0.72) - 42,
    size: 3 + (i % 4) * 2,
    delay: (i % 6) * 0.07,
  };
});

type Phase = 'showing' | 'exiting' | 'done';

export function GentleAscentPreloader({ onComplete }: GentleAscentPreloaderProps) {
  const [phase, setPhase] = useState<Phase>('showing');
  const [touched, setTouched] = useState(false);
  const [seedReady, setSeedReady] = useState(false);

  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const seedGlideRef = useRef<HTMLDivElement>(null);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [exitTarget, setExitTarget] = useState<{ x: number; y: number }>({ x: 0, y: -140 });

  const triggerExit = useCallback(() => {
    const targetEl = document.querySelector('[data-hero-emblem]');
    const seedEl = seedGlideRef.current;
    if (targetEl && seedEl) {
      const tRect = targetEl.getBoundingClientRect();
      const sRect = seedEl.getBoundingClientRect();
      setExitTarget({
        x: tRect.left + tRect.width / 2 - (sRect.left + sRect.width / 2),
        y: tRect.top + tRect.height / 2 - (sRect.top + sRect.height / 2),
      });
    }
    setPhase((prev) => {
      if (prev === 'exiting' || prev === 'done') return prev;
      return 'exiting';
    });
    onCompleteRef.current();
    try {
      sessionStorage.setItem(PRELOADER_SESSION_KEY, '1');
      document.documentElement.dataset.preloaderSeen = '1';
    } catch {
      // Ignore storage errors in restricted browsing contexts
    }
    if (!exitTimerRef.current) {
      exitTimerRef.current = setTimeout(() => {
        setPhase('done');
      }, 700);
    }
  }, []);

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let alreadySeen = document.documentElement.dataset.preloaderSeen === '1';
    if (!alreadySeen) {
      try {
        alreadySeen = sessionStorage.getItem(PRELOADER_SESSION_KEY) === '1';
      } catch {
        // Ignore storage errors and skip preloader
        alreadySeen = true;
      }
    }

    if (alreadySeen || prefersReducedMotion) {
      setPhase('done');
      onCompleteRef.current();
      return;
    }

    // Safety fallback in case WebGL takes longer than 350ms
    const fallbackTimer = setTimeout(() => setSeedReady(true), 350);
    return () => clearTimeout(fallbackTimer);
  }, []);

  useEffect(() => {
    if (phase !== 'showing' || !seedReady) return;

    const touchTimer = setTimeout(() => setTouched(true), 1200);
    const doneTimer = setTimeout(() => {
      triggerExit();
    }, 2600);

    // Continuous 60fps parametric parachute glide starting only after WebGL first frame is ready
    let rafId = 0;
    const startMs = performance.now();
    const glide = (nowMs: number) => {
      const el = seedGlideRef.current;
      if (el) {
        const t = (nowMs - startMs) / 1000;
        const p = Math.min(1, t / 1.85);
        const u = 1 - Math.pow(1 - p, 3);
        const vw = window.innerWidth;
        const vh = window.innerHeight;

        const baseX = (1 - u) * (vw * 0.16) - Math.sin(u * Math.PI) * (vw * 0.05);
        const baseY = (-0.32 + 0.38 * u) * vh;
        const idleBobY = Math.sin(t * 1.8) * 5;
        const idleSwayDeg = (1 - u) * -14 + Math.sin(t * 1.4) * 5;
        const scale = 0.72 + 0.28 * u;

        el.style.opacity = Math.min(1, t / 0.25).toFixed(3);
        el.style.transform = `translate3d(${baseX.toFixed(1)}px, ${(baseY + idleBobY).toFixed(1)}px, 0) rotate(${idleSwayDeg.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
      }
      rafId = requestAnimationFrame(glide);
    };
    rafId = requestAnimationFrame(glide);

    return () => {
      clearTimeout(touchTimer);
      clearTimeout(doneTimer);
      cancelAnimationFrame(rafId);
    };
  }, [phase, seedReady, triggerExit]);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
    };
  }, []);

  if (phase === 'done') {
    return null;
  }

  const isExiting = phase === 'exiting';

  return (
    <motion.div
      key="gentle-ascent-preloader"
      data-preloader-overlay
      initial={{ opacity: 1, scale: 1 }}
      animate={isExiting ? { opacity: 0, scale: 1.03 } : { opacity: 1, scale: 1 }}
      transition={{ duration: 0.65, ease: EASE_SILK }}
      className={`fixed inset-0 z-[60] flex flex-col items-center justify-center overflow-hidden backdrop-blur-md will-change-[opacity,transform] ${isExiting ? 'pointer-events-none' : ''
        }`}
      style={{
        background:
          'linear-gradient(180deg, rgba(255, 210, 63, 0.72) 0%, rgba(255, 184, 0, 0.74) 50%, rgba(255, 152, 0, 0.78) 100%)',
      }}
    >
      {/* Breathing morning sunbeam halo */}
      <motion.div
        initial={{ scale: 0.85, opacity: 0.45 }}
        animate={
          isExiting
            ? { scale: 1.5, opacity: 0 }
            : { scale: [0.85, 1.08, 1], opacity: [0.45, 0.72, 0.6] }
        }
        transition={{ duration: isExiting ? 0.65 : 2.4, ease: EASE_SILK }}
        className="pointer-events-none absolute -top-24 -left-24 w-[520px] h-[520px] rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(255,250,220,0.92) 0%, transparent 70%)',
        }}
      />

      {/* Smooth 60fps parachute glide of the 3D Appuppan Taadi seed */}
      <motion.div
        animate={
          isExiting
            ? { x: exitTarget.x, y: exitTarget.y, scale: 0.65, opacity: 0 }
            : { x: 0, y: 0, scale: 1, opacity: 1 }
        }
        transition={{ duration: 0.65, ease: EASE_SILK }}
        className="relative z-20"
      >
        <div
          ref={seedGlideRef}
          className="will-change-[transform,opacity]"
          style={{ opacity: 0 }}
        >
          <AppuppanTaadi3D
            hairCount={900}
            cameraDistance={24}
            autoRotateSpeed={0.014}
            onReady={() => setSeedReady(true)}
            className="w-40 h-44 sm:w-48 sm:h-52"
          />
        </div>
      </motion.div>

      {/* Expanding sunlit ripple & rising golden pollen motes */}
      {touched && !isExiting && (
        <div className="pointer-events-none absolute left-1/2 top-[56%] -translate-x-1/2 -translate-y-1/2 z-10">
          <motion.div
            initial={{ scale: 0.15, opacity: 0.85 }}
            animate={{ scale: 4.2, opacity: 0 }}
            transition={{ duration: 1.35, ease: EASE_SILK }}
            className="w-28 h-28 -ml-14 -mt-14 rounded-full border-2 border-[#FFF8E7]/85 bg-[#FFF3C4]/25"
          />
          <motion.div
            initial={{ scale: 0.2, opacity: 0.6 }}
            animate={{ scale: 3.1, opacity: 0 }}
            transition={{ duration: 1.2, delay: 0.14, ease: EASE_SILK }}
            className="w-28 h-28 -ml-14 -mt-14 rounded-full border border-[#FFFDF5]/70"
          />
          {POLLEN_PARTICLES.map((p) => (
            <motion.span
              key={p.id}
              initial={{ x: 0, y: 0, opacity: 0, scale: 0.4 }}
              animate={{
                x: p.dx,
                y: p.dy,
                opacity: [0, 0.95, 0],
                scale: [0.4, 1, 0.25],
              }}
              transition={{
                duration: 1.25,
                delay: p.delay,
                ease: EASE_SILK,
              }}
              style={{ width: p.size, height: p.size }}
              className="absolute rounded-full bg-[#FFFDF2] shadow-[0_0_12px_#FFF8E7]"
            />
          ))}
        </div>
      )}

      {/* Poetic title & minimal progress hairline */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={isExiting ? { opacity: 0, y: -8 } : { opacity: 1, y: 0 }}
        transition={{ duration: isExiting ? 0.35 : 0.75, delay: isExiting ? 0 : 0.25, ease: EASE_SILK }}
        className="absolute bottom-14 z-20 text-center px-6 flex flex-col items-center"
      >
        <p className="font-malayalam text-sm sm:text-base font-semibold text-[#3D2409]/90 tracking-wide">
          ഇസ്ലാം: ലളിതം സുന്ദരം
        </p>
        <p className="font-display italic text-lg sm:text-xl text-[#3D2409]/80 mt-0.5">
          14th State Wafy Wafiyya Arts Fest
        </p>
        <div className="mt-3 w-28 h-[2px] rounded-full bg-[#3D2409]/15 overflow-hidden">
          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 2.35, ease: 'linear' }}
            className="h-full w-full origin-left bg-gradient-to-r from-[#FFFDF5] via-[#E62E2D] to-[#FF6B1A]"
          />
        </div>
      </motion.div>

      <motion.button
        type="button"
        initial={{ opacity: 0 }}
        animate={{ opacity: isExiting ? 0 : 1 }}
        transition={{ duration: 0.4, delay: isExiting ? 0 : 0.4 }}
        onClick={triggerExit}
        className="absolute bottom-6 right-6 z-20 px-3.5 py-1.5 rounded-full text-xs font-body font-semibold text-[#3D2409]/85 bg-[#FFF8E7]/60 hover:bg-[#FFF8E7]/90 backdrop-blur-sm border border-[#FFFDF5]/50 transition-colors cursor-pointer"
      >
        Enter Fest →
      </motion.button>
    </motion.div>
  );
}
