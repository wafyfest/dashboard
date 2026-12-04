import React from 'react';

export interface CarRefs {
  rootRef: React.RefObject<SVGGElement | null>;
  wheelFrontRef: React.RefObject<SVGGElement | null>;
  wheelRearRef: React.RefObject<SVGGElement | null>;
  dustRef: React.RefObject<SVGGElement | null>;
}

/**
 * Vintage turquoise-blue car with joyful kids waving out the sunroof & windows,
 * driving from left to right along the canyon road.
 */
export function VintageCar({ refs }: { refs: CarRefs }) {
  return (
    <g
      ref={refs.rootRef}
      id="vintage-car"
      style={{ willChange: 'transform' }}
    >
      {/* Golden Dust Cloud behind rear wheels */}
      <g ref={refs.dustRef} opacity="0.85" style={{ willChange: 'transform, opacity' }}>
        <circle cx="-118" cy="-8" r="14" fill="#FFF0B8" opacity="0.7" />
        <circle cx="-138" cy="-12" r="19" fill="#FFE28A" opacity="0.55" />
        <circle cx="-162" cy="-16" r="15" fill="#F9CA5A" opacity="0.4" />
      </g>

      {/* Shadow underneath chassis */}
      <ellipse cx="0" cy="4" rx="108" ry="10" fill="#10221C" opacity="0.38" />

      {/* Joyful Kids Waving from Sunroof & Windows */}
      <g id="car-kids">
        {/* Kid 1 standing up in sunroof */}
        <g transform="translate(-8, -72)">
          <path d="M-7 16 L-22 -4" stroke="#F2B880" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M7 16 L22 -5" stroke="#F2B880" strokeWidth="4.5" strokeLinecap="round" />
          <rect x="-8" y="8" width="16" height="16" rx="4" fill="#FFF3D1" />
          <circle cx="0" cy="0" r="8.5" fill="#F2B880" />
          <path d="M-8 -3 C-7 -11, 7 -11, 8 -2 Z" fill="#142420" />
        </g>

        {/* Kid 2 leaning out rear window */}
        <g transform="translate(-62, -55)">
          <path d="M-6 14 L-20 4" stroke="#E09F67" strokeWidth="4" strokeLinecap="round" />
          <rect x="-6" y="7" width="13" height="12" rx="3" fill="#F59B2A" />
          <circle cx="0" cy="0" r="7.5" fill="#E09F67" />
          <path d="M-7 -2 C-6 -9, 6 -9, 7 -2 Z" fill="#1D2E28" />
        </g>

        {/* Kid 3 leaning out front passenger side */}
        <g transform="translate(46, -54)">
          <path d="M5 13 L18 1" stroke="#F2B880" strokeWidth="4" strokeLinecap="round" />
          <rect x="-6" y="7" width="13" height="12" rx="3" fill="#A6C93B" />
          <circle cx="0" cy="0" r="7.5" fill="#F2B880" />
          <path d="M-7 -2 C-6 -9, 6 -9, 7 -2 Z" fill="#142420" />
        </g>
      </g>

      {/* Car Cabin & Roof */}
      <path
        d="M-64 -34 L-44 -58 L32 -58 L54 -34 Z"
        fill="#2E7576"
        stroke="#174142"
        strokeWidth="2"
      />
      {/* Windows */}
      <polygon points="-54,-36 -40,-53 -10,-53 -10,-36" fill="#D4F0E7" opacity="0.88" />
      <polygon points="-4,-36 -4,-53 28,-53 45,-36" fill="#D4F0E7" opacity="0.88" />

      {/* Main Car Body */}
      <path
        d="M-98 -34 L90 -34 C102 -34, 106 -24, 106 -14 L106 -4 L-102 -4 L-102 -24 C-102 -30, -100 -34, -98 -34 Z"
        fill="#398E8E"
        stroke="#163F40"
        strokeWidth="2"
      />
      {/* Sunlit Warm Highlight Stripe */}
      <path d="M-98 -22 L102 -22" stroke="#8AD6CE" strokeWidth="3.5" opacity="0.7" />
      {/* Chrome Grille & Glowing Headlights */}
      <rect x="86" y="-22" width="18" height="11" rx="2" fill="#1B3637" />
      <circle cx="101" cy="-23" r="5" fill="#FFF2A6" />
      <polygon points="105,-26 155,-36 155,-10 105,-20" fill="#FFE680" opacity="0.32" />
      {/* Front & Rear Bumpers */}
      <rect x="92" y="-7" width="18" height="6" rx="3" fill="#E6E1CE" />
      <rect x="-108" y="-7" width="16" height="6" rx="3" fill="#E6E1CE" />

      {/* Rear Wheel */}
      <g transform="translate(-58, -2)">
        <g
          ref={refs.wheelRearRef}
          style={{
            willChange: 'transform',
            transformBox: 'fill-box',
            transformOrigin: 'center',
          }}
        >
          <circle cx="0" cy="0" r="16" fill="#152422" />
          <circle cx="0" cy="0" r="9" fill="#D8D2BE" />
          <line x1="-8" y1="0" x2="8" y2="0" stroke="#4D5E5B" strokeWidth="2" />
          <line x1="0" y1="-8" x2="0" y2="8" stroke="#4D5E5B" strokeWidth="2" />
        </g>
      </g>

      {/* Front Wheel */}
      <g transform="translate(58, -2)">
        <g
          ref={refs.wheelFrontRef}
          style={{
            willChange: 'transform',
            transformBox: 'fill-box',
            transformOrigin: 'center',
          }}
        >
          <circle cx="0" cy="0" r="16" fill="#152422" />
          <circle cx="0" cy="0" r="9" fill="#D8D2BE" />
          <line x1="-8" y1="0" x2="8" y2="0" stroke="#4D5E5B" strokeWidth="2" />
          <line x1="0" y1="-8" x2="0" y2="8" stroke="#4D5E5B" strokeWidth="2" />
        </g>
      </g>
    </g>
  );
}
