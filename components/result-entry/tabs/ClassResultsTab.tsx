'use client';

import React, { useState, useMemo } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import {
  GraduationCap,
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
} from '@/lib/types/fest';
import { findStudentByIdentifier } from '@/lib/utils/studentIdentity';
import { generateCollegeResultsPdf, CollegeResultPdfRow } from '@/lib/utils/collegeResultsPdf';

interface ClassResultsTabProps {
  colleges: College[];
  items: Item[];
  results: Result[];
  students: Student[];
}

interface ClassEventResultRow {
  id: string;
  collegeAfflNo: number;
  collegeShort: string;
  collegeName: string;
  studentClass: string;
  itemId: number;
  itemCode: string;
  itemName: string;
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

const CLASS_ORDER: string[] = [
  'PFD1',
  'PFD-1',
  'FD-1',
  'FD-2',
  'TH-1',
  'TH-2',
  'AL-1',
  'AL-2',
  'AL-3',
  'AL-4',
  'AL-5',
  'AL-6',
  'PG-1',
  'PG-2',
];

function getClassSortIndex(cls: string): number {
  const norm = cls.trim().toUpperCase();
  const idx = CLASS_ORDER.indexOf(norm);
  return idx === -1 ? 999 : idx;
}

function formatRankText(rank: number | null): string {
  if (rank === 1) return '1st Place';
  if (rank === 2) return '2nd Place';
  if (rank === 3) return '3rd Place';
  if (rank != null && rank > 3) return `${rank}th Place`;
  return '—';
}

export function ClassResultsTab({
  colleges,
  items,
  results,
  students,
}: ClassResultsTabProps) {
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
    sortedColleges[0] ? String(sortedColleges[0].affl_no) : 'all'
  );
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [scope, setScope] = useState<'all_scored' | 'published_only'>('all_scored');
  const [entryFilter, setEntryFilter] = useState<'all' | 'with_points' | 'podium'>('all');
  const [sortBy, setSortBy] = useState<'class_asc' | 'college_asc' | 'points_desc' | 'rank_asc' | 'event_id'>('class_asc');
  const [searchQuery, setSearchQuery] = useState('');

  const itemsById = useMemo(
    () => new Map<number, Item>(items.map((i) => [Number(i.item_id || i.id), i])),
    [items]
  );

  const collegesByAffl = useMemo(
    () => new Map<number, College>(colleges.map((c) => [Number(c.affl_no), c])),
    [colleges]
  );

  const activeCollege = useMemo(() => {
    if (selectedCollegeAffl === 'all') return null;
    return sortedColleges.find((c) => String(c.affl_no) === selectedCollegeAffl) ?? null;
  }, [sortedColleges, selectedCollegeAffl]);

