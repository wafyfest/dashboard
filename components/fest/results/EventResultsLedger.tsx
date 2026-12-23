'use client';

import React, { useMemo, useState } from 'react';
import {
  Search,
  Eye,
  X,
  Users,
  User,
} from 'lucide-react';
import type { PublicEventResult } from '@/lib/server/publicResultsData';

interface EventResultsLedgerProps {
  events: PublicEventResult[];
  externalQuery: string;
  onExternalQueryChange: (q: string) => void;
  onSelectEvent: (ev: PublicEventResult) => void;
}

const PAGE_SIZE = 24;

export function EventResultsLedger({
  events,
  externalQuery,
  onExternalQueryChange,
  onSelectEvent,
}: EventResultsLedgerProps) {
  const [phaseFilter, setPhaseFilter] = useState<string>('all');
  const [modeFilter, setModeFilter] = useState<'all' | 'onstage' | 'offstage'>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'individual' | 'group'>('all');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  const availablePhases = useMemo(() => {
    const set = new Set<string>();
    events.forEach((ev) => {
      if (ev.phase) set.add(ev.phase);
    });
    return Array.from(set);
  }, [events]);

  const filteredEvents = useMemo(() => {
    const q = externalQuery.trim().toLowerCase();
    return events.filter((ev) => {
      if (phaseFilter !== 'all' && ev.phase !== phaseFilter) return false;
      if (modeFilter !== 'all' && ev.effectiveMode !== modeFilter) return false;
      if (typeFilter === 'group' && !ev.isGroup) return false;
      if (typeFilter === 'individual' && ev.isGroup) return false;
      if (!q) return true;
      if (
        ev.nameEng.toLowerCase().includes(q) ||
        (ev.nameMal || '').toLowerCase().includes(q) ||
        ev.itemCode.toLowerCase().includes(q) ||
        ev.phase.toLowerCase().includes(q)
      ) {
        return true;
      }
      return ev.winners.some(
        (w) =>
          w.studentName.toLowerCase().includes(q) ||
          w.collegeName.toLowerCase().includes(q) ||
          w.collegeShort.toLowerCase().includes(q) ||
          (w.chestNo || '').toLowerCase().includes(q)
      );
    });
  }, [events, externalQuery, phaseFilter, modeFilter, typeFilter]);

  const displayedEvents = useMemo(
    () => filteredEvents.slice(0, visibleLimit),
    [filteredEvents, visibleLimit]
  );

  return (
    <section id="event-ledger" className="scroll-mt-24 space-y-5">
      {/* Header */}
      <div>
        <h2 className="font-display font-bold text-3xl sm:text-4xl text-[#2D1B06] leading-tight">
          Published Event Results
        </h2>
      </div>

      {/* Filter Bar */}
      <div className="rounded-3xl bg-[#FFFDF5]/95 border border-[#9A5B13]/20 p-4 sm:p-5 space-y-3.5 shadow-[0_12px_32px_rgba(146,64,14,0.06)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#9A5B13] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="event-ledger-search"
              name="event-search"
              type="search"
              value={externalQuery}
              onChange={(e) => {
                onExternalQueryChange(e.target.value);
                setVisibleLimit(PAGE_SIZE);
              }}
              placeholder="Search event, winner, chest no., or campus…"
              aria-label="Search published event results"
              className="w-full pl-10 pr-9 py-2.5 rounded-full bg-[#FFF8E7]/70 border border-[#9A5B13]/25 text-xs sm:text-sm font-body text-[#2D1B06] placeholder:text-[#9A5B13]/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D97706]"
            />
            {externalQuery && (
              <button
                type="button"
                onClick={() => onExternalQueryChange('')}
                aria-label="Clear event search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9A5B13] hover:text-[#2D1B06] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Stage Mode */}
            <div className="inline-flex rounded-full bg-[#F3E2A9]/65 border border-[#9A5B13]/15 p-0.5">
              {(
                [
                  { id: 'all', label: 'All Stages' },
                  { id: 'onstage', label: 'On-Stage' },
                  { id: 'offstage', label: 'Off-Stage' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setModeFilter(m.id);
                    setVisibleLimit(PAGE_SIZE);
                  }}
                  className={`px-3 py-1 rounded-full text-[11px] font-body font-bold transition-colors cursor-pointer ${modeFilter === m.id
                    ? 'bg-[#2D1B06] text-[#FFFDF5]'
                    : 'text-[#5C3811] hover:text-[#2D1B06]'
                    }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Individual vs Group */}
            <div className="inline-flex rounded-full bg-[#F3E2A9]/65 border border-[#9A5B13]/15 p-0.5">
              {(
                [
                  { id: 'all', label: 'All Types' },
                  { id: 'individual', label: 'Individual' },
                  { id: 'group', label: 'Group' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTypeFilter(t.id);
                    setVisibleLimit(PAGE_SIZE);
                  }}
                  className={`px-3 py-1 rounded-full text-[11px] font-body font-bold transition-colors cursor-pointer ${typeFilter === t.id
                    ? 'bg-[#E62E2D] text-[#FFFDF5]'
                    : 'text-[#5C3811] hover:text-[#2D1B06]'
                    }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Division Chips */}
        {availablePhases.length > 0 && (
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#9A5B13]/12">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                onClick={() => {
                  setPhaseFilter('all');
                  setVisibleLimit(PAGE_SIZE);
                }}
                className={`px-3 py-1 rounded-full text-[11px] font-body font-bold shrink-0 cursor-pointer transition-colors ${phaseFilter === 'all'
                  ? 'bg-[#569E26] text-[#FFFDF5]'
                  : 'bg-[#F3E2A9]/60 text-[#5C3811] hover:bg-[#F3E2A9]'
                  }`}
              >
                All Divisions
              </button>
              {availablePhases.map((ph) => (
                <button
                  key={ph}
                  type="button"
                  onClick={() => {
                    setPhaseFilter(ph);
                    setVisibleLimit(PAGE_SIZE);
                  }}
                  className={`px-3 py-1 rounded-full text-[11px] font-body font-bold shrink-0 cursor-pointer transition-colors ${phaseFilter === ph
                    ? 'bg-[#569E26] text-[#FFFDF5]'
                    : 'bg-[#F3E2A9]/60 text-[#5C3811] hover:bg-[#F3E2A9]'
                    }`}
                >
                  {ph}
                </button>
              ))}
            </div>

            <span className="text-[11px] font-mono font-semibold text-[#78440E] shrink-0 tabular-nums">
              {filteredEvents.length} Events
            </span>
          </div>
        )}
      </div>

      {/* Results Empty State */}
      {filteredEvents.length === 0 ? (
        <div className="rounded-3xl bg-[#FFFDF5]/92 border border-[#9A5B13]/20 py-14 px-6 text-center space-y-2">
          <p className="font-display font-bold text-2xl text-[#2D1B06]">
            No Published Results Found
          </p>
          <p className="font-body text-xs sm:text-sm text-[#78440E] max-w-md mx-auto">
            {events.length === 0
              ? 'Official event results will appear here live as soon as the Tabulation Committee publishes them.'
              : 'Try clearing your search or switching division and stage filters.'}
          </p>
        </div>
      ) : (
        /* Editorial Cards Grid View */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {displayedEvents.map((ev) => {
            const podium = ev.winners.filter((w) => w.rank && w.rank <= 3);
            return (
              <button
                key={ev.itemId}
                type="button"
                onClick={() => onSelectEvent(ev)}
                className="text-left rounded-3xl bg-[#FFFDF5]/95 border border-[#9A5B13]/20 p-5 space-y-3.5 hover:border-[#D97706]/50 hover:shadow-[0_14px_36px_rgba(146,64,14,0.10)] transition-all cursor-pointer group"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap mb-1">
                      {ev.itemCode && (
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[#2D1B06] text-[#FFD23F]">
                          {ev.itemCode}
                        </span>
                      )}
                      <span className="text-[10px] font-body font-bold px-2 py-0.5 rounded-full bg-[#F3E2A9] text-[#5C3811]">
                        {ev.phase}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#78440E]">
                        {ev.isGroup ? (
                          <Users className="w-3 h-3 text-[#569E26]" />
                        ) : (
                          <User className="w-3 h-3 text-[#D97706]" />
                        )}
                        {ev.effectiveMode === 'onstage' ? 'On-Stage' : 'Off-Stage'}
                      </span>
                    </div>
                    <h4 className="font-display font-bold text-xl text-[#2D1B06] group-hover:text-[#E62E2D] transition-colors leading-snug">
                      {ev.nameEng}
                    </h4>
                  </div>

                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFF8E7] border border-[#9A5B13]/20 text-[10px] font-bold text-[#5C3811] shrink-0">
                    <Eye className="w-3 h-3" />
                    {ev.winners.length}
                  </span>
                </div>

                <div className="pt-2.5 border-t border-[#9A5B13]/12 space-y-2">
                  {podium.length === 0 ? (
                    <p className="text-xs font-body text-[#78440E]">
                      {ev.winners.length} graded entries — tap to inspect score sheet
                    </p>
                  ) : (
                    podium.slice(0, 4).map((w) => (
                      <div
                        key={w.id}
                        className="flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${w.rank === 1
                              ? 'bg-[#F59E0B] text-[#FFFDF5]'
                              : w.rank === 2
                                ? 'bg-[#64748B] text-[#FFFDF5]'
                                : 'bg-[#C26D2D] text-[#FFFDF5]'
                              }`}
                          >
                            {w.rank}
                          </span>
                          <span className="font-body font-bold text-[#2D1B06] truncate">
                            {w.studentName}
                          </span>
                        </div>
                        <span className="text-[11px] font-body font-semibold text-[#78440E] shrink-0 truncate max-w-[140px]">
                          {w.collegeShort || w.collegeName}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Load More */}
      {filteredEvents.length > visibleLimit && (
        <div className="flex justify-center pt-2 print:hidden">
          <button
            type="button"
            onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
            className="px-6 py-2.5 rounded-full bg-[#2D1B06] text-[#FFFDF5] text-xs font-body font-bold hover:bg-[#4A2C0A] transition-colors shadow-sm cursor-pointer"
          >
            Load More Events ({filteredEvents.length - visibleLimit} remaining)
          </button>
        </div>
      )}
    </section>
  );
}
