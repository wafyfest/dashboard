'use client';

import React, { useState, useMemo, startTransition } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge, ItemModeBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useFest } from '@/lib/context/FestContext';
import { festService } from '@/lib/services/festService';
import {
  Lock,
  Unlock,
  ChevronDown,
  ChevronUp,
  Search,
  CheckCircle2,
  XCircle,
  Filter,
  Layers
} from 'lucide-react';
import { EntryLock, getEffectiveStageMode, isSubmissionEvent, isScreeningEvent } from '@/lib/types/fest';

export function LocksMatrixTab() {
  const { refreshKey, triggerRefresh } = useFest();

  // Sort colleges numerically ascending by Affiliation Number (affl_no)
  const colleges = useMemo(() => {
    return [...festService.getColleges()].sort((a, b) => a.affl_no - b.affl_no);
  }, [refreshKey]);

  // Sort items letter-wise by code
  const items = useMemo(() => {
    return [...festService.getItems()].sort((a, b) => {
      const codeA = a.item_code || a.code || '';
      const codeB = b.item_code || b.code || '';
      return codeA.localeCompare(codeB, undefined, { numeric: true, sensitivity: 'base' });
    });
  }, [refreshKey]);

  // Memoize entry locks to prevent heavy recomputations on keystrokes
  const locks = useMemo(() => {
    return festService.getEntryLocks();
  }, [refreshKey]);

  // Universal volunteer registration lock status
  const isVolunteerRegLocked = useMemo(() => {
    return festService.isVolunteerRegistrationLocked();
  }, [refreshKey]);

  // Global hall ticket download enabled status
  const isGlobalHallTicketUnlocked = useMemo(() => {
    return festService.isHallTicketDownloadEnabled();
  }, [refreshKey]);

  // Lock domain switcher: 'registration' (roster registration) | 'link' (YouTube/Drive submissions) | 'hall_ticket' (per-college hall ticket downloads)
  const [lockDomain, setLockDomain] = useState<'registration' | 'link' | 'hall_ticket'>('registration');

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPhase, setSelectedPhase] = useState<string>('All');
  const [selectedMode, setSelectedMode] = useState<'All' | 'onstage' | 'offstage' | 'submission' | 'screening'>('All');
  const [hallTicketStatusFilter, setHallTicketStatusFilter] = useState<'All' | 'Unlocked' | 'Locked'>('All');

  // Expanded Accordion State (open event IDs)
  const [expandedItemIds, setExpandedItemIds] = useState<Set<number>>(() => {
    return new Set(items.slice(0, 2).map(i => i.item_id));
  });

  // Individual College Filter Search inside expanded dropdowns
  const [collegeSearchQuery, setCollegeSearchQuery] = useState<{ [itemId: number]: string }>({});

  // Fast O(1) lock map
  const lockMap = useMemo(() => {
    const map = new Map<string, EntryLock>();
    locks.forEach(l => {
      map.set(`${l.item_id}:${l.college_affl_no}`, l);
    });
    return map;
  }, [locks]);

  // Distinct phases for filter tabs
  const availablePhases = useMemo(() => {
    const phases = new Set<string>();
    items.forEach(i => {
      if (i.phase) phases.add(i.phase);
    });
    return ['All', ...Array.from(phases)];
  }, [items]);

  // Filtered items based on search query, phase tab & mode
  const filteredItems = useMemo(() => {
    return items.filter(item => {
      const matchPhase = selectedPhase === 'All' || item.phase === selectedPhase;
      const m = getEffectiveStageMode(item);
      const matchMode =
        selectedMode === 'All' ||
        (selectedMode === 'submission'
          ? isSubmissionEvent(item)
          : selectedMode === 'screening'
            ? isScreeningEvent(item)
            : m === selectedMode);
      const q = searchQuery.toLowerCase().trim();
      const itemCodeStr = (item.item_code || item.code || '').toLowerCase();
      const matchSearch =
        !q ||
        (item.name_eng && item.name_eng.toLowerCase().includes(q)) ||
        (item.name && item.name.toLowerCase().includes(q)) ||
        itemCodeStr.includes(q) ||
        String(item.item_id).includes(q) ||
        (item.name_mal && item.name_mal.includes(q));

      return matchPhase && matchMode && matchSearch;
    });
  }, [items, selectedPhase, selectedMode, searchQuery]);

  const hasActiveItemFilter = selectedMode !== 'All' || selectedPhase !== 'All' || searchQuery.trim().length > 0;
  const activeScopeLabel = useMemo(() => {
    if (!hasActiveItemFilter) return 'All';
    if (selectedMode !== 'All' && selectedPhase === 'All' && !searchQuery.trim()) {
      return selectedMode === 'onstage'
        ? 'On Stage'
        : selectedMode === 'offstage'
          ? 'Off Stage'
          : selectedMode === 'submission'
            ? 'Submission'
            : 'Screening';
    }
    return 'Filtered';
  }, [hasActiveItemFilter, selectedMode, selectedPhase, searchQuery]);

  const toggleExpand = (itemId: number) => {
    setExpandedItemIds(prev => {
      const next = new Set(prev);
      if (next.has(itemId)) {
        next.delete(itemId);
      } else {
        next.add(itemId);
      }
      return next;
    });
  };

  const expandAll = () => {
    setExpandedItemIds(new Set(filteredItems.map(i => i.item_id)));
  };

  const collapseAll = () => {
    setExpandedItemIds(new Set());
  };

  // Filtered colleges for Hall Ticket Locks domain
  const filteredHallTicketColleges = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return colleges.filter(col => {
      const isLocked = Boolean(col.hall_ticket_locked);
      if (hallTicketStatusFilter === 'Locked' && !isLocked) return false;
      if (hallTicketStatusFilter === 'Unlocked' && isLocked) return false;
      if (!q) return true;
      return (
        col.name.toLowerCase().includes(q) ||
        (col.short_name && col.short_name.toLowerCase().includes(q)) ||
        (col.code && col.code.toLowerCase().includes(q)) ||
        (col.place && col.place.toLowerCase().includes(q)) ||
        String(col.affl_no).includes(q)
      );
    });
  }, [colleges, searchQuery, hallTicketStatusFilter]);

  const hallTicketLockedCount = useMemo(
    () => colleges.filter(c => Boolean(c.hall_ticket_locked)).length,
    [colleges]
  );

  return (
    <div className="space-y-5">
      {/* Header Panel - Minimalist Card */}
      <Card className="border-[var(--border-subtle)] bg-[var(--bg-surface)] [box-shadow:var(--shadow-card),var(--glass-highlight)] rounded-2xl shadow-sm">
        <CardHeader className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-3">
          <div className="flex flex-col gap-3">
            <div>
              <div className="flex items-center gap-2">
                <CardTitle className="text-lg font-heading font-bold text-[var(--text-primary)]">
                  {lockDomain === 'registration'
                    ? 'Registration Lock'
                    : lockDomain === 'link'
                      ? 'Link Submission Lock'
                      : 'Hall Ticket Lock'}
                </CardTitle>
                <Badge
                  variant={
                    lockDomain === 'registration'
                      ? 'saffron'
                      : lockDomain === 'link'
                        ? 'destructive'
                        : 'default'
                  }
                  size="sm"
                  className="font-heading font-medium"
                >
                  {lockDomain === 'registration'
                    ? 'Roster Permissions'
                    : lockDomain === 'link'
                      ? 'Pre-Fest Link Submissions'
                      : 'Per-College PDF Access'}
                </Badge>
              </div>
              <CardDescription className="text-xs text-[var(--text-muted)] font-sans mt-1">
                {lockDomain === 'registration'
                  ? 'Select an event to open or lock participant registration and roster access per college.'
                  : lockDomain === 'link'
                    ? 'Independently open or lock YouTube / Drive link submission per event and college.'
                    : 'Lock or unlock Hall Ticket PDF downloads individually for each college.'}
              </CardDescription>
            </div>

            {/* Segmented Domain Switcher */}
            <div className="inline-flex items-center p-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] self-start overflow-x-auto max-w-full shrink-0">
              <button
                type="button"
                onClick={() => setLockDomain('registration')}
                className={`px-3 py-1 rounded-lg text-xs font-heading font-semibold whitespace-nowrap shrink-0 transition-all ${
                  lockDomain === 'registration'
                    ? 'bg-[var(--bg-surface)] text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                Registration Locks
              </button>
              <button
                type="button"
                onClick={() => setLockDomain('link')}
                className={`px-3 py-1 rounded-lg text-xs font-heading font-semibold whitespace-nowrap shrink-0 transition-all ${
                  lockDomain === 'link'
                    ? 'bg-[var(--bg-surface)] text-rose-500 shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                Link Submission Locks
              </button>
              <button
                type="button"
                onClick={() => setLockDomain('hall_ticket')}
                className={`px-3 py-1 rounded-lg text-xs font-heading font-semibold whitespace-nowrap shrink-0 transition-all ${
                  lockDomain === 'hall_ticket'
                    ? 'bg-[var(--bg-surface)] text-emerald-600 dark:text-emerald-400 shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                Hall Ticket Locks
              </button>
            </div>
          </div>

          {/* Master Actions */}
          <div className="flex flex-wrap items-center gap-2">
            {lockDomain === 'registration' ? (
              <>
                <Button
                  size="xs"
                  variant="outline"
                  disabled={hasActiveItemFilter && filteredItems.length === 0}
                  className="text-xs font-heading font-semibold border-[var(--border-subtle)] hover:border-emerald-500/40 hover:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                  onClick={async () => {
                    const targetIds = hasActiveItemFilter ? filteredItems.map(i => i.item_id) : undefined;
                    if (hasActiveItemFilter) {
                      const confirmed = window.confirm(
                        `Unlock registration for ${filteredItems.length} ${activeScopeLabel} event(s) only?`
                      );
                      if (!confirmed) return;
                    }
                    await festService.setAllEntryLocks(true, targetIds);
                    startTransition(() => {
                      triggerRefresh();
                    });
                  }}
                >
                  <Unlock className="w-3.5 h-3.5 mr-1 text-emerald-600 dark:text-emerald-400" /> Open {activeScopeLabel}
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  disabled={hasActiveItemFilter && filteredItems.length === 0}
                  className="text-xs font-heading font-semibold border-[var(--border-subtle)] hover:border-rose-500/40 hover:bg-rose-500/10 text-rose-700 dark:text-rose-400"
                  onClick={async () => {
                    const targetIds = hasActiveItemFilter ? filteredItems.map(i => i.item_id) : undefined;
                    if (hasActiveItemFilter) {
                      const confirmed = window.confirm(
                        `Lock registration for ${filteredItems.length} ${activeScopeLabel} event(s) only?`
                      );
                      if (!confirmed) return;
                    }
                    await festService.setAllEntryLocks(false, targetIds);
                    startTransition(() => {
                      triggerRefresh();
                    });
                  }}
                >
                  <Lock className="w-3.5 h-3.5 mr-1 text-rose-600 dark:text-rose-400" /> Lock {activeScopeLabel}
                </Button>

                <div className="h-4 w-px bg-[var(--border-subtle)] mx-1 hidden sm:block" />

                {/* Universal Volunteer Registration Lock Control */}
                <Button
                  size="xs"
                  variant="outline"
                  className={`text-xs font-heading font-semibold border transition-all ${
                    isVolunteerRegLocked
                      ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-400 hover:bg-rose-500/20 hover:border-rose-500'
                      : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 hover:border-emerald-500'
                  }`}
                  title={
                    isVolunteerRegLocked
                      ? 'Volunteer registration is LOCKED for all colleges. Click to unlock.'
                      : 'Volunteer registration is UNLOCKED for all colleges. Click to lock.'
                  }
                  onClick={async () => {
                    const next = !isVolunteerRegLocked;
                    const msg = next
                      ? 'Lock volunteer registration for all colleges?\n\nColleges will no longer be able to register, edit, or remove volunteers.'
                      : 'Unlock volunteer registration for all colleges?\n\nColleges will be able to register and manage their volunteers.';
                    const confirmed = await (window as any).showThemedConfirm?.({
                      title: next ? 'Lock Volunteer Registration' : 'Unlock Volunteer Registration',
                      message: msg,
                      type: 'warning',
                      confirmText: next ? 'Lock Registration' : 'Unlock Registration',
                    }) ?? window.confirm(msg);
                    if (!confirmed) return;
                    await festService.setVolunteerRegistrationLocked(next);
                    startTransition(() => {
                      triggerRefresh();
                    });
                  }}
                >
                  {isVolunteerRegLocked ? (
                    <Lock className="w-3.5 h-3.5 mr-1 text-rose-500" />
                  ) : (
                    <Unlock className="w-3.5 h-3.5 mr-1 text-emerald-500" />
                  )}
                  Volunteers: {isVolunteerRegLocked ? 'Locked' : 'Open'}
                </Button>
              </>
            ) : lockDomain === 'link' ? (
              <>
                <Button
                  size="xs"
                  variant="outline"
                  disabled={hasActiveItemFilter && filteredItems.length === 0}
                  className="text-xs font-heading font-semibold border-emerald-500/30 hover:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                  onClick={async () => {
                    const section = selectedMode === 'screening' ? 'SCREENING' : selectedMode === 'submission' ? 'SUBMISSION' : undefined;
                    const targetIds = hasActiveItemFilter ? filteredItems.map(i => i.item_id) : undefined;
                    const scopeText = hasActiveItemFilter ? `${filteredItems.length} ${activeScopeLabel} event(s)` : 'all eligible pre-fest events';
                    const confirmed = window.confirm(`Unlock link submission for ${scopeText}?`);
                    if (!confirmed) return;
                    await festService.setAllPreFestLinkLocks(false, section, targetIds);
                    startTransition(() => {
                      triggerRefresh();
                    });
                  }}
                >
                  <Unlock className="w-3.5 h-3.5 mr-1 text-emerald-600 dark:text-emerald-400" /> Open {activeScopeLabel} Links
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  disabled={hasActiveItemFilter && filteredItems.length === 0}
                  className="text-xs font-heading font-semibold border-rose-500/30 hover:bg-rose-500/10 text-rose-700 dark:text-rose-400"
                  onClick={async () => {
                    const section = selectedMode === 'screening' ? 'SCREENING' : selectedMode === 'submission' ? 'SUBMISSION' : undefined;
                    const targetIds = hasActiveItemFilter ? filteredItems.map(i => i.item_id) : undefined;
                    const scopeText = hasActiveItemFilter ? `${filteredItems.length} ${activeScopeLabel} event(s)` : 'all pre-fest events';
                    const confirmed = window.confirm(`Lock link submission for ${scopeText}?`);
                    if (!confirmed) return;
                    await festService.setAllPreFestLinkLocks(true, section, targetIds);
                    startTransition(() => {
                      triggerRefresh();
                    });
                  }}
                >
                  <Lock className="w-3.5 h-3.5 mr-1 text-rose-600 dark:text-rose-400" /> Lock {activeScopeLabel} Links
                </Button>
              </>
            ) : (
              <>
                <Button
                  size="xs"
                  variant="outline"
                  className="text-xs font-heading font-semibold border-emerald-500/30 hover:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                  onClick={async () => {
                    const confirmed = window.confirm('Unlock Hall Ticket downloads for all colleges?');
                    if (!confirmed) return;
                    await festService.setAllCollegeHallTicketLocks(false);
                    startTransition(() => {
                      triggerRefresh();
                    });
                  }}
                >
                  <Unlock className="w-3.5 h-3.5 mr-1 text-emerald-600 dark:text-emerald-400" /> Open All
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  className="text-xs font-heading font-semibold border-rose-500/30 hover:bg-rose-500/10 text-rose-700 dark:text-rose-400"
                  onClick={async () => {
                    const confirmed = window.confirm('Lock Hall Ticket downloads for all colleges?');
                    if (!confirmed) return;
                    await festService.setAllCollegeHallTicketLocks(true);
                    startTransition(() => {
                      triggerRefresh();
                    });
                  }}
                >
                  <Lock className="w-3.5 h-3.5 mr-1 text-rose-600 dark:text-rose-400" /> Lock All
                </Button>

                <div className="h-4 w-px bg-[var(--border-subtle)] mx-1 hidden sm:block" />

                <Button
                  size="xs"
                  variant="outline"
                  className={`text-xs font-heading font-semibold border transition-all ${
                    !isGlobalHallTicketUnlocked
                      ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-400 hover:bg-rose-500/20 hover:border-rose-500'
                      : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 hover:border-emerald-500'
                  }`}
                  title={
                    isGlobalHallTicketUnlocked
                      ? 'Global Hall Ticket downloads are UNLOCKED. Click to lock globally.'
                      : 'Global Hall Ticket downloads are LOCKED. Click to unlock globally.'
                  }
                  onClick={async () => {
                    const next = !isGlobalHallTicketUnlocked;
                    const msg = next
                      ? 'Unlock Hall Ticket downloads globally? (Colleges that are individually locked will remain locked.)'
                      : 'Lock Hall Ticket downloads globally for all colleges?';
                    const confirmed = await (window as any).showThemedConfirm?.({
                      title: next ? 'Unlock Global Hall Tickets' : 'Lock Global Hall Tickets',
                      message: msg,
                      type: next ? 'info' : 'warning',
                      confirmText: next ? 'Unlock Globally' : 'Lock Globally',
                    }) ?? window.confirm(msg);
                    if (!confirmed) return;
                    await festService.setHallTicketDownloadEnabled(next);
                    startTransition(() => {
                      triggerRefresh();
                    });
                  }}
                >
                  {isGlobalHallTicketUnlocked ? (
                    <Unlock className="w-3.5 h-3.5 mr-1 text-emerald-500" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 mr-1 text-rose-500" />
                  )}
                  Global: {isGlobalHallTicketUnlocked ? 'Unlocked' : 'Locked'}
                </Button>
              </>
            )}
            {lockDomain !== 'hall_ticket' && (
              <Button
                size="xs"
                variant="ghost"
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs font-heading"
                onClick={expandedItemIds.size === filteredItems.length ? collapseAll : expandAll}
              >
                <Layers className="w-3.5 h-3.5 mr-1" />
                {expandedItemIds.size === filteredItems.length ? 'Collapse All' : 'Expand All'}
              </Button>
            )}
          </div>
        </CardHeader>

        {/* Search & Phase Filters */}
        <CardContent className="pt-0 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Minimalist Search Bar */}
            <div className="relative flex-1 max-w-sm">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                placeholder={lockDomain === 'hall_ticket' ? 'Search college by name, code, or affl no...' : 'Search event...'}
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                aria-label={lockDomain === 'hall_ticket' ? 'Search colleges' : 'Search events'}
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--f-saffron)] focus:ring-1 focus:ring-amber-500/30 transition-all font-sans"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] font-medium"
                >
                  Clear
                </button>
              )}
            </div>

            {lockDomain === 'hall_ticket' ? (
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1">
                  {(['All', 'Unlocked', 'Locked'] as const).map(status => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setHallTicketStatusFilter(status)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        hallTicketStatusFilter === status
                          ? 'bg-[var(--f-saffron)] text-[#090d1a] font-bold shadow-xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      {status}
                      {status === 'Locked' ? ` (${hallTicketLockedCount})` : status === 'Unlocked' ? ` (${colleges.length - hallTicketLockedCount})` : ` (${colleges.length})`}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              /* Minimalist Filter Pills: Phases & Modes */
              <div className="flex flex-wrap items-center gap-2">
              {/* Category / Phase Pills */}
              <div className="flex items-center gap-1 overflow-x-auto">
                {availablePhases.map(phase => (
                  <button
                    key={phase}
                    type="button"
                    onClick={() => setSelectedPhase(phase)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${selectedPhase === phase
                      ? 'bg-[var(--f-saffron)] text-[#090d1a] font-bold shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      }`}
                  >
                    {phase}
                  </button>
                ))}
              </div>

              {/* Mode Filter Pills */}
              <div className="flex items-center gap-1 overflow-x-auto pl-2 border-l border-[var(--border-subtle)]">
                {(['All', 'onstage', 'offstage', 'submission', 'screening'] as const).map(m => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSelectedMode(m)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${selectedMode === m
                      ? 'bg-[var(--f-saffron)] text-[#090d1a] font-bold shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      }`}
                  >
                    {m === 'All' ? 'All Modes' : m === 'onstage' ? 'On Stage' : m === 'offstage' ? 'Off Stage' : m === 'submission' ? 'Submission' : 'Screening'}
                  </button>
                ))}
              </div>
            </div>
            )}
          </div>
        </CardContent>
      </Card>

      {lockDomain === 'hall_ticket' ? (
        <div className="space-y-3">
          {!isGlobalHallTicketUnlocked && (
            <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-900 dark:text-amber-200">
              <span>
                <strong className="font-heading font-bold">Global Hall Tickets Locked:</strong> Hall ticket downloads are currently disabled globally in Fest Settings. Per-college locks below will take effect as soon as global downloads are unlocked.
              </span>
            </div>
          )}

          {filteredHallTicketColleges.length === 0 ? (
            <Card className="p-8 text-center text-[var(--text-muted)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl">
              <Filter className="w-6 h-6 mx-auto mb-2 opacity-40" />
              <p className="text-xs font-sans">No colleges found matching your filter criteria.</p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {filteredHallTicketColleges.map(col => {
                const isLocked = Boolean(col.hall_ticket_locked);
                return (
                  <div
                    key={col.id}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-2.5 transition-all ${
                      !isLocked
                        ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)] [box-shadow:var(--shadow-card),var(--glass-highlight)]'
                        : 'border-rose-500/25 bg-rose-500/5'
                    }`}
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] border border-[var(--border-subtle)] shrink-0">
                        #{col.affl_no}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-heading font-bold text-[var(--text-primary)] truncate" title={col.name}>
                            {col.short_name || col.code || col.name}
                          </span>
                          {col.fine_status && (
                            <span className="text-[9.5px] px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-700 dark:text-amber-400 font-mono font-bold shrink-0">
                              FINE
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--text-muted)] truncate" title={col.name}>
                          {col.name}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={async () => {
                        await festService.setCollegeHallTicketLock(col.affl_no, !isLocked);
                        startTransition(() => {
                          triggerRefresh();
                        });
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-heading font-bold transition-all border shrink-0 cursor-pointer flex items-center gap-1 ${
                        !isLocked
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/25'
                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30 hover:bg-rose-500/25'
                      }`}
                    >
                      {!isLocked ? (
                        <>
                          <Unlock className="w-3 h-3" />
                          <span>Unlocked</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3 h-3" />
                          <span>Locked</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
      /* Events Dropdown Cards List - Clean Minimalist Style */
      <div className="space-y-2.5">
        {filteredItems.length === 0 ? (
          <Card className="p-8 text-center text-[var(--text-muted)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl">
            <Filter className="w-6 h-6 mx-auto mb-2 opacity-40" />
            <p className="text-xs font-sans">No events found matching your filter criteria.</p>
          </Card>
        ) : (
          filteredItems.map(item => {
            const isExpanded = expandedItemIds.has(item.item_id);

            // Item Code (e.g. FN001)
            const itemCodeDisplay = item.item_code || item.code || `ITM-${String(item.item_id).padStart(2, '0')}`;
            const itemIdDisplay = `#${String(item.item_id).padStart(2, '0')}`;

            const isRegDomain = lockDomain === 'registration';
            const isLinkRowLocked = Boolean(item.is_link_locked);

            // Compute college permissions summary for this event directly from locks
            const openCollegesCount = colleges.filter(col => {
              const cell = lockMap.get(`${item.item_id}:${col.affl_no}`);
              if (isRegDomain) {
                return cell ? cell.is_open : !item.is_locked;
              } else {
                if (cell && cell.is_link_open === false) return false;
                if (cell && cell.is_link_open === true) return true;
                return !isLinkRowLocked;
              }
            }).length;

            const isAllOpen = openCollegesCount === colleges.length;
            const isAllClosed = openCollegesCount === 0;

            // Search query for colleges inside this event's expanded panel
            const colQuery = (collegeSearchQuery[item.item_id] || '').toLowerCase().trim();
            const filteredCollegesForEvent = colleges.filter(col => {
              if (!colQuery) return true;
              return (
                col.name.toLowerCase().includes(colQuery) ||
                col.short_name?.toLowerCase().includes(colQuery) ||
                String(col.affl_no).includes(colQuery) ||
                col.code?.toLowerCase().includes(colQuery)
              );
            });

            return (
              <Card
                key={item.id}
                className={`transition-all rounded-2xl overflow-hidden border ${isExpanded
                  ? 'border-[var(--f-saffron)]/40 bg-[var(--bg-surface)] [box-shadow:var(--shadow-card),var(--glass-highlight)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-medium)]'
                  }`}
              >
                {/* Event Header */}
                <div
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer select-none"
                  onClick={() => toggleExpand(item.item_id)}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {/* Neutral Code & ID Badges */}
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-lg bg-[var(--bg-subtle)] text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)] border border-[var(--border-subtle)] shrink-0">
                      {itemCodeDisplay}
                    </span>
                    <span className="font-mono text-xs font-bold text-[var(--text-muted)] shrink-0">
                      {itemIdDisplay}
                    </span>

                    <div className="min-w-0 flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-heading font-bold text-[var(--text-primary)] truncate" title={item.name_eng || item.name}>
                        {item.name_eng || item.name}
                      </h3>
                      {item.name_mal && (
                        <span className="text-xs text-[var(--text-muted)] font-malayalam">({item.name_mal})</span>
                      )}
                      <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                        <span className="px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--text-secondary)] border border-[var(--border-subtle)] text-[11px] font-sans">
                          {item.phase || item.category}
                        </span>
                        <ItemModeBadge mode={item.mode} isSubmission={isSubmissionEvent(item)} isScreening={isScreeningEvent(item)} size="sm" />
                        <span>•</span>
                        <span className="text-[11px] font-sans">
                          {item.point_type === 'group' || item.item_type === 'Group' ? 'Group' : 'Single'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Summary & Row Lock Button */}
                  <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0" onClick={e => e.stopPropagation()}>
                    {/* Status Badge */}
                    <span className={`text-xs px-2.5 py-0.5 rounded-full font-mono font-bold border ${isAllOpen
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                      : isAllClosed
                        ? 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30'
                        : 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30'
                      }`}>
                      {openCollegesCount}/{colleges.length} {isRegDomain ? 'Unlocked' : 'Links Open'}
                    </span>

                    {/* Row Toggle */}
                    <button
                      type="button"
                      onClick={async () => {
                        if (isRegDomain) {
                          const targetOpen = openCollegesCount === 0;
                          await festService.setEntryLockRow(item.item_id, targetOpen);
                        } else {
                          const nextLocked = !isLinkRowLocked;
                          await festService.setEventLinkLock(item.item_id, nextLocked);
                        }
                        startTransition(() => {
                          triggerRefresh();
                        });
                      }}
                      className={`px-2.5 py-1 rounded-xl border text-xs font-heading font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                        (isRegDomain ? openCollegesCount > 0 : !isLinkRowLocked)
                          ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:bg-rose-500/10 hover:text-rose-700 dark:hover:text-rose-400 hover:border-rose-500/30'
                          : 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30 hover:bg-emerald-500/10 hover:text-emerald-700 dark:hover:text-emerald-400 hover:border-emerald-500/30'
                        }`}
                    >
                      {(isRegDomain ? openCollegesCount > 0 : !isLinkRowLocked) ? (
                        <>
                          <Unlock className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          <span>{isRegDomain ? `Unlocked (${openCollegesCount})` : 'Links Open'}</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3 h-3 text-rose-600 dark:text-rose-400" />
                          <span>{isRegDomain ? 'Locked' : 'Links Locked'}</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleExpand(item.item_id)}
                      className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded-lg transition-colors cursor-pointer"
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Expanded Dropdown Panel - Clean Grid */}
                {isExpanded && (
                  <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-4 space-y-3">
                    {/* Control Bar inside Dropdown */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="relative max-w-xs flex-1">
                        <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                        <input
                          type="text"
                          placeholder="Filter colleges..."
                          aria-label="Filter colleges for this event"
                          value={collegeSearchQuery[item.item_id] || ''}
                          onChange={e =>
                            setCollegeSearchQuery(prev => ({
                              ...prev,
                              [item.item_id]: e.target.value
                            }))
                          }
                          className="w-full pl-7 pr-3 py-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--f-saffron)] focus:ring-1 focus:ring-amber-500/30 font-sans"
                        />
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          className="text-xs font-heading font-semibold text-[var(--text-secondary)] hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors cursor-pointer"
                          onClick={async () => {
                            if (isRegDomain) {
                              await festService.setEntryLockRow(item.item_id, true);
                            } else {
                              await festService.setEventLinkLock(item.item_id, false);
                            }
                            startTransition(() => {
                              triggerRefresh();
                            });
                          }}
                        >
                          {isRegDomain ? 'Open All' : 'Open Links for All'}
                        </button>
                        <span className="text-[var(--border-subtle)]">•</span>
                        <button
                          type="button"
                          className="text-xs font-heading font-semibold text-[var(--text-secondary)] hover:text-rose-700 dark:hover:text-rose-400 transition-colors cursor-pointer"
                          onClick={async () => {
                            if (isRegDomain) {
                              await festService.setEntryLockRow(item.item_id, false);
                            } else {
                              await festService.setEventLinkLock(item.item_id, true);
                            }
                            startTransition(() => {
                              triggerRefresh();
                            });
                          }}
                        >
                          {isRegDomain ? 'Lock All' : 'Lock Links for All'}
                        </button>
                      </div>
                    </div>

                    {/* Column-Wise Colleges Flow Layout */}
                    <div className="columns-1 sm:columns-2 md:columns-3 lg:columns-4 gap-2 space-y-2">
                      {filteredCollegesForEvent.map(col => {
                        const cell = lockMap.get(`${item.item_id}:${col.affl_no}`);
                        let isOpen = false;
                        let isOverride = false;

                        if (isRegDomain) {
                          isOpen = cell ? cell.is_open : !item.is_locked;
                        } else {
                          if (cell && cell.is_link_open === false) {
                            isOpen = false;
                            isOverride = true;
                          } else if (cell && cell.is_link_open === true) {
                            isOpen = true;
                            isOverride = true;
                          } else {
                            isOpen = !isLinkRowLocked;
                          }
                        }

                        return (
                          <div
                            key={col.id}
                            className={`break-inside-avoid p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-all ${isOpen
                              ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)] [box-shadow:var(--shadow-card),var(--glass-highlight)]'
                              : 'border-rose-500/20 bg-rose-500/5'
                              }`}
                          >
                            <div className="min-w-0 flex items-center gap-1.5">
                              <span className="font-mono text-xs font-bold text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] border border-[var(--border-subtle)] shrink-0">
                                #{col.affl_no}
                              </span>
                              <span className="text-xs font-sans font-medium text-[var(--text-primary)] truncate" title={col.name}>
                                {col.short_name || col.code || col.name}
                              </span>
                              {!isRegDomain && isOverride && (
                                <span className="text-[9.5px] px-1 py-0.2 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 font-mono">
                                  override
                                </span>
                              )}
                            </div>

                            {/* College Toggle Button */}
                            <button
                              type="button"
                              onClick={async () => {
                                if (isRegDomain) {
                                  await festService.setEntryLockCell(item.item_id, col.affl_no, !isOpen);
                                } else {
                                  await festService.setCollegeLinkLockCell(item.item_id, col.affl_no, !isOpen);
                                }
                                startTransition(() => {
                                  triggerRefresh();
                                });
                              }}
                              className={`px-2 py-0.5 rounded-lg text-xs font-heading font-bold transition-all border shrink-0 cursor-pointer ${isOpen
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/25'
                                : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30 hover:bg-rose-500/25'
                                }`}
                            >
                              {isOpen ? 'Unlocked' : 'Locked'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </Card>
            );
          })
        )}
      </div>
      )}
    </div>
  );
}
