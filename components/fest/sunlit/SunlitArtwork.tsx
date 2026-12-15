'use client';

import React from 'react';

/**
 * Tactile sunlit art-paper grain overlay + diagonal warm sunbeams
 * extracted from main-theme.jpg.
 */
export function SunlitAtmosphereOverlay() {
  return (
    <>
      {/* Diagonal sunlit beams + atmospheric solar glows + subtle craft lattice */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        {/* Diagonal sunbeams radiating from top-left */}
        <div
          className="absolute -top-1/3 -left-1/4 w-[160%] h-[160%] opacity-45"
          style={{
            background:
              'conic-gradient(from 115deg at 18% 12%, transparent 0deg, rgba(255, 245, 200, 0.42) 12deg, transparent 24deg, rgba(255, 238, 175, 0.28) 36deg, transparent 48deg, rgba(255, 248, 214, 0.35) 60deg, transparent 74deg, transparent 360deg)',
          }}
        />
        {/* Soft warm solar halo at top-left */}
        <div
          className="absolute -top-32 -left-32 w-[560px] h-[560px] rounded-full opacity-60"
          style={{
            background:
              'radial-gradient(circle, rgba(255,248,210,0.88) 0%, rgba(255,212,70,0.38) 45%, transparent 72%)',
          }}
        />
        {/* Mid-right sunlit warmth & lower-left amber bounce */}
        <div
          className="absolute top-[38%] -right-40 w-[520px] h-[520px] rounded-full opacity-45"
          style={{
            background:
              'radial-gradient(circle, rgba(255,243,196,0.75) 0%, rgba(255,184,0,0.22) 50%, transparent 72%)',
          }}
        />
        <div
          className="absolute bottom-[8%] -left-28 w-[460px] h-[460px] rounded-full opacity-40"
          style={{
            background:
              'radial-gradient(circle, rgba(255,248,220,0.7) 0%, rgba(255,190,40,0.2) 50%, transparent 72%)',
          }}
        />
        {/* Illustrated Sunburst Mandala & Arch Backdrop */}
        <svg
          viewBox="0 0 1440 900"
          fill="none"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 w-full h-full opacity-[0.18]"
        >
          <defs>
            <radialGradient id="sun-mandala-glow" cx="50%" cy="32%" r="52%">
              <stop offset="0%" stopColor="#FFFDF5" stopOpacity="0.9" />
              <stop offset="55%" stopColor="#FFE599" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#FFB800" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="bg-hill-gold" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFF8E7" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#FF9E1B" stopOpacity="0.1" />
            </linearGradient>
          </defs>

          {/* Radiant solar disc & concentric filigree rings */}
          <circle cx="720" cy="270" r="340" fill="url(#sun-mandala-glow)" />
          <circle cx="720" cy="270" r="245" stroke="#FFFDF5" strokeWidth="1.5" strokeDasharray="6 10" />
          <circle cx="720" cy="270" r="310" stroke="#FFFDF5" strokeWidth="1" strokeOpacity="0.7" />
          <circle cx="720" cy="270" r="390" stroke="#FFF8E7" strokeWidth="1.2" strokeDasharray="3 12" strokeOpacity="0.65" />

          {/* Subtle pointed Islamic arch frame */}
          <path
            d="M420 900 L420 430 C420 250, 560 145, 720 95 C880 145, 1020 250, 1020 430 L1020 900"
            stroke="#FFFDF5"
            strokeWidth="1.6"
            strokeOpacity="0.55"
          />
          <path
            d="M455 900 L455 440 C455 280, 580 182, 720 135 C860 182, 985 280, 985 440 L985 900"
            stroke="#FFF8E7"
            strokeWidth="1"
            strokeDasharray="5 8"
            strokeOpacity="0.5"
          />

          {/* Sweeping botanical & vine silhouettes framing mid-left & mid-right */}
          <path
            d="M-40 620 C110 540, 210 420, 290 260 C230 350, 140 435, -40 480 Z"
            fill="#FFF8E7"
            fillOpacity="0.28"
          />
          <path
            d="M-30 740 C130 680, 240 590, 340 460"
            stroke="#569E26"
            strokeWidth="3"
            strokeOpacity="0.38"
            strokeLinecap="round"
          />
          <path
            d="M1480 340 C1320 410, 1210 520, 1130 680 C1200 585, 1300 500, 1480 460 Z"
            fill="#FFF8E7"
            fillOpacity="0.28"
          />
          <path
            d="M1470 220 C1310 290, 1190 390, 1100 520"
            stroke="#E62E2D"
            strokeWidth="3"
            strokeOpacity="0.28"
            strokeLinecap="round"
          />

          {/* Rolling golden horizon waves */}
          <path
            d="M0 780 C340 690, 680 860, 1060 740 C1250 680, 1360 720, 1440 760 L1440 900 L0 900 Z"
            fill="url(#bg-hill-gold)"
          />
        </svg>

        {/* Whisper-soft geometric star lattice + sunlit pollen dust */}
        <div
          className="absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120' viewBox='0 0 120 120'%3E%3Cg fill='none' stroke='%23FFFDF5' stroke-width='0.9'%3E%3Ccircle cx='60' cy='60' r='34' stroke-dasharray='3 5'/%3E%3Cpath d='M60 12 L72 48 L108 60 L72 72 L60 108 L48 72 L12 60 L48 48 Z' opacity='0.75'/%3E%3C/g%3E%3Ccircle cx='22' cy='24' r='1.3' fill='%23FFFDF5'/%3E%3Ccircle cx='98' cy='30' r='1' fill='%23FFFDF5'/%3E%3Ccircle cx='28' cy='96' r='1.1' fill='%23FFFDF5'/%3E%3Ccircle cx='94' cy='92' r='1.4' fill='%23FFFDF5'/%3E%3C/svg%3E")`,
            backgroundRepeat: 'repeat',
            backgroundSize: '120px 120px',
          }}
        />
      </div>

      {/* Tactile matte-grain art-paper texture across viewport (cached 180px tile) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-40 h-full w-full opacity-[0.055] mix-blend-multiply"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.78' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='180' height='180' filter='url(%23n)'/%3E%3C/svg%3E")`,
          backgroundRepeat: 'repeat',
          backgroundSize: '180px 180px',
        }}
      />
    </>
  );
}

