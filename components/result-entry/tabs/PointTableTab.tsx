'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  Trophy,
  Award,
  Search,
  Sparkles,
  Building2,
  Layers,
  Star,
  Flame,
  Lock,
  Unlock,
  Eye,
  EyeOff
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { College, Item, Result, isSpecialEvent } from '@/lib/types/fest';
import { festService } from '@/lib/services/festService';
import { useFest } from '@/lib/context/FestContext';
import { computeChampionshipStandings, computeEmergingCollegeStandings, ChampionshipSection, CollegeChampionshipStanding, getPointTableMode, POINT_TABLE_MODE_TOKEN, PointTableMode } from '@/lib/utils/championshipStandings';
import { NotableStarsManager } from '../NotableStarsManager';

export type PointTableViewMode = ChampionshipSection | 'notable-stars';

interface PointTableTabProps {
  colleges: College[];
  items: Item[];
  results: Result[];
  includeDrafts?: boolean;
  showVisibilityControls?: boolean;
}

const PUBLIC_SECTION_OPTIONS: { id: PointTableViewMode; label: string }[] = [
  { id: 'overall', label: 'Overall (%)' },
  { id: 'foundation', label: 'Foundation' },
  { id: 'thamheediyya', label: 'Thamheediyya' },
  { id: 'aliya', label: 'Aliya' },
  { id: 'general', label: 'General' },
  { id: 'special', label: 'Special Events' },
  { id: 'notable-stars', label: 'Notable Stars' },
];

