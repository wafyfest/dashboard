'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Search, Trophy, Radio, Clock, Users, MapPin } from 'lucide-react';
import { festService } from '@/lib/services/festService';
import type { College, LeaderboardEntry } from '@/lib/types/fest';
import {
  LIVE_STAGES,
  SEARCHABLE_RESULTS,
} from './festData';

interface LiveHorizonBoardProps {
  externalCategoryFilter?: string;
  initialStandings?: LeaderboardEntry[];
}

export function LiveHorizonBoard({
  externalCategoryFilter = '',
  initialStandings = [],
}: LiveHorizonBoardProps) {
  const hasInitialStandings = initialStandings.length > 0;
  const [activeStage, setActiveStage] = useState(1);
  const [query, setQuery] = useState('');
  const [topStandings, setTopStandings] = useState<LeaderboardEntry[]>(() =>
    initialStandings.slice(0, 3)
  );
  const [colleges, setColleges] = useState<College[]>([]);
  const [isLoadingStandings, setIsLoadingStandings] = useState(!hasInitialStandings);

  useEffect(() => {
    let active = true;
    let lastFetchedAt = hasInitialStandings ? Date.now() : 0;
    const POLL_INTERVAL_MS = 60_000;

    const loadStandings = async (forceLeaderboard = false, includeMetadata = false) => {
      try {
        const tasks: Promise<unknown>[] = [
          forceLeaderboard ? festService.fetchServerLeaderboard(true) : Promise.resolve(null),
        ];
        if (includeMetadata) {
          tasks.push(festService.syncPublicMetadata(false));
        }

        const [leaderboardRes] = await Promise.allSettled(tasks);

        if (!active) return;

        if (leaderboardRes.status === 'fulfilled' && Array.isArray(leaderboardRes.value)) {
          setTopStandings(leaderboardRes.value.slice(0, 3));
        } else if (!hasInitialStandings) {
          setTopStandings(festService.getLeaderboard().slice(0, 3));
        }

        const cachedColleges = festService.getColleges();
        if (cachedColleges.length > 0) {
          setColleges(cachedColleges);
        }
        if (forceLeaderboard) {
          lastFetchedAt = Date.now();
        }
      } catch {
        if (!active) return;
        if (!hasInitialStandings) {
          setTopStandings(festService.getLeaderboard().slice(0, 3));
        }
      } finally {
        if (active) {
          setIsLoadingStandings(false);
        }
      }
    };

    // Initial mount: only fetch leaderboard immediately if SSR didn't provide initialStandings
    loadStandings(!hasInitialStandings, true);

    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }
      loadStandings(true, false);
    }, POLL_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible' &&
        Date.now() - lastFetchedAt >= POLL_INTERVAL_MS
      ) {
        loadStandings(true, false);
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      active = false;
      clearInterval(interval);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [hasInitialStandings]);

  const maxStandingsPoints = useMemo(
    () => topStandings.reduce((max, entry) => Math.max(max, entry.points || 0), 0),
    [topStandings]
  );

  const standingsTickerText = useMemo(() => {
    if (topStandings.length >= 2 && topStandings[0].points > 0) {
      const firstLabel = topStandings[0].college.short_name || topStandings[0].college.name;
      const secondLabel = topStandings[1].college.short_name || topStandings[1].college.name;
      return `Campus Standings: ${firstLabel} (${topStandings[0].points} pts) leads ${secondLabel} (${topStandings[1].points} pts)`;
    }
    if (topStandings.length >= 1 && topStandings[0].points > 0) {
      const firstLabel = topStandings[0].college.short_name || topStandings[0].college.name;
      return `Campus Standings: ${firstLabel} leads with ${topStandings[0].points} pts`;
    }
    return 'Campus Standings: Live championship leaderboard updated as results are published';
  }, [topStandings]);

  const currentStage = useMemo(
    () => LIVE_STAGES.find((s) => s.stageNumber === activeStage) ?? LIVE_STAGES[0],
    [activeStage]
  );

  const effectiveFilter = query.trim() || externalCategoryFilter.trim();

  const filteredResults = useMemo(() => {
    const q = effectiveFilter.toLowerCase();
    if (!q) return SEARCHABLE_RESULTS.slice(0, 4);
    return SEARCHABLE_RESULTS.filter(
      (r) =>
        r.event.toLowerCase().includes(q) ||
        r.winner.toLowerCase().includes(q) ||
        r.college.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q)
    );
  }, [effectiveFilter]);

  return (
    <section
      id="scoreboard"
      className="relative pt-24 pb-20 overflow-hidden"
    >
      {/* Rolling Soft Cream-Sand Dune Horizon from main-theme.jpg */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0"
      >
        <svg
          viewBox="0 0 1440 220"
          fill="none"
          preserveAspectRatio="none"
          className="w-full h-36 sm:h-48"
        >
          {/* Hint of fresh vine-green hill peeking on the left */}
          <path
            d="M0 150 C220 55, 440 120, 680 165 L0 220 Z"
            fill="#569E26"
            opacity="0.88"
          />
          {/* Rolling cream-sand organic dune */}
          <path
            d="M0 190 C280 145, 520 205, 840 120 C1100 50, 1300 90, 1440 145 L1440 220 L0 220 Z"
            fill="#F3E2A9"
          />
        </svg>
        <div className="w-full h-full bg-[#F3E2A9]" />
      </div>

      {/* Subtle Sand-Dune Watermark Texture */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-44 right-8 z-0 select-none text-right opacity-[0.14] font-body text-[10px] sm:text-xs tracking-[0.45em] text-[#78440E] leading-loose hidden md:block"
      >
        <div>WAFY STATE ARTS FEST 2026</div>
        <div>WAFY STATE ARTS FEST 2026</div>
        <div>WAFY STATE ARTS FEST 2026</div>
      </div>

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6">
        {/* Live Results & Schedule Ticker */}
        <div className="mb-10 rounded-full bg-[#FFF8E7]/75 backdrop-blur-md border border-[#F59E0B]/30 py-2.5 px-4 overflow-hidden shadow-[0_8px_24px_rgba(146,64,14,0.06)]">
          <div className="flex items-center gap-3">
            <span className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#E62E2D] text-[#FFFDF5] text-[10px] font-body font-bold uppercase tracking-wider">
              <span className="w-1.5 h-1.5 rounded-full bg-[#FFFDF5] animate-ping" />
              Live Pulse
            </span>
            <div className="overflow-hidden whitespace-nowrap flex-1">
              <div className="inline-flex gap-10 animate-[ticker_26s_linear_infinite] text-xs font-body font-semibold text-[#3D2409]">
                <span>Stage 1 (Al-Bayan): Arabic Extempore Elocution underway</span>
                <span>•</span>
                <span>Result Published: Holy Quran Qira’at — 1st: Darul Huda Wafy Campus</span>
                <span>•</span>
                <span>Stage 2 (Al-Noor): Group Nasheed &amp; Duff Finals Live</span>
                <span>•</span>
                <span>{standingsTickerText}</span>
                <span>•</span>
                <span>Stage 1 (Al-Bayan): Arabic Extempore Elocution underway</span>
              </div>
            </div>
          </div>
        </div>

        {/* Main Horizon Grid: Stage Switcher + Top-3 Leaderboard */}
        <div id="schedule" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left: Now Happening on Stage (Stages 1-4) */}
          <div className="lg:col-span-7 rounded-[2rem] bg-[#FFF8E7]/80 backdrop-blur-md border border-[#F59E0B]/30 p-6 sm:p-7 shadow-[0_14px_36px_rgba(146,64,14,0.08)] flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <div className="flex items-center gap-2">
                  <Radio className="w-4 h-4 text-[#E62E2D]" />
                  <h3 className="font-display font-bold text-2xl sm:text-3xl text-[#2D1B06]">
                    Now Happening on Stage
                  </h3>
                </div>
                <span className="text-xs font-body font-semibold text-[#78440E]">
                  4 Active Venues
                </span>
              </div>

              {/* Stage Switcher Pills */}
              <div className="flex flex-wrap gap-2 mb-6">
                {LIVE_STAGES.map((stage) => {
                  const selected = stage.stageNumber === activeStage;
                  return (
                    <button
                      key={stage.stageNumber}
                      type="button"
                      onClick={() => setActiveStage(stage.stageNumber)}
                      className={`px-3.5 py-2 rounded-full text-xs font-body font-bold transition-all cursor-pointer ${
                        selected
                          ? 'bg-[#E62E2D] text-[#FFFDF5] shadow-[0_6px_16px_rgba(230,46,45,0.28)]'
                          : 'bg-[#F3E2A9]/60 text-[#4A2C0A] hover:bg-[#FFB800]/30'
                      }`}
                    >
                      Stage {stage.stageNumber}: {stage.arabicName}
                    </button>
                  );
                })}
              </div>

              {/* Active Stage Details */}
              <div className="rounded-3xl bg-[#FFFDF5]/75 border border-[#F59E0B]/25 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-body font-bold uppercase tracking-wider text-[#569E26]">
                    {currentStage.stageName} ({currentStage.arabicName})
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#E62E2D]/10 text-[#E62E2D] text-[11px] font-body font-bold">
                    {currentStage.status}
                  </span>
                </div>
                <h4 className="font-display font-bold text-xl sm:text-2xl text-[#2D1B06]">
                  {currentStage.currentEvent}
                </h4>
                <div className="flex flex-wrap items-center gap-4 text-xs font-body text-[#5C3811]">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#D97706]" />
                    {currentStage.timeSlot}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#569E26]" />
                    {currentStage.participantsCount} Participants
                  </span>
                </div>
                <div className="pt-3 border-t border-[#F59E0B]/20 text-xs font-body text-[#78440E]">
                  <strong>Up Next:</strong> {currentStage.nextEvent}
                </div>
              </div>
            </div>

            {/* Campus Map Quick Anchor */}
            <div className="mt-5 pt-4 border-t border-[#F59E0B]/20 flex flex-wrap items-center justify-between gap-2 text-xs font-body text-[#5C3811]">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <MapPin className="w-3.5 h-3.5 text-[#E62E2D]" />
                Wafa Campus Map: Pang South, Kolathur, Malappuram
              </span>
              <span className="text-[#3F7D18] font-bold">
                All 4 Stages within 180m sunlit walk
              </span>
            </div>
          </div>

          {/* Right: Top-3 Campus Standings */}
          <div className="lg:col-span-5 rounded-[2rem] bg-[#FFF8E7]/80 backdrop-blur-md border border-[#F59E0B]/30 p-6 sm:p-7 shadow-[0_14px_36px_rgba(146,64,14,0.08)] flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-5">
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-[#D97706]" />
                  <h3 className="font-display font-bold text-2xl text-[#2D1B06]">
                    Campus Standings
                  </h3>
                </div>
                <span className="text-[11px] font-body font-bold uppercase tracking-wider text-[#9A5B13]">
                  Top 3
                </span>
              </div>

              <div className="space-y-4">
                {isLoadingStandings ? (
                  [1, 2, 3].map((slot) => (
                    <div
                      key={slot}
                      className="rounded-2xl bg-[#FFFDF5]/60 border border-[#F59E0B]/20 p-4 animate-pulse"
                    >
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <div className="space-y-2 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="w-6 h-6 rounded-full bg-[#FFB800]/25" />
                            <span className="h-3.5 w-44 rounded bg-[#F3E2A9]" />
                          </div>
                          <div className="h-2.5 w-32 rounded bg-[#F3E2A9]/80 ml-8" />
                        </div>
                        <span className="h-4 w-10 rounded bg-[#F3E2A9]" />
                      </div>
                      <div className="h-2 rounded-full bg-[#F3E2A9]" />
                    </div>
                  ))
                ) : topStandings.length > 0 ? (
                  topStandings.map((entry, idx) => {
                    const matchedCollege = colleges.find(
                      (c) => Number(c.affl_no) === Number(entry.college.affl_no)
                    );
                    const subtitleLabel =
                      entry.college.place?.trim() ||
                      matchedCollege?.place?.trim() ||
                      entry.college.address?.trim() ||
                      matchedCollege?.address?.trim() ||
                      entry.college.short_name?.trim() ||
                      `Affl. #${entry.college.affl_no}`;
                    const pct =
                      maxStandingsPoints > 0 && entry.points > 0
                        ? Math.max(6, Math.min(100, Math.round((entry.points / maxStandingsPoints) * 100)))
                        : 0;

                    return (
                      <div
                        key={entry.college.id || entry.college.affl_no || idx}
                        className="rounded-2xl bg-[#FFFDF5]/75 border border-[#F59E0B]/20 p-4"
                      >
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="w-6 h-6 shrink-0 rounded-full bg-[#FFB800]/30 text-[#3D2409] font-body font-extrabold text-xs flex items-center justify-center">
                                {entry.rank}
                              </span>
                              <span className="font-body font-bold text-sm text-[#2D1B06] truncate">
                                {entry.college.name || entry.college.short_name || `College #${entry.college.affl_no}`}
                              </span>
                            </div>
                            <p className="text-[11px] font-body text-[#78440E] ml-8 truncate">
                              {subtitleLabel} • {entry.gold}G / {entry.silver}S / {entry.bronze}B
                            </p>
                          </div>
                          <span className="font-body font-extrabold text-base text-[#E62E2D] tabular-nums shrink-0">
                            {entry.points}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#F3E2A9] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-700"
                            style={{
                              width: `${pct}%`,
                              background: 'linear-gradient(90deg, #FFB800 0%, #E62E2D 100%)',
                            }}
                          />
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="rounded-2xl bg-[#FFFDF5]/75 border border-[#F59E0B]/20 p-6 text-center text-xs font-body text-[#78440E]">
                    Standings will appear here as stage results are published.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Quick-Search Bar for Participants & Results */}
        <div className="mt-8 rounded-[2rem] bg-[#FFF8E7]/85 backdrop-blur-md border border-[#F59E0B]/30 p-5 sm:p-6 shadow-[0_12px_32px_rgba(146,64,14,0.07)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h4 className="font-display font-bold text-xl text-[#2D1B06]">
                Quick Result &amp; Participant Search
              </h4>
              <p className="font-body text-xs text-[#78440E]">
                Search by student name, competition, category, or campus
              </p>
            </div>
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-[#9A5B13] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  externalCategoryFilter
                    ? `Filtered: ${externalCategoryFilter}`
                    : 'Search Qira’at, Pang, Ashfaq...'
                }
                className="w-full pl-10 pr-4 py-2 rounded-full bg-[#FFFDF5] border border-[#F59E0B]/35 text-xs font-body text-[#2D1B06] placeholder:text-[#9A5B13]/60 focus:outline-none focus:ring-2 focus:ring-[#FFB800]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {filteredResults.length > 0 ? (
              filteredResults.map((res) => (
                <div
                  key={res.id}
                  className="rounded-2xl bg-[#FFFDF5]/80 border border-[#F59E0B]/20 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="px-2 py-0.5 rounded-full bg-[#FFB800]/25 text-[10px] font-body font-bold text-[#78440E]">
                      {res.position} Place • +{res.points} pts
                    </span>
                  </div>
                  <p className="font-body font-bold text-xs text-[#2D1B06] line-clamp-1">
                    {res.event}
                  </p>
                  <p className="font-body text-xs font-semibold text-[#E62E2D] mt-0.5">
                    {res.winner}
                  </p>
                  <p className="font-body text-[11px] text-[#78440E] line-clamp-1">
                    {res.college}
                  </p>
                </div>
              ))
            ) : (
              <p className="col-span-full text-xs font-body text-[#78440E] py-3 text-center">
                No matching published results yet for “{effectiveFilter}”.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
