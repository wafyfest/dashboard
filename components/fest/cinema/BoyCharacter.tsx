import React from 'react';

export interface BoyRefs {
  rootRef: React.RefObject<SVGGElement | null>;
  flipRef: React.RefObject<SVGGElement | null>;
  leftArmRef: React.RefObject<SVGGElement | null>;
  rightArmRef: React.RefObject<SVGGElement | null>;
  leftLegRef: React.RefObject<SVGGElement | null>;
  rightLegRef: React.RefObject<SVGGElement | null>;
  mouthReachRef: React.RefObject<SVGPathElement | null>;
  mouthSmileRef: React.RefObject<SVGPathElement | null>;
}

/**
 * Articulated Boy character facing LEFT by default (scaleX=1 -> left, scaleX=-1 -> right).
 * Both arms are identical in proportion & length so reaching, waving, and jumping look balanced.
 * Origin (0,0) is at his feet so cliff, road, and ground landings align cleanly.
 */
export function BoyCharacter({ refs }: { refs: BoyRefs }) {
  return (
    <g
      ref={refs.rootRef}
      id="animated-boy"
      style={{ willChange: 'transform' }}
    >
      <g ref={refs.flipRef} style={{ willChange: 'transform' }}>
        {/* Soft shadow beneath feet */}
        <ellipse cx="0" cy="1.5" rx="14" ry="3.5" fill="#0B1914" opacity="0.32" />

        {/* Back Leg (Right Leg) */}
        <g transform="translate(4, -24)">
          <g ref={refs.rightLegRef} style={{ willChange: 'transform' }}>
            <path
              d="M0 0 L6 12 L9 22"
              stroke="#DF9D63"
              strokeWidth="6.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <ellipse cx="10.5" cy="23" rx="5.5" ry="3.2" fill="#1F4D47" />
          </g>
        </g>

        {/* Back Arm (Right Arm — exact same length & style as Front Arm) */}
        <g transform="translate(7, -48)">
          <g ref={refs.rightArmRef} style={{ willChange: 'transform' }}>
            <path
              d="M0 0 L12 8 L22 1"
              stroke="#DF9D63"
              strokeWidth="5.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <circle cx="23" cy="0.5" r="3.4" fill="#F2B880" />
          </g>
        </g>

        {/* Teal-Navy Shorts */}
        <path d="M-9 -32 L10 -32 L12 -19 L2.5 -19 L0 -24 L-3 -19 L-11.5 -19 Z" fill="#1D4B4F" />

        {/* Front Leg (Left Leg) */}
        <g transform="translate(-4, -23)">
          <g ref={refs.leftLegRef} style={{ willChange: 'transform' }}>
            <path
              d="M0 0 L-5 12 L-3 22"
              stroke="#F2B880"
              strokeWidth="6.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <ellipse cx="-5" cy="23" rx="5.5" ry="3.2" fill="#2A625A" />
          </g>
        </g>

        {/* Cream Short-Sleeve Shirt Torso */}
        <path
          d="M-10 -53 C-11 -44, -10 -36, -9 -31 L10 -31 C11 -37, 12 -45, 9 -53 Z"
          fill="#FFF3D1"
        />
        <path d="M-10 -53 L-15 -45 L-9 -41 Z" fill="#F2E0B0" />
        <path d="M9 -53 L15 -45 L9 -41 Z" fill="#E6D29E" />

        {/* Front Arm (Left Arm — exact same length as Back Arm, reaching forward) */}
        <g transform="translate(-8, -48)">
          <g ref={refs.leftArmRef} style={{ willChange: 'transform' }}>
            <path
              d="M0 0 L-12 -8 L-22 -15"
              stroke="#F2B880"
              strokeWidth="5.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <circle cx="-23" cy="-15.5" r="3.4" fill="#F2B880" />
          </g>
        </g>

        {/* Neck & Head */}
        <rect x="-3" y="-60" width="6" height="8" rx="3" fill="#DF9D63" />
        <g transform="translate(-1, -70)">
          <circle cx="0" cy="0" r="12.5" fill="#F2B880" />
          <ellipse cx="-5.5" cy="2.8" rx="2.8" ry="1.6" fill="#E67A5B" opacity="0.45" />
          {/* Eye */}
          <circle cx="-5.5" cy="-1.5" r="2" fill="#182B27" />
          <circle cx="-6.2" cy="-2.2" r="0.65" fill="#FFFFFF" />
          <path d="M-8.5 -5.2 Q-5.5 -6.6 -2.5 -5.2" stroke="#182B27" strokeWidth="1.3" strokeLinecap="round" fill="none" />

          {/* Mouth: Reach vs Beaming Smile */}
          <path
            ref={refs.mouthReachRef}
            d="M-9.5 4.2 Q-6.5 6.5 -3.5 4.2"
            stroke="#9C3F28"
            strokeWidth="1.7"
            strokeLinecap="round"
            fill="none"
          />
          <path
            ref={refs.mouthSmileRef}
            d="M-10.5 3.2 Q-6 9 -1.5 3.2 Z"
            fill="#FFFFFF"
            stroke="#9C3F28"
            strokeWidth="1.2"
            opacity="0"
          />

          {/* Windswept Dark Hair */}
          <path
            d="M-11.5 -5.5 C-12 -15, 2 -18, 10 -11 C16 -8, 16 1, 11 5.5 C10 0, 6 -3, 2 -4 C-3 -5, -7.5 -4, -11.5 -5.5 Z"
            fill="#142420"
          />
          <path
            d="M-7.5 -12 C-11 -18, -3.5 -20, 1 -15 M2 -14 C5.5 -20, 12 -17, 10 -11"
            stroke="#142420"
            strokeWidth="2.8"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      </g>
    </g>
  );
}
