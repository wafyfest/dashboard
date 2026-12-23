'use client';

import React, { useMemo, useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  TrendingUp,
  Trophy,
  Sparkles,
  CheckSquare,
  Square,
  ArrowUp,
  ArrowDown,
  Minus,
  Globe,
} from 'lucide-react';
import { College, isNonTabulationEvent } from '@/lib/types/fest';
import { VerificationItemSummary } from './ResultVerificationTab';

interface ResultAnalyseTabProps {
  verificationList: VerificationItemSummary[];
  colleges: College[];
  onPublishEvent?: (itemId: number) => Promise<void>;
}

interface CollegeScoreRow {
  affl_no: number;
  name: string;
  short_name: string;
  points: number;
  gold: number;
  silver: number;
  bronze: number;
  rank: number;
}

function computeStandings(
  events: VerificationItemSummary[],
  colleges: College[],
  includeDrafts: boolean,
  extraPublishedIds?: Set<number>
): CollegeScoreRow[] {
  const map = new Map<number, CollegeScoreRow>();
  for (const c of colleges) {
    const affl = Number(c.affl_no);
    if (!Number.isFinite(affl)) continue;
    map.set(affl, {
      affl_no: affl,
      name: c.name,
      short_name: c.short_name || c.code || c.name,
      points: 0,
      gold: 0,
      silver: 0,
      bronze: 0,
      rank: 0,
    });
  }

  for (const agg of events) {
    if (isNonTabulationEvent(agg.item)) continue;
    const isIncluded =
      agg.is_published ||
      includeDrafts ||
      (extraPublishedIds ? extraPublishedIds.has(agg.item_id) : false);
    if (!isIncluded) continue;

    for (const p of agg.enrichedParticipants) {
      const affl = Number(p.college_affl_no);
      if (!Number.isFinite(affl)) continue;
      let row = map.get(affl);
      if (!row) {
        row = {
          affl_no: affl,
          name: p.collegeName || `College #${affl}`,
          short_name: p.collegeShortName || p.collegeCode || p.collegeName || `#${affl}`,
          points: 0,
          gold: 0,
          silver: 0,
          bronze: 0,
          rank: 0,
        };
        map.set(affl, row);
      }
      row.points += Number(p.points || 0);
      const r = Number(p.rank || 0);
      if (r === 1) row.gold += 1;
      else if (r === 2) row.silver += 1;
      else if (r === 3) row.bronze += 1;
    }
  }

  const sorted = Array.from(map.values()).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.gold !== a.gold) return b.gold - a.gold;
    if (b.silver !== a.silver) return b.silver - a.silver;
    return b.bronze - a.bronze;
  });

  sorted.forEach((r, idx) => {
    r.rank = idx + 1;
  });
  return sorted;
}

