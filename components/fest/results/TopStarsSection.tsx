'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Crown,
  ChevronLeft,
  ChevronRight,
  Star,
} from 'lucide-react';
import type {
  PublicNotableStarItem,
  PublicTopScorer,
} from '@/lib/server/publicResultsData';

interface TopStarsSectionProps {
  notableStars: PublicNotableStarItem[];
  topScorers: PublicTopScorer[];
  notableStarsHidden: boolean;
}

interface StarCardItem {
  key: string;
  kind: 'scorer' | 'notable';
  rank?: number;
  badgeText: string;
  name: string;
  college: string;
  subline: string;
  cicNo: string | null;
  chestNo: string | null;
  points?: number;
  wins?: PublicTopScorer['wins'];
}

interface StarSlide {
  id: string;
  title: string;
  subtitle: string;
  items: StarCardItem[];
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'W';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function StudentPhoto({
  cicNo,
  chestNo,
  name,
  className = '',
  fallbackClassName = '',
}: {
  cicNo: string | null;
  chestNo?: string | null;
  name: string;
  className?: string;
  fallbackClassName?: string;
}) {
  const photoId =
    cicNo || (chestNo ? chestNo.replace(/^(ST-|CH-)/i, '').trim() : '');
  const src = photoId
    ? `/api/student-photo?cic=${encodeURIComponent(photoId)}`
    : '';
  const [errored, setErrored] = useState(false);

  if (!src || errored) {
    return (
      <div
        className={`flex items-center justify-center font-display font-bold select-none ${fallbackClassName}`}
        aria-label={name}
      >
        {getInitials(name)}
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={name}
      onError={() => setErrored(true)}
      loading="lazy"
      decoding="async"
      className={className}
    />
  );
}

// Cohesive monochromatic/analogous warm espresso-amber family (60-30-10 harmony with the sunlit canvas)
const FRAME_PALETTES = [
  {
    frameBg: '#2D1B06', // #1 Champion: Deep Espresso Anchor
    badgeBg: 'bg-[#FFB800] text-[#2D1B06]',
    subText: 'text-[#FDE68A]',
    sideText: 'text-[#FDE68A]/55',
  },
  {
    frameBg: '#4A2B11', // #2 Runner-Up: Warm Umber
    badgeBg: 'bg-[#FDE68A] text-[#2D1B06]',
    subText: 'text-[#FCD34D]',
    sideText: 'text-[#FDE68A]/55',
  },
  {
    frameBg: '#6B3B16', // #3 Third Place: Rich Cinnamon-Amber
    badgeBg: 'bg-[#FFF8E7] text-[#4A2B11]',
    subText: 'text-[#FEF3C7]',
    sideText: 'text-[#FEF3C7]/55',
  },
];

export function TopStarsSection({
  notableStars,
  topScorers,
  notableStarsHidden,
}: TopStarsSectionProps) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [direction, setDirection] = useState(1);
  const [paused, setPaused] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const slides: StarSlide[] = useMemo(() => {
    const out: StarSlide[] = [];
    const limitedScorers = topScorers.slice(0, 6);

    if (limitedScorers.length > 0) {
      const scorerCards: StarCardItem[] = limitedScorers.map((s) => ({
        key: `scorer-${s.collegeAfflNo ?? 'na'}-${s.chestNo}`,
        kind: 'scorer',
        rank: s.rank,
        badgeText: `#${s.rank} • ${s.points} pts`,
        name: s.name,
        college: s.collegeShort || s.collegeName,
        subline: `#${s.chestNo}${s.phase ? ` • ${s.phase}` : ''} • ${s.golds} 1st / ${s.silvers} 2nd / ${s.bronzes} 3rd`,
        cicNo: s.cicNo,
        chestNo: s.chestNo,
        points: s.points,
        wins: s.wins,
      }));

      for (let i = 0; i < scorerCards.length; i += 3) {
        const chunk = scorerCards.slice(i, i + 3);
        const arranged =
          i === 0 && chunk.length === 3 ? [chunk[1], chunk[0], chunk[2]] : chunk;
        out.push({
          id: `scorers-${i}`,
          title: 'Top Individual Champions',
          subtitle: 'Top 6 individual scorers across published events',
          items: arranged,
        });
      }
    }

    if (!notableStarsHidden && notableStars.length > 0) {
      const notableCards: StarCardItem[] = notableStars.slice(0, 6).map((n) => ({
        key: `notable-${n.id}`,
        kind: 'notable',
        badgeText: n.category || 'Notable Star',
        name: n.student_name,
        college:
          n.college_name ||
          (n.college_affl_no ? `Campus #${n.college_affl_no}` : 'Wafy Campus'),
        subline: n.chest_no ? `Chest #${n.chest_no}` : 'Official Star Honoree',
        cicNo: n.cicNo,
        chestNo: n.chest_no,
      }));

      for (let i = 0; i < notableCards.length; i += 3) {
        const chunk = notableCards.slice(i, i + 3);
        out.push({
          id: `notable-${i}`,
          title: 'Official Notable Stars',
          subtitle: 'Committee-recognized festival performers',
          items: chunk,
        });
      }
    }

    return out;
  }, [topScorers, notableStars, notableStarsHidden]);

  const totalSlides = slides.length;
  const safeIdx = totalSlides > 0 ? slideIdx % totalSlides : 0;
  const currentSlide = slides[safeIdx];

  useEffect(() => {
    if (totalSlides <= 1 || paused || selectedKey) return;
    const timer = setInterval(() => {
      setDirection(1);
      setSlideIdx((prev) => (prev + 1) % totalSlides);
    }, 6500);
    return () => clearInterval(timer);
  }, [totalSlides, paused, selectedKey]);

  if (totalSlides === 0 || !currentSlide) {
    return null;
  }

  const goTo = (nextIdx: number, dir: number) => {
    setDirection(dir);
    setSelectedKey(null);
    setSlideIdx((nextIdx + totalSlides) % totalSlides);
  };

  const expandedCard = currentSlide.items.find((it) => it.key === selectedKey);

  return (
    <section id="stars" className="scroll-mt-24 space-y-5">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <h2 className="font-display font-bold text-3xl sm:text-4xl text-[#2D1B06] leading-tight">
          Festival Stars &amp; Top Scorers
        </h2>
      </div>

      {/* Blended Sunlit Parchment Star Stage */}
      <div
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        className="relative rounded-[2.25rem] overflow-hidden border border-[#F59E0B]/35 shadow-[0_18px_52px_rgba(146,64,14,0.10)] backdrop-blur-md"
        style={{
          background:
            'radial-gradient(circle at 50% 15%, rgba(255, 224, 130, 0.52) 0%, rgba(255, 248, 231, 0.92) 55%, rgba(255, 253, 245, 0.96) 100%)',
        }}
      >
        <div className="relative z-10 p-6 sm:p-8 space-y-6">
          {/* Stage Top Bar: Slide Title + Prev/Next Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-body font-extrabold uppercase tracking-[0.18em] text-[#9A5B13]">
                {currentSlide.items[0]?.kind === 'notable' ? (
                  <Star className="w-3.5 h-3.5 text-[#D97706] fill-[#F59E0B]" />
                ) : (
                  <Crown className="w-3.5 h-3.5 text-[#E62E2D]" />
                )}
                <span>{currentSlide.subtitle}</span>
              </span>
              <h3 className="font-display font-bold text-2xl sm:text-3xl text-[#2D1B06] mt-0.5">
                {currentSlide.title}
              </h3>
            </div>

            {totalSlides > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => goTo(safeIdx - 1, -1)}
                  aria-label="Previous stars slide"
                  className="w-9 h-9 rounded-full bg-[#FFFDF5] border border-[#9A5B13]/25 flex items-center justify-center text-[#5C3811] hover:bg-[#2D1B06] hover:text-[#FFFDF5] transition-colors cursor-pointer shadow-xs"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-mono font-bold text-[#78440E] tabular-nums px-1.5">
                  {safeIdx + 1} / {totalSlides}
                </span>
                <button
                  type="button"
                  onClick={() => goTo(safeIdx + 1, 1)}
                  aria-label="Next stars slide"
                  className="w-9 h-9 rounded-full bg-[#FFFDF5] border border-[#9A5B13]/25 flex items-center justify-center text-[#5C3811] hover:bg-[#2D1B06] hover:text-[#FFFDF5] transition-colors cursor-pointer shadow-xs"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* Sliding 3-Star Polaroid Photo-Booth Frame Grid */}
          <div className="overflow-visible">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={currentSlide.id}
                initial={{ opacity: 0, x: direction > 0 ? 40 : -40 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction > 0 ? -40 : 40 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className={`grid grid-cols-1 gap-6 max-w-5xl mx-auto pt-7 pb-2 ${safeIdx === 0 && currentSlide.items[0]?.kind === 'scorer'
                  ? 'items-end'
                  : 'items-stretch'
                  } ${currentSlide.items.length === 3
                    ? 'md:grid-cols-3'
                    : currentSlide.items.length === 2
                      ? 'md:grid-cols-2 max-w-2xl'
                      : 'md:grid-cols-1 max-w-xs'
                  }`}
              >
                {currentSlide.items.map((star, idx) => {
                  const isFirstPodiumSlide =
                    safeIdx === 0 &&
                    star.kind === 'scorer' &&
                    currentSlide.items.length === 3;
                  const isElevatedCenter = isFirstPodiumSlide && idx === 1;
                  const palette = isFirstPodiumSlide
                    ? idx === 1
                      ? FRAME_PALETTES[0]
                      : idx === 0
                        ? FRAME_PALETTES[1]
                        : FRAME_PALETTES[2]
                    : FRAME_PALETTES[1];
                  const highlightRing =
                    star.rank === 1
                      ? 'border-2 border-[#D97706] shadow-[0_24px_52px_rgba(180,83,9,0.28)]'
                      : star.rank === 2 || star.rank === 3
                        ? 'border border-[#9A5B13]/60 shadow-[0_20px_42px_rgba(45,27,6,0.24)]'
                        : 'border border-[#5C3811]/35 shadow-[0_16px_36px_rgba(45,27,6,0.18)]';
                  const isSelected = selectedKey === star.key;

                  return (
                    <button
                      key={star.key}
                      type="button"
                      onClick={() =>
                        star.wins && star.wins.length > 0
                          ? setSelectedKey(isSelected ? null : star.key)
                          : undefined
                      }
                      style={{ backgroundColor: palette.frameBg }}
                      className={`group relative w-full max-w-[300px] mx-auto rounded-[1.5rem] p-4 sm:p-5 pb-5 text-left transition-transform duration-300 ${highlightRing} ${star.wins && star.wins.length > 0
                        ? isElevatedCenter
                          ? 'cursor-pointer md:-translate-y-3 hover:-translate-y-1.5 md:hover:-translate-y-4.5'
                          : 'cursor-pointer hover:-translate-y-1.5'
                        : isElevatedCenter
                          ? 'cursor-default md:-translate-y-3'
                          : 'cursor-default'
                        }`}
                    >
                      {/* Top-Left Corner Sticker: Floating Logo Without Background */}
                      <div className="pointer-events-none absolute -top-5 -left-4 w-14 h-14 z-30 transition-transform duration-300 group-hover:scale-105 group-hover:-rotate-6">
                        <Image
                          src="/images/fest-emblem.png"
                          alt="Wafy Arts Fest Logo"
                          width={56}
                          height={56}
                          className="w-full h-full object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.32)]"
                        />
                      </div>

                      {/* Vertical Micro-Label Along Right Frame Edge */}
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute top-5 right-1.5 text-[8px] font-mono font-bold uppercase tracking-[0.22em] select-none ${palette.sideText}`}
                        style={{ writingMode: 'vertical-rl' }}
                      >
                        WAFY ARTS FEST
                      </span>

                      {/* Clean Rectangular Photo Window (Unobstructed High-Res Photo) */}
                      <div className="relative mr-3 rounded-xl overflow-hidden bg-[#FFF8E7] aspect-[4/4.2] shadow-inner">
                        <StudentPhoto
                          cicNo={star.cicNo}
                          chestNo={star.chestNo}
                          name={star.name}
                          className="w-full h-full object-cover object-top"
                          fallbackClassName="w-full h-full text-4xl text-[#2D1B06] bg-gradient-to-br from-[#FFF3CC] to-[#FDE68A]"
                        />
                      </div>

                      {/* Thick Bottom Caption Band Inside the Frame */}
                      <div className="mt-4 flex items-end justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-1">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold uppercase tracking-wider ${palette.badgeBg}`}
                          >
                            {star.badgeText}
                          </span>

                          <p className="font-body font-extrabold text-base text-[#FFFDF5] leading-tight line-clamp-2 pt-0.5">
                            {star.name}
                          </p>

                          <p
                            className={`text-[11px] font-body font-bold truncate ${palette.subText}`}
                          >
                            {star.college}
                          </p>

                          <p className="text-[10px] font-mono text-[#FFFDF5]/75 truncate tabular-nums">
                            {star.subline}
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Expanded Winning Events Drawer */}
          {expandedCard && expandedCard.wins && expandedCard.wins.length > 0 && (
            <div className="max-w-3xl mx-auto rounded-2xl bg-[#FFFDF5] border border-[#F59E0B]/35 p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="text-xs font-body font-extrabold text-[#2D1B06]">
                  {expandedCard.name} — Winning Events
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedKey(null)}
                  className="text-[11px] font-body font-bold text-[#9A5B13] hover:text-[#E62E2D] cursor-pointer"
                >
                  Close
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {expandedCard.wins.map((w, i) => (
                  <div
                    key={`${w.itemId}-${i}`}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FFF8E7] border border-[#9A5B13]/15 text-xs"
                  >
                    <span className="font-bold text-[#E62E2D] font-mono">
                      {w.rank ? `#${w.rank}` : w.grade || 'Merit'}
                    </span>
                    <span className="font-body font-semibold text-[#2D1B06]">
                      {w.itemName}
                    </span>
                    <span className="font-mono text-[11px] text-[#78440E] tabular-nums">
                      ({w.points} pts)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Slide Dot Indicators */}
          {totalSlides > 1 && (
            <div className="flex items-center justify-center gap-2 pt-1">
              {slides.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => goTo(idx, idx > safeIdx ? 1 : -1)}
                  aria-label={`Go to ${s.title}`}
                  className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${idx === safeIdx
                    ? 'w-7 bg-[#2D1B06]'
                    : 'w-2 bg-[#9A5B13]/30 hover:bg-[#9A5B13]/60'
                    }`}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
