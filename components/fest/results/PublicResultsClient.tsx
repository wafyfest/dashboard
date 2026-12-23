'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowLeft,
  RefreshCw,
  Trophy,
  Sparkles,
  Medal,
  Lock,
  Layers,
  Award,
  CheckCircle2,
  Crown,
  ArrowUpRight,
  ImagePlus,
} from 'lucide-react';
import { useFest } from '@/lib/context/FestContext';
import type {
  PublicEventResult,
  PublicResultsPayload,
  PublicStandingRow,
} from '@/lib/server/publicResultsData';
import type { ChampionshipSection } from '@/lib/utils/championshipStandings';
import {
  SunlitAtmosphereOverlay,
  OrganicStalksFrame,
} from '@/components/fest/sunlit/SunlitArtwork';
import { SunlitWatercolorBackdrop } from '@/components/fest/sunlit/SunlitWatercolorBackdrop';
import { FloatingPillNav } from '@/components/fest/sunlit/FloatingPillNav';
import { WishWindFooter } from '@/components/fest/sunlit/WishWindFooter';
import { ChampionshipPodium } from './ChampionshipPodium';
import { ChampionshipPointTable } from './ChampionshipPointTable';
import { CampusScorecardModal } from './CampusScorecardModal';
import { TopStarsSection } from './TopStarsSection';
import { EventResultsLedger } from './EventResultsLedger';
import { EventDetailModal } from './EventDetailModal';

interface PublicResultsClientProps {
  initialData: PublicResultsPayload;
}

const SECTION_LABELS: Record<ChampionshipSection, string> = {
  overall: 'Overall Championship',
  foundation: 'Foundation',
  thamheediyya: 'Thamheediyya',
  aliya: 'Aliya',
  general: 'General',
  special: 'Special Events',
};