export function PointTableTab({
  colleges,
  items,
  results,
  includeDrafts = false,
  showVisibilityControls = false,
}: PointTableTabProps) {
  const { festSettings } = useFest();
  const [activeSection, setActiveSection] = useState<PointTableViewMode>('overall');
  const [searchQuery, setSearchQuery] = useState('');
  const [scope, setScope] = useState<'all_scored' | 'published_only'>(includeDrafts ? 'all_scored' : 'published_only');
  const effectiveIncludeDrafts = includeDrafts && scope === 'all_scored';
  const [isTableLocked, setIsTableLocked] = useState<boolean>(
    () => Boolean(festSettings?.point_table_locked ?? festService.getFestSettings().point_table_locked)
  );
  const [hiddenSections, setHiddenSections] = useState<string[]>(
    () => festSettings?.point_table_hidden_sections ?? festService.getFestSettings().point_table_hidden_sections ?? []
  );

  useEffect(() => {
    setIsTableLocked(Boolean(festSettings?.point_table_locked));
    setHiddenSections(Array.isArray(festSettings?.point_table_hidden_sections) ? festSettings.point_table_hidden_sections : []);
  }, [festSettings?.point_table_locked, festSettings?.point_table_hidden_sections]);
  const [isSavingVisibility, setIsSavingVisibility] = useState(false);
  const tableMode: PointTableMode = getPointTableMode(hiddenSections);
  const showPercentageColumns = activeSection === 'overall' && tableMode === 'percentage';

  const handleSetTableMode = async (nextMode: PointTableMode) => {
    const cleaned = hiddenSections.filter(s => s !== POINT_TABLE_MODE_TOKEN);
    const nextHidden = nextMode === 'points' ? [...cleaned, POINT_TABLE_MODE_TOKEN] : cleaned;
    setIsSavingVisibility(true);
    try {
      await festService.setPointTableVisibility(isTableLocked, nextHidden);
      setHiddenSections(nextHidden);
    } catch (err: any) {
      alert(err?.message || 'Failed to update point table mode');
    } finally {
      setIsSavingVisibility(false);
    }
  };

  const handleTogglePublicLock = async () => {
    const nextLocked = !isTableLocked;
    setIsSavingVisibility(true);
    try {
      await festService.setPointTableVisibility(nextLocked, hiddenSections);
      setIsTableLocked(nextLocked);
    } catch (err: any) {
      alert(err?.message || 'Failed to update point table lock');
    } finally {
      setIsSavingVisibility(false);
    }
  };

  const handleTogglePublicSection = async (sectionId: PointTableViewMode) => {
    const nextHidden = hiddenSections.includes(sectionId)
      ? hiddenSections.filter(id => id !== sectionId)
      : [...hiddenSections, sectionId];
    setIsSavingVisibility(true);
    try {
      await festService.setPointTableVisibility(isTableLocked, nextHidden);
      setHiddenSections(nextHidden);
    } catch (err: any) {
      alert(err?.message || 'Failed to update section visibility');
    } finally {
      setIsSavingVisibility(false);
    }
  };

  // Published results (or all scored results including drafts when effectiveIncludeDrafts is enabled)
  const publishedResults = useMemo(() => {
    return effectiveIncludeDrafts ? results : results.filter(r => r.published);
  }, [results, effectiveIncludeDrafts]);

  // Compute standings per phase/section via shared championship engine
  const computeStandings = (section: PointTableViewMode): CollegeChampionshipStanding[] => {
    if (section === 'notable-stars') return [];
    return computeChampionshipStandings({
      colleges,
      items,
      results,
      section,
      includeDrafts: effectiveIncludeDrafts,
      rankingMode: tableMode,
    });
  };

  const currentStandings = useMemo(() => {
    return computeStandings(activeSection);
  }, [activeSection, results, colleges, items, effectiveIncludeDrafts, tableMode]);

  // Emerging College (Rule 4: Top College from Thamheediyya Oola / TH-1 only)
  const emergingCollege = useMemo(() => {
    const standings = computeEmergingCollegeStandings({
      colleges,
      items,
      results,
      students: festService.getStudents(),
      includeDrafts: effectiveIncludeDrafts,
    });
    return standings[0] || null;
  }, [results, colleges, items, effectiveIncludeDrafts]);

  // Filter by search query
  const filteredStandings = useMemo(() => {
    if (!searchQuery.trim()) return currentStandings;
    const q = searchQuery.toLowerCase().trim();
    return currentStandings.filter(s =>
      s.college.name?.toLowerCase().includes(q) ||
      s.college.short_name?.toLowerCase().includes(q) ||
      String(s.college.affl_no).includes(q) ||
      s.college.address?.toLowerCase().includes(q)
    );
  }, [currentStandings, searchQuery]);

  // Top overall leader
  const topLeader = currentStandings[0];
  const totalPointsAwarded = useMemo(() => {
    return currentStandings.reduce((sum, s) => sum + s.points, 0);
  }, [currentStandings]);

  // Special Events Specific Results (List items SE090-SE093 with places)
  const specialEventItems = useMemo(() => {
    return items.filter(i => isSpecialEvent(i));
  }, [items]);

  const specialEventResults = useMemo(() => {
    if (activeSection !== 'special') return [];
    return specialEventItems.map(item => {
      const itemResults = publishedResults.filter(r => Number(r.item_id) === Number(item.item_id || item.id));
      const first = itemResults.find(r => r.rank === 1);
      const second = itemResults.find(r => r.rank === 2);
      const third = itemResults.find(r => r.rank === 3);

      const getCollege = (afflNo?: number | null) => colleges.find(c => c.affl_no === afflNo);

      return {
        item,
        first: first ? { res: first, col: getCollege(first.college_affl_no) } : null,
        second: second ? { res: second, col: getCollege(second.college_affl_no) } : null,
        third: third ? { res: third, col: getCollege(third.college_affl_no) } : null,
        published: itemResults.length > 0,
      };
    });
  }, [activeSection, specialEventItems, publishedResults, colleges]);

  return (
    <div className="space-y-6">
      {/* 1. Header Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 [box-shadow:var(--shadow-card),var(--glass-highlight)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="p-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-[var(--f-saffron-text)]">
                <Trophy className="w-5 h-5" />
              </span>
              <h2 className="text-xl font-heading font-black text-[var(--text-primary)] tracking-tight">
                Festival Points & Championship Table
              </h2>
              <Badge variant="amber" size="sm">
                Official Rulebook Engine
              </Badge>
              {includeDrafts && (
                <Badge variant="purple" size="sm">
                  Preview: Includes Draft Results
                </Badge>
              )}
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              {activeSection === 'overall'
                ? (tableMode === 'points'
                    ? 'Overall Championship is ranked by total points obtained across eligible events.'
                    : 'Overall Championship is decided by percentage of marks obtained out of maximum possible marks across eligible events.')
                : 'Category championship standings ranked by total points from published results.'}
            </p>
          </div>

          {/* Quick Metrics */}
          <div className="flex items-center gap-2 flex-wrap">
            {activeSection === 'overall' && emergingCollege && (
              <div className="px-3 py-2 rounded-xl bg-orange-500/10 border border-orange-500/30 text-right">
                <span className="text-[10px] text-orange-600 dark:text-orange-400 font-bold flex items-center gap-1 justify-end">
                  <Flame className="w-3 h-3 text-orange-500" />
                  Emerging College (TH-1)
                </span>
                <span className="text-xs font-bold text-[var(--text-primary)] truncate max-w-[190px] inline-block">
                  {emergingCollege.college.short_name || emergingCollege.college.name} ({emergingCollege.points} pts)
                </span>
              </div>
            )}

            <div className="px-3 py-2 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-right">
              <span className="text-[10px] text-[var(--text-muted)] block font-medium">
                {activeSection === 'overall' ? 'Current Overall Leader' : 'Section Leader'}
              </span>
              <span className="text-xs font-bold text-amber-500 truncate max-w-[180px] inline-block">
                {topLeader?.college.short_name || topLeader?.college.name || 'Pending'}
                {showPercentageColumns && topLeader?.percentage
                  ? ` (${topLeader.percentage.toFixed(1)}%)`
                  : ` (${topLeader?.points || 0} pts)`}
              </span>
            </div>
          </div>
        </div>

        {/* Public Visibility & Lock Controls (Result Entry) */}
        {(includeDrafts || showVisibilityControls) && (
          <div className="mt-4 pt-4 border-t border-[var(--border-subtle)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              {includeDrafts && (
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

              {showVisibilityControls && (
                <>
                  <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5">
                    <button
                      type="button"
                      disabled={isSavingVisibility}
                      onClick={() => handleSetTableMode('percentage')}
                      className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${
                        tableMode === 'percentage'
                          ? 'bg-amber-500 text-black shadow-xs font-bold'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Percentage Wise
                    </button>
                    <button
                      type="button"
                      disabled={isSavingVisibility}
                      onClick={() => handleSetTableMode('points')}
                      className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${
                        tableMode === 'points'
                          ? 'bg-amber-500 text-black shadow-xs font-bold'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Point Wise
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={isSavingVisibility}
                    onClick={handleTogglePublicLock}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-heading font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                      isTableLocked
                        ? 'bg-rose-500/15 border-rose-500/40 text-rose-600 dark:text-rose-400'
                        : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {isTableLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                    <span>{isTableLocked ? 'Public Point Table: Locked' : 'Public Point Table: Visible'}</span>
                  </button>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    Hide specific tables from College &amp; Student portals:
                  </span>
                </>
              )}
            </div>

            {showVisibilityControls && (
              <div className="flex items-center gap-1.5 flex-wrap">
                {PUBLIC_SECTION_OPTIONS.map(opt => {
                  const isHidden = hiddenSections.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isSavingVisibility}
                      onClick={() => handleTogglePublicSection(opt.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                        isHidden
                          ? 'bg-slate-500/15 border-slate-500/30 text-[var(--text-muted)] line-through'
                          : 'bg-[var(--bg-subtle)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-amber-500/40'
                      }`}
                      title={isHidden ? `Click to show ${opt.label} to public` : `Click to hide ${opt.label} from public`}
                    >
                      {isHidden ? <EyeOff className="w-3 h-3 text-rose-500" /> : <Eye className="w-3 h-3 text-emerald-500" />}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 2. Navigation Pills: Overall, Foundation, Thamheediyya, Aliya, General, Special */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 mt-6 border-b border-[var(--border-subtle)]">
          <button
            onClick={() => setActiveSection('overall')}
            className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 shrink-0 ${
              activeSection === 'overall'
                ? 'bg-amber-500 text-black shadow-xs font-extrabold'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>{tableMode === 'points' ? 'Overall Championship' : 'Overall Championship (%)'}</span>
          </button>

          <button
            onClick={() => setActiveSection('foundation')}
            className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 shrink-0 ${
              activeSection === 'foundation'
                ? 'bg-amber-500 text-black shadow-xs font-extrabold'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Foundation (Trophy)</span>
          </button>

          <button
            onClick={() => setActiveSection('thamheediyya')}
            className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 shrink-0 ${
              activeSection === 'thamheediyya'
                ? 'bg-amber-500 text-black shadow-xs font-extrabold'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Thamheediyya</span>
          </button>

          <button
            onClick={() => setActiveSection('aliya')}
            className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 shrink-0 ${
              activeSection === 'aliya'
                ? 'bg-amber-500 text-black shadow-xs font-extrabold'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Aliya</span>
          </button>

          <button
            onClick={() => setActiveSection('general')}
            className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 shrink-0 ${
              activeSection === 'general'
                ? 'bg-amber-500 text-black shadow-xs font-extrabold'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            <span>General</span>
          </button>

          <button
            onClick={() => setActiveSection('special')}
            className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 shrink-0 ${
              activeSection === 'special'
                ? 'bg-amber-500 text-black shadow-xs font-extrabold'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            <Star className="w-3.5 h-3.5" />
            <span>Special Events</span>
          </button>

          <button
            onClick={() => setActiveSection('notable-stars')}
            className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 shrink-0 ${
              activeSection === 'notable-stars'
                ? 'bg-amber-500 text-black shadow-xs font-extrabold'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Notable Stars &amp; Titles</span>
          </button>
        </div>
      </div>

      {/* 3. Notable Stars & Individual Champions (Result Entry Manager) */}
      {activeSection === 'notable-stars' ? (
        <NotableStarsManager colleges={colleges} items={items} results={results} />
      ) : (
        <>

      {/* 3. Special Event Highlights (When Special tab is selected) */}
      {activeSection === 'special' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-heading font-bold text-sm text-[var(--text-primary)] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              Special Events & Program Winners
            </h3>
            <span className="text-[11px] text-[var(--text-muted)] font-mono">
              Category D / Non-Tabulation & Foundation Expo
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {specialEventResults.map(({ item, first, second, third, published }) => (
              <Card key={item.item_id || item.id} className="p-4 border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2 mb-3">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-[var(--f-saffron-text)] bg-amber-500/10 px-2 py-0.5 rounded">
                        {item.item_code || item.code}
                      </span>
                      <span className="font-bold text-xs text-[var(--text-primary)]">
                        {item.name_eng || item.name}
                      </span>
                    </div>
                    {item.name_mal && (
                      <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{item.name_mal}</div>
                    )}
                  </div>
                  {published ? (
                    <Badge variant="success" size="sm">Published</Badge>
                  ) : (
                    <Badge variant="secondary" size="sm">Awaiting Results</Badge>
                  )}
                </div>

                <div className="space-y-2 text-xs">
                  {/* 1st Place */}
                  <div className="flex items-center justify-between p-2 rounded-lg bg-amber-500/10 border border-amber-500/20">
                    <span className="font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                      🥇 1st Place
                    </span>
                    <span className="font-semibold text-[var(--text-primary)] truncate max-w-[200px]">
                      {first?.col?.name || first?.col?.short_name || 'Not yet awarded'}
                    </span>
                  </div>

                  {/* 2nd Place */}
                  <div className="flex items-center justify-between p-2 rounded-lg bg-slate-500/10 border border-slate-500/20">
                    <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      🥈 2nd Place
                    </span>
                    <span className="font-semibold text-[var(--text-primary)] truncate max-w-[200px]">
                      {second?.col?.name || second?.col?.short_name || 'Not yet awarded'}
                    </span>
                  </div>

                  {/* 3rd Place */}
                  <div className="flex items-center justify-between p-2 rounded-lg bg-orange-500/10 border border-orange-500/20">
                    <span className="font-bold text-orange-700 dark:text-orange-400 flex items-center gap-1.5">
                      🥉 3rd Place
                    </span>
                    <span className="font-semibold text-[var(--text-primary)] truncate max-w-[200px]">
                      {third?.col?.name || third?.col?.short_name || 'Not yet awarded'}
                    </span>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* 4. Search and Main Table */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              placeholder="Search college name, code, or place..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)] focus:border-amber-500/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            />
          </div>

          <div className="flex items-center gap-3 text-xs text-[var(--text-secondary)] font-mono">
            {showPercentageColumns && (
              <span className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold">
                Formula: (ലഭിച്ച മാർക്ക് / പരമാവധി മാർക്ക്) × 100
              </span>
            )}
            <span>Showing {filteredStandings.length} Colleges</span>
          </div>
        </div>

        {/* Standings Table */}
        <div className="overflow-x-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] [box-shadow:var(--shadow-card),var(--glass-highlight)]">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12 text-center">Rank</TableHead>
                <TableHead className="min-w-[180px] max-w-[280px]">College</TableHead>
                <TableHead className="w-16 text-center">Affl</TableHead>
                <TableHead className="w-24 text-center" title="പങ്കെടുക്കാവുന്ന മത്സരങ്ങളുടെ എണ്ണം">
                  Eligible
                </TableHead>
                <TableHead className="w-28 text-center" title="പരമാവധി ലഭിക്കുന്ന മാർക്ക്">
                  Max Marks
                </TableHead>
                <TableHead className="w-24 text-center" title="ലഭിച്ച മാർക്ക്">
                  Obtained (Pts)
                </TableHead>
                {showPercentageColumns && (
                  <>
                    <TableHead className="w-20 text-center">On-Stage</TableHead>
                    <TableHead className="w-20 text-center">Off-Stage</TableHead>
                    <TableHead className="w-28 text-center" title="ശതമാനം">
                      Percentage (%)
                    </TableHead>
                  </>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredStandings.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={showPercentageColumns ? 9 : 6}
                    className="text-center py-8 text-xs text-[var(--text-muted)]"
                  >
                    No colleges match your search query.
                  </TableCell>
                </TableRow>
              ) : (
                filteredStandings.map((standing, index) => {
                  const hasPoints = standing.points > 0 || standing.percentage > 0;
                  return (
                    <TableRow
                      key={standing.college.affl_no || standing.college.id}
                      className={`hover:bg-[var(--bg-hover)] transition-colors ${
                        index === 0 && hasPoints ? 'bg-amber-500/5' : ''
                      }`}
                    >
                      {/* Rank */}
                      <TableCell className="text-center font-bold">
                        {index === 0 && hasPoints ? (
                          <span className="w-6 h-6 rounded-full bg-amber-500 text-black flex items-center justify-center text-xs mx-auto font-black shadow-xs">
                            1
                          </span>
                        ) : index === 1 && hasPoints ? (
                          <span className="w-6 h-6 rounded-full bg-slate-300 dark:bg-slate-700 text-black dark:text-white flex items-center justify-center text-xs mx-auto font-black">
                            2
                          </span>
                        ) : index === 2 && hasPoints ? (
                          <span className="w-6 h-6 rounded-full bg-orange-400 text-black flex items-center justify-center text-xs mx-auto font-black">
                            3
                          </span>
                        ) : (
                          <span className="font-mono text-xs text-[var(--text-muted)]">
                            {index + 1}
                          </span>
                        )}
                      </TableCell>

                      {/* College Name & Place */}
                      <TableCell className="max-w-[260px]">
                        <div className="flex items-center gap-2 min-w-0">
                          <Building2 className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="font-bold text-xs text-[var(--text-primary)] truncate">
                              {standing.college.name}
                            </div>
                            {(standing.college.short_name || standing.college.address) && (
                              <div className="text-[11px] text-[var(--text-secondary)] truncate">
                                {standing.college.short_name || standing.college.address}
                              </div>
                            )}
                          </div>
                        </div>
                      </TableCell>

                      {/* Affiliation Code */}
                      <TableCell className="text-center font-mono text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
                        #{standing.college.affl_no}
                      </TableCell>

                      {/* Eligible Events Count */}
                      <TableCell className="text-center font-mono text-xs text-[var(--text-secondary)]">
                        {standing.eligibleEventsCount}
                      </TableCell>

                      {/* Max Possible Marks */}
                      <TableCell className="text-center font-mono text-xs text-[var(--text-muted)]">
                        {standing.maxPossibleMarks}
                      </TableCell>

                      {/* Obtained Points */}
                      <TableCell className="text-center font-mono text-xs font-bold text-[var(--text-primary)] tabular-nums">
                        {!showPercentageColumns ? (
                          <span
                            className={
                              standing.points > 0
                                ? 'text-amber-600 dark:text-amber-400 font-black text-sm px-2 py-0.5 rounded-md bg-amber-500/10'
                                : 'text-[var(--text-muted)]'
                            }
                          >
                            {standing.points}
                          </span>
                        ) : (
                          standing.points
                        )}
                      </TableCell>

                      {showPercentageColumns && (
                        <>
                          {/* On-Stage % */}
                          <TableCell className="text-center font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                            {standing.onstagePercentage.toFixed(1)}%
                          </TableCell>

                          {/* Off-Stage % */}
                          <TableCell className="text-center font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                            {standing.offstagePercentage.toFixed(1)}%
                          </TableCell>

                          {/* Percentage (%) */}
                          <TableCell className="text-center font-mono font-black text-sm">
                            <span
                              className={
                                standing.percentage > 0
                                  ? 'text-amber-600 dark:text-amber-400 font-extrabold px-2 py-0.5 rounded-md bg-amber-500/10'
                                  : 'text-[var(--text-muted)]'
                              }
                            >
                              {standing.percentage > 0 ? `${standing.percentage.toFixed(2)}%` : '0.00%'}
                            </span>
                          </TableCell>
                        </>
                      )}
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>
        </>
      )}
    </div>
  );
}
