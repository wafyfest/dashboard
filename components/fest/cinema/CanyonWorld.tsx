import React from 'react';

/**
 * Multi-layered gouache-inspired SVG canyon scenery:
 * - Teal-to-amber sunlit sky, concentric sun halos, cream & tangerine clouds, flying crows
 * - Top-Right Cliff (y=490), Upper-Left Cliff (y=1020), Mid-Right Cliff (y=1520)
 * - Winding mountain road with stone guardrails (y=2160)
 * - Lush sunlit meadow ground (y=2820) + foreground botanical silhouettes
 */
export function CanyonBackgroundLayers({
  sunRef,
  haloRef,
  cloudsRef,
  birdsRef,
}: {
  sunRef: React.RefObject<SVGGElement | null>;
  haloRef: React.RefObject<SVGGElement | null>;
  cloudsRef: React.RefObject<SVGGElement | null>;
  birdsRef: React.RefObject<SVGGElement | null>;
}) {
  return (
    <g id="canyon-sky-and-sun">
      <defs>
        <linearGradient id="sky-gradient" x1="0%" y1="0%" x2="25%" y2="100%">
          <stop offset="0%" stopColor="#1B5653" />
          <stop offset="16%" stopColor="#2E7568" />
          <stop offset="32%" stopColor="#E6B24C" />
          <stop offset="52%" stopColor="#F5BA42" />
          <stop offset="74%" stopColor="#FFE17D" />
          <stop offset="100%" stopColor="#1D4D42" />
        </linearGradient>

        <radialGradient id="sun-disc-grad" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFDF0" />
          <stop offset="55%" stopColor="#FFE68A" />
          <stop offset="100%" stopColor="#FFB830" stopOpacity="0.85" />
        </radialGradient>

        <radialGradient id="sun-bloom-grad" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFE78C" stopOpacity="0.65" />
          <stop offset="45%" stopColor="#FFB627" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#FFB627" stopOpacity="0" />
        </radialGradient>

        <linearGradient id="rock-dark" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#264744" />
          <stop offset="55%" stopColor="#172F2E" />
          <stop offset="100%" stopColor="#0E1E1E" />
        </linearGradient>
        <linearGradient id="moss-top" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#A6C93B" />
          <stop offset="100%" stopColor="#5E8F2C" />
        </linearGradient>
        <linearGradient id="road-surface" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#4A5B4F" />
          <stop offset="50%" stopColor="#66735B" />
          <stop offset="100%" stopColor="#3B4B44" />
        </linearGradient>
        <linearGradient id="meadow-ground" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#B8D44C" />
          <stop offset="32%" stopColor="#6D9E32" />
          <stop offset="75%" stopColor="#274E31" />
          <stop offset="100%" stopColor="#0D2218" />
        </linearGradient>
      </defs>

      {/* Sky Backdrop */}
      <rect x="-200" y="0" width="1600" height="3200" fill="url(#sky-gradient)" />

      {/* Concentric Sun Rings */}
      <g ref={haloRef} style={{ willChange: 'transform, opacity' }}>
        <circle cx="430" cy="480" r="390" fill="none" stroke="#FFE9A3" strokeWidth="2.5" opacity="0.32" />
        <circle cx="430" cy="480" r="300" fill="none" stroke="#FFD063" strokeWidth="18" opacity="0.24" />
        <circle cx="430" cy="480" r="225" fill="none" stroke="#F7B733" strokeWidth="30" opacity="0.22" />
        <circle cx="1100" cy="340" r="280" fill="#F2BE42" opacity="0.62" />
      </g>

      {/* Rising Sun Disc & Warm Bloom */}
      <g ref={sunRef} style={{ willChange: 'transform, opacity' }}>
        <circle cx="715" cy="645" r="360" fill="url(#sun-bloom-grad)" />
        <circle cx="715" cy="645" r="145" fill="url(#sun-disc-grad)" />
      </g>

      {/* Cream & Tangerine Gouache Clouds */}
      <g ref={cloudsRef} style={{ willChange: 'transform' }}>
        <path
          d="M-60 540 C-20 460, 110 460, 155 520 C215 410, 380 420, 415 535 C485 520, 560 575, 535 645 L-60 645 Z"
          fill="#FFF0B8"
          opacity="0.92"
        />
        <path
          d="M-60 660 C40 595, 210 605, 290 675 C370 635, 520 655, 580 735 L-60 735 Z"
          fill="#F59B2A"
          opacity="0.9"
        />
        <rect x="750" y="470" width="210" height="14" rx="7" fill="#FFE8A3" opacity="0.85" />
        <rect x="795" y="615" width="160" height="11" rx="5.5" fill="#F7A73B" opacity="0.8" />
        <rect x="460" y="750" width="185" height="10" rx="5" fill="#FFE8A3" opacity="0.7" />
        <path
          d="M280 1280 C340 1220, 460 1230, 515 1290 C585 1255, 690 1275, 730 1345 L240 1345 Z"
          fill="#FFF0B8"
          opacity="0.72"
        />
        <path
          d="M120 1830 C230 1760, 420 1775, 510 1845 C610 1805, 780 1820, 860 1890 L60 1890 Z"
          fill="#FFEAB0"
          opacity="0.78"
        />
      </g>

      {/* Distant Layered Canyon Mountains */}
      <g opacity="0.88">
        <path d="M520 1280 L670 840 L795 975 L910 820 L1080 1280 Z" fill="#4A8A76" opacity="0.6" />
        <path d="M250 1560 L440 1160 L590 1280 L760 1120 L950 1560 Z" fill="#6FA57A" opacity="0.52" />
        <path
          d="M-100 1980 C250 1860, 560 1940, 880 1870 C1060 1830, 1200 1890, 1320 1950 L1320 2180 L-100 2180 Z"
          fill="#F9D56E"
          opacity="0.65"
        />
      </g>

      {/* Flying Crows Across the Sky */}
      <g ref={birdsRef} fill="#162E2A" opacity="0.9" style={{ willChange: 'transform' }}>
        <path
          d="M715 585 Q730 568 742 585 Q754 568 768 585 Q754 578 742 592 Q730 578 715 585 Z"
          className="animate-[pulse_1.3s_ease-in-out_infinite]"
        />
        <path
          d="M775 612 Q786 598 795 612 Q804 598 815 612 Q804 606 795 618 Q786 606 775 612 Z"
          className="animate-[pulse_1.5s_ease-in-out_infinite]"
        />
        <path
          d="M700 622 Q709 610 717 622 Q725 610 734 622 Q725 617 717 627 Q709 617 700 622 Z"
          className="animate-[pulse_1.15s_ease-in-out_infinite]"
        />
      </g>
    </g>
  );
}

