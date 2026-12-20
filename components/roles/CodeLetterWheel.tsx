'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Dices, Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface CodeLetterWheelProps {
  availableLetters: string[];
  disabled?: boolean;
  onSpinDraw: () => Promise<string | null>;
  onRevealComplete: (codeLetter: string) => void;
}

const TILE_W = 56;
const GAP = 8;
const STEP = TILE_W + GAP;

const TILE_STYLES = [
  'bg-amber-500/15 border-amber-500/40 text-[var(--f-saffron-text)]',
  'bg-[var(--bg-page)] border-[var(--border-subtle)] text-[var(--text-primary)]',
  'bg-amber-400/15 border-amber-400/40 text-amber-700 dark:text-amber-300',
];

function cryptoRandomInt(max: number): number {
  if (max <= 1) return 0;
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const limit = Math.floor(0x100000000 / max) * max;
    const arr = new Uint32Array(1);
    while (true) {
      crypto.getRandomValues(arr);
      if (arr[0] < limit) return arr[0] % max;
    }
  }
  return Math.floor(Math.random() * max);
}

function cryptoShuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = cryptoRandomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildUnpredictableReel(letters: string[], minTiles = 56): string[] {
  const items: string[] = [];
  while (items.length < minTiles) {
    items.push(...cryptoShuffle(letters));
  }
  return items;
}

export function CodeLetterWheel({
  availableLetters,
  disabled = false,
  onSpinDraw,
  onRevealComplete,
}: CodeLetterWheelProps) {
  const letters = useMemo(
    () => (availableLetters.length > 0 ? availableLetters : ['A']),
    [availableLetters]
  );

  const [reelItems, setReelItems] = useState<string[]>(() => buildUnpredictableReel(letters));
  const [phase, setPhase] = useState<'idle' | 'requesting' | 'sliding' | 'revealed'>('idle');
  const [offsetX, setOffsetX] = useState(0);
  const [wonLetter, setWonLetter] = useState<string | null>(null);
  const [targetTileIdx, setTargetTileIdx] = useState<number | null>(null);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (phase === 'idle') {
      setReelItems(buildUnpredictableReel(letters));
    }
  }, [letters, phase]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleDraw = async () => {
    if (disabled || phase !== 'idle') return;
    setPhase('requesting');

    const assigned = await onSpinDraw();
    if (!assigned) {
      setPhase('idle');
      return;
    }

    const cleanAssigned = assigned.trim().toUpperCase();
    setWonLetter(cleanAssigned);

    // Build a fresh cryptographically shuffled reel for this draw
    const freshReel = buildUnpredictableReel(letters, 64);

    // Pick a random landing slot in the final third of the reel (tiles 40..54)
    const minIdx = Math.min(40, Math.max(8, freshReel.length - 16));
    const maxIdx = Math.max(minIdx + 1, freshReel.length - 6);
    const landingTileIdx = minIdx + cryptoRandomInt(maxIdx - minIdx);
    freshReel[landingTileIdx] = cleanAssigned;

    setReelItems(freshReel);
    setTargetTileIdx(landingTileIdx);

    const viewportWidth = viewportRef.current?.clientWidth || 320;
    const targetCenter = landingTileIdx * STEP + TILE_W / 2;
    const jitter = cryptoRandomInt(17) - 8; // -8px..+8px inside the center frame
    const finalOffset = viewportWidth / 2 - targetCenter + jitter;

    setOffsetX(0);
    setPhase('sliding');

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setOffsetX(finalOffset);
      });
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
    }, 2500);
  };

  return (
    <div className="flex flex-col items-center gap-3.5 py-2">
      {/* Sliding Loop Viewport */}
      <div className="relative w-full">
        {/* Center Top & Bottom Pointer */}
        <div
          className="absolute -top-2 left-1/2 -translate-x-1/2 z-20 drop-shadow-md pointer-events-none"
          aria-hidden="true"
        >
          <div className="w-0 h-0 border-l-[8px] border-r-[8px] border-t-[12px] border-l-transparent border-r-transparent border-t-rose-500" />
        </div>
        <div
          className="absolute -bottom-2 left-1/2 -translate-x-1/2 z-20 drop-shadow-md pointer-events-none"
          aria-hidden="true"
        >
          <div className="w-0 h-0 border-l-[8px] border-r-[8px] border-b-[12px] border-l-transparent border-r-transparent border-b-rose-500" />
        </div>

        {/* Center Highlight Frame */}
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[62px] h-[68px] rounded-xl border-2 border-rose-500/70 bg-amber-500/5 z-10 pointer-events-none"
          aria-hidden="true"
        />

        {/* Edge Fades + Track */}
        <div
          ref={viewportRef}
          className="relative w-full h-20 overflow-hidden rounded-xl border border-amber-500/30 bg-[var(--bg-subtle)] flex items-center shadow-inner"
        >
          <div className="absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-[var(--bg-subtle)] to-transparent z-10 pointer-events-none" />
          <div className="absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[var(--bg-subtle)] to-transparent z-10 pointer-events-none" />

          <div
            className="flex items-center will-change-transform"
            style={{
              gap: `${GAP}px`,
              transform: `translate3d(${offsetX}px, 0, 0)`,
              transition:
                phase === 'sliding'
                  ? 'transform 2.4s cubic-bezier(0.08, 0.85, 0.16, 1)'
                  : 'none',
            }}
          >
            {reelItems.map((letter, i) => {
              const isWinner = phase === 'revealed' && i === targetTileIdx;
              const styleClass = isWinner
                ? 'bg-[var(--f-saffron)] border-amber-600 text-[#090d1a] scale-110 shadow-lg shadow-amber-500/30'
                : TILE_STYLES[i % TILE_STYLES.length];
              return (
                <div
                  key={`${letter}-${i}`}
                  style={{ width: `${TILE_W}px` }}
                  className={`shrink-0 h-14 rounded-xl border flex items-center justify-center font-mono font-extrabold text-xl transition-transform ${styleClass}`}
                >
                  {letter}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Draw Button */}
      <Button
        type="button"
        variant="saffron"
        size="sm"
        disabled={disabled || phase !== 'idle'}
        onClick={handleDraw}
        className="w-full font-bold text-xs gap-2 cursor-pointer"
        title={disabled ? 'Mark participant Present first' : 'Slide letters and draw a random code letter'}
      >
        {phase === 'requesting' || phase === 'sliding' ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{phase === 'requesting' ? 'Preparing Draw...' : 'Sliding Letters...'}</span>
          </>
        ) : phase === 'revealed' && wonLetter ? (
          <span>Code Letter &ldquo;{wonLetter}&rdquo; Allotted!</span>
        ) : (
          <>
            <Dices className="w-4 h-4" />
            <span>Draw Code Letter</span>
          </>
        )}
      </Button>

      {/* Status caption */}
      <div className="text-center text-xs font-sans">
        {phase === 'idle' && (
          <p className="text-[11px] text-[var(--text-secondary)] flex items-center justify-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[var(--f-saffron)]" />
            <span>
              Tap <strong>Draw Code Letter</strong> to slide &amp; pick randomly from ({letters.join(', ')})
            </span>
          </p>
        )}
        {phase === 'requesting' && (
          <p className="text-[11px] font-semibold text-[var(--f-saffron-text)]">
            Locking server draw...
          </p>
        )}
        {phase === 'sliding' && (
          <p className="text-[11px] font-semibold text-[var(--f-saffron-text)] animate-pulse">
            Sliding through available letters...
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
