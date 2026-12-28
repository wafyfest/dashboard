'use client';

import React, { useState, useMemo } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Users, Search, ChevronDown, ChevronRight, RotateCcw, ArrowUpDown } from 'lucide-react';
import {
  College,
  Item,
  Result,
  Student,
  hasResultPlaceOrGrade,
  isNonTabulationEvent,
  normalizeCategoryKey,
} from '@/lib/types/fest';

function getNormalizedPhaseLabel(raw?: string | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const key = normalizeCategoryKey(trimmed);
  if (key === 'FOUNDATION') return 'Foundation';
  if (key === 'THAMHEEDIYYA') return 'Thamheediyya';
  if (key === 'ALIYA') return 'Aliya';
  return trimmed;
}
import { findStudentByIdentifier } from '@/lib/utils/studentIdentity';

interface StudentPointsTabProps {
  students: Student[];
  colleges: College[];
  items: Item[];
  results: Result[];
  collegeScoped?: boolean;
}

interface StudentEventBreakdown {
  id: string;
  itemCode: string;
  itemName: string;
  isGroup: boolean;
  rank: number | null;
  grade: string | null;
  points: number;
  published: boolean;
}

interface StudentPointRow {
  key: string;
  chestNo: string;
  cicNo: string;
  name: string;
  studentClass: string;
  phase: string;
  collegeAfflNo: number | null;
  collegeName: string;
  collegeShort: string;
  individualPoints: number;
  totalPoints: number;
  gold: number;
  silver: number;
  bronze: number;
  eventsCount: number;
  breakdown: StudentEventBreakdown[];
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

export function StudentPointsTab({ students, colleges, items, results, collegeScoped = false }: StudentPointsTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCollege, setSelectedCollege] = useState<string>('all');
  const [selectedPhase, setSelectedPhase] = useState<string>('all');
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'points_desc' | 'class_asc' | 'college_class' | 'name_asc'>('points_desc');
  const [scope, setScope] = useState<'all_scored' | 'published_only'>(collegeScoped ? 'published_only' : 'all_scored');
  const [onlyWithPoints, setOnlyWithPoints] = useState(true);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const itemsById = useMemo(
    () => new Map<number, Item>(items.map(i => [Number(i.item_id || i.id), i])),
    [items]
  );

  const collegesByAffl = useMemo(
    () => new Map<number, College>(colleges.map(c => [Number(c.affl_no), c])),
    [colleges]
  );

