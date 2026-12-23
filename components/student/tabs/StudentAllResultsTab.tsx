'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Trophy, Search, Medal, X, Lock } from 'lucide-react';
import { PublicNotableStarsSection } from '@/components/fest/PublicNotableStarsSection';
import { College, Item, hasResultPlaceOrGrade } from '@/lib/types/fest';
import { festService } from '@/lib/services/festService';
import { computeChampionshipStandings, ChampionshipSection, getPointTableMode } from '@/lib/utils/championshipStandings';

interface StudentAllResultsTabProps {
  results: any[];
  leaderboard: Array<{
    college: any;
    points: number;
    gold: number;
    silver: number;
    bronze: number;
  }>;
  colleges?: College[];
  items?: Item[];
  userAfflNo?: number;
  initialCollegeFilter?: string;
  onClearCollegeFilter?: () => void;
  forcedMobileSubView?: 'events' | 'trophy';
  showAllSectionsOnMobile?: boolean;
}

export function StudentAllResultsTab({
  results,
  leaderboard,
  colleges,
  items,
  userAfflNo,
  initialCollegeFilter = '',
  onClearCollegeFilter,
  forcedMobileSubView,
  showAllSectionsOnMobile = false,
}: StudentAllResultsTabProps) {
  const [searchQuery, setSearchQuery] = useState(initialCollegeFilter);
  const [phaseFilter, setPhaseFilter] = useState<string>('all');
  const [trophySection, setTrophySection] = useState<ChampionshipSection>('overall');
  const [internalMobileSubView, setInternalMobileSubView] = useState<'events' | 'trophy'>('events');

  const festSettings = festService.getFestSettings();
  const isPointTableLocked = Boolean(festSettings.point_table_locked);
  const hiddenPointSections = festSettings.point_table_hidden_sections || [];
  const pointTableMode = getPointTableMode(hiddenPointSections);
  const visibleTrophyTabs = useMemo(
    () =>
      (
        [
          { id: 'overall', label: 'Overall' },
          { id: 'foundation', label: 'Foundation' },
          { id: 'thamheediyya', label: 'Thamheediyya' },
          { id: 'aliya', label: 'Aliya' },
          { id: 'general', label: 'General' },
          { id: 'special', label: 'Special' },
        ] as const
      ).filter(t => !hiddenPointSections.includes(t.id)),
    [hiddenPointSections]
  );
  const effectiveTrophySection: ChampionshipSection =
    visibleTrophyTabs.some(t => t.id === trophySection)
      ? trophySection
      : (visibleTrophyTabs[0]?.id ?? 'overall');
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
        firstWinners: Array<{ college: string; names: string; nameList: string[] }>;
        secondWinners: Array<{ college: string; names: string; nameList: string[] }>;
        thirdWinners: Array<{ college: string; names: string; nameList: string[] }>;
      }
    >();

    const extractWinner = (row: any, reg: any, item: any) => {
      const college =
        row?.college?.code ||
        row?.college?.short_name ||
        row?.college?.name ||
        reg?.college?.code ||
        reg?.college?.short_name ||
        reg?.college?.name ||
        '—';
      const regList: string[] = (reg?.participants || [])
        .map((p: any) => String(p.full_name || p.name || '').trim())
        .filter(Boolean);
      const isGroup = item?.point_type === 'group' || item?.item_type === 'Group';
      const rowName = isGroup
        ? (row?.student_name || row?.student?.full_name || row?.student?.name)
        : (row?.student?.full_name || row?.student?.name || row?.student_name);
      const rowList = rowName
        ? String(rowName).split(',').map((s: string) => s.trim()).filter(Boolean)
        : [];
      const fallback = row?.chest_no ? [`Chest #${row.chest_no}`] : ['—'];
      const nameList = regList.length > 0 ? regList : (rowList.length > 0 ? rowList : fallback);
      return { college, names: nameList.join(', '), nameList };
    };

    const extractRankWinners = (rankRows: any[], fallbackReg: any, item: any) => {
      if (rankRows.length > 0) {
        return rankRows.map((row, idx) =>
          extractWinner(row, idx === 0 ? fallbackReg : null, item)
        );
      }
      if (fallbackReg) {
        return [extractWinner(null, fallbackReg, item)];
      }
      return [{ college: '—', names: '—', nameList: ['—'] }];
    };

    const pubRows = results.filter(r => r.published && hasResultPlaceOrGrade(r));
    for (const r of pubRows) {
      const itemKey = String(r.item_id ?? r.item?.item_id ?? r.id);
      if (!byItem.has(itemKey)) {
        const eventRows = pubRows.filter(x => String(x.item_id ?? x.item?.item_id ?? x.id) === itemKey);
        const r1Rows = eventRows.filter(x => Number(x.rank) === 1);
        const r2Rows = eventRows.filter(x => Number(x.rank) === 2);
        const r3Rows = eventRows.filter(x => Number(x.rank) === 3);
        byItem.set(itemKey, {
          id: itemKey,
          item: r.item,
          firstWinners: extractRankWinners(r1Rows, r.first_reg, r.item),
          secondWinners: extractRankWinners(r2Rows, r.second_reg, r.item),
          thirdWinners: extractRankWinners(r3Rows, r.third_reg, r.item),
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
      const matchesWinner = (list: Array<{ college: string; names: string }>) =>
        list.some(w => w.college.toLowerCase().includes(q) || w.names.toLowerCase().includes(q));
      return (
        eventName.includes(q) ||
        matchesWinner(ev.firstWinners) ||
        matchesWinner(ev.secondWinners) ||
        matchesWinner(ev.thirdWinners)
      );
    });
  }, [results, searchQuery, phaseFilter]);

  const publishedResults = publishedEvents;

  const handleSelectCollege = (collegeKey: string) => {
    setSearchQuery(collegeKey);
    setMobileSubView('events');
  };

  const effectiveStandings = useMemo(() => {
    const resolvedColleges = colleges && colleges.length > 0 ? colleges : festService.getColleges();
    const resolvedItems = items && items.length > 0 ? items : festService.getItems();
    if (resolvedColleges.length > 0 && resolvedItems.length > 0) {
      return computeChampionshipStandings({
        colleges: resolvedColleges,
        items: resolvedItems,
        results,
        section: effectiveTrophySection,
        rankingMode: pointTableMode,
      });
    }
    return leaderboard.map((e, idx) => ({
      rank: idx + 1,
      college: e.college,
      points: e.points,
      gold: e.gold,
      silver: e.silver,
      bronze: e.bronze,
      totalMedals: e.gold + e.silver + e.bronze,
      eventsCount: 0,
      eligibleEventsCount: 0,
      maxPossibleMarks: 0,
      percentage: 0,
    }));
  }, [colleges, items, results, effectiveTrophySection, leaderboard, pointTableMode]);

  return (
    <div className="space-y-4 w-full min-w-0 max-w-full overflow-x-hidden">
      {/* Top Sub-View Switcher (Desktop & Mobile) */}
      {!forcedMobileSubView && !showAllSectionsOnMobile && (
        <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-[var(--sp-subtle)] border border-[var(--sp-border)] max-w-md">
          <button
            type="button"
            onClick={() => setMobileSubView('events')}
            className={`min-h-[40px] rounded-xl text-xs font-heading font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              mobileSubView === 'events'
                ? 'bg-[var(--sp-surface)] text-[var(--sp-emerald-text)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--sp-ink)]'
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
                : 'text-[var(--text-secondary)] hover:text-[var(--sp-ink)]'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>Point Table{!isPointTableLocked && effectiveStandings.length > 0 ? ` (${effectiveStandings.length})` : ''}</span>
          </button>
        </div>
      )}

      <div className="space-y-5">
        {/* Published Results Ledger */}
        <section
          className={`rounded-3xl border border-[var(--sp-border)] bg-[var(--sp-surface)] overflow-hidden shadow-sm ${
            !showAllSectionsOnMobile && mobileSubView !== 'events' ? 'hidden' : ''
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
                  type="search"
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
                    {(res.item?.phase || res.item?.category) && (
                      <span className="px-2 py-0.5 rounded-md bg-[var(--sp-subtle)] text-[10px] font-heading font-semibold text-[var(--text-secondary)] shrink-0">
                        {res.item?.phase || res.item?.category}
                      </span>
                    )}
                  </div>
                  <div className="space-y-2.5 text-xs">
                    {res.firstWinners.map((w, i) => (
                      <div key={`m-1-${i}`} className="space-y-0.5 min-w-0">
                        <div className="inline-flex items-center gap-1.5 text-[var(--sp-gold-text)] font-heading font-bold">
                          <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                          <span>1st: {w.college}</span>
                        </div>
                        <div className="pl-3.5 text-[11px] text-[var(--text-muted)] font-sans leading-snug space-y-0.5">
                          {w.nameList.map((n, ni) => (
                            <div key={ni}>{n}</div>
                          ))}
                        </div>
                      </div>
                    ))}
                    {res.secondWinners.map((w, i) => (
                      <div key={`m-2-${i}`} className="space-y-0.5 min-w-0">
                        <div className="inline-flex items-center gap-1.5 text-[var(--sp-ink)] font-heading font-semibold">
                          <span className="w-2 h-2 rounded-full bg-slate-400 shrink-0" />
                          <span>2nd: {w.college}</span>
                        </div>
                        <div className="pl-3.5 text-[11px] text-[var(--text-muted)] font-sans leading-snug space-y-0.5">
                          {w.nameList.map((n, ni) => (
                            <div key={ni}>{n}</div>
                          ))}
                        </div>
                      </div>
                    ))}
                    {res.thirdWinners.map((w, i) => (
                      <div key={`m-3-${i}`} className="space-y-0.5 min-w-0">
                        <div className="inline-flex items-center gap-1.5 text-orange-700 dark:text-orange-400 font-heading font-semibold">
                          <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0" />
                          <span>3rd: {w.college}</span>
                        </div>
                        <div className="pl-3.5 text-[11px] text-[var(--text-muted)] font-sans leading-snug space-y-0.5">
                          {w.nameList.map((n, ni) => (
                            <div key={ni}>{n}</div>
                          ))}
                        </div>
                      </div>
                    ))}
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
            <div className="hidden md:block w-full overflow-x-auto">
              <Table className="w-full table-fixed" containerClassName="border-0 rounded-none shadow-none">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[22%] font-heading font-semibold py-3">Event</TableHead>
                    <TableHead className="w-[26%] font-heading font-semibold py-3">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-amber-400" />
                        1st Place
                      </span>
                    </TableHead>
                    <TableHead className="w-[26%] font-heading font-semibold py-3">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-slate-400" />
                        2nd Place
                      </span>
                    </TableHead>
                    <TableHead className="w-[26%] font-heading font-semibold py-3">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-orange-500" />
                        3rd Place
                      </span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {publishedResults.map(res => (
                    <TableRow key={res.id} className="hover:bg-[var(--sp-subtle)]/50 transition-colors">
                      <TableCell className="align-top py-3.5 font-heading font-semibold text-[var(--sp-ink)] leading-snug">
                        <div>{res.item?.name_eng || res.item?.name}</div>
                        {(res.item?.phase || res.item?.category) && (
                          <span className="inline-block mt-1.5 px-2 py-0.5 rounded-md bg-[var(--sp-subtle)] text-[10px] font-heading font-semibold text-[var(--text-secondary)]">
                            {res.item?.phase || res.item?.category}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="align-top py-3.5 space-y-2.5">
                        {res.firstWinners.map((w, i) => (
                          <div key={`d-1-${i}`} className="space-y-0.5">
                            <div className="font-heading font-bold text-[var(--sp-gold-text)] leading-snug">
                              {w.college}
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)] font-sans leading-snug space-y-0.5">
                              {w.nameList.map((n, ni) => (
                                <div key={ni}>{n}</div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </TableCell>
                      <TableCell className="align-top py-3.5 space-y-2.5">
                        {res.secondWinners.map((w, i) => (
                          <div key={`d-2-${i}`} className="space-y-0.5">
                            <div className="font-heading font-bold text-[var(--sp-ink)] leading-snug">
                              {w.college}
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)] font-sans leading-snug space-y-0.5">
                              {w.nameList.map((n, ni) => (
                                <div key={ni}>{n}</div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </TableCell>
                      <TableCell className="align-top py-3.5 space-y-2.5">
                        {res.thirdWinners.map((w, i) => (
                          <div key={`d-3-${i}`} className="space-y-0.5">
                            <div className="font-heading font-bold text-orange-700 dark:text-orange-400 leading-snug">
                              {w.college}
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)] font-sans leading-snug space-y-0.5">
                              {w.nameList.map((n, ni) => (
                                <div key={ni}>{n}</div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </section>

        {/* College Championship Trophy (Point Table) */}
        <section
          className={`rounded-3xl border border-[var(--sp-border)] bg-[var(--sp-surface)] overflow-hidden shadow-sm ${
            !showAllSectionsOnMobile && mobileSubView !== 'trophy' ? 'hidden' : ''
          }`}
        >
          {isPointTableLocked || visibleTrophyTabs.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <Lock className="w-7 h-7 text-[var(--sp-gold)] mx-auto opacity-80" />
              <div className="text-sm font-heading font-bold text-[var(--sp-ink)]">
                Championship Point Table Locked
              </div>
              <p className="text-xs text-[var(--text-muted)] font-sans">
                The championship standings are currently hidden by the tabulation committee.
              </p>
            </div>
          ) : (
            <>
              <div className="px-4 sm:px-5 py-4 border-b border-[var(--sp-border)] space-y-3">
                <div>
                  <h3 className="text-sm font-heading font-bold text-[var(--sp-ink)] flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-[var(--sp-gold)]" />
                    <span>College Championship Trophy</span>
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5 font-sans">
                    Tap a college to filter its event wins
                  </p>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {visibleTrophyTabs.map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setTrophySection(tab.id)}
                      className={`min-h-[34px] px-3 py-1 text-[11px] font-heading font-bold rounded-lg transition-all shrink-0 cursor-pointer ${
                        effectiveTrophySection === tab.id
                          ? 'bg-[var(--sp-gold)] text-[#2D1B06] font-extrabold'
                          : 'bg-[var(--sp-subtle)] text-[var(--text-secondary)] hover:text-[var(--sp-ink)]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-[var(--sp-border)]">
                {effectiveStandings.map((entry, idx) => {
              const isUserCol = userAfflNo !== undefined && Number(entry.college.affl_no) === Number(userAfflNo);
              const filterKey = entry.college.short_name || entry.college.code || entry.college.name;
              const isFirst = idx === 0;
              const isSecond = idx === 1;
              const isThird = idx === 2;

              const rowBg = isUserCol
                ? 'bg-[var(--sp-emerald-soft)]'
                : isFirst
                ? 'bg-amber-500/8 hover:bg-amber-500/12'
                : 'hover:bg-[var(--sp-subtle)]/40';

              return (
                <button
                  key={entry.college.id || idx}
                  type="button"
                  onClick={() => handleSelectCollege(filterKey)}
                  className={`w-full px-4 sm:px-5 transition-colors cursor-pointer flex items-center justify-between gap-3 text-left focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--sp-emerald)] focus-visible:outline-none ${
                    isFirst ? 'py-3.5 sm:py-4' : isSecond || isThird ? 'py-3 sm:py-3.5' : 'py-2.5'
                  } ${rowBg}`}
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
                      {effectiveTrophySection === 'overall' && pointTableMode === 'percentage'
                        ? `${entry.percentage.toFixed(2)}%`
                        : `${entry.points} pts`}
                    </div>
                  </div>
                </button>
              );
                })}
              </div>
            </>
          )}
        </section>

        {/* Notable Stars (shown under Point Table tab) */}
        {!isPointTableLocked && !hiddenPointSections.includes('notable-stars') && (
          <div className={!showAllSectionsOnMobile && mobileSubView !== 'trophy' ? 'hidden' : ''}>
            <PublicNotableStarsSection />
          </div>
        )}
      </div>
    </div>
  );
}
