'use client';

import React from 'react';

/**
 * Tactile sunlit art-paper grain overlay + diagonal warm sunbeams
 * extracted from main-theme.jpg.
 */
export function SunlitAtmosphereOverlay() {
  return (
    <>
      {/* Diagonal sunlit beams radiating from top-left */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div
          className="absolute -top-1/3 -left-1/4 w-[160%] h-[160%] opacity-40"
          style={{
            background:
              'conic-gradient(from 115deg at 18% 12%, transparent 0deg, rgba(255, 245, 200, 0.38) 12deg, transparent 24deg, rgba(255, 238, 175, 0.25) 36deg, transparent 48deg, rgba(255, 248, 214, 0.32) 60deg, transparent 74deg, transparent 360deg)',
          }}
        />
        {/* Soft warm solar halo at top-left */}
        <div
          className="absolute -top-32 -left-32 w-[560px] h-[560px] rounded-full opacity-55 blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(255,248,210,0.85) 0%, rgba(255,212,70,0.35) 50%, transparent 75%)',
          }}
        />
      </div>

      {/* Tactile matte-grain art-paper texture across viewport */}
      <svg
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-40 h-full w-full opacity-[0.055] mix-blend-multiply"
      >
        <filter id="wafy-paper-grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.78"
            numOctaves="3"
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter="url(#wafy-paper-grain)" />
      </svg>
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

      {/* ─── Top-Right Botanical Stalk Accent ────────────────────── */}
      <div className="hidden sm:block absolute -top-8 -right-8 w-[160px] md:w-[210px] animate-gentle-sway-reverse">
        <svg
          viewBox="0 0 220 220"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-auto drop-shadow-[0_8px_20px_rgba(180,40,20,0.14)]"
        >
          <path
            d="M195 -10 C175 45, 178 98, 218 145"
            stroke="#E62E2D"
            strokeWidth="24"
            strokeLinecap="round"
          />
          <path
            d="M225 10 C208 55, 212 95, 232 130"
            stroke="#FF7024"
            strokeWidth="18"
            strokeLinecap="round"
          />
          <g stroke="#569E26" strokeWidth="3" strokeLinecap="round" fill="none">
            <path d="M210 15 C180 42, 176 82, 206 116" />
            <path d="M180 58 C165 56, 158 68, 168 76 C174 80, 182 72, 178 66" />
          </g>
          <g fill="#5FA829" stroke="#3F7D18" strokeWidth="0.8">
            <path d="M174 44 C158 40, 154 28, 168 28 C176 34, 176 42, 174 44 Z" />
            <path d="M178 86 C162 86, 160 74, 172 72 C180 76, 182 84, 178 86 Z" />
          </g>
          <RedBlossom cx={170} cy={62} scale={0.95} />
        </svg>
      </div>
    </div>
  );
}
