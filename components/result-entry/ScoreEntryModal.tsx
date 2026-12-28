'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Modal } from '@/components/ui/modal';
import { Badge, CategoryBadge, ScreeningBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { SkeletonTableRows } from '@/components/ui/skeleton';
import {
  Trophy,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Lock,
  Send,
  Search,
  Award,
  Users,
  ShieldCheck,
  Check,
  UserPlus
} from 'lucide-react';
import { Item, isScreeningEvent, isNonTabulationEvent, isCampaignSettingEvent } from '@/lib/types/fest';
import { ScoreEntryRow } from './tabs/ScoreEntryTab';

interface ScoreEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedEvent: Item | undefined;
  scoreRows: ScoreEntryRow[];
  isLoading: boolean;
  isSubmitting: boolean;
  isPublished: boolean;
  isLocked?: boolean;
  onScoreRowChange: (index: number, field: 'mark_percentage' | 'grade' | 'rank', value: any) => void;
  onAddParticipant?: (row: ScoreEntryRow) => void;
  onSaveScores: () => void;
}

export function ScoreEntryModal({
  isOpen,
  onClose,
  selectedEvent,
  scoreRows,
  isLoading,
  isSubmitting,
  isPublished,
  isLocked = false,
  onScoreRowChange,
  onAddParticipant,
  onSaveScores,
}: ScoreEntryModalProps) {
  const [modalSearch, setModalSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'podium' | 'graded'>('all');

  // Live Art: Global Student DB + Alumni/Other participant addition
  const isLiveArt = Boolean(
    selectedEvent &&
      (selectedEvent.item_code === 'SE093' ||
        (selectedEvent.name_eng || '').toLowerCase().includes('live art'))
  );
  const [addMode, setAddMode] = useState<'db' | 'alumni'>('db');
  const [dbQuery, setDbQuery] = useState('');
  const [dbResults, setDbResults] = useState<any[]>([]);
  const [isSearchingDb, setIsSearchingDb] = useState(false);
  const [alumniName, setAlumniName] = useState('');
  const [alumniLabel, setAlumniLabel] = useState('Alumni');
  const dbSearchCacheRef = useRef<Map<string, any[]>>(new Map());

  useEffect(() => {
    setModalSearch('');
    setFilterMode('all');
    setDbQuery('');
    setDbResults([]);
    setAlumniName('');
    setAlumniLabel('Alumni');
  }, [selectedEvent?.item_id, isOpen]);

  useEffect(() => {
    if (!isLiveArt || addMode !== 'db') return;
    const q = dbQuery.trim();
    if (q.length < 2) {
      setDbResults([]);
      return;
    }
    const cacheKey = q.toLowerCase();
    const cached = dbSearchCacheRef.current.get(cacheKey);
    if (cached) {
      setDbResults(cached);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearchingDb(true);
      try {
        const res = await fetch(
          `/api/notable-stars?scope=search_students&q=${encodeURIComponent(q)}`,
          { credentials: 'include', signal: controller.signal }
        );
        if (res.ok) {
          const json = await res.json();
          const list = Array.isArray(json?.students) ? json.students : [];
          dbSearchCacheRef.current.set(cacheKey, list);
          setDbResults(list);
        }
      } catch {
        // aborted or network error
      } finally {
        setIsSearchingDb(false);
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [dbQuery, isLiveArt, addMode]);

  // Compute live podium positions from scoreRows (supporting joint ties)
  const firstPlaces = useMemo(() => scoreRows.filter(r => Number(r.rank) === 1), [scoreRows]);
  const secondPlaces = useMemo(() => scoreRows.filter(r => Number(r.rank) === 2), [scoreRows]);
  const thirdPlaces = useMemo(() => scoreRows.filter(r => Number(r.rank) === 3), [scoreRows]);
  const firstPlace = firstPlaces[0];
  const secondPlace = secondPlaces[0];
  const thirdPlace = thirdPlaces[0];

  // Check for duplicate ranks (ties)
  const duplicateRanks = useMemo(() => {
    const counts: Record<number, number> = {};
    scoreRows.forEach(r => {
      if (r.rank && [1, 2, 3].includes(Number(r.rank))) {
        counts[Number(r.rank)] = (counts[Number(r.rank)] || 0) + 1;
      }
    });
    return Object.entries(counts)
      .filter(([_, count]) => count > 1)
      .map(([rank]) => Number(rank));
  }, [scoreRows]);

  // Count participants with places or grades
  const gradedCount = useMemo(() => {
    return scoreRows.filter(r => r.grade && r.grade !== 'None').length;
  }, [scoreRows]);

  const placedCount = useMemo(() => {
    return scoreRows.filter(r => r.rank && [1, 2, 3].includes(Number(r.rank))).length;
  }, [scoreRows]);

  // Filtered rows for the modal table
  const filteredRows = useMemo(() => {
    return scoreRows
      .map((row, originalIndex) => ({ row, originalIndex }))
      .filter(({ row }) => {
        // Text search
        if (modalSearch.trim()) {
          const q = modalSearch.trim().toLowerCase();
          const chest = (row.chest_no || '').toLowerCase();
          const teamChests = (row.groupChestNos || []).join(' ').toLowerCase();
          const code = (row.code_letter || '').toLowerCase();
          const name = (row.studentName || '').toLowerCase();
          const college = (row.collegeName || row.collegeCode || '').toLowerCase();
          if (!chest.includes(q) && !teamChests.includes(q) && !code.includes(q) && !name.includes(q) && !college.includes(q)) {
            return false;
          }
        }

        // Quick category filter
        if (filterMode === 'podium') {
          return Boolean(row.rank && [1, 2, 3].includes(Number(row.rank)));
        }
        if (filterMode === 'graded') {
          return Boolean((row.grade && row.grade !== 'None') || (row.rank && [1, 2, 3].includes(Number(row.rank))));
        }

        return true;
      });
  }, [scoreRows, modalSearch, filterMode]);

  if (!selectedEvent) return null;

  const isCampaignSetting = isCampaignSettingEvent(selectedEvent);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title=""
      maxWidth="5xl"
    >
      <div className="flex flex-col max-h-[82vh] gap-3 -mt-3">
        {/* 1. Event Header Banner */}
        <div className="shrink-0 bg-[var(--bg-surface)] p-3.5 rounded-2xl border border-[var(--border-subtle)] [box-shadow:var(--shadow-card)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-bold text-[var(--f-saffron-text)] bg-amber-500/10 border border-amber-500/30 px-2.5 py-0.5 rounded-lg">
                  {selectedEvent.item_code || selectedEvent.code}
                </span>
                <CategoryBadge category={selectedEvent.phase || selectedEvent.category || 'General'} />
                <Badge variant={selectedEvent.point_type === 'group' ? 'purple' : 'secondary'} size="sm">
                  {selectedEvent.point_type === 'group' ? 'Group Event' : 'Single Event'}
                </Badge>
                {(() => {
                  if (isCampaignSetting) {
                    return (
                      <Badge variant="outline" size="sm" className="font-semibold text-amber-600 dark:text-amber-400 border-amber-500/30">
                        Campaign Setting (A:30 / B:20 / C:10)
                      </Badge>
                    );
                  }
                  const cat = (selectedEvent.category || '').trim().toUpperCase();
                  if (cat === 'A') {
                    return (
                      <Badge variant="outline" size="sm" className="font-semibold text-emerald-600 dark:text-emerald-400 border-emerald-500/30">
                        Cat A (12/8/4 + Grade)
                      </Badge>
                    );
                  }
                  if (cat === 'C') {
                    return (
                      <Badge variant="outline" size="sm" className="font-semibold text-purple-600 dark:text-purple-400 border-purple-500/30">
                        Cat C (20/15/10 + Grade)
                      </Badge>
                    );
                  }
                  if (cat === 'D') {
                    return (
                      <Badge variant="outline" size="sm" className="font-semibold text-rose-500 border-rose-500/30">
                        Cat D (0 Pts)
                      </Badge>
                    );
                  }
                  return (
                    <Badge variant="outline" size="sm" className="font-semibold text-amber-600 dark:text-amber-400 border-amber-500/30">
                      Cat B (10/6/3 + Grade)
                    </Badge>
                  );
                })()}
                {isScreeningEvent(selectedEvent) && <ScreeningBadge size="sm" />}
                {isNonTabulationEvent(selectedEvent) && (
                  <Badge variant="outline" size="sm" className="font-semibold text-rose-500 border-rose-500/30">
                    Non-Tabulation (0 Pts)
                  </Badge>
                )}
              </div>
              <h2 className="text-xl font-heading font-black text-[var(--text-primary)] tracking-tight">
                {selectedEvent.name_eng || selectedEvent.name}
              </h2>
              {selectedEvent.name_mal && (
                <p className="text-xs text-[var(--text-secondary)]">{selectedEvent.name_mal}</p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isPublished ? (
                <Badge variant="success" size="sm" className="gap-1.5 px-3 py-1 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Published (Live)</span>
                </Badge>
              ) : (
                <Badge variant="amber" size="sm" className="gap-1.5 px-3 py-1 font-semibold">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>Draft (Unpublished)</span>
                </Badge>
              )}
              <span className="text-xs font-mono font-bold text-[var(--text-muted)] bg-[var(--bg-subtle)] px-2.5 py-1 rounded-lg border border-[var(--border-subtle)]">
                {scoreRows.length} Participants
              </span>
            </div>
          </div>
        </div>

        {/* 2. Live Podium Cards Summary */}
        <div className="shrink-0 grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(
            [
              {
                label: '1st Place (Winner)',
                places: firstPlaces,
                lead: firstPlace,
                cardClass: 'border-amber-500/30 bg-amber-500/5',
                labelClass: 'text-amber-500',
                icon: <Trophy className="w-4 h-4 text-amber-500" />,
                badgeVariant: 'saffron' as const,
              },
              {
                label: '2nd Place',
                places: secondPlaces,
                lead: secondPlace,
                cardClass: 'border-slate-300 dark:border-slate-700 bg-[var(--bg-surface)]',
                labelClass: 'text-slate-400',
                icon: <Award className="w-4 h-4 text-slate-400" />,
                badgeVariant: 'secondary' as const,
              },
              {
                label: '3rd Place',
                places: thirdPlaces,
                lead: thirdPlace,
                cardClass: 'border-amber-800/30 bg-[var(--bg-surface)]',
                labelClass: 'text-amber-700 dark:text-amber-600',
                icon: <Award className="w-4 h-4 text-amber-700 dark:text-amber-600" />,
                badgeVariant: 'outline' as const,
              },
            ]
          ).map(slot => (
            <div
              key={slot.label}
              className={`p-3 rounded-xl border ${slot.cardClass} [box-shadow:var(--shadow-card)] relative overflow-hidden`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-bold ${slot.labelClass} flex items-center gap-1.5`}>
                  {slot.icon}
                  {slot.label}
                  {slot.places.length > 1 && (
                    <Badge variant="saffron" size="sm" className="text-[10px] px-1.5 py-0">
                      {slot.places.length}-way Tie
                    </Badge>
                  )}
                </span>
                {slot.places.length === 1 && slot.lead?.points ? (
                  <Badge variant={slot.badgeVariant} size="sm" className="font-mono text-xs font-bold shrink-0">
                    {slot.lead.points} Pts
                  </Badge>
                ) : null}
              </div>

              <div className="mt-1.5">
                {slot.places.length === 0 ? (
                  <span className="text-xs text-[var(--text-muted)] italic">Not yet assigned</span>
                ) : slot.places.length === 1 && slot.lead ? (
                  <div>
                    <div className="font-bold text-sm text-[var(--text-primary)] truncate">
                      {slot.lead.studentName || (slot.lead.chest_no ? `#${slot.lead.chest_no}` : `[${slot.lead.code_letter}]`)}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)] truncate">
                      {slot.lead.collegeName || slot.lead.collegeCode || 'College Affiliated'} • Grade: {slot.lead.grade || 'None'}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1 max-h-20 overflow-y-auto pr-1">
                    {slot.places.map((p, i) => (
                      <div key={p.code_letter || p.chest_no || i} className="text-[11px] leading-tight">
                        <div className="font-bold text-[var(--text-primary)] flex items-center justify-between gap-1.5">
                          <span className="truncate">
                            {p.chest_no ? `#${p.chest_no} ` : ''}
                            {p.studentName || `[${p.code_letter}]`}
                          </span>
                          <span className="font-mono text-[10px] text-amber-600 dark:text-amber-400 shrink-0">
                            {p.points} Pts
                          </span>
                        </div>
                        <div className="text-[10px] text-[var(--text-secondary)] truncate">
                          {p.collegeCode || p.collegeName || 'College Affiliated'} • Grade: {p.grade || 'None'}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* 3. Published Lock & Non-blocking Joint Tie Notices */}
        {isLocked && (
          <div className="shrink-0 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center gap-2 text-xs text-rose-600 dark:text-rose-400 font-medium">
            <Lock className="w-4 h-4 shrink-0 text-rose-500" />
            <span>
              <strong>Results Published (Locked):</strong> This event is officially published. Unpublish it in the <strong>Result Publishing</strong> tab first to modify scores.
            </span>
          </div>
        )}
        {duplicateRanks.length > 0 && (
          <div className="shrink-0 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2 text-xs text-amber-700 dark:text-amber-300 font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500 mt-0.5" />
            <div className="space-y-0.5">
              <div>
                <strong>Joint Tie Notice:</strong> Multiple participants share a podium place (points are awarded per participant):
              </div>
              <div className="text-[11px] text-[var(--text-primary)] space-y-0.5">
                {duplicateRanks.map(r => {
                  const tied = scoreRows.filter(row => Number(row.rank) === r);
                  const rankLabel = r === 1 ? '1st' : r === 2 ? '2nd' : '3rd';
                  return (
                    <div key={r}>
                      <span className="font-bold">{rankLabel} Place ({tied.length}-way):</span>{' '}
                      {tied
                        .map(
                          p =>
                            `${p.chest_no ? `#${p.chest_no} ` : ''}${p.studentName || p.code_letter} (${p.collegeCode || p.collegeName || '—'}, Grade ${p.grade || 'None'}, ${p.points} Pts)`
                        )
                        .join(' • ')}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* 3b. Live Art: Global Student DB Search & Alumni/Other Participant Addition */}
        {isLiveArt && !isLocked && onAddParticipant && (
          <div className="shrink-0 p-3 rounded-xl border border-amber-500/30 bg-amber-500/5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                <UserPlus className="w-3.5 h-3.5 text-[var(--f-saffron-text)]" />
                <span>Add Live Art Participant (Student DB / Alumni / Other)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAddMode('db')}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer ${
                    addMode === 'db'
                      ? 'bg-amber-500/20 border-amber-500/50 text-[var(--f-saffron-text)]'
                      : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  Search Student DB
                </button>
                <button
                  type="button"
                  onClick={() => setAddMode('alumni')}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer ${
                    addMode === 'alumni'
                      ? 'bg-amber-500/20 border-amber-500/50 text-[var(--f-saffron-text)]'
                      : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  Alumni / Other
                </button>
              </div>
            </div>

            {addMode === 'db' ? (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    value={dbQuery}
                    onChange={e => setDbQuery(e.target.value)}
                    placeholder="Search any student in DB by name, chest #, or CIC..."
                    className="w-full pl-8 pr-8 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                  />
                  {isSearchingDb && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                  )}
                </div>
                {dbResults.length > 0 && (
                  <div className="max-h-32 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
                    {dbResults.map(stu => {
                      const chest = String(stu.chest_no || stu.cic_no || '').trim().toUpperCase();
                      const alreadyIn = chest && scoreRows.some(r => (r.chest_no || '').trim().toUpperCase() === chest);
                      return (
                        <div key={stu.id} className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0 truncate">
                            <span className="font-mono font-bold text-[var(--f-saffron-text)] mr-1.5">
                              #{chest || '—'}
                            </span>
                            <span className="font-semibold text-[var(--text-primary)]">{stu.name}</span>
                            <span className="text-[11px] text-[var(--text-secondary)] ml-1.5">
                              (College #{stu.college_affl_no ?? '—'}{stu.class ? ` • ${stu.class}` : ''})
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={Boolean(alreadyIn)}
                            onClick={() => {
                              onAddParticipant({
                                code_letter: '',
                                chest_no: chest || undefined,
                                college_affl_no: stu.college_affl_no != null ? Number(stu.college_affl_no) : undefined,
                                studentName: stu.name,
                                collegeCode: stu.college_affl_no != null ? `#${stu.college_affl_no}` : undefined,
                                mark_percentage: 0,
                                grade: 'None',
                                rank: null,
                                points: 0,
                              });
                            }}
                            className="px-2 py-0.5 rounded bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold shrink-0 disabled:opacity-40 cursor-pointer"
                          >
                            {alreadyIn ? 'Added' : '+ Add'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={alumniName}
                  onChange={e => setAlumniName(e.target.value)}
                  placeholder="Participant Name (Alumni / Guest)..."
                  className="flex-1 min-w-[180px] px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                />
                <input
                  type="text"
                  value={alumniLabel}
                  onChange={e => setAlumniLabel(e.target.value)}
                  placeholder="Label (e.g. Alumni)"
                  className="w-36 px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                />
                <button
                  type="button"
                  disabled={!alumniName.trim()}
                  onClick={() => {
                    const cleanName = alumniName.trim();
                    const cleanLabel = alumniLabel.trim() || 'ALUMNI';
                    const tag = `${cleanLabel.toUpperCase()}: ${cleanName.toUpperCase()}`;
                    onAddParticipant({
                      code_letter: '',
                      chest_no: tag,
                      studentName: cleanName,
                      collegeCode: cleanLabel,
                      mark_percentage: 0,
                      grade: 'None',
                      rank: null,
                      points: 0,
                    });
                    setAlumniName('');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
                >
                  + Add Alumni / Other
                </button>
              </div>
            )}
          </div>
        )}

        {/* 4. Search & Filter Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              placeholder="Search candidate by name, chest #, or code…"
              value={modalSearch}
              onChange={e => setModalSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)] focus:border-amber-500/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setFilterMode('all')}
              className={`px-2.5 py-1 text-xs rounded-lg font-semibold transition-colors ${
                filterMode === 'all'
                  ? 'bg-amber-500 text-black shadow-xs'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              All ({scoreRows.length})
            </button>
            <button
              onClick={() => setFilterMode('podium')}
              className={`px-2.5 py-1 text-xs rounded-lg font-semibold transition-colors ${
                filterMode === 'podium'
                  ? 'bg-amber-500 text-black shadow-xs'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Places ({placedCount})
            </button>
            <button
              onClick={() => setFilterMode('graded')}
              className={`px-2.5 py-1 text-xs rounded-lg font-semibold transition-colors ${
                filterMode === 'graded'
                  ? 'bg-amber-500 text-black shadow-xs'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Graded ({gradedCount})
            </button>
          </div>
        </div>

        {/* 5. Participants Scoring Table */}
        <div className="flex-1 min-h-[180px] rounded-xl border border-[var(--border-subtle)] overflow-y-auto">
          {isLoading ? (
            <div className="p-4">
              <SkeletonTableRows rows={5} cols={4} />
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="py-12 text-center text-xs text-[var(--text-muted)] space-y-1 px-4">
              {scoreRows.length === 0 && !modalSearch.trim() ? (
                <>
                  <p className="font-semibold text-sm text-[var(--text-primary)]">No registered participants found.</p>
                  <p>No participants are registered for this event yet.</p>
                </>
              ) : (
                <>
                  <p className="font-semibold text-sm text-[var(--text-primary)]">No participants match the filter.</p>
                  <p>Try clearing your search query or switching to "All".</p>
                </>
              )}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12 text-center">#</TableHead>
                  <TableHead className="min-w-[200px]">Participant</TableHead>
                  {isCampaignSetting && <TableHead className="w-32">Marks (/100)</TableHead>}
                  <TableHead className="w-44">Place (Rank)</TableHead>
                  <TableHead className="w-36">Grade</TableHead>
                  <TableHead className="w-28 text-center">Points (Auto)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRows.map(({ row, originalIndex }, idx) => (
                  <TableRow key={row.code_letter || row.chest_no || originalIndex} className="hover:bg-[var(--bg-hover)]">
                    <TableCell className="text-center font-mono text-xs text-[var(--text-muted)]">
                      {idx + 1}
                    </TableCell>

                    <TableCell>
                      <div className="flex items-center gap-2">
                        {row.code_letter && (
                          <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-500/30 text-[var(--f-saffron-text)] flex items-center justify-center font-extrabold text-xs shrink-0">
                            {row.code_letter}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-xs text-[var(--text-primary)] flex items-center gap-1.5 flex-wrap">
                            {row.groupChestNos && row.groupChestNos.length > 0 ? (
                              <span className="font-mono text-amber-600 dark:text-amber-400 font-bold">
                                {row.groupChestNos.map(c => `#${c}`).join(', ')}
                              </span>
                            ) : row.chest_no ? (
                              <span className="font-mono text-amber-600 dark:text-amber-400 font-bold">
                                #{row.chest_no}
                              </span>
                            ) : null}
                            <span className="truncate">{row.studentName || 'Participant'}</span>
                          </div>
                          {(row.collegeName || row.collegeCode) && (
                            <div className="text-[11px] text-[var(--text-secondary)] truncate">
                              {row.collegeName || row.collegeCode}
                            </div>
                          )}
                        </div>
                      </div>
                    </TableCell>

                    {/* Marks (/100) Input for Campaign Setting */}
                    {isCampaignSetting && (
                      <TableCell>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="1"
                          disabled={isLocked}
                          value={row.mark_percentage ?? 0}
                          onChange={e => onScoreRowChange(originalIndex, 'mark_percentage', e.target.value)}
                          aria-label={`Marks out of 100 for ${row.studentName || row.chest_no}`}
                          className="w-full text-xs font-mono font-semibold rounded-lg px-2 py-1.5 border border-[var(--border-subtle)] focus:border-amber-500/50 bg-[var(--bg-surface)] text-[var(--text-primary)] disabled:opacity-50 disabled:cursor-not-allowed focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none"
                        />
                      </TableCell>
                    )}

                    {/* Place / Rank Selector */}
                    <TableCell>
                      <select
                        disabled={isLocked}
                        value={row.rank === null ? 'none' : String(row.rank)}
                        onChange={e => onScoreRowChange(originalIndex, 'rank', e.target.value)}
                        aria-label={`Rank for ${row.studentName || row.chest_no}`}
                        className="w-full text-xs font-semibold rounded-lg px-2 py-1.5 border border-[var(--border-subtle)] focus:border-amber-500/50 bg-[var(--bg-surface)] text-[var(--text-primary)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none"
                      >
                        <option value="none">No Place</option>
                        <option value="1">1st Place</option>
                        <option value="2">2nd Place</option>
                        <option value="3">3rd Place</option>
                      </select>
                    </TableCell>

                    {/* Grade Selector */}
                    <TableCell>
                      <select
                        disabled={isLocked}
                        value={row.grade || 'None'}
                        onChange={e => onScoreRowChange(originalIndex, 'grade', e.target.value)}
                        aria-label={`Grade for ${row.studentName || row.chest_no}`}
                        className="w-full text-xs font-semibold rounded-lg px-2 py-1.5 border border-[var(--border-subtle)] focus:border-amber-500/50 bg-[var(--bg-surface)] text-[var(--text-primary)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none"
                      >
                        <option value="None">No Grade</option>
                        {!isCampaignSetting && <option value="A+">Grade A+</option>}
                        <option value="A">{isCampaignSetting ? 'Grade A (30 pts)' : 'Grade A'}</option>
                        <option value="B">{isCampaignSetting ? 'Grade B (20 pts)' : 'Grade B'}</option>
                        <option value="C">{isCampaignSetting ? 'Grade C (10 pts)' : 'Grade C'}</option>
                      </select>
                    </TableCell>

                    {/* Auto Computed Points */}
                    <TableCell className="text-center">
                      <Badge
                        variant={row.points > 0 ? 'success' : 'outline'}
                        className="font-mono text-xs font-bold px-2 py-0.5"
                      >
                        {row.points} Pts
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>

        {/* 6. Footer Controls */}
        <div className="shrink-0 pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[var(--border-subtle)]">
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <ShieldCheck className="w-4 h-4 text-amber-500 shrink-0" />
            <span>Scores will be saved as draft. To make them visible to colleges and students, publish the event in the <strong>Result Publishing</strong> tab.</span>
          </div>

          <div className="flex items-center justify-end gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSubmitting}
              onClick={onClose}
              className="text-xs font-semibold px-4"
            >
              Cancel
            </Button>

            <Button
              type="button"
              variant="saffron"
              size="sm"
              disabled={isSubmitting || isLocked || scoreRows.length === 0}
              onClick={onSaveScores}
              className="font-bold text-xs gap-2 px-5 focus-visible:ring-2 focus-visible:ring-amber-500 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving Draft...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>Submit Scores (Draft)</span>
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
