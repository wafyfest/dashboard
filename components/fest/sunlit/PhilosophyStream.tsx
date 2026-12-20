'use client';

import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { PHILOSOPHY_PILLARS } from './festData';
import { AppuppanTaadi3D } from './AppuppanTaadi3D';
import { AppuppanTaadiSeedSVG } from './SunlitArtwork';

gsap.registerPlugin(ScrollTrigger);

const MARQUEE_ITEMS = [
  { label: '14th Edition • WSF & CIC', accent: '#E62E2D' },
  { label: '23 Wafy & 26 Wafiyya Colleges • 1,585 Participants', accent: '#569E26' },
  { label: '190 Curated Events • 3,278 Entries', accent: '#D97706' },
  { label: 'Expo: Live Art & Vibe in Values', accent: '#3F7D18' },
  { label: 'On-Stage: Dec 21–23, 2026 • Markaz Campus, Valanchery', accent: '#E62E2D' },
  { label: 'Convocation & Award Ceremony: Dec 28, 2026 • Calicut Trade Center', accent: '#569E26' },
  { label: 'ഇസ്ലാം: ലളിതം സുന്ദരം', accent: '#6E4110', ml: true },
];

const MILESTONE_PROGRESS = [0.16, 0.5, 0.84];

export function PhilosophyStream() {
  const sectionRef = useRef<HTMLElement>(null);
  const trailWrapRef = useRef<HTMLDivElement>(null);
  const trailPathRef = useRef<SVGPathElement>(null);
  const wispPathRef = useRef<SVGPathElement>(null);
  const seedFollowerRef = useRef<HTMLDivElement>(null);
  const moteRefs = useRef<(HTMLDivElement | null)[]>([]);
  const podRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // 1. Direct scroll + rAF driver for the curved wind-trail, milestone motes, and drifting Appuppan Taadi seed
    const path = trailPathRef.current;
    const wispPath = wispPathRef.current;
    const seedEl = seedFollowerRef.current;
    const trailWrap = trailWrapRef.current;

    let rafId = 0;
    let currentP = 0;
    let targetP = 0;
    let initialized = false;

    const getTargetProgress = () => {
      if (!trailWrap) return 0;
      const rect = trailWrap.getBoundingClientRect();
      const anchorY = window.innerHeight * 0.55;
      return Math.max(0, Math.min(1, (anchorY - rect.top) / Math.max(1, rect.height)));
    };

    const updateCurveVisuals = (p: number) => {
      if (!path) return;
      const length = path.getTotalLength();
      if (!length) return;

      // Position milestone fluff motes along the S-curve
      MILESTONE_PROGRESS.forEach((mp, idx) => {
        const moteEl = moteRefs.current[idx];
        if (!moteEl) return;
        const pt = path.getPointAtLength(mp * length);
        moteEl.style.left = `${(pt.x / 600) * 100}%`;
        moteEl.style.top = `${(pt.y / 880) * 100}%`;
        const passed = Math.max(0, Math.min(1, (p - (mp - 0.06)) / 0.1));
        moteEl.style.opacity = passed.toFixed(2);
        moteEl.style.transform = `translate(-50%, -50%) scale(${(0.35 + passed * 0.65).toFixed(2)})`;
      });

      path.style.strokeDasharray = `${length}`;
      path.style.strokeDashoffset = `${(length * (1 - p)).toFixed(2)}`;
      if (wispPath) {
        wispPath.style.strokeDasharray = '4 10';
        wispPath.style.opacity = '0.45';
      }

      if (seedEl) {
        const dist = Math.max(0, Math.min(length, p * length));
        const pt = path.getPointAtLength(dist);
        const nextPt = path.getPointAtLength(Math.min(length, dist + 4));
        const tangentTilt = Math.max(-22, Math.min(22, (nextPt.x - pt.x) * 3.2));
        const gentleSway = prefersReducedMotion ? 0 : Math.sin(p * Math.PI * 4) * 5;
        seedEl.style.left = `${(pt.x / 600) * 100}%`;
        seedEl.style.top = `${(pt.y / 880) * 100}%`;
        seedEl.style.transform = `translate(-50%, -58%) rotate(${(tangentTilt + gentleSway).toFixed(1)}deg)`;
      }
    };

    const tick = () => {
      rafId = 0;
      targetP = getTargetProgress();

      if (!initialized || prefersReducedMotion) {
        currentP = targetP;
        initialized = true;
        updateCurveVisuals(currentP);
        return;
      }

      const diff = targetP - currentP;
      if (Math.abs(diff) < 0.0008) {
        currentP = targetP;
        updateCurveVisuals(currentP);
        return;
      }

      currentP += diff * 0.16;
      updateCurveVisuals(currentP);
      if (document.visibilityState === 'visible') {
        rafId = requestAnimationFrame(tick);
      }
    };

    const scheduleTick = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(tick);
      }
    };

    window.addEventListener('scroll', scheduleTick, { passive: true });
    window.addEventListener('resize', scheduleTick, { passive: true });
    tick();

    // 2. GSAP ScrollTrigger for the three Seed Pod card entrance animations
    const ctx = gsap.context(() => {
      podRefs.current.forEach((pod, index) => {
        if (!pod) return;
        if (prefersReducedMotion) {
          gsap.set(pod, { opacity: 1, y: 0, scale: 1 });
          return;
        }
        gsap.fromTo(
          pod,
          {
            opacity: 0,
            y: 44,
            scale: 0.94,
          },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 1.05,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: pod,
              start: 'top 82%',
              end: 'top 50%',
              toggleActions: 'play none none reverse',
            },
            delay: index * 0.06,
          }
        );
      });
    }, sectionRef);

    // Keep ScrollTrigger aligned as fonts, images, or dynamic sections below settle
    let refreshRaf = 0;
    const scheduleRefresh = () => {
      scheduleTick();
      if (refreshRaf) cancelAnimationFrame(refreshRaf);
      refreshRaf = requestAnimationFrame(() => {
        ScrollTrigger.refresh();
      });
    };
    const ro = typeof ResizeObserver !== 'undefined' && sectionRef.current
      ? new ResizeObserver(scheduleRefresh)
      : null;
    if (ro && sectionRef.current) {
      ro.observe(sectionRef.current);
    }
    const lateRefreshTimer = setTimeout(() => {
      scheduleTick();
      ScrollTrigger.refresh();
    }, 500);

    return () => {
      window.removeEventListener('scroll', scheduleTick);
      window.removeEventListener('resize', scheduleTick);
      if (rafId) cancelAnimationFrame(rafId);
      if (refreshRaf) cancelAnimationFrame(refreshRaf);
      clearTimeout(lateRefreshTimer);
      ro?.disconnect();
      ctx.revert();
    };
  }, []);

  return (
    <section
      id="philosophy"
      ref={sectionRef}
      className="relative scroll-mt-24 pt-2 sm:pt-3 -mt-6 sm:-mt-8 pb-24 sm:pb-32 overflow-x-clip"
    >
      {/* Full-Width Left-Tilted Auto-Scrolling Marquee Band */}
      <div className="relative z-20 mb-12 sm:mb-20 -rotate-1 sm:-rotate-2 w-[108vw] -ml-[4vw] bg-[#FFF8E7]/80 backdrop-blur-md border-y border-[#FFFDF5]/85 shadow-[0_14px_36px_rgba(146,64,14,0.10)] py-3 sm:py-4 md:py-5 overflow-hidden">
        <div
          className="flex w-max items-center animate-ticker"
          style={{ animationDuration: '56s' }}
        >
          {[0, 1].map((dup) => (
            <div key={dup} className="flex items-center gap-4 sm:gap-6 pr-4 sm:pr-6 shrink-0" aria-hidden={dup === 1}>
              {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
                <React.Fragment key={`${dup}-${idx}`}>
                  <span
                    className={`inline-flex items-center gap-2 text-[11px] sm:text-xs md:text-sm font-bold tracking-wide whitespace-nowrap ${item.ml ? 'font-malayalam' : 'font-body uppercase'
                      }`}
                    style={{ color: item.accent }}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />
                    {item.label}
                  </span>
                  <span className="text-[#9A5B13]/40 text-xs">✦</span>
                </React.Fragment>
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 relative">
        {/* Section Header + Wind Stream */}
        <div className="relative">
          <div className="text-center max-w-2xl mx-auto mb-16 sm:mb-24 relative z-20">
            <span className="inline-block px-3.5 py-1 rounded-full bg-[#FFF8E7]/70 backdrop-blur-sm border border-[#569E26]/30 text-[11px] font-body font-bold uppercase tracking-widest text-[#3F7D18] mb-3">
              The Philosophy Stream
            </span>
            <h2 className="font-malayalam font-bold text-2xl sm:text-4xl text-[#2D1B06] leading-snug">
              ഇസ്‌ലാം: ലളിതം സുന്ദരം
            </h2>
            <p className="mt-3 font-body text-sm sm:text-base text-[#4A2C0A]/90">
              Follow the drifting Appuppan Taadi across the sunlit sky as three seed pods unfurl the gentle essence of Islam&apos;s artistic worldview.
            </p>
          </div>

          {/* Drifting Appuppan Taadi Wind-Trail & Seed Follower (Desktop/Tablet only) */}
          <div
            ref={trailWrapRef}
            aria-hidden="true"
            className="hidden md:block pointer-events-none absolute left-1/2 -translate-x-1/2 top-52 bottom-8 w-full max-w-3xl z-30"
          >
            <svg
              viewBox="0 0 600 880"
              fill="none"
              preserveAspectRatio="none"
              className="w-full h-full"
            >
              {/* Subtle dashed breeze guide */}
              <path
                ref={wispPathRef}
                d="M300 0 C430 110, 440 210, 290 310 C140 410, 150 530, 310 630 C450 720, 410 810, 295 880"
                stroke="#FFF8E7"
                strokeOpacity="0.4"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              {/* Delicate luminous wind-stream ribbon */}
              <path
                ref={trailPathRef}
                d="M300 0 C430 110, 440 210, 290 310 C140 410, 150 530, 310 630 C450 720, 410 810, 295 880"
                stroke="#FFFDF5"
                strokeOpacity="0.88"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>

            {/* Milestone pollen / fluff sparkles left behind as the seed drifts */}
            {MILESTONE_PROGRESS.map((_, idx) => (
              <div
                key={idx}
                ref={(el) => {
                  moteRefs.current[idx] = el;
                }}
                className="absolute w-3.5 h-3.5 rounded-full bg-[#FFFDF5] shadow-[0_0_16px_4px_rgba(255,248,231,0.85)] ring-4 ring-[#FFF8E7]/35"
                style={{ opacity: 0, transform: 'translate(-50%, -50%) scale(0.3)' }}
              />
            ))}

            {/* Leading 3D Appuppan Taadi seed gliding along the scroll path */}
            <div
              ref={seedFollowerRef}
              className="absolute z-30 will-change-transform flex items-center justify-center"
              style={{ left: '50%', top: '0%', transform: 'translate(-50%, -58%)' }}
            >
              <div className="absolute w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-[#FFFDF5]/35 blur-md pointer-events-none" />
              <AppuppanTaadi3D
                hairCount={700}
                cameraDistance={26}
                autoRotateSpeed={0.008}
                className="w-32 h-36 sm:w-44 sm:h-48"
              />
            </div>
          </div>

          {/* Three Floating Seed Pods */}
          <div className="relative z-20 space-y-12 md:space-y-20">
            {PHILOSOPHY_PILLARS.map((pillar, idx) => {
              const isRight = idx % 2 === 1;
              return (
                <div
                  key={pillar.id}
                  ref={(el) => {
                    podRefs.current[idx] = el;
                  }}
                  className={`flex ${isRight ? 'md:justify-end' : 'md:justify-start'} justify-center`}
                >
                  <div className="group relative w-full max-w-md rounded-[2.2rem] bg-[#FFF8E7]/72 backdrop-blur-md border border-[#FFFDF5]/80 p-6 sm:p-8 shadow-[0_18px_45px_rgba(146,64,14,0.12)] hover:shadow-[0_24px_55px_rgba(146,64,14,0.18)] transition-all duration-500 hover:-translate-y-1.5">
                    {/* Floating Seed Crest */}
                    <div className="flex items-start justify-between gap-4 mb-4">
                      <div>
                        <span
                          className="inline-block text-[11px] font-body font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-[#FFFDF5]/80 mb-2"
                          style={{ color: pillar.accent }}
                        >
                          0{idx + 1} • Seed Pod
                        </span>
                        <h3 className="font-display font-bold text-2xl sm:text-3xl text-[#2D1B06]">
                          {pillar.titleEn}
                        </h3>
                        <p className="font-malayalam text-base font-semibold text-[#6E4110]">
                          {pillar.titleMl}
                        </p>
                      </div>
                      <div className="shrink-0 w-14 h-16 sm:w-16 sm:h-18 rounded-2xl bg-[#FFB800]/25 border border-[#FFFDF5]/70 overflow-hidden flex items-center justify-center p-1 group-hover:scale-110 transition-transform duration-500">
                        <AppuppanTaadiSeedSVG
                          className="w-full h-full drop-shadow-[0_2px_8px_rgba(255,253,240,0.8)]"
                          glow
                          idSuffix={`pillar-${pillar.id}`}
                        />
                      </div>
                    </div>

                    <p className="font-body text-xs font-bold uppercase tracking-wider text-[#9A5B13] mb-2">
                      {pillar.subtitle}
                    </p>
                    <p className="font-body text-sm text-[#4A2C0A] leading-relaxed">
                      {pillar.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
