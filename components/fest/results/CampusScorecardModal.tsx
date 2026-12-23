'use client';

import React, { useEffect, useMemo } from 'react';
import { X, Building2, Trophy, Medal, Filter, Award } from 'lucide-react';
import type {
  PublicEventResult,
  PublicStandingRow,
} from '@/lib/server/publicResultsData';
import type {
  ChampionshipSection,
  PointTableMode,
} from '@/lib/utils/championshipStandings';

interface CampusScorecardModalProps {
  standing: PublicStandingRow | null;
  section: ChampionshipSection;
  tableMode: PointTableMode;
  eventResults: PublicEventResult[];
  onClose: () => void;
  onFilterLedgerByCollege: (collegeName: string) => void;
}

export function CampusScorecardModal({
  standing,
  section,
  tableMode,
  eventResults,
  onClose,
  onFilterLedgerByCollege,
}: CampusScorecardModalProps) {
  useEffect(() => {
    if (!standing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [standing, onClose]);

  const campusWins = useMemo(() => {
    if (!standing) return [];
    const affl = standing.college.affl_no;
    const wins: Array<{
      itemId: number;
      itemCode: string;
      eventName: string;
      phase: string;
      effectiveMode: 'onstage' | 'offstage';
      rank: number | null;
      grade: string;
      points: number;
      studentName: string;
    }> = [];

    for (const ev of eventResults) {
      for (const w of ev.winners) {
        if (w.collegeAfflNo === affl) {
          wins.push({
            itemId: ev.itemId,
            itemCode: ev.itemCode,
            eventName: ev.nameEng,
            phase: ev.phase,
            effectiveMode: ev.effectiveMode,
            rank: w.rank,
            grade: w.grade,
            points: w.points,
            studentName: w.studentName,
          });
        }
      }
    }

    wins.sort((a, b) => {
      const ra = a.rank ?? 99;
      const rb = b.rank ?? 99;
      if (ra !== rb) return ra - rb;
      return b.points - a.points;
    });
    return wins;
  }, [standing, eventResults]);

  if (!standing) return null;

  const showPercentage = section === 'overall' && tableMode === 'percentage';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#2D1B06]/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="campus-scorecard-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[90vh] flex flex-col rounded-t-[2rem] sm:rounded-[2rem] bg-[#FFFDF5] border border-[#9A5B13]/25 shadow-[0_24px_70px_rgba(45,27,6,0.32)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 bg-gradient-to-r from-[#FFF3CC] via-[#FFF8E7] to-[#FFFDF5] border-b border-[#9A5B13]/15 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <span className="w-11 h-11 rounded-2xl bg-[#2D1B06] text-[#FFD23F] flex items-center justify-center font-display font-bold text-xl shrink-0 shadow-xs">
              #{standing.rank}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#FFB800]/25 text-[#78440E]">
                  AFFL #{standing.college.affl_no}
                </span>
                <span className="text-[10px] font-body font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#569E26]/15 text-[#2E5E10]">
                  {standing.college.type === 'wafy' ? 'Wafy Campus' : 'Wafiyya Campus'}
                </span>
              </div>
              <h3
                id="campus-scorecard-title"
                className="font-display font-bold text-2xl text-[#2D1B06] leading-tight mt-1"
              >
                {standing.college.name}
              </h3>
              {standing.college.place && (
                <p className="text-xs font-body text-[#78440E] mt-0.5 flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5" />
                  <span>{standing.college.place}</span>
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close campus scorecard"
            className="p-2 rounded-full bg-[#FFFDF5] border border-[#9A5B13]/20 text-[#5C3811] hover:text-[#2D1B06] hover:bg-[#F3E2A9]/60 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Score Telemetry Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#9A5B13]/15 rounded-2xl border border-[#9A5B13]/20 bg-[#FFF8E7]/75">
            <div className="p-3.5">
              <span className="block text-[10px] font-body font-bold uppercase tracking-wider text-[#78440E]">
                {showPercentage ? 'Overall %' : 'Total Points'}
              </span>
              <span className="font-display font-bold text-2xl text-[#E62E2D] tabular-nums">
                {showPercentage ? `${standing.percentage.toFixed(2)}%` : standing.points}
              </span>
              <span className="block text-[11px] font-mono text-[#5C3811] tabular-nums">
                {standing.eventsCount} events scored
              </span>
            </div>

            <div className="p-3.5">
              <span className="block text-[10px] font-body font-bold uppercase tracking-wider text-[#78440E]">
                On-Stage
              </span>
              <span className="font-display font-bold text-2xl text-[#2D1B06] tabular-nums">
                {showPercentage
                  ? `${standing.onstagePercentage.toFixed(1)}%`
                  : standing.onstagePoints}
              </span>
              <span className="block text-[11px] font-mono text-[#5C3811] tabular-nums">
                {showPercentage
                  ? `${campusWins.filter((w) => w.effectiveMode === 'onstage').length} placements`
                  : 'pts'}
              </span>
            </div>

            <div className="p-3.5">
              <span className="block text-[10px] font-body font-bold uppercase tracking-wider text-[#78440E]">
                Off-Stage
              </span>
              <span className="font-display font-bold text-2xl text-[#2D1B06] tabular-nums">
                {showPercentage
                  ? `${standing.offstagePercentage.toFixed(1)}%`
                  : standing.offstagePoints}
              </span>
              <span className="block text-[11px] font-mono text-[#5C3811] tabular-nums">
                {showPercentage
                  ? `${campusWins.filter((w) => w.effectiveMode === 'offstage').length} placements`
                  : 'pts'}
              </span>
            </div>

            <div className="p-3.5">
              <span className="block text-[10px] font-body font-bold uppercase tracking-wider text-[#78440E]">
                Podiums (1st / 2nd / 3rd)
              </span>
              <div className="mt-1 flex items-center gap-2 font-mono font-bold text-xs tabular-nums">
                <span className="text-[#B45309]">{standing.gold} 1st</span>
                <span className="text-[#475569]">{standing.silver} 2nd</span>
                <span className="text-[#9A3412]">{standing.bronze} 3rd</span>
              </div>
              <span className="block text-[11px] font-mono text-[#5C3811] tabular-nums">
                {standing.totalMedals} total placements
              </span>
            </div>
          </div>

          {/* Published Wins Breakdown */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-display font-bold text-lg text-[#2D1B06] flex items-center gap-2">
                <Trophy className="w-4 h-4 text-[#D97706]" />
                <span>Published Event Placements ({campusWins.length})</span>
              </h4>
            </div>

            {campusWins.length === 0 ? (
              <div className="rounded-2xl border border-[#9A5B13]/15 bg-[#FFF8E7]/50 py-8 text-center text-xs font-body text-[#78440E]">
                No published event placements recorded for this campus yet.
              </div>
            ) : (
              <div className="rounded-2xl border border-[#9A5B13]/15 divide-y divide-[#9A5B13]/12 overflow-hidden bg-[#FFFDF5]">
                {campusWins.map((win, idx) => (
                  <div
                    key={`${win.itemId}-${idx}`}
                    className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#FFF8E7]/60 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        {win.rank ? (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${win.rank === 1
                              ? 'bg-[#FEF3C7] text-[#92400E]'
                              : win.rank === 2
                                ? 'bg-[#E2E8F0] text-[#334155]'
                                : 'bg-[#FFEDD5] text-[#9A3412]'
                              }`}
                          >
                            <Medal className="w-3 h-3" />
                            Rank #{win.rank}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F3E2A9] text-[#78440E] text-[10px] font-bold">
                            <Award className="w-3 h-3" />
                            Grade {win.grade}
                          </span>
                        )}
                        <span className="font-body font-bold text-xs text-[#2D1B06]">
                          {win.eventName}
                        </span>
                        <span className="text-[10px] font-mono text-[#78440E]">
                          {win.phase} • {win.effectiveMode === 'onstage' ? 'On-Stage' : 'Off-Stage'}
                        </span>
                      </div>
                      <p className="text-xs font-body text-[#5C3811] mt-1 truncate">
                        {win.studentName}
                      </p>
                    </div>

                    <div className="text-right shrink-0 font-mono tabular-nums">
                      <span className="block text-xs font-extrabold text-[#E62E2D]">
                        +{win.points} pts
                      </span>
                      {win.grade && (
                        <span className="block text-[10px] text-[#78440E]">
                          Grade {win.grade}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-[#FFF8E7] border-t border-[#9A5B13]/15 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full border border-[#9A5B13]/25 text-xs font-body font-bold text-[#5C3811] hover:text-[#2D1B06] cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              onFilterLedgerByCollege(standing.college.name);
              onClose();
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#2D1B06] text-[#FFFDF5] text-xs font-body font-bold hover:bg-[#4A2C0A] transition-colors cursor-pointer"
          >
            <Filter className="w-3.5 h-3.5 text-[#FFD23F]" />
            <span>Filter Event Ledger by Campus</span>
          </button>
        </div>
      </div>
    </div>
  );
}