/**
 * Luminous Appuppan Taadi (milkweed/dandelion fluff) SVG seed.
 * Lightweight, GPU-friendly inline vector with delicate pappus filaments.
 */
export function AppuppanTaadiSeedSVG({
  className = 'w-14 h-16',
  glow = false,
  idSuffix = 'default',
}: {
  className?: string;
  glow?: boolean;
  idSuffix?: string;
}) {
  const gradId = `seed-halo-${idSuffix}`;
  return (
    <svg
      viewBox="0 0 80 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={gradId} cx="50%" cy="32%" r="50%">
          <stop offset="0%" stopColor="#FFFDF5" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#FFF3C4" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#FFB800" stopOpacity="0" />
        </radialGradient>
      </defs>

      {glow && <circle cx="40" cy="30" r="28" fill={`url(#${gradId})`} />}

      {/* Feathery pappus crown filaments */}
      <g stroke="#FFFDF5" strokeLinecap="round" opacity="0.92">
        <path d="M40 42 C34 26, 20 18, 12 16" strokeWidth="1.1" />
        <path d="M40 42 C36 24, 26 13, 21 9" strokeWidth="1.2" />
        <path d="M40 42 C38 22, 33 10, 31 5" strokeWidth="1.25" />
        <path d="M40 42 L40 4" strokeWidth="1.35" />
        <path d="M40 42 C42 22, 47 10, 49 5" strokeWidth="1.25" />
        <path d="M40 42 C44 24, 54 13, 59 9" strokeWidth="1.2" />
        <path d="M40 42 C46 26, 60 18, 68 16" strokeWidth="1.1" />
        {/* Fine secondary fluff */}
        <path d="M40 42 C30 30, 18 27, 9 27" strokeWidth="0.8" opacity="0.7" />
        <path d="M40 42 C50 30, 62 27, 71 27" strokeWidth="0.8" opacity="0.7" />
        <path d="M40 42 C28 36, 17 37, 11 39" strokeWidth="0.65" opacity="0.55" />
        <path d="M40 42 C52 36, 63 37, 69 39" strokeWidth="0.65" opacity="0.55" />
      </g>

      {/* Delicate tip dots on filaments */}
      <g fill="#FFFDF5" opacity="0.85">
        <circle cx="12" cy="16" r="1.1" />
        <circle cx="21" cy="9" r="1.2" />
        <circle cx="31" cy="5" r="1.2" />
        <circle cx="40" cy="4" r="1.3" />
        <circle cx="49" cy="5" r="1.2" />
        <circle cx="59" cy="9" r="1.2" />
        <circle cx="68" cy="16" r="1.1" />
      </g>

      {/* Slender stem & warm amber-brown achene seed body */}
      <path d="M40 42 L40 64" stroke="#FFF9E6" strokeWidth="1.3" strokeLinecap="round" />
      <path
        d="M40 62 C37.2 65, 36.8 73, 40 79 C43.2 73, 42.8 65, 40 62 Z"
        fill="#8A4B08"
        stroke="#FFE599"
        strokeWidth="0.9"
      />
      <circle cx="40" cy="42" r="2.2" fill="#FFFDF5" />
    </svg>
  );
}

