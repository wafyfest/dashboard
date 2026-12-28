'use client';

import React, { useState, useMemo } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import {
  Building2,
  Search,
  Download,
  RotateCcw,
  Trophy,
  Award,
  Layers,
  ArrowUpDown,
} from 'lucide-react';
import {
  College,
  Item,
  Result,
  Student,
  hasResultPlaceOrGrade,
  isNonTabulationEvent,
  normalizeCategoryKey,
} from '@/lib/types/fest';
import { findStudentByIdentifier } from '@/lib/utils/studentIdentity';
import { generateCollegeResultsPdf, CollegeResultPdfRow } from '@/lib/utils/collegeResultsPdf';

interface CollegeResultsTabProps {
  colleges: College[];
  items: Item[];
  results: Result[];
  students: Student[];
}

interface CollegeEventResultRow {
  id: string;
  itemId: number;
  itemCode: string;
  itemName: string;
  phase: string;
  category: string;
  isGroup: boolean;
  isNonTabulation: boolean;
  participantName: string;
  chestNo: string;
  rank: number | null;
  rankText: string;
  grade: string | null;
  points: number;
  published: boolean;
}

function getNormalizedPhaseLabel(raw?: string | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return 'General';
  const key = normalizeCategoryKey(trimmed);
  if (key === 'FOUNDATION') return 'Foundation';
  if (key === 'THAMHEEDIYYA') return 'Thamheediyya';
  if (key === 'ALIYA') return 'Aliya';
  if (key === 'PG') return 'PG';
  if (key === 'GENERAL') return 'General';
  if (key === 'SPECIAL') return 'Special';
  if (key === 'SPECIAL_FOUNDATION') return 'Special - Foundation';
  return trimmed;
}

function formatRankText(rank: number | null): string {
  if (rank === 1) return '1st Place';
  if (rank === 2) return '2nd Place';
  if (rank === 3) return '3rd Place';
  if (rank != null && rank > 3) return `${rank}th Place`;
  return '—';
}

