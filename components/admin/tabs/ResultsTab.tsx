'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Trophy, RefreshCw, Radio, ChevronDown, ChevronUp, ClipboardList } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { LeaderboardEntry, Result } from '@/lib/types/fest';
import { useFest } from '@/lib/context/FestContext';
import { festService } from '@/lib/services/festService';
import { PointTableTab } from '@/components/result-entry/tabs/PointTableTab';

interface ResultsTabProps {
  onRefresh?: () => void;
}

export function ResultsTab({ onRefresh }: ResultsTabProps) {
  const { refreshKey, triggerRefresh } = useFest();
  const results = useMemo(() => festService.getResults(), [refreshKey]);
  const colleges = useMemo(() => festService.getColleges(), [refreshKey]);
  const items = useMemo(() => festService.getItems(), [refreshKey]);

  const [subView, setSubView] = useState<'scoreboard' | 'publishing'>('scoreboard');
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(() =>
    festService.getLeaderboard()
  );
  const [isLoadingBoard, setIsLoadingBoard] = useState(true);
  const [isRefreshingBoard, setIsRefreshingBoard] = useState(false);
  const [showAllColleges, setShowAllColleges] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);

  const loadLeaderboard = React.useCallback(async (force = true) => {
    try {
      setIsRefreshingBoard(true);
      const data = await festService.fetchServerLeaderboard(force);
      if (Array.isArray(data) && data.length > 0) {
        setLeaderboard(data);
        setLastUpdatedAt(new Date());
      } else {
        setLeaderboard(festService.getLeaderboard());
      }
    } catch {
      setLeaderboard(festService.getLeaderboard());
    } finally {
      setIsLoadingBoard(false);
      setIsRefreshingBoard(false);
    }
  }, []);

  useEffect(() => {
    loadLeaderboard(true);

    const POLL_INTERVAL_MS = 60_000;
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }
      loadLeaderboard(true);
    }, POLL_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [loadLeaderboard, refreshKey]);

  const maxPoints = useMemo(
    () => leaderboard.reduce((max, entry) => Math.max(max, entry.points || 0), 0),
    [leaderboard]
  );

  const visibleLeaderboard = useMemo(
    () => (showAllColleges ? leaderboard : leaderboard.slice(0, 5)),
    [leaderboard, showAllColleges]
  );

  // Deduplicate results by event item_id for display and publishing controls
  const groupedResults = useMemo(() => {
    const map = new Map<number, Result>();
    for (const res of results) {
      if (!map.has(res.item_id)) {
        map.set(res.item_id, res);
      }
    }
    return Array.from(map.values());
  }, [results]);

  const handlePublishToggle = async (itemId: number, publish: boolean) => {
    const ok = await festService.publishResult(itemId, publish);
    if (!ok) {
      alert('Failed to update result publication status');
    } else {
      await loadLeaderboard(true);
      if (onRefresh) onRefresh();
      else triggerRefresh();
    }
  };

  return (
    <div className="space-y-6">
      {/* Two-Tab Switcher */}
      <div className="flex items-center gap-2 flex-wrap">
        <Button
          size="sm"
          variant={subView === 'scoreboard' ? 'saffron' : 'outline'}
          onClick={() => setSubView('scoreboard')}
          className="font-heading font-semibold gap-1.5"
        >
          <Trophy className="w-4 h-4" />
          Live Scoreboard &amp; Points
        </Button>
        <Button
          size="sm"
          variant={subView === 'publishing' ? 'saffron' : 'outline'}
          onClick={() => setSubView('publishing')}
          className="font-heading font-semibold gap-1.5"
        >
          <ClipboardList className="w-4 h-4" />
          Event Results &amp; Publishing
        </Button>
      </div>

      {subView === 'scoreboard' ? (
        <div className="space-y-6">
          {/* Live Scoreboard Card */}
          <Card className="[box-shadow:var(--shadow-card),var(--glass-highlight)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl overflow-hidden">
            <CardHeader className="pb-3 border-b border-[var(--border-subtle)]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="p-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-[var(--f-saffron-text)]">
                    <Trophy className="w-4 h-4" />
                  </span>
                  <CardTitle className="font-heading font-bold text-base text-[var(--text-primary)]">
                    Live Scoreboard
                  </CardTitle>
                  <Badge variant="success" size="sm" className="gap-1">
                    <Radio className="w-3 h-3 animate-pulse" />
                    Live
                  </Badge>
                </div>
                <CardDescription className="text-xs text-[var(--text-muted)] font-sans">
                  Server-computed campus standings from published results (auto-refreshes every 60s)
                  {lastUpdatedAt ? ` • Updated ${lastUpdatedAt.toLocaleTimeString()}` : ''}
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                {leaderboard.length > 5 && (
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => setShowAllColleges(prev => !prev)}
                    className="font-heading font-semibold gap-1"
                  >
                    {showAllColleges ? (
                      <>
                        <ChevronUp className="w-3.5 h-3.5" />
                        Show Top 5
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-3.5 h-3.5" />
                        Show All ({leaderboard.length})
                      </>
                    )}
                  </Button>
                )}
                <Button
                  size="xs"
                  variant="saffron"
                  onClick={() => loadLeaderboard(true)}
                  disabled={isRefreshingBoard}
                  className="font-heading font-semibold gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingBoard ? 'animate-spin' : ''}`} />
                  Refresh
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table className="min-w-[650px]">
                <TableHeader className="bg-[var(--bg-subtle)]">
                  <TableRow>
                    <TableHead className="w-16 text-center font-heading font-bold text-xs text-[var(--text-secondary)]">Rank</TableHead>
                    <TableHead className="font-heading font-bold text-xs text-[var(--text-secondary)]">College</TableHead>
                    <TableHead className="text-center font-heading font-bold text-xs text-[var(--text-secondary)]">Gold</TableHead>
                    <TableHead className="text-center font-heading font-bold text-xs text-[var(--text-secondary)]">Silver</TableHead>
                    <TableHead className="text-center font-heading font-bold text-xs text-[var(--text-secondary)]">Bronze</TableHead>
                    <TableHead className="text-right font-heading font-bold text-xs text-[var(--text-secondary)]">Points</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoadingBoard && leaderboard.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8 text-xs text-[var(--text-muted)]">
                        Loading live scoreboard...
                      </TableCell>
                    </TableRow>
                  ) : visibleLeaderboard.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8 text-xs text-[var(--text-muted)]">
                        No published results yet. Publish an event result in the Event Results &amp; Publishing tab to populate the live scoreboard.
                      </TableCell>
                    </TableRow>
                  ) : (
                    visibleLeaderboard.map((entry, idx) => {
                      const pct = entry.percentage !== undefined
                        ? Math.max(4, Math.min(100, Math.round(entry.percentage)))
                        : (maxPoints > 0 && entry.points > 0
                          ? Math.max(4, Math.min(100, Math.round((entry.points / maxPoints) * 100)))
                          : 0);
                      return (
                        <TableRow
                          key={entry.college.id || entry.college.affl_no || idx}
                          className="hover:bg-[var(--bg-hover)] transition-colors"
                        >
                          <TableCell className="text-center font-heading font-extrabold text-sm text-[var(--text-primary)]">
                            #{entry.rank}
                          </TableCell>
                          <TableCell>
                            <div className="font-heading font-semibold text-xs text-[var(--text-primary)]">
                              {entry.college.name || entry.college.short_name || `College #${entry.college.affl_no}`}
                            </div>
                            <div className="mt-1 h-1.5 w-full max-w-[220px] rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-rose-500 transition-all duration-500"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </TableCell>
                          <TableCell className="text-center font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                            {entry.gold}
                          </TableCell>
                          <TableCell className="text-center font-mono text-xs font-semibold text-[var(--text-secondary)]">
                            {entry.silver}
                          </TableCell>
                          <TableCell className="text-center font-mono text-xs font-semibold text-amber-700 dark:text-amber-500">
                            {entry.bronze}
                          </TableCell>
                          <TableCell className="text-right font-mono text-sm font-extrabold text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)] tabular-nums">
                            {entry.percentage !== undefined ? `${entry.percentage.toFixed(2)}%` : entry.points}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <PointTableTab colleges={colleges} items={items} results={results} />
        </div>
      ) : (
        <Card className="[box-shadow:var(--shadow-card),var(--glass-highlight)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl overflow-hidden">
          <CardHeader className="pb-3 border-b border-[var(--border-subtle)]/60">
            <div>
              <CardTitle className="font-heading font-bold text-base text-[var(--text-primary)]">
                Results Verification &amp; Official Publishing
              </CardTitle>
              <CardDescription className="text-xs text-[var(--text-muted)] font-sans">
                Review submitted tabulation sheets, verify points, and publish to the public leaderboard
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table className="min-w-[750px]">
              <TableHeader className="bg-[var(--bg-subtle)]">
                <TableRow>
                  <TableHead className="font-heading font-bold text-xs text-[var(--text-secondary)]">Event</TableHead>
                  <TableHead className="font-heading font-bold text-xs text-[var(--text-secondary)]">1st Place (Gold - 5 pts)</TableHead>
                  <TableHead className="font-heading font-bold text-xs text-[var(--text-secondary)]">2nd Place (Silver - 3 pts)</TableHead>
                  <TableHead className="font-heading font-bold text-xs text-[var(--text-secondary)]">3rd Place (Bronze - 1 pt)</TableHead>
                  <TableHead className="font-heading font-bold text-xs text-[var(--text-secondary)]">Status</TableHead>
                  <TableHead className="text-right font-heading font-bold text-xs text-[var(--text-secondary)]">Publishing Controls</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {groupedResults.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-xs text-[var(--text-muted)] font-sans">
                      No results entered yet by tabulators
                    </TableCell>
                  </TableRow>
                ) : (
                  groupedResults.map(res => (
                    <TableRow key={res.item_id} className="hover:bg-[var(--bg-hover)] transition-colors">
                      <TableCell>
                        <div className="font-heading font-semibold text-[var(--text-primary)]">{res.item?.name}</div>
                        <span className="text-[10px] text-[var(--text-muted)] font-mono">{res.item?.code}</span>
                      </TableCell>
                      <TableCell>
                        {res.first_reg ? (
                          <div>
                            <span className="font-heading font-bold text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)]">
                              🥇 {res.first_reg.college?.code || res.first_reg.college?.short_name}
                            </span>
                            <div className="text-[11px] text-[var(--text-muted)] font-sans">
                              {res.first_reg.participants?.map((p: any) => p.name || p.full_name).join(', ')}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[var(--text-muted)] text-xs font-sans">Unassigned</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {res.second_reg ? (
                          <div>
                            <span className="font-heading font-bold text-[var(--text-secondary)]">
                              🥈 {res.second_reg.college?.code || res.second_reg.college?.short_name}
                            </span>
                            <div className="text-[11px] text-[var(--text-muted)] font-sans">
                              {res.second_reg.participants?.map((p: any) => p.name || p.full_name).join(', ')}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[var(--text-muted)] text-xs font-sans">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {res.third_reg ? (
                          <div>
                            <span className="font-heading font-bold text-amber-700 dark:text-amber-500">
                              🥉 {res.third_reg.college?.code || res.third_reg.college?.short_name}
                            </span>
                            <div className="text-[11px] text-[var(--text-muted)] font-sans">
                              {res.third_reg.participants?.map((p: any) => p.name || p.full_name).join(', ')}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[var(--text-muted)] text-xs font-sans">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {res.published ? (
                          <Badge variant="success">Published Live</Badge>
                        ) : (
                          <Badge variant="warning">Awaiting Approval</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="xs"
                          variant={res.published ? 'outline' : 'saffron'}
                          className="font-heading font-semibold"
                          onClick={() => handlePublishToggle(res.item_id, !res.published)}
                        >
                          {res.published ? 'Revoke to Draft' : 'Publish to Board'}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
