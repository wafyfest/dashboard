'use client';

import React from 'react';
import Link from 'next/link';
import { Gamepad2 } from 'lucide-react';

export function SunlitArcadeLauncher() {
  return (
    <Link
      href="/game"
      aria-label="Play Swapna Nagari Run"
      title="Head to Swapna Nagari • Play Game"
      className="fixed bottom-5 right-5 sm:bottom-6 sm:right-16 z-40 group inline-flex items-center justify-center w-14 h-14 rounded-full text-[#FFFDF5] border-2 border-[#FFF8E7] shadow-[0_12px_32px_rgba(230,46,45,0.48)] hover:scale-110 active:scale-95 transition-all duration-300 cursor-pointer"
      style={{
        background: 'linear-gradient(135deg, #E62E2D 0%, #FF6B1A 55%, #FFB800 100%)',
        animation: 'sunlit-float 3.6s ease-in-out 0.6s infinite',
      }}
    >
      <span className="pointer-events-none absolute -inset-1 rounded-full bg-amber-400/35 animate-ping" />
      <Gamepad2 className="relative w-6 h-6 text-[#FFFDF5] drop-shadow-sm group-hover:-rotate-12 transition-transform" />
      <span className="pointer-events-none hidden sm:block absolute right-full mr-3 px-3 py-1 rounded-full bg-[#FFF8E7]/95 border border-[#F59E0B]/50 text-[#2D1B06] text-[11px] font-body font-extrabold whitespace-nowrap opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200 shadow-md">
        Head to Swapna Nagari
      </span>
    </Link>
  );
}
