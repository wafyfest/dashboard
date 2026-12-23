'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Search, Trophy, Loader2, Award, User, CalendarCheck2, ArrowRight } from 'lucide-react';
import { festService } from '@/lib/services/festService';
import type { LeaderboardEntry } from '@/lib/types/fest';

import { getPointTableMode, PointTableMode } from '@/lib/utils/championshipStandings';

interface LiveHorizonBoardProps {
  initialStandings?: LeaderboardEntry[];
  isPointTableLocked?: boolean;
  pointTableMode?: PointTableMode;
}

interface LatestResultRow {
  id: string;
  eventName: string;
  category: string;
  winnerName: string;
  collegeName: string;
  rank: number | null;
  grade: string;
  points: number;
}

interface EventSearchResult {
  item_id: number;
  name: string;
  category: string;
  phase: string;
  mode: string;
  registeredCount: number;
  isPublished: boolean;
  winners: Array<{
    rank: number | null;
    studentName: string;
    chestNo: string;
    collegeName: string;
    grade: string;
    points: number;
  }>;
}

interface ParticipantSearchResult {
  id: string;
  name: string;
  cic_no: string | null;
  chest_no: string | null;
  phase: string;
  collegeName: string;
  events: Array<{
    item_id: number;
    eventName: string;
    category: string;
    isPublished: boolean;
    rank: number | null;
    grade: string;
    points: number;
  }>;
}

