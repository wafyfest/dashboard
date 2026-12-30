'use client';

import React, { useMemo, useState } from 'react';
import {
  Search,
  Building2,
  ChevronRight,
  Sparkles,
  CheckCircle2,
  Clock,
  X,
} from 'lucide-react';
import type {
  PublicSpecialEventHighlight,
  PublicStandingRow,
} from '@/lib/server/publicResultsData';
import type {
  ChampionshipSection,
  PointTableMode,
} from '@/lib/utils/championshipStandings';

interface ChampionshipPointTableProps {
  standings: PublicStandingRow[];
  section: ChampionshipSection;
  tableMode: PointTableMode;
  specialHighlights?: PublicSpecialEventHighlight[];
  onSelectCollege: (standing: PublicStandingRow) => void;
}

export function ChampionshipPointTable({
  standings,
  section,
  tableMode,
  specialHighlights = [],
  onSelectCollege,
}: ChampionshipPointTableProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'wafy' | 'prof'>('wafy');

  const showPercentage = section === 'overall' && tableMode === 'percentage';

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return standings.filter((row) => {
      const t = (row.college.type || '').toLowerCase();
      if (typeFilter === 'wafy' && t !== 'wafy') return false;
      if (typeFilter === 'prof' && t === 'wafy') return false;
      if (!q) return true;
      return (
        row.college.name.toLowerCase().includes(q) ||
        row.college.short_name.toLowerCase().includes(q) ||
        String(row.college.affl_no).includes(q) ||
        (row.college.place || '').toLowerCase().includes(q)
      );
    });
  }, [standings, searchQuery, typeFilter]);

  const maxPoints = useMemo(
    () => Math.max(1, ...standings.map((s) => s.points)),
    [standings]
  );

  return (
    <div className="space-y-6">
      {/* Special Events Highlights Strip (when Special section is active) */}
      {section === 'special' && specialHighlights.length > 0 && (
        <div className="rounded-3xl bg-[#FFFDF5]/92 border border-[#9A5B13]/20 overflow-hidden shadow-xs">
          <div className="px-5 py-3.5 border-b border-[#9A5B13]/15 bg-[#F8ECC8]/50 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#D97706]" />
              <h4 className="font-display font-bold text-lg text-[#2D1B06]">
                Special Events &amp; Program Honours
              </h4>
            </div>
            <span className="text-[11px] font-mono font-semibold text-[#78440E]">
              {specialHighlights.filter((s) => s.published).length} / {specialHighlights.length} Published
            </span>
          </div>
          <div className="divide-y divide-[#9A5B13]/12 grid grid-cols-1 lg:grid-cols-2 lg:divide-y-0">
            {specialHighlights.map((sp, idx) => (
              <div
                key={sp.itemId}
                className={`p-4 sm:p-5 space-y-2.5 ${idx % 2 === 0 ? 'lg:border-r lg:border-[#9A5B13]/12' : ''
                  } ${idx >= 2 ? 'lg:border-t lg:border-[#9A5B13]/12' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      {sp.itemCode && (
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[#FFB800]/25 text-[#78440E]">
                          {sp.itemCode}
                        </span>
                      )}
                      <span className="font-body font-bold text-sm text-[#2D1B06]">
                        {sp.nameEng}
                      </span>
                    </div>
                    {sp.nameMal && (
                      <p className="font-malayalam text-xs text-[#78440E] mt-0.5">
                        {sp.nameMal}
                      </p>
                    )}
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${sp.published
                      ? 'bg-[#569E26]/15 text-[#2E5E10]'
                      : 'bg-[#F3E2A9] text-[#78440E]'
                      }`}
                  >
                    {sp.published ? (
                      <>
                        <CheckCircle2 className="w-3 h-3" />
                        Published
                      </>
                    ) : (
                      <>
                        <Clock className="w-3 h-3" />
                        Pending
                      </>
                    )}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-[11px]">
                  {[
                    { label: '1st Place', item: sp.first, tone: 'text-[#B45309] bg-[#FEF3C7]/70' },
                    { label: '2nd Place', item: sp.second, tone: 'text-[#334155] bg-[#F1F5F9]/90' },
                    { label: '3rd Place', item: sp.third, tone: 'text-[#9A3412] bg-[#FFEDD5]/70' },
                  ].map((slot) => (
                    <div
                      key={slot.label}
                      className={`rounded-xl px-2.5 py-2 ${slot.tone}`}
                    >
                      <span className="block text-[9px] font-bold uppercase tracking-wider opacity-80">
                        {slot.label}
                      </span>
                      {slot.item ? (
                        slot.item.studentName &&
                        slot.item.studentName !== slot.item.collegeShort &&
                        slot.item.studentName !== slot.item.collegeName &&
                        slot.item.studentName !== 'Campus Delegation' ? (
                          <>
                            <span className="block font-bold truncate mt-0.5 text-[#2D1B06]">
                              {slot.item.studentName}
                            </span>
                            <span className="block text-[10px] font-semibold truncate opacity-85">
                              {slot.item.collegeShort || slot.item.collegeName}
                            </span>
                          </>
                        ) : (
                          <span className="block font-bold truncate mt-0.5">
                            {slot.item.collegeShort || slot.item.collegeName}
                          </span>
                        )
                      ) : (
                        <span className="block font-bold truncate mt-0.5">—</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter & Export Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-[#9A5B13] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="point-table-campus-search"
              name="campus-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search campus, code, or place…"
              aria-label="Filter campuses in point table"
              className="w-full pl-10 pr-8 py-2 rounded-full bg-[#FFFDF5] border border-[#9A5B13]/25 text-xs sm:text-sm font-body text-[#2D1B06] placeholder:text-[#9A5B13]/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D97706]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear campus search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9A5B13] hover:text-[#2D1B06] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="inline-flex rounded-full bg-[#F3E2A9]/70 border border-[#9A5B13]/20 p-0.5">
            {(
              [
                { id: 'wafy', label: 'Wafy' },
                { id: 'prof', label: 'Wafiyya' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTypeFilter(opt.id)}
                className={`px-3.5 py-1.5 rounded-full text-[11px] font-body font-bold transition-colors cursor-pointer ${typeFilter === opt.id
                  ? 'bg-[#2D1B06] text-[#FFFDF5]'
                  : 'text-[#5C3811] hover:text-[#2D1B06]'
                  }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between md:justify-end gap-3">
          <span className="text-xs font-mono font-semibold text-[#78440E] tabular-nums">
            {filtered.length} Campuses
          </span>
        </div>
      </div>

      {/* Main Hairline Championship Ledger */}
      <div className="rounded-3xl bg-[#FFFDF5]/95 border border-[#9A5B13]/20 overflow-hidden shadow-[0_14px_38px_rgba(146,64,14,0.08)]">
        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8ECC8]/75 border-b border-[#9A5B13]/20 text-[11px] font-body font-extrabold uppercase tracking-wider text-[#5C3811]">
                <th className="py-3.5 pl-5 pr-2 w-16 text-center">Rank</th>
                <th className="py-3.5 px-3 min-w-[260px]">Campus</th>
                <th className="py-3.5 px-3 w-28 text-center">Events</th>
                <th className="py-3.5 px-3 w-32 text-center">1st / 2nd / 3rd</th>
                {showPercentage ? (
                  <th className="py-3.5 pl-3 pr-5 w-44 text-right">Score %</th>
                ) : (
                  <th className="py-3.5 pl-3 pr-5 w-40 text-right">Points</th>
                )}
                <th className="py-3.5 pr-4 w-8 print:hidden" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#9A5B13]/12 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-12 text-center font-body text-sm text-[#78440E]"
                  >
                    No campuses match your current filter.
                  </td>
                </tr>
              ) : (
                filtered.map((row) => {
                  const hasScore = row.points > 0 || row.percentage > 0;
                  const barPct = showPercentage
                    ? Math.max(row.percentage > 0 ? 4 : 0, Math.min(100, row.percentage))
                    : Math.max(row.points > 0 ? 4 : 0, (row.points / maxPoints) * 100);

                  return (
                    <tr
                      key={row.college.affl_no}
                      onClick={() => onSelectCollege(row)}
                      className={`group cursor-pointer transition-colors hover:bg-[#FFF3CC]/55 ${row.rank <= 3 && hasScore ? 'bg-[#FFF9E6]/60' : ''
                        }`}
                    >
                      <td className="py-3.5 pl-5 pr-2 text-center tabular-nums">
                        {row.rank === 1 && hasScore ? (
                          <span className="inline-flex w-7 h-7 rounded-full bg-[#F59E0B] text-[#FFFDF5] items-center justify-center font-display font-bold text-sm shadow-xs">
                            1
                          </span>
                        ) : row.rank === 2 && hasScore ? (
                          <span className="inline-flex w-7 h-7 rounded-full bg-[#64748B] text-[#FFFDF5] items-center justify-center font-display font-bold text-sm">
                            2
                          </span>
                        ) : row.rank === 3 && hasScore ? (
                          <span className="inline-flex w-7 h-7 rounded-full bg-[#C26D2D] text-[#FFFDF5] items-center justify-center font-display font-bold text-sm">
                            3
                          </span>
                        ) : (
                          <span className="font-mono font-bold text-[#78440E]">
                            {String(row.rank).padStart(2, '0')}
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-xl bg-[#F3E2A9]/60 border border-[#9A5B13]/15 flex items-center justify-center shrink-0 text-[#78440E]">
                            <Building2 className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="font-body font-bold text-[13px] text-[#2D1B06] truncate group-hover:text-[#E62E2D] transition-colors">
                              {row.college.name}
                            </p>
                            <p className="text-[11px] font-body text-[#78440E] truncate">
                              <span className="font-mono font-bold text-[#5C3811]">
                                #{row.college.affl_no}
                              </span>
                              {row.college.short_name ? ` • ${row.college.short_name}` : ''}
                              {row.college.place ? `, ${row.college.place}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-center font-mono font-semibold text-[#5C3811] tabular-nums">
                        {row.eventsCount}
                      </td>

                      <td className="py-3.5 px-3 text-center font-mono tabular-nums">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F8ECC8]/60 border border-[#9A5B13]/15 text-[11px] font-bold">
                          <span className="text-[#B45309]" title="First (1st)">
                            {row.gold}
                          </span>
                          <span className="text-[#9A5B13]/35">/</span>
                          <span className="text-[#475569]" title="Second (2nd)">
                            {row.silver}
                          </span>
                          <span className="text-[#9A5B13]/35">/</span>
                          <span className="text-[#9A3412]" title="Third (3rd)">
                            {row.bronze}
                          </span>
                        </div>
                      </td>

                      {showPercentage ? (
                        <td className="py-3.5 pl-3 pr-5 text-right font-mono tabular-nums">
                          <div className="inline-flex flex-col items-end gap-1 w-32">
                            <span
                              className={`text-sm font-extrabold ${row.percentage > 0 ? 'text-[#E62E2D]' : 'text-[#9A5B13]/60'
                                }`}
                            >
                              {row.percentage.toFixed(2)}%
                            </span>
                            <div className="w-full h-1.5 rounded-full bg-[#F3E2A9] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] to-[#E62E2D]"
                                style={{ width: `${barPct}%` }}
                              />
                            </div>
                          </div>
                        </td>
                      ) : (
                        <td className="py-3.5 pl-3 pr-5 text-right font-mono tabular-nums">
                          <div className="inline-flex flex-col items-end gap-1 w-28">
                            <span
                              className={`text-sm font-extrabold ${row.points > 0 ? 'text-[#E62E2D]' : 'text-[#9A5B13]/60'
                                }`}
                            >
                              {row.points}
                            </span>
                            <div className="w-full h-1.5 rounded-full bg-[#F3E2A9] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] to-[#E62E2D]"
                                style={{ width: `${barPct}%` }}
                              />
                            </div>
                          </div>
                        </td>
                      )}

                      <td className="py-3.5 pr-4 text-right print:hidden">
                        <ChevronRight className="w-4 h-4 text-[#9A5B13]/60 group-hover:text-[#E62E2D] group-hover:translate-x-0.5 transition-all" />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Stacked Ledger */}
        <div className="md:hidden divide-y divide-[#9A5B13]/15">
          {filtered.length === 0 ? (
            <div className="py-10 px-4 text-center text-sm text-[#78440E]">
              No campuses match your current filter.
            </div>
          ) : (
            filtered.map((row) => {
              const hasScore = row.points > 0 || row.percentage > 0;
              const barPct = showPercentage
                ? Math.max(row.percentage > 0 ? 4 : 0, Math.min(100, row.percentage))
                : Math.max(row.points > 0 ? 4 : 0, (row.points / maxPoints) * 100);

              return (
                <button
                  key={row.college.affl_no}
                  type="button"
                  onClick={() => onSelectCollege(row)}
                  className="w-full text-left p-4 hover:bg-[#FFF3CC]/45 transition-colors space-y-2.5 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 tabular-nums ${row.rank === 1 && hasScore
                          ? 'bg-[#F59E0B] text-[#FFFDF5]'
                          : row.rank === 2 && hasScore
                            ? 'bg-[#64748B] text-[#FFFDF5]'
                            : row.rank === 3 && hasScore
                              ? 'bg-[#C26D2D] text-[#FFFDF5]'
                              : 'bg-[#F3E2A9] text-[#5C3811]'
                          }`}
                      >
                        {row.rank}
                      </span>
                      <div className="min-w-0">
                        <p className="font-body font-bold text-sm text-[#2D1B06] truncate">
                          {row.college.name}
                        </p>
                        <p className="text-[11px] font-mono text-[#78440E]">
                          #{row.college.affl_no} • 1st:{row.gold} 2nd:{row.silver} 3rd:{row.bronze}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0 tabular-nums">
                      <p className="font-display font-bold text-xl text-[#E62E2D] leading-none">
                        {showPercentage ? `${row.percentage.toFixed(2)}%` : `${row.points}`}
                      </p>
                      <p className="text-[10px] font-mono text-[#78440E] mt-0.5">
                        {showPercentage ? `${row.eventsCount} events` : 'Points'}
                      </p>
                    </div>
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-[#F3E2A9] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] to-[#E62E2D]"
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
