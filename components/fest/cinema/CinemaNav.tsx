'use client';

import React from 'react';
import Link from 'next/link';

/**
 * Minimal organic Cloud Pill showing "Fest Mode" — keeps the canyon movie 100% unobstructed.
 */
export function CinemaNav() {
  return (
    <header className="fixed top-4 sm:top-6 left-0 right-0 z-30 px-4 sm:px-8 pointer-events-none">
      <div className="max-w-6xl mx-auto flex items-center justify-start">
        <Link
          href="/"
          className="pointer-events-auto group relative inline-flex items-center justify-center transition-transform duration-300 hover:scale-105"
          aria-label="Fest Mode — Wafy State Arts Fest 2026"
        >
          <svg
            viewBox="0 0 180 74"
            className="w-32 sm:w-36 h-auto drop-shadow-[0_4px_12px_rgba(0,0,0,0.14)]"
            aria-hidden="true"
          >
            <path
              d="M36 58 C16 58, 8 44, 18 32 C16 18, 34 10, 48 18 C58 5, 86 5, 98 17 C114 8, 138 14, 144 28 C162 28, 170 44, 156 54 C150 58, 138 58, 130 58 Z"
              fill="#FFFDF5"
              opacity="0.95"
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center pt-1">
            <span className="font-hand text-xl sm:text-2xl font-bold text-[#1D4B4F] tracking-wide">
              Fest Mode
            </span>
          </span>
        </Link>
      </div>
    </header>
  );
}
