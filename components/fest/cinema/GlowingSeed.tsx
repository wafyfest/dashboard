import React from 'react';

/**
 * Luminous floating Appuppan Taadi seed that drifts through the canyon sky
 * until the boy finally catches it on the sunlit meadow floor.
 */
export function GlowingSeed({
  seedRef,
}: {
  seedRef: React.RefObject<SVGGElement | null>;
}) {
  return (
    <g
      ref={seedRef}
      id="hero-appuppan-taadi"
      style={{ willChange: 'transform' }}
    >
      {/* Radiant Soft Halo */}
      <circle cx="0" cy="-10" r="32" fill="#FFF9D6" opacity="0.45" />
      <circle cx="0" cy="-10" r="18" fill="#FFFFFF" opacity="0.55" />

      {/* Feathery Pappus Crown */}
      <g stroke="#FFFFFF" strokeLinecap="round">
        <path d="M0 0 C-5 -12, -16 -18, -22 -20" strokeWidth="1.2" />
        <path d="M0 0 C-3 -14, -10 -22, -14 -26" strokeWidth="1.3" />
        <path d="M0 0 C-1 -15, -4 -24, -6 -28" strokeWidth="1.4" />
        <path d="M0 0 L0 -29" strokeWidth="1.5" />
        <path d="M0 0 C1 -15, 4 -24, 6 -28" strokeWidth="1.4" />
        <path d="M0 0 C3 -14, 10 -22, 14 -26" strokeWidth="1.3" />
        <path d="M0 0 C5 -12, 16 -18, 22 -20" strokeWidth="1.2" />
        <path d="M0 0 C-8 -8, -17 -10, -24 -10" strokeWidth="0.9" opacity="0.8" />
        <path d="M0 0 C8 -8, 17 -10, 24 -10" strokeWidth="0.9" opacity="0.8" />
      </g>

      {/* Delicate Seed Stem & Achene */}
      <line x1="0" y1="0" x2="0" y2="16" stroke="#FFFDF5" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M0 15 C-2.5 18, -2.5 24, 0 28 C2.5 24, 2.5 18, 0 15 Z" fill="#6E3B08" stroke="#FFE699" strokeWidth="0.8" />
      <circle cx="0" cy="0" r="2.2" fill="#FFFFFF" />
    </g>
  );
}