export function LiveHorizonBoard({
  initialStandings = [],
  isPointTableLocked = false,
  pointTableMode = 'percentage',
}: LiveHorizonBoardProps) {
  const hasInitialStandings = initialStandings.length > 0;
  const [query, setQuery] = useState('');
  const [isTableLocked, setIsTableLocked] = useState(isPointTableLocked);
  const [tableMode, setTableMode] = useState<PointTableMode>(pointTableMode);
  const [topStandings, setTopStandings] = useState<LeaderboardEntry[]>(() =>
    initialStandings.slice(0, 3)
  );
  const [isLoadingStandings, setIsLoadingStandings] = useState(!hasInitialStandings && !isPointTableLocked);

  const [searching, setSearching] = useState(false);
  const [hasAnyPublished, setHasAnyPublished] = useState(false);
  const [latestResults, setLatestResults] = useState<LatestResultRow[]>([]);
  const [matchedEvents, setMatchedEvents] = useState<EventSearchResult[]>([]);
  const [matchedParticipants, setMatchedParticipants] = useState<ParticipantSearchResult[]>([]);
  const [boardInView, setBoardInView] = useState(false);
  const sectionRef = React.useRef<HTMLElement>(null);
  const defaultSearchCacheRef = React.useRef<{
    hasAnyPublished: boolean;
    latestResults: LatestResultRow[];
    events: EventSearchResult[];
    participants: ParticipantSearchResult[];
  } | null>(null);

  // Defer board API calls until #scoreboard nears the viewport
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || boardInView) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setBoardInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: '400px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [boardInView]);

  // Fetch live top-3 standings only when visible & board has entered view
  useEffect(() => {
    if (!boardInView) return;
    let active = true;
    const loadStandings = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const res = await festService.fetchServerLeaderboard(true);
        const settings = festService.getFestSettings();
        const hiddenSections = settings.point_table_hidden_sections || [];
        const lockedNow = Boolean(settings.point_table_locked) ||
          hiddenSections.includes('overall');
        if (active) {
          setIsTableLocked(lockedNow);
          setTableMode(getPointTableMode(hiddenSections));
          if (lockedNow) {
            setTopStandings([]);
          } else if (Array.isArray(res)) {
            setTopStandings(res.slice(0, 3));
          }
        }
      } catch {
        // Retain SSR standings if available
      } finally {
        if (active) setIsLoadingStandings(false);
      }
    };

    loadStandings();
    const interval = setInterval(loadStandings, 60_000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [boardInView]);

  // Debounced dynamic search against /api/public-search with cache & abort support
  useEffect(() => {
    const trimmed = query.trim();
    if (!boardInView && !trimmed) return;

    // Reuse cached default payload when clearing search input
    if (!trimmed && defaultSearchCacheRef.current) {
      const cached = defaultSearchCacheRef.current;
      setHasAnyPublished(cached.hasAnyPublished);
      setLatestResults(cached.latestResults);
      setMatchedEvents(cached.events);
      setMatchedParticipants(cached.participants);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const url = trimmed
          ? `/api/public-search?q=${encodeURIComponent(trimmed)}`
          : '/api/public-search';
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) {
          const payload = {
            hasAnyPublished: Boolean(data.hasAnyPublished),
            latestResults: data.latestResults || [],
            events: data.events || [],
            participants: data.participants || [],
          };
          if (!trimmed) {
            defaultSearchCacheRef.current = payload;
          }
          setHasAnyPublished(payload.hasAnyPublished);
          setLatestResults(payload.latestResults);
          setMatchedEvents(payload.events);
          setMatchedParticipants(payload.participants);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, trimmed ? 350 : 0);

    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, [boardInView, query]);

  const maxPoints = Math.max(100, topStandings[0]?.points || 100);
  const hasPublishedStandings = topStandings.some(
    (entry) => entry.points > 0 || entry.gold > 0 || entry.silver > 0 || entry.bronze > 0
  );

  return (
    <section ref={sectionRef} id="scoreboard" className="relative scroll-mt-24 pt-24 pb-20 overflow-hidden">
      {/* Rolling Soft Cream-Sand Dune Horizon */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
        <svg
          viewBox="0 0 1440 220"
          fill="none"
          preserveAspectRatio="none"
          className="w-full h-36 sm:h-48"
        >
          <path
            d="M0 150 C220 55, 440 120, 680 165 L0 220 Z"
            fill="#569E26"
            opacity="0.88"
          />
          <path
            d="M0 190 C280 145, 520 205, 840 120 C1100 50, 1300 90, 1440 145 L1440 220 L0 220 Z"
            fill="#F3E2A9"
          />
        </svg>
        <div className="w-full h-full bg-[#F3E2A9]" />
      </div>

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
        {/* Top-3 Campus Standings */}
        <div className="rounded-[2rem] bg-[#FFF8E7]/85 backdrop-blur-md border border-[#F59E0B]/30 p-6 sm:p-8 shadow-[0_14px_36px_rgba(146,64,14,0.08)]">
            <div className="flex items-center justify-between gap-2 mb-6">
              <div className="flex items-center gap-2.5">
                <Trophy className="w-5 h-5 text-[#D97706]" />
                <div>
                  <h3 className="font-display font-bold text-2xl sm:text-3xl text-[#2D1B06]">
                    Campus Standings
                  </h3>
                  <p className="text-[11px] font-body font-semibold text-[#9A5B13]">
                    Overall (Thamheediyya, Aliya &amp; General)
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-3 py-1 rounded-full bg-[#FFB800]/25 text-[11px] font-body font-bold uppercase tracking-wider text-[#9A5B13] whitespace-nowrap">
                  Current Top 3
                </span>
                <Link
                  href="/results"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#2D1B06] text-[#FFFDF5] text-[11px] font-body font-bold hover:bg-[#4A2C0A] transition-colors whitespace-nowrap shadow-xs"
                >
                  <span>Full Point Table</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#FFD23F]" />
                </Link>
              </div>
            </div>

            {isTableLocked ? (
              <p className="text-sm font-body text-[#78440E] text-center py-6">
                Championship standings are currently locked by the Tabulation Committee.
              </p>
            ) : isLoadingStandings ? (
              <div className="py-8 flex justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-[#D97706]" />
              </div>
            ) : !topStandings.some(
              (entry) =>
                (entry.percentage ?? 0) > 0 ||
                entry.points > 0 ||
                (entry.gold || 0) + (entry.silver || 0) + (entry.bronze || 0) > 0
            ) ? (
              <p className="text-sm font-body text-[#78440E] text-center py-6">
                No results have been published yet. Standings will appear here once official results are released.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {topStandings.map((entry) => {
                  const displayPct = entry.percentage !== undefined
                    ? entry.percentage
                    : (maxPoints > 0 ? (entry.points / maxPoints) * 100 : 0);
                  const barPct = tableMode === 'points'
                    ? (maxPoints > 0 ? Math.max(6, Math.round((entry.points / maxPoints) * 100)) : 0)
                    : Math.max(6, Math.min(100, Math.round(displayPct)));
                  return (
                    <div
                      key={entry.college.affl_no}
                      className="rounded-2xl bg-[#FFFDF5]/85 border border-[#F59E0B]/25 p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="w-6 h-6 rounded-full bg-[#FFB800]/30 text-[#3D2409] font-body font-extrabold text-xs flex items-center justify-center shrink-0">
                              {entry.rank}
                            </span>
                            <span className="font-body font-bold text-sm text-[#2D1B06] line-clamp-1">
                              {entry.college.name}
                            </span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-body font-extrabold text-lg text-[#E62E2D] tabular-nums block leading-tight">
                            {tableMode === 'points' ? `${entry.points} pts` : `${displayPct.toFixed(2)}%`}
                          </span>
                        </div>
                      </div>
                      <div className="h-2 rounded-full bg-[#F3E2A9] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-700"
                          style={{
                            width: `${barPct}%`,
                            background: 'linear-gradient(90deg, #FFB800 0%, #E62E2D 100%)',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

            {/* Dynamic Quick Result & Participant Search */}
            <div className="rounded-[2rem] bg-[#FFF8E7]/88 backdrop-blur-md border border-[#F59E0B]/30 p-6 sm:p-7 shadow-[0_12px_32px_rgba(146,64,14,0.07)] space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="font-display font-bold text-2xl text-[#2D1B06]">
                    Quick Result &amp; Participant Search
                  </h4>
                  <p className="font-body text-xs text-[#78440E]">
                    Search by participant name, CIC/Chest No., or event name for live status &amp; results
                  </p>
                </div>
                <div className="relative w-full sm:w-80">
                  <Search className="w-4 h-4 text-[#9A5B13] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search participant or event..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-full bg-[#FFFDF5] border border-[#F59E0B]/35 text-xs sm:text-sm font-body text-[#2D1B06] placeholder:text-[#9A5B13]/60 focus:outline-none focus:ring-2 focus:ring-[#FFB800]"
                  />
                </div>
              </div>

              {searching ? (
                <div className="py-8 flex justify-center">
                  <Loader2 className="w-6 h-6 animate-spin text-[#E62E2D]" />
                </div>
              ) : !query.trim() ? (
                !hasAnyPublished || latestResults.length === 0 ? (
                  <div className="rounded-2xl bg-[#FFFDF5]/70 border border-[#F59E0B]/20 py-8 px-4 text-center">
                    <p className="font-body text-sm font-semibold text-[#78440E]">
                      Results not published yet
                    </p>
                    <p className="font-body text-xs text-[#9A5B13]/80 mt-1">
                      You can still search any participant name or event above to check registration status.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {latestResults.map((res) => (
                      <div
                        key={res.id}
                        className="rounded-2xl bg-[#FFFDF5]/85 border border-[#F59E0B]/20 p-3.5 space-y-1"
                      >
                        <span className="inline-block px-2 py-0.5 rounded-full bg-[#FFB800]/25 text-[10px] font-body font-bold text-[#78440E]">
                          {res.rank ? `Rank #${res.rank}` : res.grade || 'Published'}
                        </span>
                        <p className="font-body font-bold text-xs text-[#2D1B06] line-clamp-1">
                          {res.eventName}
                        </p>
                        <p className="font-body text-xs font-semibold text-[#E62E2D] line-clamp-1">
                          {res.winnerName}
                        </p>
                        <p className="font-body text-[11px] text-[#78440E] line-clamp-1">
                          {res.collegeName}
                        </p>
                      </div>
                    ))}
                  </div>
                )
              ) : matchedParticipants.length === 0 && matchedEvents.length === 0 ? (
                <div className="rounded-2xl bg-[#FFFDF5]/70 border border-[#F59E0B]/20 py-8 px-4 text-center text-xs font-body text-[#78440E]">
                  No matching participant or event found for “{query.trim()}”.
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Matched Participants & All Their Events */}
                  {matchedParticipants.length > 0 && (
                    <div className="space-y-3">
                      <h5 className="text-xs font-body font-bold uppercase tracking-wider text-[#569E26] flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5" />
                        Participants ({matchedParticipants.length})
                      </h5>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {matchedParticipants.map((p) => (
                          <div
                            key={p.id}
                            className="rounded-2xl bg-[#FFFDF5]/90 border border-[#F59E0B]/25 p-4 space-y-2.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="font-body font-bold text-sm text-[#2D1B06]">
                                  {p.name}
                                </p>
                                <p className="text-[11px] font-body text-[#78440E]">
                                  {p.collegeName} • {p.phase}
                                </p>
                              </div>
                              <div className="text-right text-[10px] font-body font-bold text-[#9A5B13]">
                                {p.cic_no && <div>CIC: {p.cic_no}</div>}
                                {p.chest_no && <div>Chest: {p.chest_no}</div>}
                              </div>
                            </div>
                            <div className="pt-2 border-t border-[#F59E0B]/15 space-y-1.5">
                              {p.events.length === 0 ? (
                                <p className="text-[11px] text-[#9A5B13]">No registered events found.</p>
                              ) : (
                                p.events.map((ev) => (
                                  <div
                                    key={ev.item_id}
                                    className="flex items-center justify-between gap-2 text-xs bg-[#F3E2A9]/35 rounded-xl px-3 py-1.5"
                                  >
                                    <span className="font-semibold text-[#2D1B06] truncate">
                                      {ev.eventName}
                                    </span>
                                    {ev.isPublished ? (
                                      <span className="shrink-0 font-bold text-[#E62E2D]">
                                        {ev.rank ? `#${ev.rank}` : ev.grade} ({ev.points} pts)
                                      </span>
                                    ) : (
                                      <span className="shrink-0 text-[10px] font-semibold text-[#78440E]">
                                        Result not published yet
                                      </span>
                                    )}
                                  </div>
                                ))
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Matched Events & Full Status */}
                  {matchedEvents.length > 0 && (
                    <div className="space-y-3">
                      <h5 className="text-xs font-body font-bold uppercase tracking-wider text-[#E62E2D] flex items-center gap-1.5">
                        <CalendarCheck2 className="w-3.5 h-3.5" />
                        Events ({matchedEvents.length})
                      </h5>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {matchedEvents.map((ev) => (
                          <div
                            key={ev.item_id}
                            className="rounded-2xl bg-[#FFFDF5]/90 border border-[#F59E0B]/25 p-4 space-y-2.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="font-body font-bold text-sm text-[#2D1B06]">
                                  {ev.name}
                                </p>
                                <p className="text-[11px] font-body text-[#78440E]">
                                  {ev.category} • {ev.phase} • {ev.registeredCount} Participants
                                </p>
                              </div>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${ev.isPublished
                                  ? 'bg-[#569E26]/15 text-[#3F7D18]'
                                  : 'bg-[#FFB800]/25 text-[#78440E]'
                                  }`}
                              >
                                {ev.isPublished ? 'Published' : 'Result Not Published Yet'}
                              </span>
                            </div>
                            {ev.isPublished && ev.winners.length > 0 && (
                              <div className="pt-2 border-t border-[#F59E0B]/15 space-y-1">
                                {ev.winners.slice(0, 3).map((w, i) => (
                                  <div
                                    key={i}
                                    className="flex items-center justify-between gap-2 text-xs"
                                  >
                                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#2D1B06] truncate">
                                      <Award className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                                      {w.rank ? `#${w.rank}` : ''} {w.studentName}
                                    </span>
                                    <span className="text-[11px] text-[#78440E] truncate">
                                      {w.collegeName}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
    </section>
  );
}
