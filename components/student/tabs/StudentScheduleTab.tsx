'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { StageStatusBadge, ScreeningBadge, ScreeningStatusBadge } from '@/components/ui/badge';
import {
  Calendar,
  GraduationCap,
  Clock,
  MapPin,
  Radio,
  Lock,
  Search,
  ChevronDown,
  ChevronUp,
  Users,
  CalendarPlus,
} from 'lucide-react';
import { Student, Schedule, Registration, isScreeningEvent, isSubmissionEvent, getEffectiveStageMode } from '@/lib/types/fest';
import { getEffectiveScheduleStatus, useCurrentTimeMs } from '@/lib/utils/scheduleStatus';
import { useFest } from '@/lib/context/FestContext';

interface StudentScheduleTabProps {
  loggedInStudent: any;
  targetStu: Student | null | undefined;
  studentSchedules: Schedule[];
  studentRegistrations: Registration[];
}

type ScheduleFilter = 'all' | 'live' | 'upcoming' | 'completed' | 'pending';

function downloadScheduleIcs(sch: Schedule) {
  const start = new Date(sch.scheduled_start || sch.starting);
  if (Number.isNaN(start.getTime())) return;
  const end = new Date(start.getTime() + 45 * 60 * 1000);
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const title = sch.item?.name_eng || sch.item?.name || 'Wafy Arts Fest Event';
  const loc = sch.stage?.name ? `${sch.stage.name}${sch.stage.location ? ` (${sch.stage.location})` : ''}` : 'Stage TBA';

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Wafy Arts Fest//Student Portal//EN',
    'BEGIN:VEVENT',
    `UID:wsf-${sch.id}@wafyartsfest`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${title}`,
    `LOCATION:${loc}`,
    'DESCRIPTION:14th Wafy Arts Fest Stage Call. Report 15 minutes prior.',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function StudentScheduleTab({
  loggedInStudent,
  targetStu,
  studentSchedules,
  studentRegistrations,
}: StudentScheduleTabProps) {
  const { festSettings, currentRole } = useFest();
  const nowMs = useCurrentTimeMs();
  const [statusFilter, setStatusFilter] = useState<ScheduleFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const isScheduleLocked = festSettings?.schedule_locked !== false && currentRole !== 'admin';

  const scheduledItemIds = useMemo(
    () => new Set(studentSchedules.map(s => s.item_id)),
    [studentSchedules]
  );

  const unscheduledRegistrations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return studentRegistrations.filter(r => {
      if (scheduledItemIds.has(r.item_id)) return false;
      if (!q) return true;
      const name = String(r.item?.name_eng || r.item?.name || '').toLowerCase();
      const code = String(r.item?.item_code || r.item?.code || '').toLowerCase();
      return name.includes(q) || code.includes(q);
    });
  }, [studentRegistrations, scheduledItemIds, searchQuery]);

  const { liveCount, completedCount, upcomingCount, filteredSchedules } = useMemo(() => {
    let live = 0;
    let completed = 0;
    let upcoming = 0;
    const q = searchQuery.trim().toLowerCase();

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

      if (q) {
        const name = String(s.item?.name_eng || s.item?.name || '').toLowerCase();
        const stage = String(s.stage?.name || '').toLowerCase();
        const code = String(s.item?.item_code || s.item?.code || '').toLowerCase();
        if (!name.includes(q) && !stage.includes(q) && !code.includes(q)) return false;
      }

      if (statusFilter === 'pending') return false;
      if (statusFilter === 'live') return st === 'On_Going';
      if (statusFilter === 'completed') return st === 'Ended';
      if (statusFilter === 'upcoming') return st !== 'On_Going' && st !== 'Ended';
      return true;
    });

    return { liveCount: live, completedCount: completed, upcomingCount: upcoming, filteredSchedules: filtered };
  }, [studentSchedules, nowMs, statusFilter, searchQuery]);

  if (!loggedInStudent || !targetStu) {
    return (
      <div className="rounded-3xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-10 text-center space-y-5 max-w-xl mx-auto shadow-sm">
        <div className="w-12 h-12 rounded-2xl bg-[var(--sp-emerald-soft)] text-[var(--sp-emerald-text)] mx-auto flex items-center justify-center">
          <Calendar className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-base font-heading font-bold text-[var(--sp-ink)]">Personal Schedule Requires Sign In</h3>
          <p className="text-xs font-sans text-[var(--text-muted)] max-w-sm mx-auto leading-relaxed">
            Sign in with your student CIC Number to access your registered events, stage call sheet, and blind chest codes.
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

  if (isScheduleLocked) {
    return (
      <div className="space-y-5">
        <div className="rounded-3xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-5 flex items-start gap-3.5 shadow-sm">
          <div className="w-10 h-10 rounded-2xl bg-[var(--sp-gold-soft)] text-[var(--sp-gold-text)] flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-heading font-bold text-[var(--sp-ink)]">Stage Schedules Are Locked</h3>
            <p className="text-xs font-sans text-[var(--text-muted)] leading-relaxed">
              Stage timings are currently hidden by fest administration. Your registered events are listed below.
            </p>
          </div>
        </div>

        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-sm font-heading font-bold text-[var(--sp-ink)]">
              My Registered Events
            </h3>
            <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
              {studentRegistrations.length} Items
            </span>
          </div>

          {studentRegistrations.length === 0 ? (
            <div className="rounded-3xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-8 text-center text-xs text-[var(--text-muted)] font-sans">
              No registered events found for your profile yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {studentRegistrations.map((reg) => (
                <div
                  key={reg.id}
                  className="rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-4 flex items-center justify-between gap-3 shadow-xs"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="text-[10px] font-mono font-bold text-[var(--sp-emerald-text)]">
                      {reg.item?.item_code || reg.item?.code || 'REGISTERED'}
                    </div>
                    <div className="text-xs sm:text-sm font-heading font-bold text-[var(--sp-ink)] truncate">
                      {reg.item?.name_eng || reg.item?.name || 'Registered Event'}
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-[var(--sp-subtle)] text-[var(--text-secondary)] text-[10px] font-heading font-semibold shrink-0">
                    {isSubmissionEvent(reg.item) ? 'Submission' : 'Registered'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  const filterTiles: Array<{ id: ScheduleFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: studentSchedules.length + unscheduledRegistrations.length },
    { id: 'live', label: 'Live', count: liveCount },
    { id: 'upcoming', label: 'Upcoming', count: upcomingCount },
    { id: 'pending', label: 'Awaiting', count: unscheduledRegistrations.length },
  ];

  return (
    <div className="space-y-5">
      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search your events, stage, or item code..."
          aria-label="Search personal schedule"
          className="w-full pl-10 pr-4 py-2.5 text-xs bg-[var(--sp-surface)] border border-[var(--sp-border)] rounded-2xl text-[var(--sp-ink)] placeholder:text-[var(--text-muted)] shadow-xs focus-visible:ring-2 focus-visible:ring-[var(--sp-emerald)] focus-visible:outline-none font-sans"
        />
      </div>

      {/* Hero Schedule Summary Card with 4 Docked Filter Tiles (NAPS Pattern) */}
      <section
        className="rounded-3xl p-4 sm:p-6 text-[#FFFDF5] shadow-lg border border-[var(--sp-border)] space-y-4"
        style={{ background: 'var(--sp-pass-bg)' }}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-wider font-heading font-bold text-[#FFD23F]/80">
              Personal Stage Call Sheet
            </div>
            <h2 className="text-base sm:text-lg font-heading font-black text-[#FFFDF5] mt-0.5">
              {targetStu.full_name || targetStu.name}
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {liveCount > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E62E2D] text-white text-[11px] font-heading font-bold">
                <Radio className="w-3 h-3 animate-pulse" />
                {liveCount} Live
              </span>
            )}
            <span className="px-2.5 py-1 rounded-full bg-[#FFB800] text-[#2D1B06] font-mono text-xs font-extrabold">
              {completedCount} Done
            </span>
          </div>
        </div>

        {/* 4 Docked Quick-Tab Tiles */}
        <div className="grid grid-cols-4 gap-2" role="tablist" aria-label="Filter schedule by status">
          {filterTiles.map(tile => {
            const active = statusFilter === tile.id;
            return (
              <button
                key={tile.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tile.id)}
                className={`min-h-[54px] rounded-2xl px-2 py-2 flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                  active
                    ? 'bg-[#FFFDF5] text-[#2D1B06] shadow-md font-extrabold'
                    : 'bg-white/10 hover:bg-white/15 text-[#FFFDF5] border border-white/15'
                }`}
              >
                <span className="text-sm font-mono font-black tabular-nums leading-none">
                  {tile.count}
                </span>
                <span className="text-[10px] font-heading font-semibold truncate max-w-full">
                  {tile.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Scheduled Events Grid (2-col on mobile, 1-col timeline on sm+) */}
      {statusFilter !== 'pending' && (
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-sm font-heading font-bold text-[var(--sp-ink)]">
              Scheduled Stage Slots
            </h3>
            <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
              {filteredSchedules.length} Slots
            </span>
          </div>

          {filteredSchedules.length === 0 ? (
            <div className="rounded-3xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-8 text-center text-xs text-[var(--text-muted)] font-sans">
              No scheduled competitions match this filter.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-1 gap-3">
              {filteredSchedules.map(sch => {
                const reg = studentRegistrations.find(r => r.item_id === sch.item_id);
                const effectiveStatus = getEffectiveScheduleStatus(sch, nowMs);
                const isLive = effectiveStatus === 'On_Going';
                const startTime = new Date(sch.scheduled_start || sch.starting);
                const isExpanded = expandedId === sch.id;

                return (
                  <div
                    key={sch.id}
                    className={`rounded-2xl border transition-all overflow-hidden shadow-xs ${
                      isExpanded ? 'col-span-2 sm:col-span-1' : ''
                    } ${
                      isLive
                        ? 'border-[var(--sp-crimson)]/40 bg-[var(--sp-gold-soft)]/50'
                        : 'border-[var(--sp-border)] bg-[var(--sp-surface)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : sch.id)}
                      className="w-full p-3.5 sm:px-5 sm:py-4 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 cursor-pointer"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center justify-between gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded-md bg-[var(--sp-subtle)] text-[var(--sp-emerald-text)] font-mono font-bold text-[10px]">
                            {sch.item?.item_code || sch.item?.code || 'ITEM'}
                          </span>
                          <StageStatusBadge status={effectiveStatus} />
                        </div>

                        <div className="font-heading font-bold text-xs sm:text-sm text-[var(--sp-ink)] leading-snug line-clamp-2 sm:line-clamp-none">
                          {sch.item?.name_eng || sch.item?.name}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-secondary)]">
                          <span className="inline-flex items-center gap-1 font-mono font-bold tabular-nums text-[var(--sp-ink)]">
                            <Clock className={`w-3 h-3 ${isLive ? 'text-[var(--sp-crimson)]' : 'text-[var(--sp-emerald)]'}`} />
                            {startTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          <span className="inline-flex items-center gap-1 truncate">
                            <MapPin className="w-3 h-3 text-[var(--sp-gold)] shrink-0" />
                            <span className="truncate">
                              {sch.stage?.name ||
                                (isSubmissionEvent(sch.item)
                                  ? 'Submission'
                                  : getEffectiveStageMode(sch.item) === 'offstage'
                                  ? 'Off-Stage'
                                  : 'TBA')}
                            </span>
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-2.5 pt-2 sm:pt-0 border-t sm:border-t-0 border-[var(--sp-border)] shrink-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] uppercase font-heading font-semibold text-[var(--text-muted)]">
                            Code
                          </span>
                          {reg?.code_letter ? (
                            <span className="px-2 py-0.5 rounded-md bg-[var(--sp-gold-soft)] text-[var(--sp-gold-text)] font-mono font-extrabold text-xs border border-[var(--sp-gold)]/35">
                              {reg.code_letter}
                            </span>
                          ) : (
                            <span className="text-[11px] text-[var(--text-muted)]">Stage</span>
                          )}
                        </div>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-[var(--text-muted)]" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-[var(--text-muted)]" />
                        )}
                      </div>
                    </button>

                    {/* Expandable Event Details Drawer */}
                    {isExpanded && (
                      <div className="px-4 pb-4 pt-3 border-t border-[var(--sp-border)] bg-[var(--sp-subtle)]/35 space-y-3 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          {isScreeningEvent(sch.item) && <ScreeningBadge size="sm" />}
                          {isScreeningEvent(sch.item) && (
                            <ScreeningStatusBadge status={reg?.screening_status} size="sm" />
                          )}
                          {sch.stage?.location && (
                            <span className="text-[11px] text-[var(--text-secondary)]">
                              Venue: <strong>{sch.stage.location}</strong>
                            </span>
                          )}
                        </div>

                        {reg?.participants && reg.participants.length > 1 && (
                          <div className="space-y-1">
                            <div className="text-[11px] font-heading font-bold text-[var(--sp-ink)] flex items-center gap-1.5">
                              <Users className="w-3.5 h-3.5 text-[var(--sp-emerald)]" />
                              Team Members ({reg.participants.length})
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {reg.participants.map((p: any, pIdx: number) => (
                                <span
                                  key={p.id || pIdx}
                                  className="px-2 py-0.5 rounded-md bg-[var(--sp-surface)] border border-[var(--sp-border)] text-[11px] text-[var(--sp-ink)]"
                                >
                                  {p.full_name || p.name}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="text-[11px] text-[var(--text-muted)]">
                            Report at stage 15 mins prior with Digital Pass.
                          </span>
                          <button
                            type="button"
                            onClick={() => downloadScheduleIcs(sch)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--sp-emerald)] hover:bg-[var(--sp-emerald-hover)] text-white text-[11px] font-heading font-bold shrink-0 cursor-pointer transition-colors"
                          >
                            <CalendarPlus className="w-3.5 h-3.5" />
                            <span>Add to Calendar</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Unscheduled / Awaiting Stage Slot Registrations */}
      {(statusFilter === 'all' || statusFilter === 'pending') && unscheduledRegistrations.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-sm font-heading font-bold text-[var(--sp-ink)]">
              Registered — Awaiting Stage Slot
            </h3>
            <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
              {unscheduledRegistrations.length} Items
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {unscheduledRegistrations.map((reg) => (
              <div
                key={reg.id}
                className="rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="text-[10px] font-mono font-bold text-[var(--sp-emerald-text)]">
                    {reg.item?.item_code || reg.item?.code || 'REGISTERED'}
                  </div>
                  <div className="text-xs sm:text-sm font-heading font-bold text-[var(--sp-ink)] truncate">
                    {reg.item?.name_eng || reg.item?.name || 'Registered Event'}
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-[var(--sp-subtle)] text-[var(--text-secondary)] text-[10px] font-heading font-semibold shrink-0">
                  {isSubmissionEvent(reg.item) ? 'Submission' : 'Slot TBA'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