export function ResultAnalyseTab({
  verificationList,
  colleges,
  onPublishEvent,
}: ResultAnalyseTabProps) {
  const publishedStandings = useMemo(
    () => computeStandings(verificationList, colleges, false),
    [verificationList, colleges]
  );

  const fullStandings = useMemo(
    () => computeStandings(verificationList, colleges, true),
    [verificationList, colleges]
  );

  const publishedRankMap = useMemo(() => {
    const m = new Map<number, number>();
    publishedStandings.forEach((r) => m.set(r.affl_no, r.rank));
    return m;
  }, [publishedStandings]);

  const sortedColleges = useMemo(
    () => [...colleges].sort((a, b) => (a.short_name || a.name).localeCompare(b.short_name || b.name)),
    [colleges]
  );

  const [selectedAffl, setSelectedAffl] = useState<number>(() =>
    publishedStandings[1]?.affl_no || publishedStandings[0]?.affl_no || colleges[0]?.affl_no || 0
  );
  const [selectedDraftIds, setSelectedDraftIds] = useState<Set<number>>(new Set());
  const [publishingSim, setPublishingSim] = useState(false);

  // Sync default college once async colleges/standings finish loading
  useEffect(() => {
    if (selectedAffl > 0 && colleges.some(c => Number(c.affl_no) === selectedAffl)) return;
    const fallback = publishedStandings[1]?.affl_no || publishedStandings[0]?.affl_no || colleges[0]?.affl_no || 0;
    if (fallback > 0) setSelectedAffl(fallback);
  }, [selectedAffl, colleges, publishedStandings]);

  // Draft events where the selected college earned points
  const draftEventsForCollege = useMemo(() => {
    const leaderAffl = publishedStandings[0]?.affl_no;
    return verificationList
      .filter((agg) => !agg.is_published && !isNonTabulationEvent(agg.item))
      .map((agg) => {
        let targetPts = 0;
        let leaderPts = 0;
        for (const p of agg.enrichedParticipants) {
          const affl = Number(p.college_affl_no);
          if (affl === selectedAffl) targetPts += Number(p.points || 0);
          if (affl === leaderAffl) leaderPts += Number(p.points || 0);
        }
        return {
          agg,
          targetPts,
          leaderPts,
          netGain: targetPts - leaderPts,
        };
      })
      .filter((x) => x.targetPts > 0)
      .sort((a, b) => b.netGain - a.netGain || b.targetPts - a.targetPts);
  }, [verificationList, selectedAffl, publishedStandings]);

  // Auto-suggest minimum drafts to push selected college to #1 when college changes
  useEffect(() => {
    if (publishingSim) return;
    const currentLeaderPts = publishedStandings[0]?.points ?? 0;
    const currentTargetPts =
      publishedStandings.find((r) => r.affl_no === selectedAffl)?.points ?? 0;

    if (publishedStandings[0]?.affl_no === selectedAffl) {
      setSelectedDraftIds(new Set());
      return;
    }

    const picked = new Set<number>();
    let gap = currentLeaderPts - currentTargetPts;
    for (const d of draftEventsForCollege) {
      if (gap < 0) break;
      if (d.netGain > 0 || d.targetPts > 0) {
        picked.add(d.agg.item_id);
        gap -= d.netGain;
      }
    }
    setSelectedDraftIds(picked);
  }, [selectedAffl, draftEventsForCollege, publishedStandings, publishingSim]);

  const simulatedStandings = useMemo(
    () => computeStandings(verificationList, colleges, false, selectedDraftIds),
    [verificationList, colleges, selectedDraftIds]
  );

  const selectedSimRow = simulatedStandings.find((r) => r.affl_no === selectedAffl);
  const selectedPubRow = publishedStandings.find((r) => r.affl_no === selectedAffl);

  const toggleDraftId = (itemId: number) => {
    setSelectedDraftIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  };

  const handlePublishSelected = async () => {
    if (!onPublishEvent || selectedDraftIds.size === 0) return;
    setPublishingSim(true);
    try {
      for (const id of Array.from(selectedDraftIds)) {
        await onPublishEvent(id);
      }
      setSelectedDraftIds(new Set());
    } finally {
      setPublishingSim(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top 5 Comparison: Published Only vs Full Marks (Published + Draft) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: Published Results Only */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-heading font-bold flex items-center gap-2 text-[var(--text-primary)]">
              <Globe className="w-4 h-4 text-emerald-500" />
              Top 5 — Published Results Only
            </CardTitle>
            <CardDescription className="text-xs text-[var(--text-secondary)]">
              Current official public standings calculated strictly from published events.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {publishedStandings.slice(0, 5).map((row) => (
              <div
                key={row.affl_no}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0 ${
                      row.rank === 1
                        ? 'bg-amber-500 text-white'
                        : row.rank === 2
                        ? 'bg-slate-400 text-white'
                        : row.rank === 3
                        ? 'bg-amber-700 text-white'
                        : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                    }`}
                  >
                    {row.rank}
                  </span>
                  <div className="min-w-0">
                    <p className="font-bold text-xs sm:text-sm text-[var(--text-primary)] truncate">
                      {row.short_name}
                    </p>
                    <p className="text-[10px] text-[var(--text-muted)] truncate">
                      🥇 {row.gold} • 🥈 {row.silver} • 🥉 {row.bronze}
                    </p>
                  </div>
                </div>
                <span className="font-mono font-extrabold text-sm text-emerald-600 dark:text-emerald-400 shrink-0 tabular-nums">
                  {row.points} pts
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Card 2: Full Marks (Published + Draft) */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-heading font-bold flex items-center gap-2 text-[var(--text-primary)]">
              <TrendingUp className="w-4 h-4 text-[var(--f-saffron-text)]" />
              Top 5 — Full Marks (Published + Draft)
            </CardTitle>
            <CardDescription className="text-xs text-[var(--text-secondary)]">
              Real championship standings including all entered draft results.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {fullStandings.slice(0, 5).map((row) => {
              const pubRank = publishedRankMap.get(row.affl_no) ?? row.rank;
              const diff = pubRank - row.rank;
              return (
                <div
                  key={row.affl_no}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0 ${
                        row.rank === 1
                          ? 'bg-amber-500 text-white'
                          : row.rank === 2
                          ? 'bg-slate-400 text-white'
                          : row.rank === 3
                          ? 'bg-amber-700 text-white'
                          : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                      }`}
                    >
                      {row.rank}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="font-bold text-xs sm:text-sm text-[var(--text-primary)] truncate">
                          {row.short_name}
                        </p>
                        {diff > 0 ? (
                          <span className="inline-flex items-center text-[10px] font-bold text-emerald-600">
                            <ArrowUp className="w-3 h-3" />+{diff}
                          </span>
                        ) : diff < 0 ? (
                          <span className="inline-flex items-center text-[10px] font-bold text-rose-500">
                            <ArrowDown className="w-3 h-3" />{diff}
                          </span>
                        ) : (
                          <Minus className="w-3 h-3 text-[var(--text-muted)]" />
                        )}
                      </div>
                      <p className="text-[10px] text-[var(--text-muted)] truncate">
                        🥇 {row.gold} • 🥈 {row.silver} • 🥉 {row.bronze}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono font-extrabold text-sm text-[var(--f-saffron-text)] shrink-0 tabular-nums">
                    {row.points} pts
                  </span>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Strategy Simulator */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-heading font-bold flex items-center gap-2 text-[var(--text-primary)]">
                <Trophy className="w-4 h-4 text-amber-500" />
                Publishing Strategy Simulator
              </CardTitle>
              <CardDescription className="text-xs text-[var(--text-secondary)]">
                Select a college to see which Draft results to publish to push them to #1 and keep campus competition exciting.
              </CardDescription>
            </div>

            <select
              value={selectedAffl}
              onChange={(e) => setSelectedAffl(Number(e.target.value))}
              className="px-3.5 py-2 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] max-w-xs"
            >
              {sortedColleges.map((c) => (
                <option key={c.affl_no} value={c.affl_no}>
                  {c.short_name || c.name}
                </option>
              ))}
            </select>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          {/* Simulator Outcome Banner */}
          {selectedSimRow && selectedPubRow && (
            <div
              className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
                selectedSimRow.rank === 1
                  ? 'bg-emerald-500/10 border-emerald-500/30'
                  : 'bg-amber-500/10 border-amber-500/30'
              }`}
            >
              <div className="space-y-0.5">
                <p className="text-xs font-extrabold text-[var(--text-primary)]">
                  {selectedSimRow.short_name}: Currently Rank #{selectedPubRow.rank} (
                  {selectedPubRow.points} pts) → Simulated Rank #{selectedSimRow.rank} (
                  {selectedSimRow.points} pts)
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {selectedSimRow.rank === 1
                    ? `Publishing the ${selectedDraftIds.size} checked draft event(s) puts ${selectedSimRow.short_name} in #1!`
                    : `Needs ${Math.max(
                        1,
                        (simulatedStandings[0]?.points ?? 0) - selectedSimRow.points + 1
                      )} more pts to overtake #1 (${simulatedStandings[0]?.short_name}).`}
                </p>
              </div>

              {onPublishEvent && selectedDraftIds.size > 0 && (
                <button
                  type="button"
                  disabled={publishingSim}
                  onClick={handlePublishSelected}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer"
                >
                  {publishingSim
                    ? 'Publishing...'
                    : `Publish Selected (${selectedDraftIds.size})`}
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Draft Events Checklist */}
            <div className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                Draft Events With Points for {selectedPubRow?.short_name || 'Selected College'}
              </p>
              {draftEventsForCollege.length === 0 ? (
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
                  No draft events currently have points for this college.
                </div>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {draftEventsForCollege.map(({ agg, targetPts, leaderPts, netGain }) => {
                    const checked = selectedDraftIds.has(agg.item_id);
                    const evName = agg.item?.name_eng || agg.item?.name || `Event #${agg.item_id}`;
                    return (
                      <button
                        key={agg.item_id}
                        type="button"
                        onClick={() => toggleDraftId(agg.item_id)}
                        className={`w-full text-left rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                          checked
                            ? 'bg-emerald-500/10 border-emerald-500/40'
                            : 'bg-[var(--bg-subtle)] border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {checked ? (
                            <CheckSquare className="w-4 h-4 text-emerald-500 shrink-0" />
                          ) : (
                            <Square className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                              {evName}
                            </p>
                            <p className="text-[10px] text-[var(--text-muted)]">
                              {agg.item?.phase || agg.item?.category} • Leader gets {leaderPts} pts
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <Badge variant={netGain > 0 ? 'success' : 'amber'} size="sm">
                            +{targetPts} pts
                          </Badge>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Simulated Top 5 Preview */}
            <div className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                Simulated Top 5 After Publishing Checked Drafts
              </p>
              <div className="space-y-2">
                {simulatedStandings.slice(0, 5).map((row) => {
                  const isTarget = row.affl_no === selectedAffl;
                  return (
                    <div
                      key={row.affl_no}
                      className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3 ${
                        isTarget
                          ? 'bg-emerald-500/15 border-emerald-500/50'
                          : 'bg-[var(--bg-subtle)] border-[var(--border-subtle)]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-6 h-6 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center text-xs font-extrabold">
                          {row.rank}
                        </span>
                        <p className="font-bold text-xs sm:text-sm text-[var(--text-primary)] truncate">
                          {row.short_name}
                        </p>
                      </div>
                      <span className="font-mono font-extrabold text-xs sm:text-sm text-[var(--text-primary)] tabular-nums shrink-0">
                        {row.points} pts
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