  const studentRows = useMemo(() => {
    const map = new Map<string, StudentPointRow>();

    const ensureStudentRow = (stu?: Student, fallbackChest?: string | null, fallbackAffl?: number | null): StudentPointRow => {
      const chest = (stu?.chest_no || fallbackChest || '').trim().toUpperCase();
      const affl = stu?.college_affl_no != null ? Number(stu.college_affl_no) : (fallbackAffl != null ? Number(fallbackAffl) : null);
      const col = affl != null ? collegesByAffl.get(affl) : undefined;
      const key = stu?.id ? `id:${stu.id}` : chest ? `chest:${chest}` : `affl:${affl ?? 'unknown'}`;

      const existing = map.get(key);
      if (existing) return existing;

      const created: StudentPointRow = {
        key,
        chestNo: chest || '—',
        cicNo: stu?.cic_no != null ? String(stu.cic_no) : '',
        name: stu?.full_name || stu?.name || (chest ? `Chest #${chest}` : 'Unknown Student'),
        studentClass: stu?.class || '',
        phase: getNormalizedPhaseLabel(stu?.phase),
        collegeAfflNo: affl,
        collegeName: col?.name || '',
        collegeShort: col?.short_name || col?.code || (affl != null ? `#${affl}` : '—'),
        individualPoints: 0,
        totalPoints: 0,
        gold: 0,
        silver: 0,
        bronze: 0,
        eventsCount: 0,
        breakdown: [],
      };
      map.set(key, created);
      return created;
    };

    if (!onlyWithPoints) {
      students.forEach(s => ensureStudentRow(s));
    }

    results.forEach(res => {
      if ((collegeScoped || scope === 'published_only') && !res.published) return;
      if (!hasResultPlaceOrGrade(res)) return;

      const itm = res.item_id != null ? itemsById.get(Number(res.item_id)) : undefined;
      if (isNonTabulationEvent(itm)) return;

      // Rule 11: Group event points credit only to the college, not individual student tallies
      const isGroup = itm?.point_type === 'group' || itm?.item_type === 'Group';
      if (isGroup) return;

      const cleanChest = (res.chest_no || '').trim();
      const stu = cleanChest ? findStudentByIdentifier(students, cleanChest, res.college_affl_no ?? undefined) : undefined;
      if (!stu && !cleanChest) return;

      const row = ensureStudentRow(stu, cleanChest, res.college_affl_no);
      const pts = Number(res.points) || 0;
      const rankNum = res.rank != null ? Number(res.rank) : null;

      row.totalPoints += pts;
      row.individualPoints += pts;
      if (rankNum === 1) row.gold += 1;
      else if (rankNum === 2) row.silver += 1;
      else if (rankNum === 3) row.bronze += 1;
      row.eventsCount += 1;

      row.breakdown.push({
        id: res.id || `${res.item_id}-${row.key}`,
        itemCode: itm?.item_code || itm?.code || `#${res.item_id}`,
        itemName: itm?.name_eng || itm?.name || `Event #${res.item_id}`,
        isGroup,
        rank: rankNum,
        grade: res.grade && res.grade !== 'None' ? res.grade : null,
        points: pts,
        published: Boolean(res.published),
      });
    });

    const list = Array.from(map.values());
    list.sort((a, b) => {
      if (b.individualPoints !== a.individualPoints) return b.individualPoints - a.individualPoints;
      if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
      if (b.gold !== a.gold) return b.gold - a.gold;
      if (b.silver !== a.silver) return b.silver - a.silver;
      if (b.bronze !== a.bronze) return b.bronze - a.bronze;
      return a.name.localeCompare(b.name);
    });
    return list;
  }, [students, results, itemsById, collegesByAffl, scope, onlyWithPoints]);

  const distinctPhases = useMemo(() => {
    const set = new Set<string>();
    studentRows.forEach(r => {
      if (r.phase) set.add(r.phase);
    });
    return Array.from(set).sort();
  }, [studentRows]);

