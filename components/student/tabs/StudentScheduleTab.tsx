'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { StageStatusBadge, ScreeningBadge, ScreeningStatusBadge } from '@/components/ui/badge';
import { Calendar, GraduationCap, Clock, MapPin, Radio, Lock } from 'lucide-react';
import { Student, Schedule, Registration, isScreeningEvent, isSubmissionEvent, getEffectiveStageMode } from '@/lib/types/fest';
import { getEffectiveScheduleStatus, useCurrentTimeMs } from '@/lib/utils/scheduleStatus';
import { useFest } from '@/lib/context/FestContext';

interface StudentScheduleTabProps {
  loggedInStudent: any;
  targetStu: Student | null | undefined;
  studentSchedules: Schedule[];
  studentRegistrations: Registration[];
}

type ScheduleFilter = 'all' | 'live' | 'upcoming' | 'completed';

export function StudentScheduleTab({
  loggedInStudent,
  targetStu,
  studentSchedules,
  studentRegistrations,
}: StudentScheduleTabProps) {
  const { festSettings, currentRole } = useFest();
  const nowMs = useCurrentTimeMs();
  const [statusFilter, setStatusFilter] = useState<ScheduleFilter>('all');
  const isScheduleLocked = festSettings?.schedule_locked !== false && currentRole !== 'admin';

  const { liveCount, completedCount, upcomingCount, filteredSchedules } = useMemo(() => {
    let live = 0;
    let completed = 0;
    let upcoming = 0;

    const sorted = [...studentSchedules].sort((a, b) => {
      const ta = new Date(a.scheduled_start || a.starting).getTime();
      const tb = new Date(b.scheduled_start || b.starting).getTime();
      return ta - tb;
    });

    const filtered = sorted.filter(s => {
      const st = getEffectiveScheduleStatus(s, nowMs);
      if (st === 'On_Going') live++;
      else if (st === 'Ended') completed++;
      else upcoming++;

      if (statusFilter === 'live') return st === 'On_Going';
      if (statusFilter === 'completed') return st === 'Ended';
      if (statusFilter === 'upcoming') return st !== 'On_Going' && st !== 'Ended';
      return true;
    });

    return { liveCount: live, completedCount: completed, upcomingCount: upcoming, filteredSchedules: filtered };
  }, [studentSchedules, nowMs, statusFilter]);

  if (isScheduleLocked) {
    return (
      <div className="rounded-3xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-10 text-center space-y-4 max-w-xl mx-auto shadow-sm">
        <div className="w-12 h-12 rounded-2xl bg-[var(--sp-gold-soft)] text-[var(--sp-gold-text)] mx-auto flex items-center justify-center">
          <Lock className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-base font-heading font-bold text-[var(--sp-ink)]">Stage Schedules Are Locked</h3>
          <p className="text-xs font-sans text-[var(--text-muted)] max-w-sm mx-auto leading-relaxed">
            Stage schedules are currently hidden by the fest administration and will appear here once unlocked.
          </p>
        </div>
      </div>
    );
  }

  if (!loggedInStudent || !targetStu) {
    return (
      <div className="rounded-3xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-10 text-center space-y-5 max-w-xl mx-auto shadow-sm">
        <div className="w-12 h-12 rounded-2xl bg-[var(--sp-emerald-soft)] text-[var(--sp-emerald-text)] mx-auto flex items-center justify-center">
          <Calendar className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-base font-heading font-bold text-[var(--sp-ink)]">Personal Schedule Requires Sign In</h3>
          <p className="text-xs font-sans text-[var(--text-muted)] max-w-sm mx-auto leading-relaxed">
            Sign in with your student CIC Number to access your personalized stage call sheet, reporting slots, and blind chest codes.
          </p>
        </div>
        <div>
          <Link
            href="/student-login"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--sp-emerald)] hover:bg-[var(--sp-emerald-hover)] text-white text-xs font-heading font-bold shadow-sm transition-colors focus-visible:ring-2 focus-visible:ring-[var(--sp-emerald)] focus-visible:outline-none"
          >
            <GraduationCap className="w-4 h-4" />
            <span>Sign In with CIC Number</span>
          </Link>
        </div>
      </div>
    );
  }

  const filterTabs: Array<{ id: ScheduleFilter; label: string; count: number }> = [
    { id: 'all', label: 'All Events', count: studentSchedules.length },
    { id: 'live', label: 'Live Now', count: liveCount },
    { id: 'upcoming', label: 'Upcoming', count: upcomingCount },
    { id: 'completed', label: 'Completed', count: completedCount },
  ];

  return (
    <div className="space-y-5">
      {/* Call Sheet Summary & Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-3xl bg-[var(--sp-surface)] border border-[var(--sp-border)] p-4 sm:p-5 shadow-sm">
        <div className="grid grid-cols-3 divide-x divide-[var(--sp-border)] flex-1">
          <div className="pr-3 sm:pr-4">
            <div className="text-[11px] text-[var(--text-muted)] font-sans">Upcoming</div>
            <div className="text-lg sm:text-xl font-mono font-extrabold tabular-nums text-[var(--sp-ink)] mt-0.5">
              {upcomingCount}
            </div>
          </div>
          <div className="px-3 sm:px-4">
            <div className="text-[11px] text-[var(--sp-emerald-text)] font-heading font-semibold flex items-center gap-1.5">
              <Radio className="w-3 h-3 animate-pulse shrink-0" />
              <span>Live Now</span>
            </div>
            <div className="text-lg sm:text-xl font-mono font-extrabold tabular-nums text-[var(--sp-ink)] mt-0.5">
              {liveCount}
            </div>
          </div>
          <div className="pl-3 sm:pl-4">
            <div className="text-[11px] text-[var(--text-muted)] font-sans">Completed</div>
            <div className="text-lg sm:text-xl font-mono font-extrabold tabular-nums text-[var(--sp-ink)] mt-0.5">
              {completedCount}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-1.5" role="tablist" aria-label="Filter schedule by status">
          {filterTabs.map(tab => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab.id)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-[11px] font-heading font-semibold transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--sp-emerald)] focus-visible:outline-none ${
                  active
                    ? 'bg-[var(--sp-emerald)] text-white font-bold'
                    : 'bg-[var(--sp-subtle)] text-[var(--text-secondary)] hover:text-[var(--sp-ink)]'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Stage Call Sheet Timeline */}
      <section className="rounded-3xl border border-[var(--sp-border)] bg-[var(--sp-surface)] overflow-hidden shadow-sm">
        <div className="px-4 sm:px-5 py-4 border-b border-[var(--sp-border)] flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-heading font-bold text-[var(--sp-ink)]">
              Stage Call Sheet &amp; Reporting Slots
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5 font-sans">
              Chronological timetable and blind codes for {targetStu?.full_name || 'your profile'}
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-[var(--text-muted)] bg-[var(--sp-subtle)] px-2.5 py-1 rounded-lg shrink-0">
            {filteredSchedules.length} Slots
          </span>
        </div>

        {filteredSchedules.length === 0 ? (
          <div className="p-10 text-center text-xs text-[var(--text-muted)] font-sans">
            No scheduled competitions match this filter.
          </div>
        ) : (
          <div className="divide-y divide-[var(--sp-border)]">
            {filteredSchedules.map(sch => {
              const reg = studentRegistrations.find(r => r.item_id === sch.item_id);
              const effectiveStatus = getEffectiveScheduleStatus(sch, nowMs);
              const isLive = effectiveStatus === 'On_Going';
              const startTime = new Date(sch.scheduled_start || sch.starting);

              return (
                <div
                  key={sch.id}
                  className={`p-4 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 transition-colors ${
                    isLive ? 'bg-[var(--sp-emerald-soft)]/50' : 'hover:bg-[var(--sp-subtle)]/35'
                  }`}
                >
                  {/* Mobile top bar: time + status */}
                  <div className="flex sm:hidden items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 font-mono text-sm font-extrabold tabular-nums text-[var(--sp-ink)]">
                      <Clock className={`w-3.5 h-3.5 shrink-0 ${isLive ? 'text-[var(--sp-emerald)]' : 'text-[var(--text-muted)]'}`} />
                      <span>
                        {startTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      <span className="text-[11px] font-normal text-[var(--text-muted)]">
                        • {sch.item?.item_code || sch.item?.code}
                      </span>
                    </div>
                    <StageStatusBadge status={effectiveStatus} />
                  </div>

                  {/* Left: Desktop Time Rail + Event Info */}
                  <div className="flex items-start sm:items-center gap-4 min-w-0">
                    <div className="hidden sm:block w-20 shrink-0">
                      <div className="inline-flex items-center gap-1.5 font-mono text-sm font-extrabold tabular-nums text-[var(--sp-ink)]">
                        <Clock className={`w-3.5 h-3.5 shrink-0 ${isLive ? 'text-[var(--sp-emerald)]' : 'text-[var(--text-muted)]'}`} />
                        <span>
                          {startTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono text-[var(--text-muted)] mt-0.5">
                        {sch.item?.item_code || sch.item?.code}
                      </div>
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="font-heading font-bold text-sm text-[var(--sp-ink)] flex items-center gap-1.5 flex-wrap">
                        <span>{sch.item?.name}</span>
                        {isScreeningEvent(sch.item) && <ScreeningBadge size="sm" />}
                        {isScreeningEvent(sch.item) && (
                          <ScreeningStatusBadge status={reg?.screening_status} size="sm" />
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] font-sans">
                        <MapPin className="w-3.5 h-3.5 text-[var(--sp-gold)] shrink-0" />
                        <span className="font-medium">
                          {sch.stage?.name ||
                            (isSubmissionEvent(sch.item)
                              ? 'Digital Submission'
                              : getEffectiveStageMode(sch.item) === 'offstage'
                              ? 'Off-Stage'
                              : 'TBA')}
                        </span>
                        {sch.stage?.location && (
                          <span className="text-[var(--text-muted)]">• {sch.stage.location}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Blind Code Ticket + Desktop Stage Status */}
                  <div className="flex items-center justify-between sm:justify-end gap-3 pt-2.5 sm:pt-0 border-t sm:border-t-0 border-[var(--sp-border)] shrink-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] uppercase tracking-wider font-heading font-semibold text-[var(--text-muted)]">
                        Blind Code
                      </span>
                      {reg?.code_letter ? (
                        <span className="px-2.5 py-0.5 rounded-lg bg-[var(--sp-gold-soft)] text-[var(--sp-gold-text)] font-mono font-bold text-xs border border-[var(--sp-gold)]/30">
                          {reg.code_letter}
                        </span>
                      ) : (
                        <span className="text-xs text-[var(--text-muted)] font-sans">At Stage</span>
                      )}
                    </div>
                    <div className="hidden sm:block">
                      <StageStatusBadge status={effectiveStatus} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
