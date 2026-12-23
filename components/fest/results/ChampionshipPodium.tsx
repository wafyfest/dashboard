'use client';

import React from 'react';
import { Crown, Medal, ArrowUpRight, Flame } from 'lucide-react';
import type {
  PublicEmergingCollege,
  PublicStandingRow,
} from '@/lib/server/publicResultsData';
import type { ChampionshipSection, PointTableMode } from '@/lib/utils/championshipStandings';

interface ChampionshipPodiumProps {
  standings: PublicStandingRow[];
  section: ChampionshipSection;
  tableMode: PointTableMode;
  emergingCollege: PublicEmergingCollege | null;
  onSelectCollege: (standing: PublicStandingRow) => void;
}

const RANK_STYLE: Record<
  number,
  {
    label: string;
    ring: string;
    badgeBg: string;
    badgeText: string;
    surface: string;
    barGradient: string;
  }
> = {
  1: {
    label: '1st • Champion',
    ring: 'border-[#D97706]/55 shadow-[0_18px_48px_rgba(180,83,9,0.16)]',
    badgeBg: 'bg-gradient-to-br from-[#F59E0B] to-[#D97706]',
    badgeText: 'text-[#FFFDF5]',
    surface: 'bg-gradient-to-b from-[#FFFDF5] via-[#FFF9E6] to-[#FDF2CE]',
    barGradient: 'linear-gradient(90deg, #F59E0B 0%, #E62E2D 100%)',
  },
  2: {
    label: '2nd • Runner-Up',
    ring: 'border-[#64748B]/35 shadow-[0_12px_32px_rgba(71,85,105,0.10)]',
    badgeBg: 'bg-gradient-to-br from-[#64748B] to-[#475569]',
    badgeText: 'text-[#FFFDF5]',
    surface: 'bg-[#FFFDF5]/95',
    barGradient: 'linear-gradient(90deg, #64748B 0%, #94A3B8 100%)',
  },
  3: {
    label: '3rd • Second Runner-Up',
    ring: 'border-[#B45309]/35 shadow-[0_12px_32px_rgba(146,64,14,0.09)]',
    badgeBg: 'bg-gradient-to-br from-[#C26D2D] to-[#9A3412]',
    badgeText: 'text-[#FFFDF5]',
    surface: 'bg-[#FFFDF5]/95',
    barGradient: 'linear-gradient(90deg, #C26D2D 0%, #F59E0B 100%)',
  },
};