  const distinctClasses = useMemo(() => {
    const set = new Set<string>();
    studentRows.forEach(r => {
      const cls = (r.studentClass || '').trim().toUpperCase();
      if (cls) set.add(cls);
    });
    return Array.from(set).sort((a, b) => getClassSortIndex(a) - getClassSortIndex(b) || a.localeCompare(b));
  }, [studentRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = studentRows.filter(row => {
      if (onlyWithPoints && row.totalPoints <= 0 && row.eventsCount === 0) return false;
      if (selectedCollege !== 'all' && String(row.collegeAfflNo) !== selectedCollege) return false;
      if (selectedPhase !== 'all' && row.phase !== selectedPhase) return false;
      if (selectedClass !== 'all' && (row.studentClass || '').trim().toUpperCase() !== selectedClass) return false;
      if (q) {
        const match =
          row.name.toLowerCase().includes(q) ||
          row.chestNo.toLowerCase().includes(q) ||
          row.cicNo.toLowerCase().includes(q) ||
          row.studentClass.toLowerCase().includes(q) ||
          row.collegeName.toLowerCase().includes(q) ||
          row.collegeShort.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });

    if (sortBy === 'points_desc') return filtered;

    return [...filtered].sort((a, b) => {
      if (sortBy === 'class_asc') {
        const clsA = (a.studentClass || '').trim().toUpperCase();
        const clsB = (b.studentClass || '').trim().toUpperCase();
        return (
          getClassSortIndex(clsA) - getClassSortIndex(clsB) ||
          clsA.localeCompare(clsB) ||
          b.individualPoints - a.individualPoints ||
          b.totalPoints - a.totalPoints ||
          a.name.localeCompare(b.name)
        );
      }
      if (sortBy === 'college_class') {
        const clsA = (a.studentClass || '').trim().toUpperCase();
        const clsB = (b.studentClass || '').trim().toUpperCase();
        return (
          (a.collegeAfflNo ?? 9999) - (b.collegeAfflNo ?? 9999) ||
          getClassSortIndex(clsA) - getClassSortIndex(clsB) ||
          clsA.localeCompare(clsB) ||
          b.individualPoints - a.individualPoints ||
          b.totalPoints - a.totalPoints
        );
      }
      return a.name.localeCompare(b.name);
    });
  }, [studentRows, searchQuery, selectedCollege, selectedPhase, selectedClass, onlyWithPoints, sortBy]);

  const hasFilters = Boolean(
    searchQuery.trim() ||
      selectedCollege !== 'all' ||
      selectedPhase !== 'all' ||
      selectedClass !== 'all' ||
      sortBy !== 'points_desc'
  );

  return (
    <Card>
      <CardHeader className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4">
        <div>
          <CardTitle className="text-base font-heading font-bold flex items-center gap-2 text-[var(--text-primary)] text-balance">
            <Users className="w-4 h-4 text-[var(--f-saffron-text)]" />
            <span>Student-Wise Points Leaderboard</span>
          </CardTitle>
          <CardDescription className="text-xs text-[var(--text-secondary)] mt-0.5">
            Individual and total points per student. Click any student row to inspect their event breakdown.
          </CardDescription>
        </div>

        <div className="flex items-center gap-2 flex-wrap tabular-nums">
          {!collegeScoped && (
            <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5">
              <button
                type="button"
                onClick={() => setScope('all_scored')}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  scope === 'all_scored'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs font-bold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Draft + Published
              </button>
              <button
                type="button"
                onClick={() => setScope('published_only')}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  scope === 'published_only'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs font-bold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Published Only
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setOnlyWithPoints(prev => !prev)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
              onlyWithPoints
                ? 'bg-amber-500/15 border-amber-500/40 text-[var(--f-saffron-text)]'
                : 'bg-[var(--bg-subtle)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            {onlyWithPoints ? 'Scored Students Only' : 'All Students'}
          </button>

          <span className="text-xs font-mono text-[var(--text-muted)] bg-[var(--bg-subtle)] px-2.5 py-1 rounded-lg border border-[var(--border-subtle)]">
            {filteredRows.length} Students
          </span>
        </div>
      </CardHeader>

      {/* Filter Bar */}
      <div className="px-6 py-3 border-y border-[var(--border-subtle)] bg-[var(--bg-subtle)]/30 flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search student name, chest #, CIC, college…"
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none placeholder:text-[var(--text-muted)]"
          />
        </div>

        {!collegeScoped && (
          <select
            value={selectedCollege}
            onChange={e => setSelectedCollege(e.target.value)}
            aria-label="Filter by College"
            className="px-3 py-1.5 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none cursor-pointer"
          >
            <option value="all">All Colleges</option>
            {colleges.map(c => (
              <option key={c.affl_no} value={String(c.affl_no)}>
                {c.short_name || c.name} (#{c.affl_no})
              </option>
            ))}
          </select>
        )}

        <select
          value={selectedPhase}
          onChange={e => setSelectedPhase(e.target.value)}
          aria-label="Filter by Phase"
          className="px-3 py-1.5 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none cursor-pointer"
        >
          <option value="all">All Phases</option>
          {distinctPhases.map(p => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>

        <select
          value={selectedClass}
          onChange={e => setSelectedClass(e.target.value)}
          aria-label="Filter by Class"
          className="px-3 py-1.5 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none cursor-pointer"
        >
          <option value="all">All Classes</option>
          {distinctClasses.map(cls => (
            <option key={cls} value={cls}>
              {cls}
            </option>
          ))}
        </select>

        <div className="inline-flex items-center gap-1.5">
          <ArrowUpDown className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value as 'points_desc' | 'class_asc' | 'college_class' | 'name_asc')}
            aria-label="Sort Students"
            className="px-3 py-1.5 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none cursor-pointer"
          >
            <option value="points_desc">Sort: Points (High → Low)</option>
            <option value="class_asc">Sort: Class (PFD1 → PG-2)</option>
            {!collegeScoped && <option value="college_class">Sort: College &amp; Class</option>}
            <option value="name_asc">Sort: Name (A–Z)</option>
          </select>
        </div>

        {hasFilters && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedCollege('all');
              setSelectedPhase('all');
              setSelectedClass('all');
              setSortBy('points_desc');
            }}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--f-saffron-text)] cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        )}
      </div>