export function PublicResultsClient({ initialData }: PublicResultsClientProps) {
  const { isAuthenticated, currentRole } = useFest();
  const [data, setData] = useState<PublicResultsPayload>(initialData);
  const [refreshing, setRefreshing] = useState(false);
  const [activeSection, setActiveSection] = useState<ChampionshipSection>(
    () => initialData.visibleSections[0] ?? 'overall'
  );
  const [selectedCollege, setSelectedCollege] = useState<PublicStandingRow | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<PublicEventResult | null>(null);
  const [ledgerQuery, setLedgerQuery] = useState('');

  const effectiveSection: ChampionshipSection = useMemo(() => {
    if (data.visibleSections.includes(activeSection)) return activeSection;
    return data.visibleSections[0] ?? 'overall';
  }, [data.visibleSections, activeSection]);

  const currentStandings = useMemo(
    () => data.standingsBySection[effectiveSection] ?? [],
    [data.standingsBySection, effectiveSection]
  );

  const spotlightLeader = useMemo(() => {
    if (data.isPointTableLocked) return null;
    const pool = data.standingsBySection.overall ?? currentStandings;
    const top = pool[0];
    if (!top || (top.points <= 0 && top.percentage <= 0)) return null;
    return top;
  }, [data.isPointTableLocked, data.standingsBySection.overall, currentStandings]);

  const posterHref =
    isAuthenticated && currentRole === 'student' ? '/student' : '/student-login';

  const publishPercent =
    data.stats.totalEvents > 0
      ? Math.min(
        100,
        Math.round((data.stats.publishedEventsCount / data.stats.totalEvents) * 100)
      )
      : 0;

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const res = await fetch('/api/public-results', { cache: 'no-store' });
      if (res.ok) {
        const fresh: PublicResultsPayload = await res.json();
        setData(fresh);
      }
    } catch {
      // Keep current snapshot on transient failure
    } finally {
      setRefreshing(false);
    }
  };

  const handleFilterLedgerByCollege = (collegeName: string) => {
    setLedgerQuery(collegeName);
    const el = document.getElementById('event-ledger');
    if (el) {
      const top = el.getBoundingClientRect().top + window.scrollY - 92;
      window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    }
  };

  return (
    <div
      className="relative min-h-screen flex flex-col overflow-x-hidden font-body text-[#2D1B06] selection:bg-[#E62E2D] selection:text-[#FFFDF5] print:bg-white"
      style={{
        background:
          'linear-gradient(180deg, #FFD23F 0%, #FFB800 28%, #FFA200 58%, #FF9500 78%, #F3E2A9 100%)',
      }}
    >
      <div className="print:hidden">
        <SunlitWatercolorBackdrop />
        <SunlitAtmosphereOverlay />
        <OrganicStalksFrame />
        <FloatingPillNav />
      </div>

      <main className="relative z-10 flex-1 pt-24 sm:pt-28 pb-16 px-4 sm:px-6 print:pt-4">
        <div className="max-w-6xl mx-auto space-y-12">
          {/* Top Breadcrumb + Utility Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FFF8E7]/80 backdrop-blur-md border border-[#F59E0B]/30 text-xs font-semibold text-[#5C3811] hover:text-[#2D1B06] hover:bg-[#FFFDF5] transition-colors shadow-xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Fest Home</span>
            </Link>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FFFDF5]/90 border border-[#9A5B13]/25 text-xs font-body font-bold text-[#2D1B06] hover:bg-[#FFFDF5] transition-colors shadow-xs cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#D97706] ${refreshing ? 'animate-spin' : ''}`}
              />
              <span>{refreshing ? 'Updating…' : 'Refresh'}</span>
            </button>
          </div>

          {/* Masthead & 4-Column Telemetry Strip */}
          <section className="rounded-[2.25rem] bg-[#FFFDF5]/92 backdrop-blur-xl border border-[#FFFDF5] shadow-[0_22px_64px_rgba(146,64,14,0.13)] overflow-hidden">
            <div className="p-6 sm:p-10 flex flex-col lg:flex-row lg:items-stretch justify-between gap-6 lg:gap-8">
              <div className="space-y-3 flex-1 min-w-0 max-w-2xl flex flex-col justify-between">
                <div>
                  <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#FFF3CC] border border-[#F59E0B]/35 text-[11px] font-body font-extrabold uppercase tracking-widest text-[#9A5B13]">
                    <Trophy className="w-3.5 h-3.5 text-[#E62E2D]" />
                    <span>Official Public Results Center</span>
                  </div>

                  <h1 className="mt-3 font-display font-bold text-4xl sm:text-5xl md:text-[3.4rem] text-[#2D1B06] tracking-tight leading-[1.03] text-balance">
                    {data.festName}
                  </h1>
                </div>

                <p className="font-body text-sm sm:text-base text-[#4A2C0A] leading-relaxed text-pretty">
                  Verified championship point tables, division trophies, individual stars, and published event score sheets — updated live from the Tabulation Directorate.
                </p>

                <div className="pt-1 print:hidden">
                  <Link
                    href={posterHref}
                    className="relative overflow-hidden inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm font-body font-extrabold text-[#FFFDF5] shadow-[0_10px_28px_rgba(230,46,45,0.34)] hover:shadow-[0_14px_34px_rgba(230,46,45,0.48)] transition-all duration-300 hover:-translate-y-0.5"
                    style={{
                      background:
                        'linear-gradient(135deg, #E62E2D 0%, #FF6B1A 55%, #D97706 100%)',
                    }}
                  >
                    <span className="pointer-events-none absolute inset-0 -translate-x-full animate-[shimmer_2.4s_infinite] bg-gradient-to-r from-transparent via-white/30 to-transparent" />
                    <ImagePlus className="w-4 h-4 shrink-0" />
                    <span>Generate Your Winner Poster</span>
                    <ArrowUpRight className="w-4 h-4 opacity-90 shrink-0" />
                  </Link>
                </div>
              </div>

              {/* Right Column: Leader Spotlight / Official Crest + Quick Jump Pills */}
              <div className="flex flex-col justify-between lg:items-end gap-4 shrink-0">
                {spotlightLeader ? (
                  <button
                    type="button"
                    onClick={() => setSelectedCollege(spotlightLeader)}
                    className="group w-full lg:w-auto lg:min-w-[320px] text-left rounded-2xl bg-gradient-to-br from-[#FFFDF5] to-[#FFF3CC] border border-[#D97706]/35 px-4 py-3.5 shadow-[0_10px_28px_rgba(180,83,9,0.10)] hover:border-[#D97706]/60 transition-all cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-body font-extrabold uppercase tracking-[0.14em] text-[#9A5B13]">
                        <Crown className="w-3.5 h-3.5 text-[#D97706]" />
                        <span>Current Overall Leader</span>
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-body font-bold text-[#78440E] group-hover:text-[#E62E2D] transition-colors">
                        <span>Scorecard</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </span>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[#FFF8E7] border border-[#F59E0B]/30 p-1 shrink-0 flex items-center justify-center">
                          <Image
                            src="/images/fest-emblem.png"
                            alt="Wafy Arts Fest Emblem"
                            width={28}
                            height={28}
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="font-body font-bold text-sm text-[#2D1B06] truncate max-w-[200px]">
                            {spotlightLeader.college.short_name || spotlightLeader.college.name}
                          </p>
                          <p className="text-[11px] font-mono text-[#78440E] tabular-nums">
                            {spotlightLeader.gold}G • {spotlightLeader.silver}S • {spotlightLeader.bronze}B
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0 tabular-nums">
                        <span className="block font-display font-bold text-2xl text-[#E62E2D] leading-none">
                          {data.pointTableMode === 'percentage'
                            ? `${spotlightLeader.percentage.toFixed(2)}%`
                            : spotlightLeader.points}
                        </span>
                        <span className="block text-[10px] font-mono text-[#78440E] mt-0.5">
                          {data.pointTableMode === 'percentage'
                            ? `${spotlightLeader.eventsCount} events`
                            : 'Points'}
                        </span>
                      </div>
                    </div>
                  </button>
                ) : (
                  <div className="flex items-center gap-3 rounded-2xl bg-[#FFF8E7]/90 border border-[#9A5B13]/20 px-4 py-3">
                    <div className="w-10 h-10 rounded-xl bg-[#FFFDF5] border border-[#F59E0B]/30 p-1.5 shrink-0 flex items-center justify-center">
                      <Image
                        src="/images/fest-emblem.png"
                        alt="Wafy Arts Fest Emblem"
                        width={32}
                        height={32}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div>
                      <p className="text-[10px] font-body font-extrabold uppercase tracking-widest text-[#9A5B13]">
                        Official Tabulation Gazette
                      </p>
                      <p className="font-body font-bold text-xs text-[#2D1B06]">
                        Markaz Campus, Valanjeri • Dec 2026
                      </p>
                    </div>
                  </div>
                )}

                {/* Section Jump Pills */}
                <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 shrink-0 print:hidden">
                  <a
                    href="#standings"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#2D1B06] text-[#FFFDF5] text-xs font-body font-bold hover:bg-[#4A2C0A] transition-colors whitespace-nowrap shrink-0"
                  >
                    <Trophy className="w-3.5 h-3.5 text-[#FFD23F]" />
                    <span>Point Table</span>
                  </a>
                  {data.topScorers.length > 0 && (
                    <a
                      href="#stars"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FFF8E7] border border-[#9A5B13]/25 text-xs font-body font-bold text-[#2D1B06] hover:bg-[#F3E2A9]/60 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#E62E2D]" />
                      <span>Top Stars</span>
                    </a>
                  )}
                  <a
                    href="#event-ledger"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FFF8E7] border border-[#9A5B13]/25 text-xs font-body font-bold text-[#2D1B06] hover:bg-[#F3E2A9]/60 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Medal className="w-3.5 h-3.5 text-[#569E26]" />
                    <span>Event Results ({data.stats.publishedEventsCount})</span>
                  </a>
                </div>
              </div>
            </div>

            {/* Hairline Telemetry Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#9A5B13]/15 border-t border-[#9A5B13]/15 bg-[#FFF8E7]/75">
              <div className="p-5">
                <div className="flex items-center justify-between text-[11px] font-body font-bold uppercase tracking-wider text-[#78440E]">
                  <span>Events Published</span>
                  <CheckCircle2 className="w-4 h-4 text-[#569E26]" />
                </div>
                <div className="mt-1.5 flex items-baseline gap-2 tabular-nums">
                  <span className="font-display font-bold text-3xl text-[#2D1B06]">
                    {data.stats.publishedEventsCount}
                  </span>
                  <span className="text-xs font-mono font-semibold text-[#78440E]">
                    / {data.stats.totalEvents} ({publishPercent}%)
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full rounded-full bg-[#F3E2A9] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#569E26] transition-all duration-700"
                    style={{ width: `${publishPercent}%` }}
                  />
                </div>
              </div>

              <div className="p-5">
                <div className="flex items-center justify-between text-[11px] font-body font-bold uppercase tracking-wider text-[#78440E]">
                  <span>Active Campuses</span>
                  <Layers className="w-4 h-4 text-[#D97706]" />
                </div>
                <div className="mt-1.5 font-display font-bold text-3xl text-[#2D1B06] tabular-nums">
                  {data.stats.totalColleges - 1}
                </div>
                <p className="text-[11px] font-body text-[#78440E] mt-1">
                  Wafy Colleges
                </p>
              </div>

              <div className="p-5">
                <div className="flex items-center justify-between text-[11px] font-body font-bold uppercase tracking-wider text-[#78440E]">
                  <span>Medals Awarded</span>
                  <Medal className="w-4 h-4 text-[#E62E2D]" />
                </div>
                <div className="mt-1.5 font-display font-bold text-3xl text-[#2D1B06] tabular-nums">
                  {data.stats.totalMedalsAwarded}
                </div>
                <p className="text-[11px] font-body text-[#78440E] mt-1">
                  1st, 2nd &amp; 3rd Prizes
                </p>
              </div>

              <div className="p-5">
                <div className="flex items-center justify-between text-[11px] font-body font-bold uppercase tracking-wider text-[#78440E]">
                  <span>Points Tabulated</span>
                  <Award className="w-4 h-4 text-[#B45309]" />
                </div>
                <div className="mt-1.5 font-display font-bold text-3xl text-[#E62E2D] tabular-nums">
                  {data.stats.totalPointsAwarded.toLocaleString('en-IN')}
                </div>
                <p className="text-[11px] font-body text-[#78440E] mt-1">
                  {data.pointTableMode === 'percentage'
                    ? 'Ranked by Percentage (%)'
                    : 'Ranked by Total Points'}
                </p>
              </div>
            </div>
          </section>

          {/* Championship Standings & Point Table */}
          <section id="standings" className="scroll-mt-24 space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF8E7]/85 border border-[#F59E0B]/30 text-[11px] font-body font-bold uppercase tracking-widest text-[#9A5B13] mb-2">
                  <Trophy className="w-3.5 h-3.5 text-[#D97706]" />
                  <span>Championship Standings</span>
                </span>
                <h2 className="font-display font-bold text-3xl sm:text-4xl text-[#2D1B06] leading-tight">
                  {SECTION_LABELS[effectiveSection]}
                  {effectiveSection === 'overall' && data.pointTableMode === 'percentage'
                    ? ' (%)'
                    : ''}
                </h2>
              </div>

              {/* Division Switcher Pills */}
              {!data.isPointTableLocked && data.visibleSections.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 print:hidden">
                  {data.visibleSections.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setActiveSection(sec)}
                      className={`px-4 py-2 rounded-full text-xs font-body font-bold shrink-0 transition-all cursor-pointer ${effectiveSection === sec
                        ? 'bg-[#2D1B06] text-[#FFFDF5] shadow-sm'
                        : 'bg-[#FFFDF5]/85 border border-[#9A5B13]/20 text-[#5C3811] hover:bg-[#FFFDF5]'
                        }`}
                    >
                      {sec === 'overall'
                        ? data.pointTableMode === 'percentage'
                          ? 'Overall (%)'
                          : 'Overall'
                        : SECTION_LABELS[sec]}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {data.isPointTableLocked || data.visibleSections.length === 0 ? (
              <div className="rounded-3xl bg-[#FFFDF5]/95 border border-[#9A5B13]/20 p-10 text-center space-y-3 shadow-sm">
                <span className="w-12 h-12 rounded-2xl bg-[#FFF3CC] border border-[#F59E0B]/30 inline-flex items-center justify-center text-[#9A5B13]">
                  <Lock className="w-5 h-5" />
                </span>
                <h3 className="font-display font-bold text-2xl text-[#2D1B06]">
                  Championship Standings Temporarily Locked
                </h3>
                <p className="font-body text-xs sm:text-sm text-[#78440E] max-w-md mx-auto">
                  The Tabulation Committee has temporarily paused public championship standings while final verifications are underway. Individual published event results remain viewable below.
                </p>
              </div>
            ) : (
              <div className="space-y-8">
                <ChampionshipPodium
                  standings={currentStandings}
                  section={effectiveSection}
                  tableMode={data.pointTableMode}
                  emergingCollege={data.emergingCollege}
                  onSelectCollege={setSelectedCollege}
                />

                <ChampionshipPointTable
                  standings={currentStandings}
                  section={effectiveSection}
                  tableMode={data.pointTableMode}
                  specialHighlights={data.specialEventHighlights}
                  onSelectCollege={setSelectedCollege}
                />
              </div>
            )}
          </section>

          {/* Festival Notable Stars & Top Individual Scorers */}
          <TopStarsSection
            notableStars={data.notableStars}
            topScorers={data.topScorers}
            notableStarsHidden={data.notableStarsHidden}
          />

          {/* Published Event Results Ledger */}
          <EventResultsLedger
            events={data.eventResults}
            externalQuery={ledgerQuery}
            onExternalQueryChange={setLedgerQuery}
            onSelectEvent={setSelectedEvent}
          />
        </div>
      </main>

      <div className="print:hidden">
        <WishWindFooter />
      </div>

      {/* Interactive Drill-down Modals */}
      <CampusScorecardModal
        standing={selectedCollege}
        section={effectiveSection}
        tableMode={data.pointTableMode}
        eventResults={data.eventResults}
        onClose={() => setSelectedCollege(null)}
        onFilterLedgerByCollege={handleFilterLedgerByCollege}
      />

      <EventDetailModal
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
      />
    </div>
  );
}
