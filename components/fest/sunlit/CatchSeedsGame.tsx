'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw, Sparkles, Trophy, Wind } from 'lucide-react';
import { AppuppanTaadi3D } from './AppuppanTaadi3D';
import { AppuppanTaadiSeedSVG } from './SunlitArtwork';
import { CatchSeeds3DLayer } from './CatchSeeds3DLayer';
import { CATCH_TRIVIA_FACTS } from './arcadeData';

interface FloatingSeed {
  id: number;
  x: number; // percentage 8..92
  y: number; // percentage 0..105
  speedY: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  isGolden: boolean;
  scale: number;
}

interface PopBurst {
  id: number;
  x: number;
  y: number;
  text: string;
  isGolden: boolean;
}

const ROUND_SECONDS = 25;
const BEST_SCORE_KEY = 'wsf_catch_hard_best_v1';
const MISS_PENALTY = 5;

export function CatchSeedsGame({ onBestScore }: { onBestScore?: (best: number) => void }) {
  const [phase, setPhase] = useState<'idle' | 'playing' | 'ended'>('idle');
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [caughtCount, setCaughtCount] = useState(0);
  const [missedCount, setMissedCount] = useState(0);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [bestScore, setBestScore] = useState(0);
  const [seeds, setSeeds] = useState<FloatingSeed[]>([]);
  const [bursts, setBursts] = useState<PopBurst[]>([]);
  const [factIndex, setFactIndex] = useState(0);
  const [use2DFallback, setUse2DFallback] = useState(false);

  const seedsRef = useRef<FloatingSeed[]>([]);
  const hitboxRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const nextIdRef = useRef(1);
  const comboRef = useRef(0);
  const scoreRef = useRef(0);
  const spawnAccumRef = useRef(0);
  const timeLeftRef = useRef(ROUND_SECONDS);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(BEST_SCORE_KEY) || '0');
      if (Number.isFinite(saved) && saved > 0) {
        setBestScore(saved);
        onBestScore?.(saved);
      }
    } catch {
      // ignore storage errors
    }
  }, [onBestScore]);

  const createSeed = useCallback((startAtBottom = true): FloatingSeed => {
    const isGolden = Math.random() < 0.24;
    return {
      id: nextIdRef.current++,
      x: 10 + Math.random() * 80,
      y: startAtBottom ? 102 + Math.random() * 8 : 45 + Math.random() * 45,
      speedY: isGolden ? 46 + Math.random() * 18 : 30 + Math.random() * 16,
      swayAmp: 6 + Math.random() * 6,
      swayFreq: 2.2 + Math.random() * 2.0,
      phase: Math.random() * Math.PI * 2,
      isGolden,
      scale: isGolden ? 0.8 : 0.72 + Math.random() * 0.16,
    };
  }, []);

  const startGame = useCallback(() => {
    const initial = [createSeed(false), createSeed(false), createSeed(true), createSeed(false)];
    seedsRef.current = initial;
    setSeeds(initial);
    setBursts([]);
    scoreRef.current = 0;
    comboRef.current = 0;
    spawnAccumRef.current = 0;
    timeLeftRef.current = ROUND_SECONDS;
    setScore(0);
    setCombo(0);
    setBestCombo(0);
    setCaughtCount(0);
    setMissedCount(0);
    setTimeLeft(ROUND_SECONDS);
    setFactIndex((prev) => (prev + 1) % CATCH_TRIVIA_FACTS.length);
    setPhase('playing');
  }, [createSeed]);

  // Countdown timer
  useEffect(() => {
    if (phase !== 'playing') return;
    const interval = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          timeLeftRef.current = 0;
          window.clearInterval(interval);
          setPhase('ended');
          return 0;
        }
        const next = prev - 1;
        timeLeftRef.current = next;
        return next;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [phase]);

  // Save high score when round ends
  useEffect(() => {
    if (phase !== 'ended') return;
    if (scoreRef.current > bestScore) {
      setBestScore(scoreRef.current);
      onBestScore?.(scoreRef.current);
      try {
        localStorage.setItem(BEST_SCORE_KEY, String(scoreRef.current));
      } catch {
        // ignore storage errors
      }
    }
  }, [phase, bestScore, onBestScore]);

  // Physics animation loop
  useEffect(() => {
    if (phase !== 'playing') return;

    let lastTs = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      let listChanged = false;
      spawnAccumRef.current += dt;
      if (spawnAccumRef.current >= 0.44 && seedsRef.current.length < 8) {
        spawnAccumRef.current = 0;
        seedsRef.current.push(createSeed(true));
        listChanged = true;
      }

      // Wind speeds up progressively as the round nears the end
      const elapsedRatio = 1 - timeLeftRef.current / ROUND_SECONDS;
      const windRamp = 1 + elapsedRatio * 0.35;

      let missedInFrame = 0;
      const escapedPositions: number[] = [];
      const nextSeeds: FloatingSeed[] = [];
      const tSec = now / 1000;

      for (let i = 0; i < seedsRef.current.length; i++) {
        const s = seedsRef.current[i];
        const ny = s.y - s.speedY * windRamp * dt;
        const nx = Math.max(
          8,
          Math.min(92, s.x + Math.sin(tSec * s.swayFreq + s.phase) * s.swayAmp * dt * 4.2)
        );
        if (ny < -8) {
          missedInFrame += 1;
          escapedPositions.push(nx);
          listChanged = true;
        } else {
          s.x = nx;
          s.y = ny;
          nextSeeds.push(s);

          // Update hitbox DOM directly (no React re-render per frame)
          const el = hitboxRefs.current.get(s.id);
          if (el) {
            el.style.left = `${nx}%`;
            el.style.top = `${ny}%`;
          }
        }
      }

      if (missedInFrame > 0) {
        if (comboRef.current > 0) {
          comboRef.current = 0;
          setCombo(0);
        }
        scoreRef.current = Math.max(0, scoreRef.current - missedInFrame * MISS_PENALTY);
        setScore(scoreRef.current);
        setMissedCount((prev) => prev + missedInFrame);

        escapedPositions.forEach((ex) => {
          const missBurstId = nextIdRef.current++;
          setBursts((prev) => [
            ...prev.slice(-4),
            {
              id: missBurstId,
              x: Math.max(14, Math.min(86, ex)),
              y: 10,
              text: `-${MISS_PENALTY} Missed`,
              isGolden: true,
            },
          ]);
          window.setTimeout(() => {
            setBursts((prev) => prev.filter((b) => b.id !== missBurstId));
          }, 550);
        });
      }

      seedsRef.current = nextSeeds;
      if (listChanged) {
        setSeeds([...nextSeeds]);
      }
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafRef.current);
  }, [phase, createSeed]);

  const handleCatchSeed = (seed: FloatingSeed) => {
    if (phase !== 'playing') return;

    seedsRef.current = seedsRef.current.filter((s) => s.id !== seed.id);
    setSeeds(seedsRef.current);

    const nextCombo = comboRef.current + 1;
    comboRef.current = nextCombo;
    setCombo(nextCombo);
    setBestCombo((prev) => Math.max(prev, nextCombo));
    setCaughtCount((prev) => prev + 1);

    const multiplier = nextCombo >= 6 ? 3 : nextCombo >= 3 ? 2 : 1;
    const basePts = seed.isGolden ? 30 : 10;
    const gained = basePts * multiplier;

    scoreRef.current += gained;
    setScore(scoreRef.current);

    const burstId = nextIdRef.current++;
    setBursts((prev) => [
      ...prev.slice(-6),
      {
        id: burstId,
        x: seed.x,
        y: seed.y,
        text: multiplier > 1 ? `+${gained} (${multiplier}x)` : `+${gained}`,
        isGolden: seed.isGolden,
      },
    ]);

    window.setTimeout(() => {
      setBursts((prev) => prev.filter((b) => b.id !== burstId));
    }, 650);
  };

  return (
    <div className="space-y-3">
      {/* HUD */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[#FFFDF5]/80 border border-[#F59E0B]/30">
        <div className="flex items-center gap-3 text-xs sm:text-sm font-body font-bold text-[#2D1B06]">
          <span>
            Score: <span className="text-[#E62E2D]">{score}</span>
          </span>
          <span className="text-[#9A5B13]/40">•</span>
          <span>
            Combo:{' '}
            <span className={combo >= 3 ? 'text-[#569E26]' : 'text-[#6E4110]'}>
              {combo}x
            </span>
          </span>
        </div>

        <div className="flex items-center gap-3 text-xs font-body font-bold">
          <span className="px-2 py-0.5 rounded-full bg-[#E62E2D]/15 border border-[#E62E2D]/30 text-[#E62E2D] text-[10px] uppercase tracking-wider">
            Hard
          </span>
          <span className="inline-flex items-center gap-1 text-[#9A5B13]">
            <Trophy className="w-3.5 h-3.5 text-[#D97706]" />
            Best: {bestScore}
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-full border ${
              timeLeft <= 5 && phase === 'playing'
                ? 'bg-[#E62E2D]/15 border-[#E62E2D]/40 text-[#E62E2D]'
                : 'bg-[#FFB800]/20 border-[#D97706]/30 text-[#6E4110]'
            }`}
          >
            {timeLeft}s
          </span>
        </div>
      </div>

      {/* Sunlit Sky Arena */}
      <div
        className="relative h-[320px] sm:h-[360px] w-full rounded-[1.75rem] overflow-hidden border border-[#FFFDF5]/90 shadow-inner select-none"
        style={{
          background:
            'radial-gradient(circle at 75% 18%, rgba(255,253,240,0.92) 0%, rgba(255,210,63,0.75) 28%, rgba(255,168,0,0.85) 75%, rgba(245,158,11,0.9) 100%)',
        }}
      >
        {/* Soft Sunlit Breeze Rings */}
        <div className="pointer-events-none absolute -top-10 -right-10 w-44 h-44 rounded-full bg-[#FFFDF5]/35 blur-2xl" />
        <div className="pointer-events-none absolute bottom-0 inset-x-0 h-16 bg-gradient-to-t from-[#569E26]/20 to-transparent" />

        {phase === 'playing' && (
          <>
            <CatchSeeds3DLayer
              seedsRef={seedsRef}
              active={phase === 'playing'}
              onFallback={() => setUse2DFallback(true)}
            />

            {seeds.map((seed) => (
              <button
                key={seed.id}
                ref={(el) => {
                  if (el) hitboxRefs.current.set(seed.id, el);
                  else hitboxRefs.current.delete(seed.id);
                }}
                type="button"
                onPointerDown={() => handleCatchSeed(seed)}
                aria-label={seed.isGolden ? 'Catch golden Appuppan Taadi seed' : 'Catch Appuppan Taadi seed'}
                style={{
                  left: `${seed.x}%`,
                  top: `${seed.y}%`,
                  transform: 'translate(-50%, -50%)',
                }}
                className="absolute z-20 w-16 h-16 rounded-full cursor-pointer active:scale-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E62E2D] flex items-center justify-center touch-none"
              >
                {seed.isGolden && (
                  <span
                    className="pointer-events-none absolute inset-0 rounded-full"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(230,46,45,0.28) 0%, rgba(255,184,0,0.18) 55%, rgba(255,253,245,0) 75%)',
                    }}
                  />
                )}
                {use2DFallback && (
                  <AppuppanTaadiSeedSVG
                    className="w-12 h-14 sm:w-14 sm:h-16 drop-shadow-[0_4px_10px_rgba(146,64,14,0.22)]"
                    glow={seed.isGolden}
                    idSuffix={`catch-${seed.id}`}
                  />
                )}
              </button>
            ))}

            {bursts.map((burst) => (
              <div
                key={burst.id}
                style={{ left: `${burst.x}%`, top: `${burst.y}%` }}
                className={`pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2 px-2 py-0.5 rounded-full font-body font-bold text-xs whitespace-nowrap shadow-sm ${
                  burst.isGolden
                    ? 'bg-[#FFFDF5]/90 text-[#E62E2D] border border-[#E62E2D]/30'
                    : 'bg-[#FFFDF5]/85 text-[#2D1B06] border border-[#D97706]/25'
                }`}
              >
                {burst.text}
              </div>
            ))}
          </>
        )}

        {phase === 'idle' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#FFF8E7]/45 backdrop-blur-[2px]">
            <div className="w-16 h-20 mb-1">
              <AppuppanTaadi3D
                hairCount={480}
                cameraDistance={24}
                autoRotateSpeed={0.014}
                className="w-full h-full"
              />
            </div>
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#E62E2D]/15 border border-[#E62E2D]/30 text-[#E62E2D] text-[10px] font-body font-bold uppercase tracking-widest mb-1.5">
              Hard Mode
            </span>
            <h4 className="font-display font-bold text-xl sm:text-2xl text-[#2D1B06]">
              Catch the Appuppan Taadi
            </h4>
            <p className="mt-1.5 max-w-sm text-xs sm:text-sm font-body text-[#4A2C0A]">
              Fierce gusts, smaller seeds, and accelerating winds! Golden-halo seeds grant{' '}
              <span className="font-bold text-[#E62E2D]">30 pts</span>, streaks unlock{' '}
              <span className="font-bold text-[#569E26]">3x combo</span>, and every escaped seed costs{' '}
              <span className="font-bold text-[#E62E2D]">-{MISS_PENALTY} pts</span>.
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#E62E2D] hover:bg-[#c82322] text-[#FFFDF5] font-body font-bold text-sm shadow-lg transition-transform hover:scale-105 cursor-pointer"
            >
              <Wind className="w-4 h-4" />
              Start 25s Gale
            </button>
          </div>
        )}

        {phase === 'ended' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#FFF8E7]/85 backdrop-blur-md">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#569E26]/15 border border-[#569E26]/30 text-[#3F7D18] text-[11px] font-body font-bold uppercase tracking-wider mb-2">
              <Sparkles className="w-3.5 h-3.5" />
              Breeze Complete
            </span>
            <h4 className="font-display font-bold text-2xl sm:text-3xl text-[#2D1B06]">
              {score} Points
            </h4>
            <p className="mt-1 text-xs sm:text-sm font-body text-[#6E4110]">
              {caughtCount} caught • {missedCount} missed • Best combo {bestCombo}x
            </p>
            <div className="mt-3 max-w-sm rounded-2xl bg-[#FFFDF5]/90 border border-[#F59E0B]/30 px-4 py-2.5 text-xs font-body text-[#4A2C0A]">
              <span className="font-bold text-[#9A5B13]">WSF Fact: </span>
              {CATCH_TRIVIA_FACTS[factIndex]}
            </div>
            <button
              type="button"
              onClick={startGame}
              className="mt-4 inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#2D1B06] hover:bg-[#4A2C0A] text-[#FFFDF5] font-body font-bold text-xs sm:text-sm shadow-md transition-transform hover:scale-105 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Play Again
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