      <CardContent className="p-0 overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12 text-center">#</TableHead>
              <TableHead className="w-24">Chest #</TableHead>
              <TableHead className="min-w-[200px]">Student</TableHead>
              <TableHead className="min-w-[160px]">College</TableHead>
              <TableHead className="w-28 text-center">Places (1/2/3)</TableHead>
              <TableHead className="w-20 text-center">Events</TableHead>
              <TableHead className="w-24 text-right">Indiv. Pts</TableHead>
              <TableHead className="w-24 text-right pr-6">Total Pts</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredRows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-12 text-xs text-[var(--text-muted)]">
                  No students match the current filter.
                </TableCell>
              </TableRow>
            ) : (
              filteredRows.map((row, idx) => {
                const isExpanded = expandedKey === row.key;
                return (
                  <React.Fragment key={row.key}>
                    <TableRow
                      onClick={() => setExpandedKey(isExpanded ? null : row.key)}
                      className="hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                    >
                      <TableCell className="text-center font-mono text-xs text-[var(--text-muted)] tabular-nums">
                        {idx + 1}
                      </TableCell>
                      <TableCell className="font-mono font-bold text-xs text-amber-600 dark:text-amber-400 tabular-nums">
                        #{row.chestNo}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          {row.breakdown.length > 0 && (
                            isExpanded
                              ? <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                              : <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-xs text-[var(--text-primary)] truncate">
                              {row.name}
                            </div>
                            {(row.cicNo || row.phase) && (
                              <div className="text-[11px] text-[var(--text-muted)] font-mono">
                                {row.cicNo ? `CIC ${row.cicNo}` : ''}{row.cicNo && row.phase ? ' · ' : ''}{row.phase}
                              </div>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-[var(--text-secondary)]">
                        {row.collegeShort}
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs tabular-nums">
                        <span className="text-amber-600 dark:text-amber-400 font-bold">{row.gold}</span>
                        {' / '}
                        <span className="text-slate-600 dark:text-slate-300 font-semibold">{row.silver}</span>
                        {' / '}
                        <span className="text-orange-600 dark:text-orange-400 font-semibold">{row.bronze}</span>
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                        {row.eventsCount}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                        {row.individualPoints}
                      </TableCell>
                      <TableCell className="text-right pr-6 font-mono font-black text-sm text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)] tabular-nums">
                        {row.totalPoints}
                      </TableCell>
                    </TableRow>

                    {isExpanded && row.breakdown.length > 0 && (
                      <TableRow className="bg-[var(--bg-subtle)]/40">
                        <TableCell colSpan={8} className="px-6 py-3">
                          <div className="flex flex-wrap gap-2">
                            {row.breakdown.map(b => (
                              <div
                                key={b.id}
                                className="px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs flex items-center gap-2 tabular-nums"
                              >
                                <span className="font-mono font-bold text-[var(--text-muted)]">{b.itemCode}</span>
                                <span className="font-semibold text-[var(--text-primary)]">{b.itemName}</span>
                                {b.rank && (
                                  <Badge variant="saffron" size="sm">
                                    {b.rank === 1 ? '1st' : b.rank === 2 ? '2nd' : '3rd'}
                                  </Badge>
                                )}
                                {b.grade && (
                                  <Badge variant="outline" size="sm">
                                    {b.grade}
                                  </Badge>
                                )}
                                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                  +{b.points} Pts
                                </span>
                                {!b.published && (
                                  <Badge variant="purple" size="sm">Draft</Badge>
                                )}
                              </div>
                            ))}
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