  const allClassRows = useMemo<ClassEventResultRow[]>(() => {
    const dedupMap = new Map<string, Result>();
    for (const r of results) {
      if (scope === 'published_only' && !r.published) continue;
      if (selectedCollegeAffl !== 'all' && Number(r.college_affl_no) !== Number(selectedCollegeAffl)) {
        continue;
      }

      const cleanChest = String(r.chest_no || '').trim().toUpperCase();
      const key = cleanChest
        ? `${r.item_id}:chest:${cleanChest}`
        : `${r.item_id}:col:${r.college_affl_no ?? r.id}`;
      if (!dedupMap.has(key)) {
        dedupMap.set(key, r);
      }
    }

    const rows: ClassEventResultRow[] = [];
    for (const r of dedupMap.values()) {
      const item = itemsById.get(Number(r.item_id));
      const pts = Number(r.points) || 0;
      const rk = r.rank != null ? Number(r.rank) : null;
      const grade =
        r.grade && String(r.grade).trim() && String(r.grade).trim() !== 'None'
          ? String(r.grade).trim()
          : null;

      if (!hasResultPlaceOrGrade(r) && pts <= 0) continue;

      const affl = Number(r.college_affl_no || 0);
      const col = collegesByAffl.get(affl);
      const chest = String(r.chest_no || '').trim();
      const matchedStudent = chest ? findStudentByIdentifier(students, chest, affl || undefined) : undefined;
      const isGroup = Boolean(item && (item.point_type === 'group' || item.item_type === 'Group'));

      const studentClass = matchedStudent?.class
        ? String(matchedStudent.class).trim().toUpperCase()
        : isGroup
        ? 'Team'
        : 'Unassigned';

      const participantName =
        matchedStudent?.full_name ||
        matchedStudent?.name ||
        (r.student_name ? String(r.student_name).trim() : '') ||
        (isGroup
          ? `${col?.short_name || col?.name || `College #${affl}`} Team`
          : chest
          ? `Chest #${chest}`
          : 'College Entry');

      rows.push({
        id: String(r.id || `${r.item_id}-${chest || affl}`),
        collegeAfflNo: affl,
        collegeShort: col?.short_name || col?.name || `#${affl}`,
        collegeName: col?.name || `College #${affl}`,
        studentClass,
        itemId: Number(r.item_id),
        itemCode: item?.item_code || `#${r.item_id}`,
        itemName: item?.name_eng || `Event #${r.item_id}`,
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
  }, [results, scope, selectedCollegeAffl, itemsById, collegesByAffl, students]);

  const availableClasses = useMemo(() => {
    const set = new Set<string>();
    allClassRows.forEach((r) => set.add(r.studentClass));
    return Array.from(set).sort(
      (a, b) => getClassSortIndex(a) - getClassSortIndex(b) || a.localeCompare(b)
    );
  }, [allClassRows]);

  const summary = useMemo(() => {
    let totalPoints = 0;
    let firstCount = 0;
    let secondCount = 0;
    let thirdCount = 0;
    const byClass = new Map<string, { points: number; count: number; first: number }>();

    for (const r of allClassRows) {
      totalPoints += r.points;
      if (r.rank === 1) firstCount++;
      else if (r.rank === 2) secondCount++;
      else if (r.rank === 3) thirdCount++;

      const clsEntry = byClass.get(r.studentClass) || { points: 0, count: 0, first: 0 };
      clsEntry.points += r.points;
      clsEntry.count += 1;
      if (r.rank === 1) clsEntry.first += 1;
      byClass.set(r.studentClass, clsEntry);
    }

    const classBreakdown = Array.from(byClass.entries()).sort(
      ([a], [b]) => getClassSortIndex(a) - getClassSortIndex(b) || a.localeCompare(b)
    );

    return {
      totalPoints,
      firstCount,
      secondCount,
      thirdCount,
      entriesCount: allClassRows.length,
      classBreakdown,
    };
  }, [allClassRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = allClassRows.filter((r) => {
      if (selectedClass !== 'all' && r.studentClass !== selectedClass) return false;
      if (entryFilter === 'with_points' && r.points <= 0) return false;
      if (entryFilter === 'podium' && ![1, 2, 3].includes(r.rank ?? -1)) return false;
      if (q) {
        const matchCode = r.itemCode.toLowerCase().includes(q);
        const matchName = r.itemName.toLowerCase().includes(q);
        const matchPart = r.participantName.toLowerCase().includes(q);
        const matchChest = r.chestNo.toLowerCase().includes(q);
        const matchClass = r.studentClass.toLowerCase().includes(q);
        const matchCol =
          r.collegeShort.toLowerCase().includes(q) || r.collegeName.toLowerCase().includes(q);
        if (!matchCode && !matchName && !matchPart && !matchChest && !matchClass && !matchCol) {
          return false;
        }
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'class_asc') {
        return (
          getClassSortIndex(a.studentClass) - getClassSortIndex(b.studentClass) ||
          a.studentClass.localeCompare(b.studentClass) ||
          a.collegeAfflNo - b.collegeAfflNo ||
          b.points - a.points ||
          a.itemId - b.itemId
        );
      }
      if (sortBy === 'college_asc') {
        return (
          a.collegeAfflNo - b.collegeAfflNo ||
          getClassSortIndex(a.studentClass) - getClassSortIndex(b.studentClass) ||
          b.points - a.points
        );
      }
      if (sortBy === 'points_desc') {
        return b.points - a.points || (a.rank ?? 99) - (b.rank ?? 99) || a.itemId - b.itemId;
      }
      if (sortBy === 'rank_asc') {
        return (a.rank ?? 99) - (b.rank ?? 99) || b.points - a.points || a.itemId - b.itemId;
      }
      return a.itemId - b.itemId || (a.rank ?? 99) - (b.rank ?? 99);
    });
  }, [allClassRows, selectedClass, entryFilter, searchQuery, sortBy]);

  const filteredPointsSum = useMemo(
    () => filteredRows.reduce((sum, r) => sum + r.points, 0),
    [filteredRows]
  );

  const handleDownloadPdf = () => {
    if (filteredRows.length === 0) return;
    const pdfRows: CollegeResultPdfRow[] = filteredRows.map((r) => ({
      itemCode: r.itemCode,
      itemName: r.itemName,
      category: activeCollege
        ? r.studentClass
        : `${r.collegeShort} • ${r.studentClass}`,
      participantName: r.participantName,
      chestNo: r.chestNo,
      rankText: r.rankText,
      gradeText: r.grade || '—',
      pointsText: String(r.points),
    }));

    const doc = generateCollegeResultsPdf({
      collegeName: activeCollege
        ? `${activeCollege.name}${selectedClass !== 'all' ? ` — Class ${selectedClass}` : ''}`
        : `All Colleges${selectedClass !== 'all' ? ` — Class ${selectedClass}` : ' (Class-Wise)'}`,
      collegeAfflNo: activeCollege ? activeCollege.affl_no : 'ALL',
      collegeCode: activeCollege?.short_name || (selectedClass !== 'all' ? selectedClass : 'CLASS-WISE'),
      results: pdfRows,
      totalPoints: filteredPointsSum,
      firstCount: filteredRows.filter((r) => r.rank === 1).length,
      secondCount: filteredRows.filter((r) => r.rank === 2).length,
      thirdCount: filteredRows.filter((r) => r.rank === 3).length,
    });

    const prefix = activeCollege
      ? (activeCollege.short_name || `College_${activeCollege.affl_no}`).replace(/[^a-zA-Z0-9_-]+/g, '_')
      : 'All_Colleges';
    const clsSuffix = selectedClass !== 'all' ? `_${selectedClass}` : '_ClassWise';
    doc.save(`${prefix}${clsSuffix}_Results.pdf`);
  };

  return (
    <div className="space-y-5">
      {/* Header & Selectors */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-[var(--f-saffron-text)] flex items-center justify-center shrink-0">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div>
                <CardTitle className="text-lg font-heading font-black text-[var(--text-primary)]">
                  Class-Wise Results by College
                </CardTitle>
                <CardDescription className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Inspect and sort each college&apos;s results and event points grouped by student class.
                </CardDescription>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedCollegeAffl}
                onChange={(e) => {
                  setSelectedCollegeAffl(e.target.value);
                  setSelectedClass('all');
                }}
                aria-label="Select College"
                className="min-w-[240px] max-w-full px-3 py-2 rounded-xl text-xs font-semibold border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              >
                <option value="all">All Colleges</option>
                {sortedColleges.map((c) => (
                  <option key={c.id || c.affl_no} value={String(c.affl_no)}>
                    #{c.affl_no} — {c.short_name || c.name} ({c.name})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={filteredRows.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white transition-colors disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export PDF</span>
              </button>
            </div>
          </div>
        </CardHeader>

        {/* Summary KPI Strip & Clickable Class Pills */}
        <CardContent className="pt-0 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--f-saffron-text)] font-bold">
                Total Points
              </div>
              <div className="text-2xl font-heading font-black text-[var(--text-primary)] tabular-nums mt-0.5">
                {summary.totalPoints}
              </div>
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
                Scored Entries
              </div>
              <div className="text-2xl font-heading font-black text-[var(--text-primary)] tabular-nums mt-0.5">
                {summary.entriesCount}
              </div>
            </div>
          </div>

          {/* Clickable Class Breakdown Strip */}
          {summary.classBreakdown.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)] inline-flex items-center gap-1 mr-1">
                <Layers className="w-3.5 h-3.5" />
                By Class:
              </span>
              <button
                type="button"
                onClick={() => setSelectedClass('all')}
                className={`text-[11px] px-2.5 py-1 rounded-full border font-semibold transition-colors cursor-pointer ${
                  selectedClass === 'all'
                    ? 'bg-amber-500/20 border-amber-500/50 text-[var(--f-saffron-text)]'
                    : 'bg-[var(--bg-subtle)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                All Classes
              </button>
              {summary.classBreakdown.map(([cls, stats]) => (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setSelectedClass((prev) => (prev === cls ? 'all' : cls))}
                  className={`text-[11px] px-2.5 py-1 rounded-full border font-semibold transition-colors cursor-pointer tabular-nums ${
                    selectedClass === cls
                      ? 'bg-amber-500/20 border-amber-500/50 text-[var(--f-saffron-text)]'
                      : 'bg-[var(--bg-subtle)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {cls}: {stats.points} pts ({stats.count})
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Filter Bar + Table */}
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
                  placeholder="Search class, college, event, chest, student..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl text-xs border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                />
              </div>

              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)]"
              >
                <option value="all">All Classes</option>
                {availableClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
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
                  onChange={(e) =>
                    setSortBy(
                      e.target.value as 'class_asc' | 'college_asc' | 'points_desc' | 'rank_asc' | 'event_id'
                    )
                  }
                  className="px-2.5 py-1.5 rounded-xl text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                >
                  <option value="class_asc">Sort: Class (PFD1 → PG-2)</option>
                  <option value="college_asc">Sort: College (#Affl)</option>
                  <option value="points_desc">Sort: Highest Points</option>
                  <option value="rank_asc">Sort: Position (1st–3rd)</option>
                  <option value="event_id">Sort: Event Code</option>
                </select>
              </div>

              {(searchQuery || selectedClass !== 'all' || entryFilter !== 'all' || scope !== 'all_scored') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedClass('all');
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
                  <TableHead className="w-24">Class</TableHead>
                  {selectedCollegeAffl === 'all' && <TableHead>College</TableHead>}
                  <TableHead className="w-24">Code</TableHead>
                  <TableHead>Event</TableHead>
                  <TableHead>Participant / Team</TableHead>
                  <TableHead className="w-24 text-center">Position</TableHead>
                  <TableHead className="w-20 text-center">Grade</TableHead>
                  <TableHead className="w-24 text-right">Points</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={selectedCollegeAffl === 'all' ? 9 : 8}
                      className="text-center py-10 text-xs text-[var(--text-secondary)]"
                    >
                      No matching class-wise results found with the current filters.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredRows.map((row, idx) => (
                    <TableRow key={row.id}>
                      <TableCell className="text-center text-xs text-[var(--text-secondary)] tabular-nums">
                        {idx + 1}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" size="sm" className="font-mono font-bold text-[11px]">
                          {row.studentClass}
                        </Badge>
                      </TableCell>
                      {selectedCollegeAffl === 'all' && (
                        <TableCell className="text-xs font-medium text-[var(--text-primary)]">
                          {row.collegeShort}
                          <span className="text-[11px] text-[var(--text-secondary)] ml-1">
                            (#{row.collegeAfflNo})
                          </span>
                        </TableCell>
                      )}
                      <TableCell className="font-mono text-xs font-bold text-[var(--f-saffron-text)]">
                        {row.itemCode}
                      </TableCell>
                      <TableCell>
                        <div className="font-semibold text-xs text-[var(--text-primary)]">
                          {row.itemName}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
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
