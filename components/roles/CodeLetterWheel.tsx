'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Dices, Loader2, Sparkles } from 'lucide-react';

interface CodeLetterWheelProps {
  availableLetters: string[];
  disabled?: boolean;
  onSpinDraw: () => Promise<string | null>;
  onRevealComplete: (codeLetter: string) => void;
}

const SLICE_PALETTE = [
  { fill: '#f59e0b', text: '#090d1a' }, // amber-500
  { fill: '#fef3c7', text: '#78350f' }, // amber-100
  { fill: '#fbbf24', text: '#090d1a' }, // amber-400
  { fill: '#fde68a', text: '#78350f' }, // amber-200
  { fill: '#d97706', text: '#ffffff' }, // amber-600
  { fill: '#fffbeb', text: '#92400e' }, // amber-50
];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeSector(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return [
    'M', cx, cy,
    'L', start.x, start.y,
    'A', r, r, 0, largeArcFlag, 0, end.x, end.y,
    'Z',
  ].join(' ');
}

export function CodeLetterWheel({
  availableLetters,
  disabled = false,
  onSpinDraw,
  onRevealComplete,
}: CodeLetterWheelProps) {
  const letters = availableLetters.length > 0 ? availableLetters : ['A'];
  const [rotation, setRotation] = useState(0);
  const [phase, setPhase] = useState<'idle' | 'requesting' | 'spinning' | 'revealed'>('idle');
  const [wonLetter, setWonLetter] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleSpin = async () => {
    if (disabled || phase !== 'idle') return;
    setPhase('requesting');

    const assigned = await onSpinDraw();
    if (!assigned) {
      setPhase('idle');
      return;
    }

    const cleanAssigned = assigned.trim().toUpperCase();
    setWonLetter(cleanAssigned);

    const n = letters.length;
    const sliceAngle = 360 / n;
    const idx = letters.findIndex(l => l.toUpperCase() === cleanAssigned);
    const targetIdx = idx >= 0 ? idx : 0;

    // Land the target slice under the top pointer (0 deg from 12 o'clock)
    const desiredMod = (360 - ((targetIdx * sliceAngle) % 360)) % 360;
    const jitter = n > 1 ? (Math.random() - 0.5) * sliceAngle * 0.45 : 0;
    const currentMod = ((rotation % 360) + 360) % 360;
    const deltaMod = ((desiredMod - currentMod) + 360) % 360;
    const nextRotation = rotation + 5 * 360 + deltaMod + jitter;

    setPhase('spinning');
    // Force next frame so CSS transition applies cleanly from current rotation
    requestAnimationFrame(() => {
      setRotation(nextRotation);
    });

    timerRef.current = setTimeout(() => {
      setPhase('revealed');
      import('canvas-confetti')
        .then(mod => {
          const confetti = mod.default;
          confetti({
            particleCount: 70,
            spread: 65,
            origin: { y: 0.55 },
            colors: ['#f59e0b', '#fbbf24', '#10b981', '#ffffff'],
          });
        })
        .catch(() => {});
      onRevealComplete(cleanAssigned);
    }, 2450);
  };

  const size = 240;
  const cx = size / 2;
  const cy = size / 2;
  const r = 108;
  const n = letters.length;
  const sliceAngle = 360 / n;
  const fontSize = n > 18 ? 10 : n > 10 ? 12 : 15;

  return (
    <div className="flex flex-col items-center gap-3 py-2">
      {/* Wheel Container */}
      <div className="relative flex items-center justify-center">
        {/* Top Pointer Needle */}
        <div
          className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 drop-shadow-md"
          aria-hidden="true"
        >
          <div className="w-0 h-0 border-l-[10px] border-r-[10px] border-t-[18px] border-l-transparent border-r-transparent border-t-rose-500" />
        </div>

        {/* Outer Glow Ring */}
        <div className="relative rounded-full p-1.5 bg-gradient-to-br from-amber-400/40 via-amber-500/20 to-amber-600/40 border border-amber-500/40 shadow-lg">
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            className={phase === 'requesting' ? 'animate-spin' : ''}
            style={
              phase === 'requesting'
                ? { animationDuration: '0.6s' }
                : {
                    transform: `rotate(${rotation}deg)`,
                    transition:
                      phase === 'spinning'
                        ? 'transform 2.4s cubic-bezier(0.12, 0.85, 0.18, 1)'
                        : 'none',
                  }
            }
          >
            {n === 1 ? (
              <g>
                <circle cx={cx} cy={cy} r={r} fill={SLICE_PALETTE[0].fill} stroke="#92400e" strokeWidth="2" />
                <text
                  x={cx}
                  y={cy - r * 0.52}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={SLICE_PALETTE[0].text}
                  fontSize={18}
                  fontWeight="800"
                  fontFamily="monospace"
                >
                  {letters[0]}
                </text>
              </g>
            ) : (
              letters.map((letter, i) => {
                const startAngle = i * sliceAngle - sliceAngle / 2 - 90;
                const endAngle = i * sliceAngle + sliceAngle / 2 - 90;
                const palette = SLICE_PALETTE[i % SLICE_PALETTE.length];
                const midAngle = i * sliceAngle - 90;
                const textPos = polarToCartesian(cx, cy, r * 0.7, midAngle);

                return (
                  <g key={`${letter}-${i}`}>
                    <path
                      d={describeSector(cx, cy, r, startAngle, endAngle)}
                      fill={palette.fill}
                      stroke="rgba(120, 53, 15, 0.35)"
                      strokeWidth="1.2"
                    />
                    <text
                      x={textPos.x}
                      y={textPos.y}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={palette.text}
                      fontSize={fontSize}
                      fontWeight="800"
                      fontFamily="monospace"
                      transform={`rotate(${i * sliceAngle}, ${textPos.x}, ${textPos.y})`}
                    >
                      {letter}
                    </text>
                  </g>
                );
              })
            )}
          </svg>

          {/* Center Spin Hub */}
          <button
            type="button"
            disabled={disabled || phase !== 'idle'}
            onClick={handleSpin}
            className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-14 h-14 rounded-full border-4 border-[var(--bg-elevated)] shadow-lg flex flex-col items-center justify-center font-heading font-extrabold text-[11px] tracking-wider transition-transform ${
              disabled || phase !== 'idle'
                ? 'bg-amber-500/70 text-[#090d1a] cursor-not-allowed'
                : 'bg-[var(--f-saffron)] text-[#090d1a] hover:scale-105 active:scale-95 cursor-pointer'
            }`}
            title={disabled ? 'Mark participant Present first' : 'Spin wheel to draw random code letter'}
          >
            {phase === 'requesting' || phase === 'spinning' ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : phase === 'revealed' && wonLetter ? (
              <span className="font-mono text-base">{wonLetter}</span>
            ) : (
              <>
                <Dices className="w-4 h-4 mb-0.5" />
                <span>SPIN</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Status caption */}
      <div className="text-center text-xs font-sans">
        {phase === 'idle' && (
          <p className="text-[11px] text-[var(--text-secondary)] flex items-center justify-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[var(--f-saffron)]" />
            <span>
              Tap <strong>SPIN</strong> to draw from remaining pool ({letters.join(', ')})
            </span>
          </p>
        )}
        {phase === 'requesting' && (
          <p className="text-[11px] font-semibold text-[var(--f-saffron-text)]">
            Locking server draw...
          </p>
        )}
        {phase === 'spinning' && (
          <p className="text-[11px] font-semibold text-[var(--f-saffron-text)] animate-pulse">
            Spinning the lot wheel...
          </p>
        )}
        {phase === 'revealed' && wonLetter && (
          <p className="text-xs font-heading font-bold text-emerald-600 dark:text-emerald-400">
            Code Letter &ldquo;{wonLetter}&rdquo; Allotted!
          </p>
        )}
      </div>
    </div>
  );
}