/**
 * Crisp 4-petal crimson blossom with white center from appuppan-taadi.jpg.
 */
function RedBlossom({ cx, cy, scale = 1 }: { cx: number; cy: number; scale?: number }) {
  return (
    <g transform={`translate(${cx}, ${cy}) scale(${scale})`}>
      <circle cx="0" cy="-6" r="4.6" fill="#E62E2D" />
      <circle cx="6" cy="0" r="4.6" fill="#E62E2D" />
      <circle cx="0" cy="6" r="4.6" fill="#E62E2D" />
      <circle cx="-6" cy="0" r="4.6" fill="#E62E2D" />
      <circle cx="0" cy="0" r="2.7" fill="#FFFFFF" />
    </g>
  );
}

/**
 * Interactive foreground framing elements anchored to bottom-left and top-right edges,
 * faithfully matching the crimson-to-gold coral stalks, winding green tendrils, and red blossoms.
 */
export function OrganicStalksFrame() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30 overflow-hidden"
    >
      {/* ─── Bottom-Left Botanical Stalk Cluster ─────────────────── */}
      <div className="absolute -bottom-6 -left-6 w-[250px] sm:w-[340px] md:w-[410px] lg:w-[460px] animate-gentle-sway">
        <svg
          viewBox="0 0 420 380"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-auto drop-shadow-[0_10px_24px_rgba(180,60,10,0.16)]"
        >
          <defs>
            <linearGradient id="stalk-crimson" x1="0%" y1="100%" x2="80%" y2="0%">
              <stop offset="0%" stopColor="#D61F33" />
              <stop offset="60%" stopColor="#E62E2D" />
              <stop offset="100%" stopColor="#FF6B2B" />
            </linearGradient>
            <linearGradient id="stalk-tangerine" x1="0%" y1="100%" x2="90%" y2="0%">
              <stop offset="0%" stopColor="#E62E2D" />
              <stop offset="55%" stopColor="#FF6B1A" />
              <stop offset="100%" stopColor="#FF9E1B" />
            </linearGradient>
            <linearGradient id="stalk-amber" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FF5E14" />
              <stop offset="55%" stopColor="#FF9900" />
              <stop offset="100%" stopColor="#FFD230" />
            </linearGradient>
            <linearGradient id="stalk-gold" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FF9900" />
              <stop offset="60%" stopColor="#FFC81F" />
              <stop offset="100%" stopColor="#FFE14D" />
            </linearGradient>
          </defs>

          {/* Radiating rounded coral-like stalks */}
          <path
            d="M20 390 C10 290, 22 210, 58 148"
            stroke="url(#stalk-crimson)"
            strokeWidth="26"
            strokeLinecap="round"
          />
          <path
            d="M42 390 C44 275, 68 185, 118 118"
            stroke="url(#stalk-tangerine)"
            strokeWidth="25"
            strokeLinecap="round"
          />
          <path
            d="M66 390 C84 285, 118 205, 185 152"
            stroke="url(#stalk-tangerine)"
            strokeWidth="23"
            strokeLinecap="round"
          />
          <path
            d="M90 390 C122 300, 175 235, 250 185"
            stroke="url(#stalk-amber)"
            strokeWidth="22"
            strokeLinecap="round"
          />
          <path
            d="M118 390 C168 320, 230 272, 305 230"
            stroke="url(#stalk-gold)"
            strokeWidth="21"
            strokeLinecap="round"
          />
          <path
            d="M165 390 C225 342, 285 305, 345 275"
            stroke="url(#stalk-gold)"
            strokeWidth="19"
            strokeLinecap="round"
          />

          {/* Winding green vine tendrils */}
          <g stroke="#569E26" strokeWidth="3.2" strokeLinecap="round" fill="none">
            <path d="M22 370 C48 320, 14 250, 54 195 C80 158, 92 122, 116 96" />
            <path d="M52 380 C95 330, 115 265, 178 215 C220 182, 240 155, 268 138" />
            <path d="M88 380 C145 352, 200 315, 265 275 C295 256, 325 245, 346 218" />
            {/* Curled spiral tendril tips */}
            <path d="M116 96 C125 84, 112 72, 102 82 C96 88, 104 98, 112 94" />
            <path d="M235 205 C248 192, 262 204, 252 216 C244 224, 234 214, 242 206" />
          </g>

          {/* Fresh green leaves */}
          <g fill="#5FA829" stroke="#3F7D18" strokeWidth="0.8">
            <path d="M40 265 C22 258, 18 242, 34 238 C44 246, 46 258, 40 265 Z" />
            <path d="M78 160 C62 146, 65 130, 82 132 C88 142, 85 154, 78 160 Z" />
            <path d="M118 98 C114 82, 128 72, 134 86 C130 96, 122 98, 118 98 Z" />
            <path d="M150 250 C134 244, 134 228, 148 228 C156 236, 156 246, 150 250 Z" />
            <path d="M214 194 C202 180, 208 164, 224 170 C226 182, 220 190, 214 194 Z" />
            <path d="M268 272 C264 256, 276 244, 286 256 C284 266, 274 272, 268 272 Z" />
            <path d="M322 238 C326 222, 342 220, 342 234 C336 242, 326 242, 322 238 Z" />
          </g>

          {/* Crisp red-and-white blossoms */}
          <RedBlossom cx={55} cy={222} scale={1.05} />
          <RedBlossom cx={76} cy={145} scale={0.92} />
          <RedBlossom cx={145} cy={285} scale={1.0} />
          <RedBlossom cx={182} cy={210} scale={0.95} />
          <RedBlossom cx={252} cy={258} scale={1.08} />
          <RedBlossom cx={312} cy={262} scale={0.9} />
        </svg>
      </div>

      {/* ─── Top-Right Graceful Botanical Tree Canopy ────────────── */}
      <div className="hidden sm:block absolute -top-6 -right-6 w-[210px] md:w-[270px] animate-gentle-sway-reverse">
        <svg
          viewBox="0 0 280 260"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-auto drop-shadow-[0_10px_24px_rgba(45,70,20,0.16)]"
        >
          {/* Woody tree trunk & sweeping branches */}
          <path
            d="M275 -10 C252 35, 225 65, 165 88 M245 32 C210 38, 178 30, 145 14 M228 60 C215 95, 225 128, 250 158"
            stroke="#5C3811"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <path
            d="M192 78 C158 92, 130 112, 108 134"
            stroke="#6E4110"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          {/* Layered sunlit foliage clusters */}
          <ellipse cx="220" cy="42" rx="64" ry="40" fill="#3F7D18" opacity="0.92" />
          <ellipse cx="165" cy="26" rx="48" ry="28" fill="#569E26" opacity="0.92" />
          <ellipse cx="168" cy="76" rx="54" ry="32" fill="#5FA829" opacity="0.9" />
          <ellipse cx="116" cy="118" rx="38" ry="22" fill="#74B72E" opacity="0.88" />
          <ellipse cx="242" cy="116" rx="44" ry="30" fill="#4E8F22" opacity="0.9" />
          {/* Sunlit highlight leaves */}
          <ellipse cx="152" cy="56" rx="26" ry="14" fill="#9CCC65" opacity="0.55" />
          <ellipse cx="206" cy="24" rx="30" ry="14" fill="#AED581" opacity="0.5" />
          {/* Tiny blossoms nestled in foliage */}
          <RedBlossom cx={142} cy={88} scale={0.85} />
          <RedBlossom cx={205} cy={72} scale={0.9} />
          <RedBlossom cx={112} cy={126} scale={0.78} />
        </svg>
      </div>
    </div>
  );
}