export function ChampionshipPodium({
  standings,
  section,
  tableMode,
  emergingCollege,
  onSelectCollege,
}: ChampionshipPodiumProps) {
  const topThree = standings
    .filter((s) => s.points > 0 || s.percentage > 0 || s.totalMedals > 0)
    .slice(0, 3);

  const showPercentage = section === 'overall' && tableMode === 'percentage';
  const maxPoints = Math.max(1, topThree[0]?.points || 1);

  if (topThree.length === 0) {
    return null;
  }

  // Visual podium order on desktop: [2nd, 1st, 3rd] when all 3 exist
  const ordered =
    topThree.length === 3 ? [topThree[1], topThree[0], topThree[2]] : topThree;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Crown className="w-4 h-4 text-[#D97706]" />
          <span className="text-[11px] font-body font-bold uppercase tracking-[0.16em] text-[#78440E]">
            Championship Podium
          </span>
        </div>

        {section === 'overall' && emergingCollege && (
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FFFDF5]/90 border border-[#D97706]/30 text-xs font-body text-[#2D1B06] shadow-xs">
            <Flame className="w-3.5 h-3.5 text-[#E62E2D] shrink-0" />
            <span className="font-semibold text-[#78440E]">
              Emerging Campus (TH-1):
            </span>
            <span className="font-bold">
              {emergingCollege.college.short_name || emergingCollege.college.name}
            </span>
            <span className="font-mono font-bold text-[#E62E2D] tabular-nums">
              {emergingCollege.gold} 1st • {emergingCollege.silver} 2nd • {emergingCollege.bronze} 3rd
            </span>
          </div>
        )}
      </div>

      <div
        className={`grid grid-cols-1 gap-4 items-end ${ordered.length === 3
          ? 'md:grid-cols-3'
          : ordered.length === 2
            ? 'md:grid-cols-2'
            : 'md:grid-cols-1 max-w-md'
          }`}
      >
        {ordered.map((entry) => {
          const style = RANK_STYLE[entry.rank] || RANK_STYLE[3];
          const isFirst = entry.rank === 1;
          const primaryValue = showPercentage
            ? `${entry.percentage.toFixed(2)}%`
            : `${entry.points}`;
          const primaryUnit = showPercentage ? `${entry.eventsCount} events` : 'Points';
          const barWidth = showPercentage
            ? Math.max(8, Math.min(100, Math.round(entry.percentage)))
            : Math.max(8, Math.round((entry.points / maxPoints) * 100));

          const orderClass =
            ordered.length === 3
              ? entry.rank === 1
                ? 'order-1 md:order-2 md:pb-8'
                : entry.rank === 2
                  ? 'order-2 md:order-1'
                  : 'order-3 md:order-3'
              : '';

          return (
            <button
              key={entry.college.affl_no}
              type="button"
              onClick={() => onSelectCollege(entry)}
              className={`group text-left w-full rounded-[1.6rem] border p-5 sm:p-6 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D97706] ${style.surface} ${style.ring} ${orderClass}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-9 h-9 rounded-2xl flex items-center justify-center font-display font-bold text-lg shrink-0 shadow-xs ${style.badgeBg} ${style.badgeText}`}
                  >
                    {entry.rank}
                  </span>
                  <div className="min-w-0">
                    <span className="block text-[10px] font-body font-bold uppercase tracking-wider text-[#78440E]">
                      {style.label}
                    </span>
                    <span className="block text-[11px] font-mono font-semibold text-[#9A5B13]">
                      AFFL #{entry.college.affl_no}
                      {entry.college.place ? ` • ${entry.college.place}` : ''}
                    </span>
                  </div>
                </div>

                <span className="inline-flex items-center gap-0.5 text-[11px] font-body font-semibold text-[#78440E] group-hover:text-[#E62E2D] transition-colors shrink-0">
                  <span>Scorecard</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </div>

              <h3 className="mt-4 font-display font-bold text-xl sm:text-2xl text-[#2D1B06] leading-snug line-clamp-2">
                {entry.college.name}
              </h3>

              {/* Main Metric & Progress Hairline */}
              <div className="mt-4 pt-4 border-t border-[#9A5B13]/15 flex items-baseline justify-between gap-2">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                  <span
                    className={`font-display font-bold tracking-tight tabular-nums leading-none ${isFirst ? 'text-4xl text-[#E62E2D]' : 'text-3xl text-[#2D1B06]'
                      }`}
                  >
                    {primaryValue}
                  </span>
                  <span className="text-xs font-body font-semibold text-[#78440E] tabular-nums whitespace-nowrap">
                    {primaryUnit}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold tabular-nums shrink-0">
                  <span
                    className="inline-flex items-center gap-1 text-[#B45309]"
                    title="First Place (1st)"
                  >
                    <Medal className="w-3.5 h-3.5 text-[#D97706]" />
                    1st:{entry.gold}
                  </span>
                  <span className="text-[#9A5B13]/35">•</span>
                  <span className="text-[#475569]" title="Second Place (2nd)">
                    2nd:{entry.silver}
                  </span>
                  <span className="text-[#9A5B13]/35">•</span>
                  <span className="text-[#9A3412]" title="Third Place (3rd)">
                    3rd:{entry.bronze}
                  </span>
                </div>
              </div>

              <div className="mt-3 h-1.5 w-full rounded-full bg-[#F3E2A9] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-700"
                  style={{ width: `${barWidth}%`, background: style.barGradient }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
