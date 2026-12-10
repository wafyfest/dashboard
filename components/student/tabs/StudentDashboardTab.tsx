'use client';

import React, { useMemo } from 'react';
import {
  Radio,
  FileText,
  ExternalLink,
  Award,
  Building2,
  Trophy,
  Star,
  Medal,
  ArrowUpRight,
  Clock,
  MapPin,
  Bell,
  Calendar,
} from 'lucide-react';
import { StudentTab } from '@/components/roles/StudentView';
import { Announcement, Schedule } from '@/lib/types/fest';
import { getEffectiveScheduleStatus, useCurrentTimeMs } from '@/lib/utils/scheduleStatus';

interface StudentDashboardTabProps {
  onNavigateTab: (tab: StudentTab) => void;
  rulebookUrl?: string | null;
  studentCollege: any;
  myCollegeResults: any[];
  notableStars: any[];
  topCollegesDisplay: {
    list: any[];
  };
  userAfflNo?: number;
  publishedResults: any[];
  displayedLatestResults: any[];
  resultsDisplayCount: number;
  setResultsDisplayCount: React.Dispatch<React.SetStateAction<number>>;
  studentSchedules: Schedule[];
  allSchedules: Schedule[];
  announcements: Announcement[];
  isScheduleLocked: boolean;
  isLoggedIn: boolean;
}

function RankBadge({ rank }: { rank: number | null | undefined }) {
  if (rank === 1) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md font-mono font-bold text-[11px] bg-[var(--sp-gold-soft)] text-[var(--sp-gold-text)] border border-[var(--sp-gold)]/30">
        1st
      </span>
    );
  }
  if (rank === 2) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md font-mono font-bold text-[11px] bg-neutral-500/12 text-[var(--text-primary)] border border-neutral-500/25">
        2nd
      </span>
    );
  }
  if (rank === 3) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md font-mono font-bold text-[11px] bg-orange-500/12 text-orange-700 dark:text-orange-300 border border-orange-500/25">
        3rd
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-md font-mono font-semibold text-[11px] bg-[var(--sp-subtle)] text-[var(--text-secondary)] border border-[var(--sp-border)]">
      Merit
    </span>
  );
}

function MedalTally({ gold, silver, bronze }: { gold: number; silver: number; bronze: number }) {
  return (
    <div className="inline-flex items-center gap-2 font-mono text-[11px] tabular-nums">
      <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]" title="First Prizes">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
        {gold}
      </span>
      <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]" title="Second Prizes">
        <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
        {silver}
      </span>
      <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]" title="Third Prizes">
        <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
        {bronze}
      </span>
    </div>
  );
}

