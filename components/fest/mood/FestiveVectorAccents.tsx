'use client';

import React from 'react';

/**
 * Subtle 4%-opacity dot-grid + 8-pointed Rub el Hizb Islamic/Kerala-inspired
 * architectural line pattern so the alabaster canvas never glares in daylight.
 */
export function GeometricAlabasterBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      <svg className="w-full h-full opacity-[0.045]" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern
            id="wafy-rub-el-hizb"
            width="96"
            height="96"
            patternUnits="userSpaceOnUse"
          >
            {/* Subtle dot-grid */}
            <circle cx="4" cy="4" r="1.2" fill="#0F172A" />
            <circle cx="52" cy="52" r="1.2" fill="#059669" />
            {/* 8-pointed Rub el Hizb star motif */}
            <g
              transform="translate(48, 48)"
              fill="none"
              stroke="#0F172A"
              strokeWidth="1"
            >
              <rect x="-18" y="-18" width="36" height="36" rx="2" />
              <rect
                x="-18"
                y="-18"
                width="36"
                height="36"
                rx="2"
                transform="rotate(45)"
              />
              <circle cx="0" cy="0" r="6" />
            </g>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#wafy-rub-el-hizb)" />
      </svg>
    </div>
  );
}

/**
 * Lightweight inline SVG vector art around the Fest Mood header:
 * 8-pointed stars, flowing ribbon waves, and floating confetti shapes.
 */
export function FestiveHeaderVectorArt() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 h-28 overflow-hidden z-0"
    >
      <svg
        viewBox="0 0 1200 110"
        fill="none"
        preserveAspectRatio="none"
        className="w-full h-full opacity-75"
      >
        {/* Flowing ribbon waves */}
        <path
          d="M-20 45 C180 10, 360 80, 600 35 C840 -10, 1020 75, 1220 30"
          stroke="#059669"
          strokeWidth="2"
          strokeOpacity="0.16"
        />
        <path
          d="M-20 65 C220 95, 420 20, 640 60 C860 100, 1040 25, 1220 58"
          stroke="#F59E0B"
          strokeWidth="2"
          strokeOpacity="0.2"
        />
        {/* 8-pointed geometric stars & confetti */}
        <g transform="translate(130, 26)" fill="#059669" fillOpacity="0.22">
          <rect x="-6" y="-6" width="12" height="12" />
          <rect x="-6" y="-6" width="12" height="12" transform="rotate(45)" />
        </g>
        <g transform="translate(1070, 34)" fill="#EA580C" fillOpacity="0.22">
          <rect x="-7" y="-7" width="14" height="14" />
          <rect x="-7" y="-7" width="14" height="14" transform="rotate(45)" />
        </g>
        <circle cx="290" cy="24" r="4" fill="#F59E0B" fillOpacity="0.35" />
        <circle cx="910" cy="22" r="4.5" fill="#4F46E5" fillOpacity="0.25" />
        <rect x="440" y="18" width="10" height="4" rx="2" transform="rotate(-22 440 18)" fill="#0D9488" fillOpacity="0.3" />
        <rect x="760" y="28" width="10" height="4" rx="2" transform="rotate(28 760 28)" fill="#E11D48" fillOpacity="0.28" />
      </svg>
    </div>
  );
}
