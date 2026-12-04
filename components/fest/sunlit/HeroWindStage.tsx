'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Calendar, MapPin, ArrowDown, Sparkles, Camera } from 'lucide-react';
import { useFest } from '@/lib/context/FestContext';
import { AppuppanTaadiField } from './AppuppanTaadiField';

interface HeroWindStageProps {
  ready: boolean;
}

const EASE_GENTLE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function HeroWindStage({ ready }: HeroWindStageProps) {
  const { festSettings } = useFest();
  const [countdown, setCountdown] = useState({
    days: 14,
    hours: 8,
    minutes: 42,
    seconds: 19,
  });

  useEffect(() => {
    // Target fest opening: 14 days from initial render or configured date in future
    const target = new Date('2026-12-15T09:00:00+05:30').getTime();
    const update = () => {
      const now = Date.now();
      const diff = Math.max(0, target - now);
      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
      const minutes = Math.floor((diff / (1000 * 60)) % 60);
      const seconds = Math.floor((diff / 1000) % 60);
      setCountdown({ days, hours, minutes, seconds });
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, []);

  const reveal = ready ? { opacity: 1, y: 0, filter: 'blur(0px)' } : { opacity: 0, y: 18, filter: 'blur(6px)' };

  return (
    <section
      id="hero"
      className="relative min-h-[100svh] flex flex-col items-center justify-center pt-28 pb-20 px-4 sm:px-6 overflow-hidden"
    >
      {/* Interactive Cursor-Wind Appuppan Taadi Seeds */}
      <AppuppanTaadiField />

      <div className="relative z-20 max-w-4xl mx-auto text-center flex flex-col items-center">
        {/* Official Appuppan Taadi Festival Emblem */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9, y: 16 }}
          animate={ready ? { opacity: 1, scale: 1, y: 0 } : { opacity: 0, scale: 0.9, y: 16 }}
          transition={{ duration: 1.0, ease: EASE_GENTLE }}
          className="relative mb-6"
        >
          <motion.div
            animate={{ y: [-6, 6, -6], rotate: [-1.5, 1.5, -1.5] }}
            transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
            className="relative w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-[#FFF8E7]/70 backdrop-blur-md border border-[#FFFDF5]/80 shadow-[0_14px_45px_rgba(180,90,10,0.22)] flex items-center justify-center p-4"
          >
            <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-[#FFB800]/25 via-transparent to-[#FFFDF5]/60 pointer-events-none" />
            <Image
              src="/images/fest-emblem.png"
              alt="Official Appuppan Taadi Festival Emblem"
              width={96}
              height={96}
              priority
              className="w-full h-full object-contain drop-shadow-[0_4px_12px_rgba(146,64,14,0.18)]"
            />
          </motion.div>
        </motion.div>

        {/* Malayalam / English Theme Pill */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={reveal}
          transition={{ duration: 0.9, delay: 0.12, ease: EASE_GENTLE }}
          className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#FFF8E7]/70 backdrop-blur-md border border-[#F59E0B]/30 shadow-sm mb-5"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#E62E2D]" />
          <span className="font-malayalam text-xs sm:text-sm font-semibold text-[#3D2409]">
            ഇസ്ലാം: ലളിതം സുന്ദരം
          </span>
          <span className="text-[#9A5B13]/50">|</span>
          <span className="font-display italic text-sm sm:text-base font-semibold text-[#5C3811]">
            Islam Lalitham Sundaram
          </span>
        </motion.div>

        {/* Main Hero Title */}
        <motion.h1
          initial={{ opacity: 0, y: 18 }}
          animate={reveal}
          transition={{ duration: 1.0, delay: 0.22, ease: EASE_GENTLE }}
          className="font-display font-bold text-4xl sm:text-6xl md:text-7xl tracking-tight text-[#2D1B06] leading-[1.03] drop-shadow-[0_2px_18px_rgba(255,248,231,0.55)]"
        >
          {festSettings.fest_name || 'WAFY STATE ARTS FEST 2026'}
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 14 }}
          animate={reveal}
          transition={{ duration: 0.9, delay: 0.34, ease: EASE_GENTLE }}
          className="mt-4 max-w-2xl font-body text-sm sm:text-base text-[#4A2C0A] leading-relaxed"
        >
          Drifting like <em className="font-display text-lg font-semibold text-[#2D1B06]">Appuppan Taadi</em> across Kerala’s 25+ Wafy &amp; Wafiyya campuses—celebrating gentle grace, sacred artistry, and effortless harmony.
        </motion.p>

        {/* Dates, Venue & Live Countdown Capsule */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={reveal}
          transition={{ duration: 0.9, delay: 0.46, ease: EASE_GENTLE }}
          className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3"
        >
          <div className="inline-flex flex-wrap items-center justify-center gap-3 px-4 py-2.5 rounded-full bg-[#FFF8E7]/75 backdrop-blur-md border border-[#F59E0B]/30 text-xs font-body font-semibold text-[#3D2409] shadow-sm">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#E62E2D]" />
              Dec 15–19, 2026
            </span>
            <span className="text-[#9A5B13]/40">•</span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#569E26]" />
              Wafa Campus, Pang South, Malappuram
            </span>
          </div>

          {/* Live Countdown Capsule */}
          <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-[#FFFDF5]/80 backdrop-blur-md border border-[#E62E2D]/25 shadow-sm">
            {[
              { label: 'D', val: countdown.days },
              { label: 'H', val: countdown.hours },
              { label: 'M', val: countdown.minutes },
              { label: 'S', val: countdown.seconds },
            ].map((unit, idx) => (
              <React.Fragment key={unit.label}>
                <div className="flex items-baseline gap-0.5">
                  <span className="font-body font-extrabold text-sm tabular-nums text-[#E62E2D]">
                    {String(unit.val).padStart(2, '0')}
                  </span>
                  <span className="font-body text-[10px] font-bold text-[#78440E]">
                    {unit.label}
                  </span>
                </div>
                {idx < 3 && <span className="text-[#9A5B13]/35 text-xs">:</span>}
              </React.Fragment>
            ))}
          </div>
        </motion.div>

        {/* Photo Gallery Quick Pill */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={reveal}
          transition={{ duration: 0.9, delay: 0.56, ease: EASE_GENTLE }}
          className="mt-5"
        >
          <Link
            href="/gallery"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#FFF8E7]/80 hover:bg-[#FFFDF5] backdrop-blur-md border border-[#E62E2D]/25 text-xs font-body font-semibold text-[#3D2409] shadow-sm transition-all hover:-translate-y-0.5"
          >
            <Camera className="w-3.5 h-3.5 text-[#E62E2D]" />
            <span>Find My Photos · AI Photo Gallery</span>
          </Link>
        </motion.div>

        {/* Gentle Scroll Cue */}
        <motion.a
          href="#philosophy"
          onClick={(e) => {
            e.preventDefault();
            document.querySelector('#philosophy')?.scrollIntoView({ behavior: 'smooth' });
          }}
          initial={{ opacity: 0 }}
          animate={ready ? { opacity: 1 } : { opacity: 0 }}
          transition={{ duration: 1, delay: 0.7 }}
          className="mt-10 inline-flex flex-col items-center gap-1.5 text-xs font-body font-semibold text-[#4A2C0A]/80 hover:text-[#2D1B06] transition-colors"
        >
          <span>Drift along the wind stream</span>
          <motion.span
            animate={{ y: [0, 6, 0] }}
            transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
            className="w-7 h-7 rounded-full bg-[#FFF8E7]/70 border border-[#F59E0B]/30 flex items-center justify-center"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </motion.span>
        </motion.a>
      </div>
    </section>
  );
}