export function CanyonForegroundCliffs({
  carSlot,
  boySlot,
  seedSlot,
  celebrationGlowRef,
}: {
  carSlot: React.ReactNode;
  boySlot: React.ReactNode;
  seedSlot: React.ReactNode;
  celebrationGlowRef: React.RefObject<SVGCircleElement | null>;
}) {
  return (
    <g id="canyon-cliffs-and-ground">
      {/* ─── CLIFF 1: TOP-RIGHT MOUNTAIN (y=490) ───────────────────────── */}
      <g id="cliff-top-right">
        <g transform="translate(1070, 490)">
          <path d="M0 0 C-6 -45, -18 -75, -35 -105 M0 0 C8 -42, 24 -78, 45 -102 M-10 -55 C-38 -72, -55 -88, -68 -96" stroke="#182C26" strokeWidth="7" strokeLinecap="round" fill="none" />
          <ellipse cx="-42" cy="-108" rx="48" ry="18" fill="#1E3C2B" />
          <ellipse cx="22" cy="-112" rx="58" ry="22" fill="#284D32" />
          <ellipse cx="62" cy="-98" rx="34" ry="14" fill="#3B6B35" />
        </g>
        <polygon points="905,505 1130,475 1280,505 1280,1480 945,1480 910,820" fill="url(#rock-dark)" />
        <polygon points="905,505 955,512 945,1240 910,820" fill="#2E544C" />
        <polygon points="945,1050 1120,860 1280,980 1280,1480 945,1480" fill="#517F33" opacity="0.65" />
        <path
          d="M895 508 C930 482, 1020 480, 1140 472 C1195 468, 1245 480, 1280 492 L1280 515 L895 515 Z"
          fill="url(#moss-top)"
        />
      </g>

      {/* ─── CLIFF 2: UPPER-LEFT MOUNTAIN (y=1020) ──────────────────────── */}
      <g id="cliff-upper-left">
        <g fill="#12241F">
          <ellipse cx="35" cy="540" rx="115" ry="135" />
          <ellipse cx="105" cy="645" rx="85" ry="95" fill="#1B362A" />
          <rect x="-20" y="540" width="38" height="750" />
        </g>
        <polygon points="-60,995 365,1020 325,1340 245,1720 -60,1720" fill="url(#rock-dark)" />
        <polygon points="365,1020 335,1028 295,1340 325,1340" fill="#E89D32" opacity="0.85" />
        <polygon points="-40,1420 340,1470 315,1780 -40,1780" fill="#23423D" />
        <path d="M-40 1425 C75 1395, 220 1410, 345 1470 L335 1485 L-40 1455 Z" fill="#6E9E33" />
        <path
          d="M-60 1002 C45 985, 210 995, 368 1018 L360 1034 L-60 1025 Z"
          fill="url(#moss-top)"
        />
      </g>

      {/* ─── CLIFF 3: MID-RIGHT MOUNTAIN (y=1520) ──────────────────────── */}
      <g id="cliff-mid-right">
        <polygon points="785,1525 1185,1500 1280,1525 1280,2060 875,2040 815,1760" fill="url(#rock-dark)" />
        <polygon points="785,1525 835,1535 865,1980 815,1760" fill="#E99A2E" opacity="0.82" />
        <path
          d="M780 1525 C875 1500, 1020 1500, 1280 1518 L1280 1542 L785 1538 Z"
          fill="url(#moss-top)"
        />
      </g>

      {/* ─── SUNLIT MOUNTAIN ROAD & GUARDRAILS (y=2120) ────────────────── */}
      <g id="mountain-road-section">
        <path
          d="M-60 2095 C260 2040, 620 2055, 980 2035 C1120 2028, 1220 2055, 1300 2080 L1300 2180 L-60 2180 Z"
          fill="#629457"
          opacity="0.7"
        />
        <path
          d="M-120 2135 C280 2105, 760 2125, 1320 2185 L1320 2275 C760 2210, 280 2195, -120 2215 Z"
          fill="url(#road-surface)"
        />
        <path
          d="M-120 2135 C280 2105, 760 2125, 1320 2185"
          stroke="#FFE28A"
          strokeWidth="4"
          fill="none"
          opacity="0.75"
        />

        {carSlot}

        <g fill="#BFA87A" stroke="#5A533E" strokeWidth="1.5">
          <rect x="60" y="2182" width="16" height="24" rx="2" />
          <rect x="210" y="2176" width="16" height="24" rx="2" />
          <rect x="360" y="2176" width="16" height="24" rx="2" />
          <rect x="510" y="2182" width="16" height="24" rx="2" />
          <rect x="660" y="2192" width="16" height="24" rx="2" />
          <rect x="810" y="2205" width="16" height="24" rx="2" />
          <rect x="960" y="2220" width="16" height="24" rx="2" />
          <rect x="1110" y="2236" width="16" height="24" rx="2" />
        </g>

        <polygon points="-60,2210 380,2210 320,2760 -60,2760" fill="#17302B" />
        <polygon points="820,2235 1280,2270 1280,2760 880,2760" fill="#1B362F" />
        <polygon points="320,2210 380,2210 320,2760 275,2760" fill="#D4953A" opacity="0.55" />
        <polygon points="820,2235 875,2240 925,2760 880,2760" fill="#D4953A" opacity="0.6" />
      </g>

      {/* ─── GROUND MEADOW & FINALE STAGE (y=2820) ─────────────────────── */}
      <g id="ground-meadow">
        <ellipse cx="600" cy="2720" rx="440" ry="180" fill="#FFE796" opacity="0.65" />
        <path
          d="M-100 2825 C180 2775, 420 2810, 620 2805 C860 2798, 1080 2770, 1320 2815 L1320 3220 L-100 3220 Z"
          fill="url(#meadow-ground)"
        />
        <circle
          ref={celebrationGlowRef}
          cx="560"
          cy="2750"
          r="150"
          fill="url(#sun-disc-grad)"
          opacity="0"
          style={{ willChange: 'transform, opacity' }}
        />

        {seedSlot}
        {boySlot}

        <g fill="#081611" opacity="0.95">
          <path d="M-40 3210 C20 3080, 140 3040, 210 3210 Z" />
          <path d="M160 3210 C200 3100, 290 3085, 340 3210 Z" />
          <path d="M900 3210 C950 3070, 1060 3045, 1140 3210 Z" />
          <path d="M1080 3210 C1140 3050, 1240 3035, 1290 3210 Z" />
          <rect x="-60" y="3115" width="1340" height="120" />
        </g>
      </g>
    </g>
  );
}
