'use client';

import React, { useState, useEffect, useTransition } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { FestSettings } from '@/lib/types/fest';
import { useFest } from '@/lib/context/FestContext';
import { festService } from '@/lib/services/festService';
import {
  SlidersHorizontal,
  Lock,
  Unlock,
  FileText,
  ExternalLink,
  Save,
  Loader2,
  RefreshCw,
  Check,
  Users2,
  DollarSign
} from 'lucide-react';

export function FestSettingsTab() {
  const { refreshKey, triggerRefresh } = useFest();
  const [isPending, startTransition] = useTransition();

  const [festName, setFestName] = useState('');
  const [rulebookUrl, setRulebookUrl] = useState('');
  const [replacementFee, setReplacementFee] = useState<number | string>(200);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isSavingFee, setIsSavingFee] = useState(false);
  const [feeSaveSuccess, setFeeSaveSuccess] = useState(false);
  const [togglingLock, setTogglingLock] = useState<
    | 'hall_ticket'
    | 'hall_ticket_offstage'
    | 'hall_ticket_onstage'
    | 'schedule_lock'
    | 'volunteer'
    | 'fine_payment'
    | 'appeal_lock'
    | 'rep_global'
    | 'rep_onstage'
    | 'rep_offstage'
    | 'rep_submission'
    | 'rep_screening'
    | 'rep_general'
    | 'rep_special'
    | null
  >(null);
  const [syncSuccess, setSyncSuccess] = useState(false);

  const settings = festService.getFestSettings();
  const isHallTicketUnlocked = Boolean(settings.hall_ticket_download_enabled);
  const hallTicketMode = (settings.hall_ticket_mode === 'onstage' || settings.hall_ticket_mode === 'both')
    ? settings.hall_ticket_mode
    : 'offstage';
  const isOffstageHallTicketUnlocked =
    isHallTicketUnlocked && (hallTicketMode === 'offstage' || hallTicketMode === 'both');
  const isOnstageHallTicketUnlocked =
    isHallTicketUnlocked && (hallTicketMode === 'onstage' || hallTicketMode === 'both');
  const isScheduleLocked = settings.schedule_locked !== false;
  const isVolunteerLocked = Boolean(settings.volunteer_reg_locked);
  const isFinePaymentBlocked = Boolean(settings.fine_payment_blocked);
  const isAppealLocked = Boolean(settings.appeal_locked);
  const isReplacementLockedGlobal = Boolean(settings.replacement_locked);
  const isReplacementLockedOnstage = isReplacementLockedGlobal || Boolean(settings.replacement_locked_onstage);
  const isReplacementLockedOffstage = isReplacementLockedGlobal || Boolean(settings.replacement_locked_offstage);
  const isReplacementLockedSubmission = isReplacementLockedGlobal || Boolean(settings.replacement_locked_submission);
  const isReplacementLockedScreening = isReplacementLockedGlobal || Boolean(settings.replacement_locked_screening);
  const isReplacementLockedGeneral = isReplacementLockedGlobal || Boolean(settings.replacement_locked_general);
  const isReplacementLockedSpecial = isReplacementLockedGlobal || Boolean(settings.replacement_locked_special);

  useEffect(() => {
    setFestName(settings.fest_name || '');
    setRulebookUrl(settings.rulebook_url || '');
    setReplacementFee(settings.replacement_fee !== undefined ? settings.replacement_fee : 100);
  }, [settings.fest_name, settings.rulebook_url, settings.replacement_fee, refreshKey]);

  const handleSaveIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSaving(true);
      await festService.updateFestSettings({
        fest_name: festName.trim().toUpperCase(),
        rulebook_url: rulebookUrl.trim() || null,
        replacement_fee: Math.max(0, Number(replacementFee) || 0),
      });

      startTransition(() => {
        triggerRefresh();
      });

      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    } catch (err) {
      console.error('Failed to update fest identity settings:', err);
      alert('Failed to save settings. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleHallTicket = async () => {
    const nextState = !isHallTicketUnlocked;
    const msg = nextState
      ? 'Unlock Hall Ticket generation for BOTH Off-Stage and On-Stage events across all colleges?'
      : 'Lock Hall Ticket generation for ALL modes across all colleges?';

    const confirmed = await ((window as any).showThemedConfirm?.({
      title: nextState ? 'Unlock All Hall Tickets' : 'Lock All Hall Tickets',
      message: msg,
      type: nextState ? 'info' : 'warning',
      confirmText: nextState ? 'Unlock Both' : 'Lock All',
    }) ?? window.confirm(msg));

    if (!confirmed) return;

    try {
      setTogglingLock('hall_ticket');
      await festService.updateFestSettings({
        hall_ticket_download_enabled: nextState,
        ...(nextState ? { hall_ticket_mode: 'both' } : {}),
      });
      startTransition(() => {
        triggerRefresh();
      });
    } catch (err) {
      console.error('Failed to toggle hall ticket lock:', err);
    } finally {
      setTogglingLock(null);
    }
  };

  const handleToggleHallTicketModeLock = async (mode: 'offstage' | 'onstage') => {
    const nextOffstage =
      mode === 'offstage' ? !isOffstageHallTicketUnlocked : isOffstageHallTicketUnlocked;
    const nextOnstage =
      mode === 'onstage' ? !isOnstageHallTicketUnlocked : isOnstageHallTicketUnlocked;

    const isUnlocking = mode === 'offstage' ? nextOffstage : nextOnstage;
    const label = mode === 'offstage' ? 'Off-Stage' : 'On-Stage';
    const msg = isUnlocking
      ? `Unlock ${label} Hall Ticket downloads for all colleges?`
      : `Lock ${label} Hall Ticket downloads for all colleges?`;

    const confirmed = await ((window as any).showThemedConfirm?.({
      title: isUnlocking ? `Unlock ${label} Hall Tickets` : `Lock ${label} Hall Tickets`,
      message: msg,
      type: isUnlocking ? 'info' : 'warning',
      confirmText: isUnlocking ? 'Unlock' : 'Lock',
    }) ?? window.confirm(msg));

    if (!confirmed) return;

    const payload: Partial<FestSettings> =
      nextOffstage && nextOnstage
        ? { hall_ticket_download_enabled: true, hall_ticket_mode: 'both' }
        : nextOffstage
          ? { hall_ticket_download_enabled: true, hall_ticket_mode: 'offstage' }
          : nextOnstage
            ? { hall_ticket_download_enabled: true, hall_ticket_mode: 'onstage' }
            : { hall_ticket_download_enabled: false };

    try {
      setTogglingLock(mode === 'offstage' ? 'hall_ticket_offstage' : 'hall_ticket_onstage');
      await festService.updateFestSettings(payload);
      startTransition(() => {
        triggerRefresh();
      });
    } catch (err) {
      console.error(`Failed to toggle ${mode} hall ticket lock:`, err);
    } finally {
      setTogglingLock(null);
    }
  };

  const handleToggleScheduleLock = async () => {
    const nextState = !isScheduleLocked;
    const msg = nextState
      ? 'Lock Stage Schedules? Only Admins will be able to view schedules.'
      : 'Unlock Stage Schedules for all colleges and visitors?';

    const confirmed = await ((window as any).showThemedConfirm?.({
      title: nextState ? 'Lock Stage Schedules' : 'Unlock Stage Schedules',
      message: msg,
      type: nextState ? 'warning' : 'info',
      confirmText: nextState ? 'Lock' : 'Unlock',
    }) ?? window.confirm(msg));

    if (!confirmed) return;

    try {
      setTogglingLock('schedule_lock');
      await festService.updateFestSettings({ schedule_locked: nextState });
      startTransition(() => {
        triggerRefresh();
      });
    } catch (err) {
      console.error('Failed to toggle schedule lock:', err);
    } finally {
      setTogglingLock(null);
    }
  };


  const handleToggleVolunteer = async () => {
    const nextState = !isVolunteerLocked;
    const msg = nextState
      ? 'Lock volunteer registration for all colleges?'
      : 'Unlock volunteer registration for all colleges?';

    const confirmed = await ((window as any).showThemedConfirm?.({
      title: nextState ? 'Lock Volunteers' : 'Unlock Volunteers',
      message: msg,
      type: nextState ? 'warning' : 'info',
      confirmText: nextState ? 'Lock' : 'Unlock',
    }) ?? window.confirm(msg));

    if (!confirmed) return;

    try {
      setTogglingLock('volunteer');
      await festService.setVolunteerRegistrationLocked(nextState);
      startTransition(() => {
        triggerRefresh();
      });
    } catch (err) {
      console.error('Failed to toggle volunteer lock:', err);
    } finally {
      setTogglingLock(null);
    }
  };


  const handleToggleFinePaymentBlock = async () => {
    const nextState = !isFinePaymentBlocked;
    const msg = nextState
      ? 'Block online fine payments for all colleges? (Institutions will not be able to pay fines online via Razorpay)'
      : 'Unblock online fine payments for all colleges? (Institutions will be permitted to pay fines online via Razorpay)';

    const confirmed = await ((window as any).showThemedConfirm?.({
      title: nextState ? 'Block Fine Payments' : 'Unblock Fine Payments',
      message: msg,
      type: nextState ? 'warning' : 'info',
      confirmText: nextState ? 'Block Payments' : 'Unblock Payments',
    }) ?? window.confirm(msg));

    if (!confirmed) return;

    try {
      setTogglingLock('fine_payment');
      await festService.setFinePaymentBlocked(nextState);
      startTransition(() => {
        triggerRefresh();
      });
    } catch (err) {
      console.error('Failed to toggle fine payment block:', err);
    } finally {
      setTogglingLock(null);
    }
  };

  const handleToggleAppealLock = async () => {
    const nextState = !isAppealLocked;
    const msg = nextState
      ? 'Lock appeal applications for all colleges? No more colleges will be able to apply for appeals until unlocked.'
      : 'Unlock appeal applications for all colleges? Colleges will be permitted to submit new appeals.';

    const confirmed = await ((window as any).showThemedConfirm?.({
      title: nextState ? 'Lock Appeal Applications' : 'Unlock Appeal Applications',
      message: msg,
      type: nextState ? 'warning' : 'info',
      confirmText: nextState ? 'Lock Appeals' : 'Unlock Appeals',
    }) ?? window.confirm(msg));

    if (!confirmed) return;

    try {
      setTogglingLock('appeal_lock');
      await festService.setAppealLocked(nextState);
      startTransition(() => {
        triggerRefresh();
      });
    } catch (err) {
      console.error('Failed to toggle appeal lock:', err);
    } finally {
      setTogglingLock(null);
    }
  };


  const handleForceSync = async () => {
    try {
      setSyncSuccess(false);
      await festService.updateFestSettings({});
      startTransition(() => {
        triggerRefresh();
      });
      setSyncSuccess(true);
      setTimeout(() => setSyncSuccess(false), 2500);
    } catch (err) {
      console.error('Failed to broadcast sync:', err);
    }
  };

  const handleToggleReplacementGlobal = async () => {
    const nextState = !isReplacementLockedGlobal;
    const msg = nextState
      ? 'Lock Emergency Participant Replacements across ALL modes and categories for all colleges?'
      : 'Unlock Emergency Participant Replacements across ALL modes and categories for all colleges?';

    const confirmed = await ((window as any).showThemedConfirm?.({
      title: nextState ? 'Lock All Replacements' : 'Unlock All Replacements',
      message: msg,
      type: nextState ? 'warning' : 'info',
      confirmText: nextState ? 'Lock All' : 'Unlock All',
    }) ?? window.confirm(msg));

    if (!confirmed) return;

    try {
      setTogglingLock('rep_global');
      await festService.updateFestSettings({
        replacement_locked: nextState,
        replacement_locked_onstage: nextState,
        replacement_locked_offstage: nextState,
        replacement_locked_submission: nextState,
        replacement_locked_screening: nextState,
        replacement_locked_general: nextState,
        replacement_locked_special: nextState,
      });
      startTransition(() => {
        triggerRefresh();
      });
    } catch (err) {
      console.error('Failed to toggle global replacement lock:', err);
    } finally {
      setTogglingLock(null);
    }
  };


  const handleToggleReplacementMode = async (
    mode: 'onstage' | 'offstage' | 'submission' | 'screening' | 'general' | 'special'
  ) => {
    const keyMap = {
      onstage: 'replacement_locked_onstage',
      offstage: 'replacement_locked_offstage',
      submission: 'replacement_locked_submission',
      screening: 'replacement_locked_screening',
      general: 'replacement_locked_general',
      special: 'replacement_locked_special'
    } as const;
    const lockKey = keyMap[mode];
    // If global is locked or this specific mode is locked, current state is locked
    const current = Boolean(settings.replacement_locked) || Boolean(settings[lockKey]);
    const nextState = !current;
    const labels = {
      onstage: 'On-Stage',
      offstage: 'Off-Stage',
      submission: 'Digital Submission',
      screening: 'Screening',
      general: 'General Category',
      special: 'Special Program'
    };
    const msg = nextState
      ? `Lock participant replacements for all ${labels[mode]} events?`
      : `Unlock participant replacements for all ${labels[mode]} events?`;

    const confirmed = await ((window as any).showThemedConfirm?.({
      title: nextState ? `Lock ${labels[mode]}` : `Unlock ${labels[mode]}`,
      message: msg,
      type: nextState ? 'warning' : 'info',
      confirmText: nextState ? 'Lock' : 'Unlock',
    }) ?? window.confirm(msg));

    if (!confirmed) return;

    try {
      setTogglingLock(`rep_${mode}` as any);

      const payload: Partial<FestSettings> = {
        [lockKey]: nextState,
      };

      if (!nextState) {
        // When unlocking this specific mode:
        // 1. Global master switch must be set to false so it does not block this unlocked mode
        payload.replacement_locked = false;

        // 2. If the global lock was previously true, the other 5 modes were implicitly locked by global.
        // Explicitly keep them locked so only this targeted mode becomes open:
        if (settings.replacement_locked) {
          (Object.keys(keyMap) as (keyof typeof keyMap)[]).forEach(k => {
            if (k !== mode) {
              payload[keyMap[k]] = true;
            }
          });
        }
      } else {
        // When locking this mode: check if all 5 other modes are already locked.
        // If all 6 modes become locked, synchronize global lock to true as well.
        const otherModesLocked = (Object.keys(keyMap) as (keyof typeof keyMap)[])
          .filter(k => k !== mode)
          .every(k => Boolean(settings[keyMap[k]]));
        if (otherModesLocked) {
          payload.replacement_locked = true;
        }
      }

      await festService.updateFestSettings(payload);
      startTransition(() => {
        triggerRefresh();
      });
    } catch (err) {
      console.error(`Failed to toggle ${mode} replacement lock:`, err);
    } finally {
      setTogglingLock(null);
    }
  };


  const handleSaveReplacementFee = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const feeNum = Math.max(0, Number(replacementFee) || 0);
    try {
      setIsSavingFee(true);
      await festService.updateFestSettings({ replacement_fee: feeNum });
      startTransition(() => {
        triggerRefresh();
      });
      setFeeSaveSuccess(true);
      setTimeout(() => setFeeSaveSuccess(false), 2500);
    } catch (err) {
      console.error('Failed to update replacement fee:', err);
      alert('Failed to save replacement fee. Please try again.');
    } finally {
      setIsSavingFee(false);
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      {/* Page Title */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-heading font-extrabold text-[var(--text-primary)] tracking-tight">
            Fest Settings
          </h1>
          <p className="text-xs text-[var(--text-muted)] font-sans mt-0.5">
            Operational master switches and festival configuration.
          </p>
        </div>

        <Button
          variant="outline"
          size="xs"
          onClick={handleForceSync}
          className="text-xs font-heading font-bold border-[var(--border-subtle)]"
          title="Force Realtime sync to all open college and judge tabs"
        >
          <RefreshCw className="w-3.5 h-3.5 mr-1.5 text-purple-500" />
          <span>{syncSuccess ? 'Synced!' : 'Broadcast Sync'}</span>
        </Button>
      </div>

      {/* Operational Switches Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Hall Ticket Switch */}
        <Card className="border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 rounded-2xl flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-heading font-bold text-[var(--text-primary)]">
                  Hall Ticket Downloads
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider ${
                    isHallTicketUnlocked
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30'
                  }`}
                >
                  {!isHallTicketUnlocked
                    ? 'All Locked'
                    : isOffstageHallTicketUnlocked && isOnstageHallTicketUnlocked
                      ? 'Both Unlocked'
                      : isOnstageHallTicketUnlocked
                        ? 'On-Stage Only'
                        : 'Off-Stage Only'}
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Lock or unlock Off-Stage and On-Stage hall tickets independently.
              </p>
            </div>
          </div>

          {/* Separate Per-Mode Locks: Off-Stage & On-Stage */}
          <div className="space-y-2">
            {(
              [
                {
                  id: 'offstage',
                  label: 'Off-Stage',
                  unlocked: isOffstageHallTicketUnlocked,
                  loadingKey: 'hall_ticket_offstage',
                },
                {
                  id: 'onstage',
                  label: 'On-Stage',
                  unlocked: isOnstageHallTicketUnlocked,
                  loadingKey: 'hall_ticket_onstage',
                },
              ] as const
            ).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-heading font-bold text-[var(--text-primary)]">
                    {item.label}
                  </span>
                  <span
                    className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[9.5px] font-mono font-bold uppercase tracking-wider ${
                      item.unlocked
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30'
                    }`}
                  >
                    {item.unlocked ? 'Unlocked' : 'Locked'}
                  </span>
                </div>
                <Button
                  type="button"
                  size="xs"
                  variant={item.unlocked ? 'destructive' : 'saffron'}
                  disabled={togglingLock === item.loadingKey || togglingLock === 'hall_ticket'}
                  onClick={() => handleToggleHallTicketModeLock(item.id)}
                  className="font-heading font-bold text-[11px] shrink-0"
                >
                  {togglingLock === item.loadingKey ? (
                    <Loader2 className="w-3 h-3 animate-spin mr-1" />
                  ) : item.unlocked ? (
                    <Lock className="w-3 h-3 mr-1" />
                  ) : (
                    <Unlock className="w-3 h-3 mr-1" />
                  )}
                  {item.unlocked ? 'Lock' : 'Unlock'}
                </Button>
              </div>
            ))}
          </div>

          <Button
            variant={isHallTicketUnlocked ? 'destructive' : 'saffron'}
            size="sm"
            disabled={
              togglingLock === 'hall_ticket' ||
              togglingLock === 'hall_ticket_offstage' ||
              togglingLock === 'hall_ticket_onstage'
            }
            onClick={handleToggleHallTicket}
            className="w-full font-heading font-bold text-xs"
          >
            {togglingLock === 'hall_ticket' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
            ) : isHallTicketUnlocked ? (
              <Lock className="w-3.5 h-3.5 mr-1.5" />
            ) : (
              <Unlock className="w-3.5 h-3.5 mr-1.5" />
            )}
            <span>{isHallTicketUnlocked ? 'Lock All Modes' : 'Unlock Both Modes'}</span>
          </Button>
        </Card>

        {/* Stage Schedule Lock Switch */}
        <Card className="border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 rounded-2xl flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-heading font-bold text-[var(--text-primary)]">
                  Stage Schedules
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider ${
                    !isScheduleLocked
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30'
                  }`}
                >
                  {!isScheduleLocked ? 'Unlocked' : 'Locked'}
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                When locked, only admins can view schedules; colleges &amp; visitors cannot.
              </p>
            </div>
          </div>

          <Button
            variant={!isScheduleLocked ? 'destructive' : 'saffron'}
            size="sm"
            disabled={togglingLock === 'schedule_lock'}
            onClick={handleToggleScheduleLock}
            className="w-full font-heading font-bold text-xs"
          >
            {togglingLock === 'schedule_lock' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
            ) : !isScheduleLocked ? (
              <Lock className="w-3.5 h-3.5 mr-1.5" />
            ) : (
              <Unlock className="w-3.5 h-3.5 mr-1.5" />
            )}
            <span>{!isScheduleLocked ? 'Lock Schedules' : 'Unlock Schedules'}</span>
          </Button>
        </Card>

        {/* Volunteer Lock Switch */}
        <Card className="border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 rounded-2xl flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-heading font-bold text-[var(--text-primary)]">
                  Volunteer Registration
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider ${
                    !isVolunteerLocked
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30'
                  }`}
                >
                  {!isVolunteerLocked ? 'Open' : 'Locked'}
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Controls college volunteer force submissions and edits.
              </p>
            </div>
          </div>

          <Button
            variant={!isVolunteerLocked ? 'destructive' : 'saffron'}
            size="sm"
            disabled={togglingLock === 'volunteer'}
            onClick={handleToggleVolunteer}
            className="w-full font-heading font-bold text-xs"
          >
            {togglingLock === 'volunteer' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
            ) : !isVolunteerLocked ? (
              <Lock className="w-3.5 h-3.5 mr-1.5" />
            ) : (
              <Unlock className="w-3.5 h-3.5 mr-1.5" />
            )}
            <span>{!isVolunteerLocked ? 'Lock Volunteers' : 'Unlock Volunteers'}</span>
          </Button>
        </Card>

        {/* Fine Payment Lock Switch */}
        <Card className="border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 rounded-2xl flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-heading font-bold text-[var(--text-primary)]">
                  Fine Payments Gateway
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider ${
                    !isFinePaymentBlocked
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30'
                  }`}
                >
                  {!isFinePaymentBlocked ? 'Open' : 'Blocked'}
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Controls online fine payment collection across institutions.
              </p>
            </div>
          </div>

          <Button
            variant={!isFinePaymentBlocked ? 'destructive' : 'saffron'}
            size="sm"
            disabled={togglingLock === 'fine_payment'}
            onClick={handleToggleFinePaymentBlock}
            className="w-full font-heading font-bold text-xs"
          >
            {togglingLock === 'fine_payment' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
            ) : !isFinePaymentBlocked ? (
              <Lock className="w-3.5 h-3.5 mr-1.5" />
            ) : (
              <Unlock className="w-3.5 h-3.5 mr-1.5" />
            )}
            <span>{!isFinePaymentBlocked ? 'Block Fine Payments' : 'Unblock Fine Payments'}</span>
          </Button>
        </Card>

        {/* Appeal Application Lock Switch */}
        <Card className="border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 rounded-2xl flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-heading font-bold text-[var(--text-primary)]">
                  Appeal Applications
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider ${
                    !isAppealLocked
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30'
                  }`}
                >
                  {!isAppealLocked ? 'Open' : 'Locked'}
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                When locked, no colleges can submit new appeal applications until unlocked.
              </p>
            </div>
          </div>

          <Button
            variant={!isAppealLocked ? 'destructive' : 'saffron'}
            size="sm"
            disabled={togglingLock === 'appeal_lock'}
            onClick={handleToggleAppealLock}
            className="w-full font-heading font-bold text-xs"
          >
            {togglingLock === 'appeal_lock' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
            ) : !isAppealLocked ? (
              <Lock className="w-3.5 h-3.5 mr-1.5" />
            ) : (
              <Unlock className="w-3.5 h-3.5 mr-1.5" />
            )}
            <span>{!isAppealLocked ? 'Lock Appeals' : 'Unlock Appeals'}</span>
          </Button>
        </Card>
      </div>

      {/* Participant Emergency Replacement Configuration & Mode Locks */}
      <Card className="border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 rounded-2xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
              <Users2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-heading font-bold text-[var(--text-primary)]">
                Participant Replacement Fee &amp; Mode Lock Controls
              </h2>
              <p className="text-xs text-[var(--text-muted)] font-sans mt-0.5">
                Configure mandatory fee amount and lock substitution permissions across different event modes.
              </p>
            </div>
          </div>
          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider self-start sm:self-auto ${
              !isReplacementLockedGlobal
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30'
            }`}
          >
            {!isReplacementLockedGlobal ? 'System Open' : 'System Locked'}
          </span>
        </div>

        {/* Fee Configuration Sub-Card */}
        <div className="bg-[var(--bg-subtle)]/60 border border-[var(--border-subtle)] p-4 rounded-xl space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <label className="block text-xs font-heading font-bold text-[var(--text-primary)] mb-0.5">
                Replacement Fee Amount (₹)
              </label>
              <p className="text-[11px] text-[var(--text-muted)] font-sans">
                Amount required before submitting replacement. Set to ₹0 to make replacements completely free.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative w-36">
                <span className="absolute left-3 top-2 text-xs font-bold text-[var(--text-muted)]">₹</span>
                <input
                  type="number"
                  min="0"
                  step="10"
                  value={replacementFee}
                  onChange={e => setReplacementFee(e.target.value)}
                  className="w-full bg-[var(--bg-surface)] border border-[var(--border-medium)] focus:border-[var(--f-saffron)] rounded-xl pl-7 pr-3 py-1.5 text-xs font-mono font-bold text-[var(--text-primary)] focus:outline-none"
                />
              </div>
              <Button
                size="xs"
                variant="saffron"
                onClick={() => handleSaveReplacementFee()}
                disabled={isSavingFee}
                className="font-heading font-bold text-xs"
              >
                {isSavingFee ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5 mr-1" />}
                <span>{feeSaveSuccess ? 'Saved!' : 'Save Fee'}</span>
              </Button>
            </div>
          </div>

          {/* Quick presets */}
          <div className="flex items-center gap-1.5 pt-1">
            <span className="text-[10px] font-heading font-semibold text-[var(--text-muted)] mr-1">Quick Presets:</span>
            {[
              { label: 'Free (₹0)', val: 0 },
              { label: '₹100', val: 100 },
              { label: '₹200', val: 200 },
              { label: '₹300', val: 300 },
              { label: '₹500', val: 500 }
            ].map(preset => (
              <button
                key={preset.val}
                type="button"
                onClick={() => setReplacementFee(preset.val)}
                className={`text-[10px] font-mono px-2 py-0.5 rounded-lg border transition-all ${
                  Number(replacementFee) === preset.val
                    ? 'bg-amber-500/20 border-amber-500/50 text-[var(--f-saffron-text)] font-bold'
                    : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-amber-500/40'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Mode Locks Grid */}
        <div>
          <h3 className="text-xs font-heading font-bold text-[var(--text-secondary)] uppercase tracking-wider mb-2.5">
            Different Mode &amp; Category Locks for Replacements
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {/* Global Lock Card */}
            <div className="border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-3.5 rounded-xl flex flex-col justify-between gap-2.5">
              <div>
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="text-xs font-heading font-bold text-[var(--text-primary)]">All Modes (Global)</span>
                  <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded ${
                    !isReplacementLockedGlobal
                      ? 'bg-emerald-500/15 text-emerald-600 border border-emerald-500/25'
                      : 'bg-rose-500/15 text-rose-600 border border-rose-500/25'
                  }`}>
                    {!isReplacementLockedGlobal ? 'OPEN' : 'LOCKED'}
                  </span>
                </div>
                <p className="text-[10px] text-[var(--text-muted)] font-sans">
                  Master killswitch for all substitutions
                </p>
              </div>
              <Button
                size="xs"
                variant={!isReplacementLockedGlobal ? 'destructive' : 'saffron'}
                disabled={togglingLock === 'rep_global'}
                onClick={handleToggleReplacementGlobal}
                className="w-full font-heading font-bold text-[11px]"
              >
                {togglingLock === 'rep_global' ? (
                  <Loader2 className="w-3 h-3 animate-spin mr-1" />
                ) : !isReplacementLockedGlobal ? (
                  <Lock className="w-3 h-3 mr-1" />
                ) : (
                  <Unlock className="w-3 h-3 mr-1" />
                )}
                <span>{!isReplacementLockedGlobal ? 'Lock All' : 'Unlock All'}</span>
              </Button>
            </div>

            {/* On-Stage Mode Lock */}
            <div className="border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-3.5 rounded-xl flex flex-col justify-between gap-2.5">
              <div>
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="text-xs font-heading font-bold text-[var(--text-primary)]">On-Stage Mode</span>
                  <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded ${
                    !isReplacementLockedOnstage
                      ? 'bg-emerald-500/15 text-emerald-600 border border-emerald-500/25'
                      : 'bg-rose-500/15 text-rose-600 border border-rose-500/25'
                  }`}>
                    {!isReplacementLockedOnstage ? 'OPEN' : 'LOCKED'}
                  </span>
                </div>
                <p className="text-[10px] text-[var(--text-muted)] font-sans">
                  Live stage competitions
                </p>
              </div>
              <Button
                size="xs"
                variant={!isReplacementLockedOnstage ? 'destructive' : 'saffron'}
                disabled={togglingLock === 'rep_onstage'}
                onClick={() => handleToggleReplacementMode('onstage')}
                className="w-full font-heading font-bold text-[11px]"
              >
                {togglingLock === 'rep_onstage' ? (
                  <Loader2 className="w-3 h-3 animate-spin mr-1" />
                ) : !isReplacementLockedOnstage ? (
                  <Lock className="w-3 h-3 mr-1" />
                ) : (
                  <Unlock className="w-3 h-3 mr-1" />
                )}
                <span>{!isReplacementLockedOnstage ? 'Lock On-Stage' : 'Unlock On-Stage'}</span>
              </Button>
            </div>

            {/* Off-Stage Mode Lock */}
            <div className="border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-3.5 rounded-xl flex flex-col justify-between gap-2.5">
              <div>
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="text-xs font-heading font-bold text-[var(--text-primary)]">Off-Stage Mode</span>
                  <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded ${
                    !isReplacementLockedOffstage
                      ? 'bg-emerald-500/15 text-emerald-600 border border-emerald-500/25'
                      : 'bg-rose-500/15 text-rose-600 border border-rose-500/25'
                  }`}>
                    {!isReplacementLockedOffstage ? 'OPEN' : 'LOCKED'}
                  </span>
                </div>
                <p className="text-[10px] text-[var(--text-muted)] font-sans">
                  Written &amp; venue events
                </p>
              </div>
              <Button
                size="xs"
                variant={!isReplacementLockedOffstage ? 'destructive' : 'saffron'}
                disabled={togglingLock === 'rep_offstage'}
                onClick={() => handleToggleReplacementMode('offstage')}
                className="w-full font-heading font-bold text-[11px]"
              >
                {togglingLock === 'rep_offstage' ? (
                  <Loader2 className="w-3 h-3 animate-spin mr-1" />
                ) : !isReplacementLockedOffstage ? (
                  <Lock className="w-3 h-3 mr-1" />
                ) : (
                  <Unlock className="w-3 h-3 mr-1" />
                )}
                <span>{!isReplacementLockedOffstage ? 'Lock Off-Stage' : 'Unlock Off-Stage'}</span>
              </Button>
            </div>

            {/* Screening Mode Lock */}
            <div className="border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-3.5 rounded-xl flex flex-col justify-between gap-2.5">
              <div>
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="text-xs font-heading font-bold text-[var(--text-primary)]">Screening Mode</span>
                  <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded ${
                    !isReplacementLockedScreening
                      ? 'bg-emerald-500/15 text-emerald-600 border border-emerald-500/25'
                      : 'bg-rose-500/15 text-rose-600 border border-rose-500/25'
                  }`}>
                    {!isReplacementLockedScreening ? 'OPEN' : 'LOCKED'}
                  </span>
                </div>
                <p className="text-[10px] text-[var(--text-muted)] font-sans">
                  Pre-fest screening rounds
                </p>
              </div>
              <Button
                size="xs"
                variant={!isReplacementLockedScreening ? 'destructive' : 'saffron'}
                disabled={togglingLock === 'rep_screening'}
                onClick={() => handleToggleReplacementMode('screening')}
                className="w-full font-heading font-bold text-[11px]"
              >
                {togglingLock === 'rep_screening' ? (
                  <Loader2 className="w-3 h-3 animate-spin mr-1" />
                ) : !isReplacementLockedScreening ? (
                  <Lock className="w-3 h-3 mr-1" />
                ) : (
                  <Unlock className="w-3 h-3 mr-1" />
                )}
                <span>{!isReplacementLockedScreening ? 'Lock Screening' : 'Unlock Screening'}</span>
              </Button>
            </div>

            {/* Submission Mode Lock */}
            <div className="border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-3.5 rounded-xl flex flex-col justify-between gap-2.5">
              <div>
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="text-xs font-heading font-bold text-[var(--text-primary)]">Submission Mode</span>
                  <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded ${
                    !isReplacementLockedSubmission
                      ? 'bg-emerald-500/15 text-emerald-600 border border-emerald-500/25'
                      : 'bg-rose-500/15 text-rose-600 border border-rose-500/25'
                  }`}>
                    {!isReplacementLockedSubmission ? 'OPEN' : 'LOCKED'}
                  </span>
                </div>
                <p className="text-[10px] text-[var(--text-muted)] font-sans">
                  Digital link / upload events
                </p>
              </div>
              <Button
                size="xs"
                variant={!isReplacementLockedSubmission ? 'destructive' : 'saffron'}
                disabled={togglingLock === 'rep_submission'}
                onClick={() => handleToggleReplacementMode('submission')}
                className="w-full font-heading font-bold text-[11px]"
              >
                {togglingLock === 'rep_submission' ? (
                  <Loader2 className="w-3 h-3 animate-spin mr-1" />
                ) : !isReplacementLockedSubmission ? (
                  <Lock className="w-3 h-3 mr-1" />
                ) : (
                  <Unlock className="w-3 h-3 mr-1" />
                )}
                <span>{!isReplacementLockedSubmission ? 'Lock Submission' : 'Unlock Submission'}</span>
              </Button>
            </div>

            {/* General Category Lock */}
            <div className="border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-3.5 rounded-xl flex flex-col justify-between gap-2.5">
              <div>
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="text-xs font-heading font-bold text-[var(--text-primary)]">General Category</span>
                  <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded ${
                    !isReplacementLockedGeneral
                      ? 'bg-emerald-500/15 text-emerald-600 border border-emerald-500/25'
                      : 'bg-rose-500/15 text-rose-600 border border-rose-500/25'
                  }`}>
                    {!isReplacementLockedGeneral ? 'OPEN' : 'LOCKED'}
                  </span>
                </div>
                <p className="text-[10px] text-[var(--text-muted)] font-sans">
                  Open / General category items
                </p>
              </div>
              <Button
                size="xs"
                variant={!isReplacementLockedGeneral ? 'destructive' : 'saffron'}
                disabled={togglingLock === 'rep_general'}
                onClick={() => handleToggleReplacementMode('general')}
                className="w-full font-heading font-bold text-[11px]"
              >
                {togglingLock === 'rep_general' ? (
                  <Loader2 className="w-3 h-3 animate-spin mr-1" />
                ) : !isReplacementLockedGeneral ? (
                  <Lock className="w-3 h-3 mr-1" />
                ) : (
                  <Unlock className="w-3 h-3 mr-1" />
                )}
                <span>{!isReplacementLockedGeneral ? 'Lock General' : 'Unlock General'}</span>
              </Button>
            </div>

            {/* Special Program Lock */}
            <div className="border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-3.5 rounded-xl flex flex-col justify-between gap-2.5">
              <div>
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="text-xs font-heading font-bold text-[var(--text-primary)]">Special Program</span>
                  <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded ${
                    !isReplacementLockedSpecial
                      ? 'bg-emerald-500/15 text-emerald-600 border border-emerald-500/25'
                      : 'bg-rose-500/15 text-rose-600 border border-rose-500/25'
                  }`}>
                    {!isReplacementLockedSpecial ? 'OPEN' : 'LOCKED'}
                  </span>
                </div>
                <p className="text-[10px] text-[var(--text-muted)] font-sans">
                  Category D / SE items
                </p>
              </div>
              <Button
                size="xs"
                variant={!isReplacementLockedSpecial ? 'destructive' : 'saffron'}
                disabled={togglingLock === 'rep_special'}
                onClick={() => handleToggleReplacementMode('special')}
                className="w-full font-heading font-bold text-[11px]"
              >
                {togglingLock === 'rep_special' ? (
                  <Loader2 className="w-3 h-3 animate-spin mr-1" />
                ) : !isReplacementLockedSpecial ? (
                  <Lock className="w-3 h-3 mr-1" />
                ) : (
                  <Unlock className="w-3 h-3 mr-1" />
                )}
                <span>{!isReplacementLockedSpecial ? 'Lock Special' : 'Unlock Special'}</span>
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* Fest Identity & Rulebook */}
      <Card className="border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 rounded-2xl">
        <h2 className="text-sm font-heading font-bold text-[var(--text-primary)] mb-4">
          Festival Identity
        </h2>

        <form onSubmit={handleSaveIdentity} className="space-y-4">
          <div>
            <label className="block text-xs font-heading font-semibold text-[var(--text-secondary)] mb-1">
              Fest Name / Title
            </label>
            <input
              type="text"
              value={festName}
              onChange={(e) => setFestName(e.target.value)}
              placeholder="e.g. 14TH STATE WAFY WAFIYYA ARTS FEST"
              className="w-full bg-[var(--bg-subtle)] border border-[var(--border-medium)] focus:border-[var(--f-saffron)] rounded-xl px-3 py-2 text-xs sm:text-sm text-[var(--text-primary)] font-heading font-bold focus:outline-none uppercase"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-heading font-semibold text-[var(--text-secondary)] mb-1">
              Official Rulebook URL
            </label>
            <div className="flex items-center gap-2">
              <input
                type="url"
                value={rulebookUrl}
                onChange={(e) => setRulebookUrl(e.target.value)}
                placeholder="https://..."
                className="flex-1 bg-[var(--bg-subtle)] border border-[var(--border-medium)] focus:border-[var(--f-saffron)] rounded-xl px-3 py-2 text-xs sm:text-sm text-[var(--text-primary)] font-mono focus:outline-none"
              />
              {rulebookUrl && (
                <a
                  href={rulebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
                  title="Test link in new tab"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 pt-1">
            <Button
              type="submit"
              variant="saffron"
              size="sm"
              disabled={isSaving}
              className="font-heading font-bold text-xs"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5 mr-1.5" />
                  <span>Save Settings</span>
                </>
              )}
            </Button>

            {saveSuccess && (
              <span className="text-xs font-heading font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                <span>Saved!</span>
              </span>
            )}
          </div>
        </form>
      </Card>
    </div>
  );
}
