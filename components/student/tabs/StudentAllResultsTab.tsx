'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Trophy, Search, Medal, X } from 'lucide-react';

interface StudentAllResultsTabProps {
  results: any[];
  leaderboard: Array<{
    college: any;
    points: number;
    gold: number;
    silver: number;
    bronze: number;
  }>;
  userAfflNo?: number;
  initialCollegeFilter?: string;
  onClearCollegeFilter?: () => void;
  forcedMobileSubView?: 'events' | 'trophy';
  showAllSectionsOnMobile?: boolean;
}

export function StudentAllResultsTab({
  results,
  leaderboard,
  userAfflNo,
  initialCollegeFilter = '',
  onClearCollegeFilter,
  forcedMobileSubView,
  showAllSectionsOnMobile = false,
}: StudentAllResultsTabProps) {
  const [searchQuery, setSearchQuery] = useState(initialCollegeFilter);
  const [phaseFilter, setPhaseFilter] = useState<string>('all');
  const [internalMobileSubView, setInternalMobileSubView] = useState<'events' | 'trophy'>('events');
  const mobileSubView = forcedMobileSubView ?? internalMobileSubView;
  const setMobileSubView = (v: 'events' | 'trophy') => {
    setInternalMobileSubView(v);
  };

  useEffect(() => {
    if (initialCollegeFilter) {
      setSearchQuery(initialCollegeFilter);
      setMobileSubView('events');
    }
  }, [initialCollegeFilter]);

  const availablePhases = useMemo(() => {
    const set = new Set<string>();
    results.forEach(r => {
      if (r.published && (r.item?.phase || r.item?.category)) {
        set.add(String(r.item?.phase || r.item?.category));
      }
    });
    return Array.from(set);
  }, [results]);

  const publishedEvents = useMemo(() => {
    const byItem = new Map<
      string,
      {
        id: string;
        item: any;
        firstCollege: string;
        firstNames: string;
        secondCollege: string;
        secondNames: string;
        thirdCollege: string;
        thirdNames: string;
      }
    >();

    const extractWinner = (row: any, reg: any) => {
      const college =
        row?.college?.code ||
        row?.college?.short_name ||
        row?.college?.name ||
        reg?.college?.code ||
        reg?.college?.short_name ||
        reg?.college?.name ||
        '—';
      const regNames = reg?.participants
        ?.map((p: any) => p.full_name || p.name)
        .filter(Boolean)
        .join(', ');
      const rowName = row?.student?.full_name || row?.student?.name;
      const names = regNames || rowName || (row?.chest_no ? `Chest #${row.chest_no}` : '—');
      return { college, names };
    };

    const pubRows = results.filter(r => r.published);
    for (const r of pubRows) {
      const itemKey = String(r.item_id ?? r.item?.item_id ?? r.id);
      if (!byItem.has(itemKey)) {
        const eventRows = pubRows.filter(x => String(x.item_id ?? x.item?.item_id ?? x.id) === itemKey);
        const r1 = eventRows.find(x => Number(x.rank) === 1);
        const r2 = eventRows.find(x => Number(x.rank) === 2);
        const r3 = eventRows.find(x => Number(x.rank) === 3);
        const w1 = extractWinner(r1, r.first_reg);
        const w2 = extractWinner(r2, r.second_reg);
        const w3 = extractWinner(r3, r.third_reg);
        byItem.set(itemKey, {
          id: itemKey,
          item: r.item,
          firstCollege: w1.college,
          firstNames: w1.names,
          secondCollege: w2.college,
          secondNames: w2.names,
          thirdCollege: w3.college,
          thirdNames: w3.names,
        });
      }
    }

    const q = searchQuery.trim().toLowerCase();
    return Array.from(byItem.values()).filter(ev => {
      if (phaseFilter !== 'all') {
        const ph = String(ev.item?.phase || ev.item?.category || '');
        if (ph !== phaseFilter) return false;
      }
      if (!q) return true;
      const eventName = String(ev.item?.name_eng || ev.item?.name || '').toLowerCase();
      return (
        eventName.includes(q) ||
        ev.firstCollege.toLowerCase().includes(q) ||
        ev.secondCollege.toLowerCase().includes(q) ||
        ev.thirdCollege.toLowerCase().includes(q) ||
        ev.firstNames.toLowerCase().includes(q) ||
        ev.secondNames.toLowerCase().includes(q) ||
        ev.thirdNames.toLowerCase().includes(q)
      );
    });
  }, [results, searchQuery, phaseFilter]);

  const publishedResults = publishedEvents;

  const handleSelectCollege = (collegeKey: string) => {
    setSearchQuery(collegeKey);
    setMobileSubView('events');
  };

  return (
    <div className="space-y-4">
      {/* Mobile Sub-View Switcher (hidden when controlled or showing all sections stacked) */}
      {!forcedMobileSubView && !showAllSectionsOnMobile && (
        <div className="lg:hidden grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-[var(--sp-subtle)] border border-[var(--sp-border)]">
          <button
            type="button"
            onClick={() => setMobileSubView('events')}
            className={`min-h-[40px] rounded-xl text-xs font-heading font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              mobileSubView === 'events'
                ? 'bg-[var(--sp-surface)] text-[var(--sp-emerald-text)] shadow-xs'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            <Medal className="w-3.5 h-3.5" />
            <span>Event Results ({publishedResults.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileSubView('trophy')}
            className={`min-h-[40px] rounded-xl text-xs font-heading font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              mobileSubView === 'trophy'
                ? 'bg-[var(--sp-surface)] text-[var(--sp-gold-text)] shadow-xs'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>College Trophy ({leaderboard.length})</span>
          </button>
        </div>
      )}

      <div className="space-y-5">
        {/* Published Results Ledger */}
        <section
          className={`rounded-3xl border border-[var(--sp-border)] bg-[var(--sp-surface)] overflow-hidden shadow-sm ${
            !showAllSectionsOnMobile && mobileSubView !== 'events' ? 'hidden lg:block' : ''
          }`}
        >
          <div className="px-5 py-4 border-b border-[var(--sp-border)] space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-heading font-bold text-[var(--sp-ink)] flex items-center gap-2">
                  <Medal className="w-4 h-4 text-[var(--sp-emerald)]" />
                  <span>Published Event Results</span>
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-0.5 font-sans">
                  Officially finalized competition rankings &amp; grade points
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Filter by event or college..."
                  aria-label="Filter published results"
                  className="w-full pl-8 pr-8 py-2 text-xs bg-[var(--sp-subtle)]/70 border border-[var(--sp-border)] rounded-xl text-[var(--sp-ink)] placeholder:text-[var(--text-muted)] focus-visible:ring-2 focus-visible:ring-[var(--sp-emerald)] focus-visible:outline-none font-sans"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      onClearCollegeFilter?.();
                    }}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--sp-ink)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Horizontal Phase Filter Chips */}
            {availablePhases.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  onClick={() => setPhaseFilter('all')}
                  className={`px-3 py-1 rounded-full text-[11px] font-heading font-bold shrink-0 cursor-pointer transition-colors ${
                    phaseFilter === 'all'
                      ? 'bg-[var(--sp-emerald)] text-white'
                      : 'bg-[var(--sp-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  All Categories
                </button>
                {availablePhases.map(ph => (
                  <button
                    key={ph}
                    type="button"
                    onClick={() => setPhaseFilter(ph)}
                    className={`px-3 py-1 rounded-full text-[11px] font-heading font-bold shrink-0 cursor-pointer transition-colors ${
                      phaseFilter === ph
                        ? 'bg-[var(--sp-emerald)] text-white'
                        : 'bg-[var(--sp-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {ph}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Mobile Stacked Podium Cards (zero horizontal scroll) */}
          <div className="md:hidden divide-y divide-[var(--sp-border)]">
            {publishedResults.length === 0 ? (
              <div className="py-8 px-4 text-center text-[var(--text-muted)] text-xs font-sans">
                No published results match your filter.
              </div>
            ) : (
              publishedResults.map(res => (
                <div key={res.id} className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-heading font-bold text-sm text-[var(--sp-ink)]">
                      {res.item?.name_eng || res.item?.name}
                    </div>
                    {res.item?.phase && (
                      <span className="px-2 py-0.5 rounded-md bg-[var(--sp-subtle)] text-[10px] font-heading font-semibold text-[var(--text-secondary)] shrink-0">
                        {res.item.phase}
                      </span>
                    )}
                  </div>
                  <div className="space-y-1.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[var(--sp-gold-text)] font-heading font-bold shrink-0">
                        <span className="w-2 h-2 rounded-full bg-amber-400" />
                        1st: {res.firstCollege}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)] font-sans text-right">
                        {res.firstNames}
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[var(--sp-ink)] font-heading font-semibold shrink-0">
                        <span className="w-2 h-2 rounded-full bg-slate-400" />
                        2nd: {res.secondCollege}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)] font-sans text-right">
                        {res.secondNames}
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-orange-700 dark:text-orange-400 font-heading font-semibold shrink-0">
                        <span className="w-2 h-2 rounded-full bg-orange-500" />
                        3rd: {res.thirdCollege}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)] font-sans text-right">
                        {res.thirdNames}
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Table */}
          {publishedResults.length === 0 ? (
            <div className="hidden md:block p-10 text-center text-xs text-[var(--text-muted)] font-sans bg-[var(--sp-surface)]">
              No published results match your filter.
            </div>
          ) : (
            <div className="hidden md:block overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="font-heading font-semibold">Event</TableHead>
                    <TableHead className="font-heading font-semibold">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-amber-400" />
                        1st Place
                      </span>
                    </TableHead>
                    <TableHead className="font-heading font-semibold">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-slate-400" />
                        2nd Place
                      </span>
                    </TableHead>
                    <TableHead className="font-heading font-semibold">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-orange-500" />
                        3rd Place
                      </span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {publishedResults.map(res => (
                    <TableRow key={res.id}>
                      <TableCell className="font-heading font-semibold text-[var(--sp-ink)]">
                        {res.item?.name_eng || res.item?.name}
                      </TableCell>
                      <TableCell>
                        <div className="font-heading font-bold text-[var(--sp-gold-text)]">
                          {res.firstCollege}
                        </div>
                        <span className="text-[11px] text-[var(--text-muted)] font-sans">
                          {res.firstNames}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="font-heading font-bold text-[var(--sp-ink)]">
                          {res.secondCollege}
                        </div>
                        <span className="text-[11px] text-[var(--text-muted)] font-sans">
                          {res.secondNames}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="font-heading font-bold text-orange-700 dark:text-orange-400">
                          {res.thirdCollege}
                        </div>
                        <span className="text-[11px] text-[var(--text-muted)] font-sans">
                          {res.thirdNames}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </section>

        {/* College Championship Trophy (placed under Published Event Results) */}
        <section
          className={`rounded-3xl border border-[var(--sp-border)] bg-[var(--sp-surface)] overflow-hidden shadow-sm ${
            !showAllSectionsOnMobile && mobileSubView !== 'trophy' ? 'hidden lg:block' : ''
          }`}
        >
          <div className="px-5 py-4 border-b border-[var(--sp-border)]">
            <h3 className="text-sm font-heading font-bold text-[var(--sp-ink)] flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[var(--sp-gold)]" />
              <span>College Championship Trophy</span>
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5 font-sans">
              Tap a college to filter its event wins
            </p>
          </div>

          <div className="divide-y divide-[var(--sp-border)]">
            {leaderboard.map((entry, idx) => {
              const isUserCol = userAfflNo !== undefined && Number(entry.college.affl_no) === Number(userAfflNo);
              const filterKey = entry.college.short_name || entry.college.code || entry.college.name;
              const isFirst = idx === 0;
              const isSecond = idx === 1;
              const isThird = idx === 2;

              const rowBg = isUserCol
                ? 'bg-[var(--sp-emerald-soft)]'
                : isFirst
                ? 'bg-amber-500/10 hover:bg-amber-500/15'
                : isSecond
                ? 'bg-slate-400/10 hover:bg-slate-400/15'
                : isThird
                ? 'bg-orange-500/8 hover:bg-orange-500/12'
                : 'hover:bg-[var(--sp-subtle)]/40';

              const leftAccent = isFirst
                ? 'border-l-4 border-l-amber-400'
                : isSecond
                ? 'border-l-4 border-l-slate-400'
                : isThird
                ? 'border-l-4 border-l-orange-500'
                : 'border-l-4 border-l-transparent';

              return (
                <button
                  key={entry.college.id || idx}
                  type="button"
                  onClick={() => handleSelectCollege(filterKey)}
                  className={`w-full px-5 transition-colors cursor-pointer flex items-center justify-between gap-3 text-left ${
                    isFirst ? 'py-4' : isSecond || isThird ? 'py-3.5' : 'py-2.5'
                  } ${leftAccent} ${rowBg}`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`flex items-center justify-center font-mono shrink-0 ${
                        isFirst
                          ? 'w-8 h-8 rounded-xl bg-amber-400 text-[#2D1B06] font-black text-xs shadow-xs'
                          : isSecond
                          ? 'w-7 h-7 rounded-xl bg-slate-300/50 dark:bg-slate-600/40 text-[var(--sp-ink)] border border-slate-400/40 font-extrabold text-xs'
                          : isThird
                          ? 'w-7 h-7 rounded-xl bg-orange-500/20 text-orange-700 dark:text-orange-300 border border-orange-500/40 font-extrabold text-xs'
                          : 'w-6 h-6 rounded-lg bg-[var(--sp-subtle)] text-[var(--text-secondary)] border border-[var(--sp-border)] font-bold text-[11px]'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className={`font-heading text-[var(--sp-ink)] flex items-center gap-1.5 ${
                        isFirst ? 'font-black text-sm' : isSecond || isThird ? 'font-extrabold text-xs' : 'font-bold text-xs'
                      }`}>
                        <span className="truncate">{entry.college.code || entry.college.short_name}</span>
                        {isFirst && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-400/25 text-[var(--sp-gold-text)] font-bold uppercase tracking-wider shrink-0">
                            1st
                          </span>
                        )}
                        {isUserCol && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-[var(--sp-emerald)] text-white font-semibold shrink-0">
                            Mine
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] truncate max-w-[200px] sm:max-w-xs font-sans">
                        {entry.college.name}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`font-mono font-black tabular-nums ${
                      isFirst ? 'text-base text-[var(--sp-gold-text)]' : isSecond || isThird ? 'text-sm text-[var(--sp-ink)]' : 'text-xs text-[var(--sp-ink)]'
                    }`}>
                      {entry.points}
                    </div>
                    <div className="text-[10px] font-mono tabular-nums text-[var(--text-muted)]">
                      {entry.gold}G • {entry.silver}S • {entry.bronze}B
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