export function StudentDashboardTab({
  onNavigateTab,
  rulebookUrl,
  studentCollege,
  myCollegeResults,
  notableStars,
  topCollegesDisplay,
  userAfflNo,
  publishedResults,
  displayedLatestResults,
  resultsDisplayCount,
  setResultsDisplayCount,
  studentSchedules,
  allSchedules,
  announcements,
  isScheduleLocked,
  isLoggedIn,
}: StudentDashboardTabProps) {
  const nowMs = useCurrentTimeMs();

  const liveStageCount = useMemo(
    () => allSchedules.filter(s => getEffectiveScheduleStatus(s, nowMs) === 'On_Going').length,
    [allSchedules, nowMs]
  );

  const nextPersonalEvent = useMemo(() => {
    if (!isLoggedIn || isScheduleLocked || studentSchedules.length === 0) return null;
    const active = studentSchedules
      .filter(s => getEffectiveScheduleStatus(s, nowMs) !== 'Ended')
      .sort((a, b) => new Date(a.scheduled_start || a.starting).getTime() - new Date(b.scheduled_start || b.starting).getTime());
    return active[0] || null;
  }, [isLoggedIn, isScheduleLocked, studentSchedules, nowMs]);

  const latestAnnouncement = announcements[0] || null;
  const topLeader = topCollegesDisplay.list[0];

  return (
    <div className="space-y-6">
      {/* Row 1: 12-Col Bento — Live Stage & Announcements Hub (8 cols) + Quick Actions Stack (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 min-w-0 rounded-3xl bg-[var(--sp-surface)] border border-[var(--sp-border)] shadow-sm flex flex-col justify-between overflow-hidden">
          {/* Top Live Fest Pulse Strip */}
          <div className="px-5 py-3.5 border-b border-[var(--sp-border)] bg-[var(--sp-subtle)]/50 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-xs font-heading font-bold text-[var(--sp-ink)]">
              <span className={`w-2 h-2 rounded-full ${liveStageCount > 0 ? 'bg-[var(--sp-emerald)] animate-pulse' : 'bg-[var(--sp-gold)]'}`} />
              <span>{liveStageCount > 0 ? `${liveStageCount} Live Stage${liveStageCount > 1 ? 's' : ''} Active` : 'Live Fest Pulse'}</span>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
              <span>{publishedResults.length} Results Published</span>
              {topLeader && (
                <span className="hidden sm:inline text-[var(--sp-emerald-text)] font-semibold">
                  • Lead: {topLeader.college.code || topLeader.college.short_name} ({topLeader.points} pts)
                </span>
              )}
            </div>
          </div>

          {/* Center Dynamic Content: Next Personal Stage Call OR Official Announcement OR Standings Summary */}
          <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4">
            {nextPersonalEvent ? (
              <div className="space-y-3">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--sp-emerald-soft)] text-[var(--sp-emerald-text)] text-[11px] font-heading font-bold">
                  <Calendar className="w-3 h-3" />
                  <span>
                    {getEffectiveScheduleStatus(nextPersonalEvent, nowMs) === 'On_Going' ? 'On Stage Now' : 'Your Next Stage Call'}
                  </span>
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-heading font-extrabold text-[var(--sp-ink)] leading-snug">
                    {nextPersonalEvent.item?.name || 'Scheduled Competition'}
                  </h2>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[var(--sp-gold)]" />
                      {nextPersonalEvent.stage?.name || 'Stage TBA'}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-[var(--sp-emerald)]" />
                      {new Date(nextPersonalEvent.scheduled_start || nextPersonalEvent.starting).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </div>
              </div>
            ) : latestAnnouncement ? (
              <div className="space-y-2.5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--sp-gold-soft)] text-[var(--sp-gold-text)] text-[11px] font-heading font-bold">
                  <Bell className="w-3 h-3" />
                  <span>Official Bulletin</span>
                </div>
                <h2 className="text-lg sm:text-xl font-heading font-extrabold text-[var(--sp-ink)] leading-snug">
                  {latestAnnouncement.title}
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] font-sans leading-relaxed line-clamp-3">
                  {latestAnnouncement.message}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--sp-emerald-soft)] text-[var(--sp-emerald-text)] text-[11px] font-heading font-bold">
                  <Trophy className="w-3 h-3" />
                  <span>Championship Tracker</span>
                </div>
                <h2 className="text-lg sm:text-xl font-heading font-extrabold text-[var(--sp-ink)] leading-snug">
                  {publishedResults.length > 0
                    ? `${publishedResults.length} Events Ratified & Published`
                    : 'Competitions & Stage Updates'}
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-muted)] font-sans leading-relaxed">
                  Track real-time college standings, personal stage timings, and download celebration posters as results are ratified.
                </p>
              </div>
            )}

            <div className="pt-3 border-t border-[var(--sp-border)] flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] text-[var(--text-muted)] font-sans">
                {nextPersonalEvent
                  ? `${studentSchedules.length} total event${studentSchedules.length !== 1 ? 's' : ''} in your schedule`
                  : 'Real-time updates synced from stage controllers'}
              </span>
              <button
                onClick={() => onNavigateTab(nextPersonalEvent ? 'schedule' : 'results')}
                className="inline-flex items-center gap-1.5 text-xs font-heading font-bold text-[var(--sp-emerald-text)] hover:underline cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--sp-emerald)] rounded"
              >
                <span>{nextPersonalEvent ? 'View Full Schedule' : 'Browse All Results'}</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Vertical Quick Actions Command Stack */}
        <div className="lg:col-span-4 min-w-0 rounded-3xl bg-[var(--sp-surface)] border border-[var(--sp-border)] divide-y divide-[var(--sp-border)] flex flex-col justify-between overflow-hidden shadow-sm">
          <button
            onClick={() => onNavigateTab('schedule')}
            className="flex-1 p-4 flex items-center justify-between gap-3 hover:bg-[var(--sp-subtle)]/70 transition-colors text-left cursor-pointer group focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--sp-emerald)] focus-visible:outline-none"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[var(--sp-emerald-soft)] text-[var(--sp-emerald-text)] flex items-center justify-center shrink-0">
                <Radio className="w-4 h-4 animate-pulse" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-heading font-bold text-[var(--sp-ink)] group-hover:text-[var(--sp-emerald-text)] transition-colors truncate">
                  Live Stage Tracking
                </div>
                <div className="text-[11px] text-[var(--text-muted)] font-sans truncate">
                  Check current venue timings
                </div>
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--sp-emerald-text)] shrink-0" />
          </button>

          {rulebookUrl ? (
            <a
              href={rulebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 p-4 flex items-center justify-between gap-3 hover:bg-[var(--sp-subtle)]/70 transition-colors text-left group focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--sp-emerald)] focus-visible:outline-none"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-sky-500/12 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-heading font-bold text-[var(--sp-ink)] group-hover:text-[var(--sp-emerald-text)] transition-colors truncate">
                    Official Fest Manual
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] font-sans truncate">
                    Download rulebook &amp; criteria
                  </div>
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--sp-emerald-text)] shrink-0" />
            </a>
          ) : (
            <div className="flex-1 p-4 flex items-center gap-3 opacity-60">
              <div className="w-9 h-9 rounded-xl bg-[var(--sp-subtle)] text-[var(--text-muted)] flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-heading font-bold text-[var(--sp-ink)] truncate">
                  Official Fest Manual
                </div>
                <div className="text-[11px] text-[var(--text-muted)] font-sans truncate">
                  Distributed via College Coordinator
                </div>
              </div>
            </div>
          )}

          <button
            onClick={() => onNavigateTab('my_results')}
            className="flex-1 p-4 flex items-center justify-between gap-3 hover:bg-[var(--sp-subtle)]/70 transition-colors text-left cursor-pointer group focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--sp-emerald)] focus-visible:outline-none"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[var(--sp-gold-soft)] text-[var(--sp-gold-text)] flex items-center justify-center shrink-0">
                <Award className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-heading font-bold text-[var(--sp-ink)] group-hover:text-[var(--sp-emerald-text)] transition-colors truncate">
                  My Results &amp; Social Poster
                </div>
                <div className="text-[11px] text-[var(--text-muted)] font-sans truncate">
                  Download &amp; share achievement poster
                </div>
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--sp-emerald-text)] shrink-0" />
          </button>
        </div>
      </div>

      {/* Row 2: Latest Results (7 cols) + Top Colleges Standings (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-7 rounded-3xl bg-[var(--sp-surface)] border border-[var(--sp-border)] overflow-hidden shadow-sm">
          <div className="px-5 py-4 border-b border-[var(--sp-border)] flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-heading font-bold text-[var(--sp-ink)] flex items-center gap-2">
                <Medal className="w-4 h-4 text-[var(--sp-emerald)]" />
                <span>Latest Competition Results</span>
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5 font-sans">
                Recently ratified stage rankings
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-[var(--text-muted)] bg-[var(--sp-subtle)] px-2.5 py-1 rounded-lg">
              {displayedLatestResults.length} / {publishedResults.length}
            </span>
          </div>

          {displayedLatestResults.length === 0 ? (
            <div className="p-10 text-center text-xs text-[var(--text-muted)] font-sans">
              No results have been officially published yet.
            </div>
          ) : (
            <div className="divide-y divide-[var(--sp-border)]">
              {displayedLatestResults.map(res => (
                <div key={res.id} className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[var(--sp-subtle)]/40 transition-colors">
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-heading font-bold text-xs sm:text-sm text-[var(--sp-ink)] truncate">
                      {res.item?.name}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] font-sans truncate">
                      <span className="font-heading font-semibold text-[var(--text-secondary)]">
                        {res.college?.code || res.college?.short_name}
                      </span>{' '}
                      • Chest {res.chest_no} • {res.item?.phase}
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <RankBadge rank={res.rank} />
                    <span className="font-mono font-bold text-xs tabular-nums text-[var(--sp-emerald-text)] min-w-[46px] text-right">
                      +{res.points} pts
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {publishedResults.length > 5 && (
            <div className="p-3 border-t border-[var(--sp-border)] text-center bg-[var(--sp-subtle)]/50">
              {resultsDisplayCount < publishedResults.length ? (
                <button
                  onClick={() => setResultsDisplayCount(prev => prev + 5)}
                  className="text-xs font-heading font-bold text-[var(--sp-emerald-text)] hover:underline cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--sp-emerald)] focus-visible:outline-none rounded"
                >
                  Show More ({publishedResults.length - resultsDisplayCount} remaining)
                </button>
              ) : (
                <button
                  onClick={() => setResultsDisplayCount(5)}
                  className="text-xs font-heading font-semibold text-[var(--text-muted)] hover:text-[var(--sp-ink)] hover:underline cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--sp-emerald)] focus-visible:outline-none rounded"
                >
                  Show Less
                </button>
              )}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 rounded-3xl bg-[var(--sp-surface)] border border-[var(--sp-border)] overflow-hidden shadow-sm">
          <div className="px-5 py-4 border-b border-[var(--sp-border)]">
            <h3 className="text-sm font-heading font-bold text-[var(--sp-ink)] flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[var(--sp-gold)]" />
              <span>Top Colleges Standings</span>
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5 font-sans">
              Overall trophy race &amp; aggregate points
            </p>
          </div>

          {topCollegesDisplay.list.length === 0 ? (
            <div className="p-10 text-center text-xs text-[var(--text-muted)] font-sans">
              Leaderboard will populate as stage results are ratified.
            </div>
          ) : (
            <div className="divide-y divide-[var(--sp-border)]">
              {topCollegesDisplay.list.map((entry, index) => {
                const isUserCol = Number(entry.college.affl_no) === Number(userAfflNo);
                return (
                  <div
                    key={entry.college.id || index}
                    className={`px-5 py-3.5 flex items-center justify-between gap-3 ${
                      isUserCol ? 'bg-[var(--sp-emerald-soft)]' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-xl flex items-center justify-center font-mono font-bold text-xs shrink-0 ${
                          entry.rank === 1
                            ? 'bg-[var(--sp-gold-soft)] text-[var(--sp-gold-text)] border border-[var(--sp-gold)]/35'
                            : entry.rank === 2
                            ? 'bg-neutral-500/15 text-[var(--text-primary)] border border-neutral-500/25'
                            : entry.rank === 3
                            ? 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border border-orange-500/25'
                            : 'bg-[var(--sp-subtle)] text-[var(--text-secondary)] border border-[var(--sp-border)]'
                        }`}
                      >
                        #{entry.rank}
                      </span>
                      <div className="min-w-0">
                        <div className="font-heading font-bold text-xs text-[var(--sp-ink)] flex items-center gap-1.5">
                          <span className="truncate">{entry.college.code || entry.college.short_name}</span>
                          {isUserCol && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--sp-emerald)] text-white font-heading font-semibold shrink-0">
                              My College
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)] truncate max-w-[170px] font-sans">
                          {entry.college.name}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0 space-y-0.5">
                      <div className="font-mono font-black text-sm tabular-nums text-[var(--sp-ink)]">
                        {entry.points}
                      </div>
                      <MedalTally gold={entry.gold} silver={entry.silver} bronze={entry.bronze} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Row 3: My College Results (6 cols) + Notable Stars (6 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <section className="rounded-3xl bg-[var(--sp-surface)] border border-[var(--sp-border)] overflow-hidden shadow-sm">
          <div className="px-5 py-4 border-b border-[var(--sp-border)] flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-heading font-bold text-[var(--sp-ink)] flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[var(--sp-emerald)]" />
                <span>My College Results</span>
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5 font-sans">
                Published ranks won by <strong>{studentCollege?.short_name || studentCollege?.name || 'My College'}</strong>
              </p>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-[var(--sp-emerald-soft)] text-[var(--sp-emerald-text)] font-mono text-xs font-bold tabular-nums">
              {myCollegeResults.length} Wins
            </span>
          </div>

          {myCollegeResults.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <Trophy className="w-7 h-7 text-[var(--text-muted)] mx-auto opacity-40" />
              <p className="text-xs text-[var(--text-muted)] font-sans">
                No published results for your college yet.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--sp-border)]">
              {myCollegeResults.slice(0, 5).map(res => (
                <div key={res.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs hover:bg-[var(--sp-subtle)]/40 transition-colors">
                  <div className="min-w-0">
                    <div className="font-heading font-bold text-[var(--sp-ink)] truncate">
                      {res.item?.name}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] font-mono mt-0.5">
                      {res.chest_no} {res.grade && res.grade !== 'None' ? `• Grade ${res.grade}` : '• Published'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <RankBadge rank={res.rank} />
                    <span className="font-mono font-extrabold tabular-nums text-[var(--sp-ink)] min-w-[54px] text-right">
                      +{res.points || 0} pts
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-3xl bg-[var(--sp-surface)] border border-[var(--sp-border)] overflow-hidden shadow-sm">
          <div className="px-5 py-4 border-b border-[var(--sp-border)] flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-heading font-bold text-[var(--sp-ink)] flex items-center gap-2">
                <Star className="w-4 h-4 text-[var(--sp-gold)]" />
                <span>Notable Stars</span>
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5 font-sans">
                Leading point contributors for <strong>{studentCollege?.short_name || 'My College'}</strong>
              </p>
            </div>
            <span className="text-[11px] font-heading font-semibold text-[var(--sp-emerald-text)]">
              Top Contributors
            </span>
          </div>

          {notableStars.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <Star className="w-7 h-7 text-[var(--text-muted)] mx-auto opacity-40" />
              <p className="text-xs text-[var(--text-muted)] font-sans">
                Points tally will appear as competitions conclude.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--sp-border)]">
              {notableStars.map((star, idx) => (
                <div key={star.student.id || idx} className="px-5 py-3 flex items-center justify-between gap-3 text-xs hover:bg-[var(--sp-subtle)]/40 transition-colors">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-lg flex items-center justify-center font-mono font-bold text-xs shrink-0 ${
                        idx === 0
                          ? 'bg-[var(--sp-gold-soft)] text-[var(--sp-gold-text)] border border-[var(--sp-gold)]/30'
                          : 'bg-[var(--sp-subtle)] text-[var(--text-secondary)] border border-[var(--sp-border)]'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="font-heading font-bold text-[var(--sp-ink)] truncate">
                        {star.student.full_name || star.student.name}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] font-mono">
                        CIC {star.student.cic_no || star.student.admission_no || '—'} • {star.student.phase}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0 space-y-0.5">
                    <div className="font-mono font-black text-sm tabular-nums text-[var(--sp-ink)]">
                      {star.points} pts
                    </div>
                    <MedalTally gold={star.golds} silver={star.silvers} bronze={star.bronzes} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
