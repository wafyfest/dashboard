'use client';

import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { PHILOSOPHY_PILLARS } from './festData';
import { AppuppanTaadiSeedSVG } from './SunlitArtwork';

gsap.registerPlugin(ScrollTrigger);

export function PhilosophyStream() {
  const sectionRef = useRef<HTMLElement>(null);
  const vinePathRef = useRef<SVGPathElement>(null);
  const podRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const ctx = gsap.context(() => {
      const path = vinePathRef.current;
      if (path) {
        const length = path.getTotalLength();
        gsap.set(path, {
          strokeDasharray: length,
          strokeDashoffset: length,
        });

        gsap.to(path, {
          strokeDashoffset: 0,
          ease: 'none',
          scrollTrigger: {
            trigger: sectionRef.current,
            start: 'top 75%',
            end: 'bottom 70%',
            scrub: 1.2,
          },
        });
      }

      podRefs.current.forEach((pod, index) => {
        if (!pod) return;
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

    return () => ctx.revert();
  }, []);

  return (
    <section
      id="philosophy"
      ref={sectionRef}
      className="relative py-24 sm:py-32 px-4 sm:px-6 overflow-hidden"
    >
      <div className="max-w-5xl mx-auto relative">
        {/* Section Header */}
        <div className="text-center max-w-2xl mx-auto mb-16 sm:mb-24 relative z-20">
          <span className="inline-block px-3.5 py-1 rounded-full bg-[#FFF8E7]/70 backdrop-blur-sm border border-[#569E26]/30 text-[11px] font-body font-bold uppercase tracking-widest text-[#3F7D18] mb-3">
            The Philosophy Stream
          </span>
          <h2 className="font-display font-bold text-3xl sm:text-5xl text-[#2D1B06] leading-tight">
            Lalitham Sundaram
          </h2>
          <p className="font-malayalam text-base sm:text-lg font-medium text-[#5C3811] mt-1">
            ലാളിത്യം • സൗഹാർദ്ദം • സൗന്ദര്യം
          </p>
          <p className="mt-3 font-body text-sm sm:text-base text-[#4A2C0A]/90">
            Follow the living green vine across the sunlit sky—three seed pods unfurl the gentle essence of Islam’s artistic worldview.
          </p>
        </div>

        {/* Winding Green Vine SVG Path (Desktop & Tablet) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-36 bottom-8 w-full max-w-3xl z-10 hidden md:block"
        >
          <svg
            viewBox="0 0 600 880"
            fill="none"
            preserveAspectRatio="none"
            className="w-full h-full"
          >
            <path
              ref={vinePathRef}
              d="M300 0 C430 110, 440 210, 290 310 C140 410, 150 530, 310 630 C450 720, 410 810, 295 880"
              stroke="#569E26"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
          </svg>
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
                    <div className="shrink-0 w-12 h-14 rounded-2xl bg-[#FFB800]/25 border border-[#FFFDF5]/70 flex items-center justify-center group-hover:scale-110 transition-transform duration-500">
                      <AppuppanTaadiSeedSVG className="w-9 h-11" glow idSuffix={`pod-${pillar.id}`} />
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
    </section>
  );
}
