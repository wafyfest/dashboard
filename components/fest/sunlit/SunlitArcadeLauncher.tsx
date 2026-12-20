'use client';

import React from 'react';
import Link from 'next/link';
import { Gamepad2 } from 'lucide-react';

export function SunlitArcadeLauncher() {
  return (
    <Link
      href="/game"
      aria-label="Play Swapna Nagari Run"
      title="Play & Explore"
      className="fixed bottom-5 right-5 sm:bottom-6 sm:right-16 z-40 group inline-flex items-center justify-center w-12 h-12 rounded-full text-[#FFFDF5] border-2 border-[#FFF8E7]/90 shadow-[0_10px_28px_rgba(230,46,45,0.38)] hover:scale-105 hover:shadow-[0_14px_34px_rgba(230,46,45,0.5)] transition-all duration-300 cursor-pointer"
      style={{
        background: 'linear-gradient(135deg, #E62E2D 0%, #FF6B1A 55%, #FFB800 100%)',
      }}
    >
      <Gamepad2 className="w-5 h-5 text-[#FFFDF5] drop-shadow-sm" />
      <span className="pointer-events-none hidden sm:block absolute right-full mr-2.5 px-3 py-1 rounded-full bg-[#FFF8E7]/95 border border-[#F59E0B]/40 text-[#2D1B06] text-[11px] font-body font-bold whitespace-nowrap opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200 shadow-md">
        Play &amp; Explore
      </span>
    </Link>
  );
}