export function CollegeResultsTab({
  colleges,
  items,
  results,
  students,
}: CollegeResultsTabProps) {
  const sortedColleges = useMemo(
    () =>
      [...colleges].sort((a, b) => {
        const afflDiff = Number(a.affl_no) - Number(b.affl_no);
        if (afflDiff !== 0) return afflDiff;
        return (a.name || '').localeCompare(b.name || '');
      }),
    [colleges]
  );

  const [selectedCollegeAffl, setSelectedCollegeAffl] = useState<string>(() =>
    sortedColleges[0] ? String(sortedColleges[0].affl_no) : ''
  );
  const [scope, setScope] = useState<'all_scored' | 'published_only'>('all_scored');
  const [selectedPhase, setSelectedPhase] = useState<string>('all');
  const [entryFilter, setEntryFilter] = useState<'all' | 'with_points' | 'podium'>('all');
  const [sortBy, setSortBy] = useState<'event_id' | 'points_desc' | 'rank_asc'>('event_id');
  const [searchQuery, setSearchQuery] = useState('');

  const itemsById = useMemo(
    () => new Map<number, Item>(items.map((i) => [Number(i.item_id || i.id), i])),
    [items]
  );

  const activeCollege = useMemo(() => {
    if (!selectedCollegeAffl) return sortedColleges[0] ?? null;
    return (
      sortedColleges.find((c) => String(c.affl_no) === selectedCollegeAffl) ??
      sortedColleges[0] ??
      null
    );
  }, [sortedColleges, selectedCollegeAffl]);

  const collegeRows = useMemo<CollegeEventResultRow[]>(() => {
    if (!activeCollege) return [];
    const targetAffl = Number(activeCollege.affl_no);

    // Deduplicate results for this college using the same key as publicResultsData
    const dedupMap = new Map<string, Result>();
    for (const r of results) {
      if (scope === 'published_only' && !r.published) continue;
      if (Number(r.college_affl_no) !== targetAffl) continue;

      const cleanChest = String(r.chest_no || '').trim().toUpperCase();
      const key = cleanChest
        ? `${r.item_id}:chest:${cleanChest}`
        : `${r.item_id}:col:${r.college_affl_no ?? r.id}`;
      if (!dedupMap.has(key)) {
        dedupMap.set(key, r);
      }
    }

    const rows: CollegeEventResultRow[] = [];
    for (const r of dedupMap.values()) {
      const item = itemsById.get(Number(r.item_id));
      const pts = Number(r.points) || 0;
      const rk = r.rank != null ? Number(r.rank) : null;
      const grade = r.grade && String(r.grade).trim() && String(r.grade).trim() !== 'None'
        ? String(r.grade).trim()
        : null;

      if (!hasResultPlaceOrGrade(r) && pts <= 0) continue;

      const chest = String(r.chest_no || '').trim();
      const matchedStudent = chest ? findStudentByIdentifier(students, chest) : undefined;
      const isGroup = Boolean(item && (item.point_type === 'group' || item.item_type === 'Group'));
      const participantName =
        matchedStudent?.full_name ||
        matchedStudent?.name ||
        (r.student_name ? String(r.student_name).trim() : '') ||
        (isGroup ? `${activeCollege.short_name || activeCollege.name} Team` : chest ? `Chest #${chest}` : 'College Entry');

      const phase = getNormalizedPhaseLabel(item?.phase || item?.category);

      rows.push({
        id: String(r.id || `${r.item_id}-${chest || targetAffl}`),
        itemId: Number(r.item_id),
        itemCode: item?.item_code || `#${r.item_id}`,
        itemName: item?.name_eng || `Event #${r.item_id}`,
        phase,
        category: item?.category ? String(item.category) : '',
        isGroup,
        isNonTabulation: item ? isNonTabulationEvent(item) : false,
        participantName,
        chestNo: chest,
        rank: rk,
        rankText: formatRankText(rk),
        grade,
        points: pts,
        published: Boolean(r.published),
      });
    }

    return rows;
  }, [activeCollege, results, scope, itemsById, students]);

  const availablePhases = useMemo(() => {
    const set = new Set<string>();
    collegeRows.forEach((r) => {
      if (r.phase) set.add(r.phase);
    });
    return Array.from(set);
  }, [collegeRows]);

  const summary = useMemo(() => {
    let tabulationPoints = 0;
    let nonTabPoints = 0;
    let firstCount = 0;
    let secondCount = 0;
    let thirdCount = 0;
    let publishedCount = 0;
    let draftCount = 0;
    const distinctEvents = new Set<number>();
    const byPhase = new Map<string, { points: number; count: number }>();

    for (const r of collegeRows) {
      distinctEvents.add(r.itemId);
      if (r.published) publishedCount++;
      else draftCount++;

      if (r.isNonTabulation) {
        nonTabPoints += r.points;
      } else {
        tabulationPoints += r.points;
      }

      if (r.rank === 1) firstCount++;
      else if (r.rank === 2) secondCount++;
      else if (r.rank === 3) thirdCount++;

      const pEntry = byPhase.get(r.phase) || { points: 0, count: 0 };
      pEntry.points += r.points;
      pEntry.count += 1;
      byPhase.set(r.phase, pEntry);
    }

    return {
      tabulationPoints,
      nonTabPoints,
      totalPoints: tabulationPoints + nonTabPoints,
      firstCount,
      secondCount,
      thirdCount,
      publishedCount,
      draftCount,
      eventsCount: distinctEvents.size,
      entriesCount: collegeRows.length,
      phaseBreakdown: Array.from(byPhase.entries()),
    };
  }, [collegeRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = collegeRows.filter((r) => {
      if (selectedPhase !== 'all' && r.phase !== selectedPhase) return false;
      if (entryFilter === 'with_points' && r.points <= 0) return false;
      if (entryFilter === 'podium' && ![1, 2, 3].includes(r.rank ?? -1)) return false;
      if (q) {
        const matchCode = r.itemCode.toLowerCase().includes(q);
        const matchName = r.itemName.toLowerCase().includes(q);
        const matchPart = r.participantName.toLowerCase().includes(q);
        const matchChest = r.chestNo.toLowerCase().includes(q);
        if (!matchCode && !matchName && !matchPart && !matchChest) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'points_desc') {
        return b.points - a.points || (a.rank ?? 99) - (b.rank ?? 99) || a.itemId - b.itemId;
      }
      if (sortBy === 'rank_asc') {
        return (a.rank ?? 99) - (b.rank ?? 99) || b.points - a.points || a.itemId - b.itemId;
      }
      return a.itemId - b.itemId || (a.rank ?? 99) - (b.rank ?? 99);
    });
  }, [collegeRows, selectedPhase, entryFilter, searchQuery, sortBy]);

  const filteredPointsSum = useMemo(
    () => filteredRows.reduce((sum, r) => sum + r.points, 0),
    [filteredRows]
  );

  const handleDownloadPdf = () => {
    if (!activeCollege) return;
    const pdfRows: CollegeResultPdfRow[] = filteredRows.map((r) => ({
      itemCode: r.itemCode,
      itemName: r.itemName,
      category: r.category ? `${r.phase} (${r.category})` : r.phase,
      participantName: r.participantName,
      chestNo: r.chestNo,
      rankText: r.rankText,
      gradeText: r.grade || '—',
      pointsText: String(r.points),
    }));

    const doc = generateCollegeResultsPdf({
      collegeName: activeCollege.name,
      collegeAfflNo: activeCollege.affl_no,
      collegeCode: activeCollege.short_name,
      results: pdfRows,
      totalPoints: filteredPointsSum,
      firstCount: filteredRows.filter((r) => r.rank === 1).length,
      secondCount: filteredRows.filter((r) => r.rank === 2).length,
      thirdCount: filteredRows.filter((r) => r.rank === 3).length,
    });

    const safeCode = (activeCollege.short_name || `College_${activeCollege.affl_no}`).replace(/[^a-zA-Z0-9_-]+/g, '_');
    doc.save(`${safeCode}_Results_Statement.pdf`);
  };

  return (
    <div className="space-y-5">
      {/* Header & College Selector Card */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-[var(--f-saffron-text)] flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <CardTitle className="text-lg font-heading font-black text-[var(--text-primary)]">
                  College-Wise Results &amp; Event Points
                </CardTitle>
                <CardDescription className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Inspect every event result, placement, grade, and points earned by an entire college.
                </CardDescription>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={activeCollege ? String(activeCollege.affl_no) : ''}
                onChange={(e) => {
                  setSelectedCollegeAffl(e.target.value);
                  setSelectedPhase('all');
                }}
                aria-label="Select College"
                className="min-w-[260px] max-w-full px-3 py-2 rounded-xl text-xs font-semibold border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              >
                {sortedColleges.map((c) => (
                  <option key={c.id || c.affl_no} value={String(c.affl_no)}>
                    #{c.affl_no} — {c.short_name || c.name} ({c.name})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={!activeCollege || filteredRows.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white transition-colors disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export PDF</span>
              </button>
            </div>
          </div>
        </CardHeader>

        {/* Summary KPI Strip */}
        {activeCollege && (
          <CardContent className="pt-0 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10">
                <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--f-saffron-text)] font-bold">
                  Tabulation Points
                </div>
                <div className="text-2xl font-heading font-black text-[var(--text-primary)] tabular-nums mt-0.5">
                  {summary.tabulationPoints}
                </div>
                {summary.nonTabPoints > 0 && (
                  <div className="text-[10px] text-[var(--text-secondary)]">
                    +{summary.nonTabPoints} non-tabulation
                  </div>
                )}
              </div>

              <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
                <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-secondary)]">
                  1st Places
                </div>
                <div className="text-2xl font-heading font-black text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                  {summary.firstCount}
                </div>
              </div>

              <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
                <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-secondary)]">
                  2nd Places
                </div>
                <div className="text-2xl font-heading font-black text-slate-600 dark:text-slate-300 tabular-nums mt-0.5">
                  {summary.secondCount}
                </div>
              </div>

              <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
                <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-secondary)]">
                  3rd Places
                </div>
                <div className="text-2xl font-heading font-black text-orange-600 dark:text-orange-400 tabular-nums mt-0.5">
                  {summary.thirdCount}
                </div>
              </div>

              <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
                <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-secondary)]">
                  Events / Entries
                </div>
                <div className="text-2xl font-heading font-black text-[var(--text-primary)] tabular-nums mt-0.5">
                  {summary.eventsCount}
                  <span className="text-xs font-normal text-[var(--text-secondary)] ml-1">
                    ({summary.entriesCount})
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
                <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-secondary)]">
                  Release Status
                </div>
                <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1.5">
                  {summary.publishedCount} Published
                </div>
                {summary.draftCount > 0 && (
                  <div className="text-[11px] text-purple-600 dark:text-purple-400 tabular-nums">
                    {summary.draftCount} Draft
                  </div>
                )}
              </div>
            </div>

            {/* Phase Breakdown Pills */}
            {summary.phaseBreakdown.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-[11px] font-semibold text-[var(--text-secondary)] inline-flex items-center gap-1 mr-1">
                  <Layers className="w-3.5 h-3.5" />
                  By Phase:
                </span>
                {summary.phaseBreakdown.map(([phase, stats]) => (
                  <button
                    key={phase}
                    type="button"
                    onClick={() => setSelectedPhase((prev) => (prev === phase ? 'all' : phase))}
                    className={`text-[11px] px-2.5 py-1 rounded-full border font-semibold transition-colors cursor-pointer tabular-nums ${
                      selectedPhase === phase
                        ? 'bg-amber-500/20 border-amber-500/50 text-[var(--f-saffron-text)]'
                        : 'bg-[var(--bg-subtle)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {phase}: {stats.points} pts ({stats.count})
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        )}
      </Card>

      {/* Filter Bar + Results Table */}
      <Card>
        <CardContent className="pt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search event, code, chest, student..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl text-xs border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                />
              </div>

              <select
                value={selectedPhase}
                onChange={(e) => setSelectedPhase(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)]"
              >
                <option value="all">All Phases</option>
                {availablePhases.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>

              <select
                value={entryFilter}
                onChange={(e) => setEntryFilter(e.target.value as 'all' | 'with_points' | 'podium')}
                className="px-2.5 py-1.5 rounded-xl text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)]"
              >
                <option value="all">All Scored Entries</option>
                <option value="with_points">With Points (&gt; 0)</option>
                <option value="podium">Podium Only (1st–3rd)</option>
              </select>

              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as 'all_scored' | 'published_only')}
                className="px-2.5 py-1.5 rounded-xl text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)]"
              >
                <option value="all_scored">All Scored (incl. Drafts)</option>
                <option value="published_only">Published Only</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)]">
                <ArrowUpDown className="w-3.5 h-3.5" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'event_id' | 'points_desc' | 'rank_asc')}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                >
                  <option value="event_id">Sort: Event Code</option>
                  <option value="points_desc">Sort: Highest Points</option>
                  <option value="rank_asc">Sort: Position (1st–3rd)</option>
                </select>
              </div>

              {(searchQuery || selectedPhase !== 'all' || entryFilter !== 'all' || scope !== 'all_scored') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedPhase('all');
                    setEntryFilter('all');
                    setScope('all_scored');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] px-1">
            <span>
              Showing <strong className="text-[var(--text-primary)]">{filteredRows.length}</strong> entries
            </span>
            <span className="tabular-nums">
              Filtered Points Total:{' '}
              <strong className="text-emerald-600 dark:text-emerald-400">{filteredPointsSum} pts</strong>
            </span>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12 text-center">#</TableHead>
                  <TableHead className="w-24">Code</TableHead>
                  <TableHead>Event &amp; Phase</TableHead>
                  <TableHead>Participant / Team</TableHead>
                  <TableHead className="w-28 text-center">Position</TableHead>
                  <TableHead className="w-20 text-center">Grade</TableHead>
                  <TableHead className="w-24 text-right">Points</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-10 text-xs text-[var(--text-secondary)]">
                      No matching results found for this college with the current filters.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredRows.map((row, idx) => (
                    <TableRow key={row.id}>
                      <TableCell className="text-center text-xs text-[var(--text-secondary)] tabular-nums">
                        {idx + 1}
                      </TableCell>
                      <TableCell className="font-mono text-xs font-bold text-[var(--f-saffron-text)]">
                        {row.itemCode}
                      </TableCell>
                      <TableCell>
                        <div className="font-semibold text-xs text-[var(--text-primary)]">
                          {row.itemName}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                          <span className="text-[11px] text-[var(--text-secondary)]">
                            {row.phase}
                            {row.category ? ` (${row.category})` : ''}
                          </span>
                          {!row.published && (
                            <Badge variant="outline" size="sm" className="text-[10px] border-purple-500/40 text-purple-500">
                              Draft
                            </Badge>
                          )}
                          {row.isNonTabulation && (
                            <Badge variant="outline" size="sm" className="text-[10px] border-slate-500/40 text-slate-500">
                              Non-Tabulation
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-xs font-semibold text-[var(--text-primary)]">
                          {row.participantName}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] font-mono">
                          {row.chestNo ? `Chest #${row.chestNo}` : row.isGroup ? 'Team Entry' : 'College Entry'}
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        {row.rank === 1 ? (
                          <Badge variant="saffron" size="sm" className="font-bold">
                            <Trophy className="w-3 h-3 mr-1" />
                            1st
                          </Badge>
                        ) : row.rank === 2 ? (
                          <Badge variant="outline" size="sm" className="font-bold border-slate-400/50 text-slate-600 dark:text-slate-300">
                            <Award className="w-3 h-3 mr-1" />
                            2nd
                          </Badge>
                        ) : row.rank === 3 ? (
                          <Badge variant="outline" size="sm" className="font-bold border-orange-500/40 text-orange-600 dark:text-orange-400">
                            3rd
                          </Badge>
                        ) : (
                          <span className="text-xs text-[var(--text-secondary)]">{row.rankText}</span>
                        )}
                      </TableCell>
                      <TableCell className="text-center font-bold text-xs text-[var(--text-primary)]">
                        {row.grade || '—'}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-xs tabular-nums">
                        <span className={row.points > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-[var(--text-secondary)]'}>
                          {row.points} pts
                        </span>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
