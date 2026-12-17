'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RotateCcw, Sparkles, Timer, Trophy } from 'lucide-react';
import { MEMORY_PAIRS, type MemoryPair } from './arcadeData';
import { AppuppanTaadiSeedSVG } from './SunlitArtwork';

interface MemoryCard extends MemoryPair {
  uid: number;
  flipped: boolean;
  matched: boolean;
}

const MEMORY_BEST_KEY = 'wsf_memory_best_moves_v1';

function buildShuffledDeck(): MemoryCard[] {
  const doubled = [...MEMORY_PAIRS, ...MEMORY_PAIRS].map((pair, index) => ({
    ...pair,
    uid: index,
    flipped: false,
    matched: false,
  }));
  for (let i = doubled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [doubled[i], doubled[j]] = [doubled[j], doubled[i]];
  }
  return doubled;
}

export function SeedMemoryGame() {
  const [cards, setCards] = useState<MemoryCard[]>(() => buildShuffledDeck());
  const [selectedUids, setSelectedUids] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [started, setStarted] = useState(false);
  const [won, setWon] = useState(false);
  const [bestMoves, setBestMoves] = useState<number | null>(null);
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    setCards(buildShuffledDeck());
    try {
      const saved = Number(localStorage.getItem(MEMORY_BEST_KEY) || '0');
      if (Number.isFinite(saved) && saved > 0) setBestMoves(saved);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (!started || won) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [started, won]);

  const resetGame = useCallback(() => {
    setCards(buildShuffledDeck());
    setSelectedUids([]);
    setMoves(0);
    setElapsedSec(0);
    setStarted(false);
    setWon(false);
    setLocked(false);
  }, []);

  const handleFlip = (uid: number) => {
    if (locked || won) return;
    const target = cards.find((c) => c.uid === uid);
    if (!target || target.flipped || target.matched) return;

    if (!started) setStarted(true);

    const updated = cards.map((c) => (c.uid === uid ? { ...c, flipped: true } : c));
    setCards(updated);

    const nextSelected = [...selectedUids, uid];
    setSelectedUids(nextSelected);

    if (nextSelected.length === 2) {
      setLocked(true);
      const nextMoves = moves + 1;
      setMoves(nextMoves);

      const [firstUid, secondUid] = nextSelected;
      const firstCard = updated.find((c) => c.uid === firstUid);
      const secondCard = updated.find((c) => c.uid === secondUid);

      if (firstCard && secondCard && firstCard.id === secondCard.id) {
        const matchedDeck = updated.map((c) =>
          c.uid === firstUid || c.uid === secondUid ? { ...c, matched: true } : c
        );
        setCards(matchedDeck);
        setSelectedUids([]);
        setLocked(false);

        if (matchedDeck.every((c) => c.matched)) {
          setWon(true);
          if (bestMoves === null || nextMoves < bestMoves) {
            setBestMoves(nextMoves);
            try {
              localStorage.setItem(MEMORY_BEST_KEY, String(nextMoves));
            } catch {
              // ignore storage errors
            }
          }
        }
      } else {
        window.setTimeout(() => {
          setCards((prev) =>
            prev.map((c) =>
              c.uid === firstUid || c.uid === secondUid ? { ...c, flipped: false } : c
            )
          );
          setSelectedUids([]);
          setLocked(false);
        }, 720);
      }
    }
  };

  return (
    <div className="space-y-3">
      {/* HUD */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[#FFFDF5]/80 border border-[#F59E0B]/30 text-xs font-body font-bold text-[#2D1B06]">
        <div className="flex items-center gap-3">
          <span>Moves: {moves}</span>
          <span className="inline-flex items-center gap-1 text-[#6E4110]">
            <Timer className="w-3.5 h-3.5 text-[#D97706]" />
            {elapsedSec}s
          </span>
        </div>
        <div className="flex items-center gap-3">
          {bestMoves !== null && (
            <span className="inline-flex items-center gap-1 text-[#3F7D18]">
              <Trophy className="w-3.5 h-3.5" />
              Best: {bestMoves} moves
            </span>
          )}
          <button
            type="button"
            onClick={resetGame}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFB800]/20 hover:bg-[#FFB800]/35 text-[#6E4110] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        </div>
      </div>

      {/* 4x3 Seed Pod Grid */}
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
        {cards.map((card) => {
          const isOpen = card.flipped || card.matched;
          return (
            <button
              key={card.uid}
              type="button"
              onClick={() => handleFlip(card.uid)}
              disabled={isOpen || locked}
              aria-label={isOpen ? `${card.label} (${card.sublabel})` : 'Flip sunlit seed pod'}
              className={`group relative h-20 sm:h-24 rounded-2xl border transition-all duration-300 flex flex-col items-center justify-center p-2 text-center ${
                card.matched
                  ? 'bg-[#569E26]/15 border-[#569E26]/60 shadow-[0_0_16px_rgba(86,158,38,0.2)]'
                  : isOpen
                  ? 'bg-[#FFFDF5] border-[#D97706]/50 shadow-md'
                  : 'bg-gradient-to-br from-[#FFF8E7]/90 to-[#FFD23F]/50 border-[#FFFDF5] hover:-translate-y-0.5 hover:shadow-md cursor-pointer'
              }`}
            >
              {isOpen ? (
                <>
                  <span
                    className="w-2 h-2 rounded-full mb-1"
                    style={{ backgroundColor: card.accent }}
                  />
                  <span className="font-display font-bold text-xs sm:text-sm text-[#2D1B06] leading-tight">
                    {card.label}
                  </span>
                  <span className="font-malayalam text-[11px] font-medium text-[#6E4110] mt-0.5">
                    {card.sublabel}
                  </span>
                </>
              ) : (
                <AppuppanTaadiSeedSVG
                  className="w-8 h-10 opacity-75 group-hover:opacity-100 group-hover:scale-110 transition-all"
                  idSuffix={`mem-${card.uid}`}
                />
              )}
            </button>
          );
        })}
      </div>

      {won && (
        <div className="rounded-2xl bg-[#569E26]/15 border border-[#569E26]/40 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-body font-bold text-[#2D1B06]">
            <Sparkles className="w-4 h-4 text-[#569E26]" />
            All 6 Seed Pods Matched in {moves} moves ({elapsedSec}s)!
          </div>
          <button
            type="button"
            onClick={resetGame}
            className="px-3.5 py-1.5 rounded-full bg-[#2D1B06] text-[#FFFDF5] text-xs font-body font-bold hover:bg-[#4A2C0A] cursor-pointer"
          >
            Play Again
          </button>
        </div>
      )}
    </div>
  );
}
