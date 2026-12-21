'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Badge, CategoryBadge, StageStatusBadge, ScreeningBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Item, Stage, Schedule, StageStatus, isScreeningEvent, getEffectiveStageMode, isSubmissionEvent, isStageVenueApplicable } from '@/lib/types/fest';
import { festService } from '@/lib/services/festService';
import { useFest } from '@/lib/context/FestContext';
import { computeAutoScheduleStatus, getEffectiveScheduleStatus, useCurrentTimeMs } from '@/lib/utils/scheduleStatus';
import { formatIstDisplay, formatToIstInput, parseIstInputToIso } from '@/lib/utils/istDate';
import {
  Calendar,
  Clock,
  MapPin,
  Edit,
  Search,
  Filter,
  CheckCircle2,
  Radio,
  SlidersHorizontal,
  ChevronDown,
  Sparkles,
  CalendarClock,
  Printer,
  RotateCcw,
  KeyRound,
  Copy,
  Check
} from 'lucide-react';
import { PrintScheduleModal } from '../PrintScheduleModal';

interface EventsScheduleTabProps {
  items: Item[];
  stages: Stage[];
  schedules: Schedule[];
  onNavigateTab?: (tab: string) => void;
}

export function EventsScheduleTab({ items, stages, schedules, onNavigateTab }: EventsScheduleTabProps) {
  const { triggerRefresh, currentRole } = useFest();
  const nowMs = useCurrentTimeMs();

  const [stageCodes, setStageCodes] = useState<Array<{ id: string; stage_number: number; name: string; access_code: string }>>([]);
  const [hasAccessCodeColumn, setHasAccessCodeColumn] = useState(true);
  const [editingStageCode, setEditingStageCode] = useState<Record<number, string>>({});
  const [copiedStage, setCopiedStage] = useState<number | null>(null);
  const [savingStageCode, setSavingStageCode] = useState<number | null>(null);
  const [masterCode, setMasterCode] = useState<string>('');
  const [hasMasterCodeColumn, setHasMasterCodeColumn] = useState(true);
  const [editingMasterCode, setEditingMasterCode] = useState<string | null>(null);
  const [copiedMaster, setCopiedMaster] = useState(false);
  const [savingMasterCode, setSavingMasterCode] = useState(false);

  useEffect(() => {
    if (currentRole !== 'admin') return;
    fetch('/api/stage-controller/verify?includeCodes=1', { credentials: 'include' })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (data?.stageCodes) {
          setStageCodes(data.stageCodes);
          setHasAccessCodeColumn(Boolean(data.hasAccessCodeColumn));
        }
        if (data?.masterCode) {
          setMasterCode(data.masterCode);
          setHasMasterCodeColumn(Boolean(data.hasMasterCodeColumn));
        }
      })
      .catch(() => {});
  }, [currentRole, stages.length]);

  const handleSaveMasterCode = async () => {
    const code = (editingMasterCode ?? '').trim().toUpperCase();
    if (code.length < 4) {
      showToast('Master access code must be at least 4 characters');
      return;
    }
    setSavingMasterCode(true);
    try {
      const res = await fetch('/api/stage-controller/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action: 'update_master_code', accessCode: code }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json?.error || 'Failed to update master code');
        return;
      }
      setMasterCode(code);
      setEditingMasterCode(null);
      showToast('Updated Master Stage Controller access code');
    } finally {
      setSavingMasterCode(false);
    }
  };

  const handleSaveStageCode = async (stageNumber: number) => {
    const code = (editingStageCode[stageNumber] ?? '').trim().toUpperCase();
    if (code.length < 4) {
      showToast('Access code must be at least 4 characters');
      return;
    }
    setSavingStageCode(stageNumber);
    try {
      const res = await fetch('/api/stage-controller/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action: 'update_code', stageNumber, accessCode: code }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json?.error || 'Failed to update stage code');
        return;
      }
      setStageCodes(prev => prev.map(s => s.stage_number === stageNumber ? { ...s, access_code: code } : s));
      setEditingStageCode(prev => {
        const next = { ...prev };
        delete next[stageNumber];
        return next;
      });
      showToast(`Updated Stage #${stageNumber} access code`);
    } finally {
      setSavingStageCode(null);
    }
  };

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStageFilter, setSelectedStageFilter] = useState<string>('all');
  const [selectedPhaseFilter, setSelectedPhaseFilter] = useState<string>('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('all');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  // Edit Schedule Modal State
  const [editingItem, setEditingItem] = useState<Item | null>(null);
  const [editForm, setEditForm] = useState<{
    stageNumber: number | null;
    startDate: string;
    startTime: string;
    endDate: string;
    endTime: string;
    status: StageStatus;
    statusOverride: boolean;
  }>({
    stageNumber: 1,
    startDate: '',
    startTime: '09:30',
    endDate: '',
    endTime: '10:15',
    status: 'Upcoming',
    statusOverride: false
  });

  const [isSaving, setIsSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Map schedules by item_id
  const scheduleByItemId = useMemo(() => {
    const map = new Map<number, Schedule>();
    for (const sch of schedules) {
      map.set(Number(sch.item_id), sch);
    }
    return map;
  }, [schedules]);

  // Unique phase categories
  const phaseOptions = useMemo(() => {
    const set = new Set<string>();
    items.forEach(i => {
      const p = i.phase || i.category;
      if (p) set.add(p);
    });
    return Array.from(set).sort();
  }, [items]);

  // Filtered items list
  const filteredRows = useMemo(() => {
    return items.filter(item => {
      const sch = scheduleByItemId.get(Number(item.item_id || item.id));

      // Search match
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const code = (item.item_code || item.code || '').toLowerCase();
        const nameEng = (item.name_eng || item.name || '').toLowerCase();
        const nameMal = (item.name_mal || '').toLowerCase();
        if (!code.includes(q) && !nameEng.includes(q) && !nameMal.includes(q)) {
          return false;
        }
      }

      // Stage filter
      if (selectedStageFilter !== 'all') {
        if (selectedStageFilter === 'offstage_submission') {
          if (isStageVenueApplicable(item)) {
            return false;
          }
        } else if (selectedStageFilter === 'unassigned_stage') {
          if (!isStageVenueApplicable(item) || sch?.stage_number) {
            return false;
          }
        } else {
          const targetStageNum = parseInt(selectedStageFilter, 10);
          if (!isStageVenueApplicable(item) || !sch || sch.stage_number !== targetStageNum) {
            return false;
          }
        }
      }

      // Phase filter
      if (selectedPhaseFilter !== 'all') {
        const itemPhase = (item.phase || item.category || '').toLowerCase();
        if (itemPhase !== selectedPhaseFilter.toLowerCase()) {
          return false;
        }
      }

      // Status filter
      if (selectedStatusFilter !== 'all') {
        const schStatus = getEffectiveScheduleStatus(sch, nowMs);
        if (schStatus !== selectedStatusFilter) {
          return false;
        }
      }

      return true;
    });
  }, [items, scheduleByItemId, searchQuery, selectedStageFilter, selectedPhaseFilter, selectedStatusFilter, nowMs]);

  // Open modal to edit an item's schedule
  const handleOpenEditModal = (item: Item) => {
    const sch = scheduleByItemId.get(Number(item.item_id || item.id));
    const nowIst = formatToIstInput(new Date());
    const isStageApplicable = isStageVenueApplicable(item);

    let startDateStr = nowIst.slice(0, 10);
    let startTimeStr = '09:30';
    let endDateStr = nowIst.slice(0, 10);
    let endTimeStr = '10:15';
    let stageNum: number | null = isStageApplicable ? (stages[0]?.stage_number || 1) : null;
    let currentStatus: StageStatus = 'Upcoming';
    let statusOverride = false;

    if (sch) {
      if (isStageApplicable) {
        stageNum = sch.stage_number || stageNum;
      }
      statusOverride = Boolean(sch.status_override);
      currentStatus = getEffectiveScheduleStatus(sch, nowMs);

      if (sch.starting) {
        const istStart = formatToIstInput(sch.starting);
        if (istStart) {
          startDateStr = istStart.slice(0, 10);
          startTimeStr = istStart.slice(11, 16);
        }
      }

      if (sch.ending) {
        const istEnd = formatToIstInput(sch.ending);
        if (istEnd) {
          endDateStr = istEnd.slice(0, 10);
          endTimeStr = istEnd.slice(11, 16);
        }
      } else {
        endDateStr = startDateStr;
      }
    }

    setEditingItem(item);
    setEditForm({
      stageNumber: stageNum,
      startDate: startDateStr,
      startTime: startTimeStr,
      endDate: endDateStr,
      endTime: endTimeStr,
      status: currentStatus,
      statusOverride
    });
  };

  // Submit modal schedule edits
  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;

    setIsSaving(true);
    try {
      const isStageApplicable = isStageVenueApplicable(editingItem);
      const resolvedStageNumber = isStageApplicable && editForm.stageNumber
        ? Number(editForm.stageNumber)
        : null;

      // Build ISO starting and ending strings anchored to IST (+05:30)
      const startingIso = parseIstInputToIso(`${editForm.startDate}T${editForm.startTime}`);
      const endingIso = editForm.endDate && editForm.endTime
        ? parseIstInputToIso(`${editForm.endDate}T${editForm.endTime}`)
        : undefined;

      const resolvedStatus = editForm.statusOverride
        ? editForm.status
        : computeAutoScheduleStatus(startingIso, endingIso || null, Date.now());

      const res = await festService.saveSchedule({
        item_id: Number(editingItem.item_id || editingItem.id),
        stage_number: resolvedStageNumber,
        starting: startingIso,
        ending: endingIso,
        status: resolvedStatus,
        status_override: editForm.statusOverride
      });

      if (res.success) {
        showToast(`Schedule updated for ${editingItem.name_eng || editingItem.name}`);
        setEditingItem(null);
        triggerRefresh();
      } else {
        alert(res.error || 'Failed to update schedule');
      }
    } catch (err: any) {
      alert(err.message || 'Error saving schedule');
    } finally {
      setIsSaving(false);
    }
  };

  // Inline quick status updater with optimistic state
  const [optimisticStatusMap, setOptimisticStatusMap] = useState<Map<number, { status: StageStatus; status_override: boolean }>>(() => new Map());

  const handleQuickStatusChange = async (itemId: number, value: string) => {
    const sch = scheduleByItemId.get(itemId);
    if (value === '__AUTO__') {
      const autoStatus = computeAutoScheduleStatus(sch?.starting, sch?.ending, Date.now());
      setOptimisticStatusMap(prev => new Map(prev).set(itemId, { status: autoStatus, status_override: false }));
      try {
        await festService.updateScheduleStatus(itemId, autoStatus, { statusOverride: false });
        showToast(`Status reset to Auto (${autoStatus.replace(/_/g, ' ')})`);
        triggerRefresh();
      } catch (err: any) {
        setOptimisticStatusMap(prev => {
          const next = new Map(prev);
          next.delete(itemId);
          return next;
        });
        alert(err.message || 'Error resetting status to Auto');
      }
      return;
    }

    const newStatus = value as StageStatus;
    setOptimisticStatusMap(prev => new Map(prev).set(itemId, { status: newStatus, status_override: true }));
    try {
      await festService.updateScheduleStatus(itemId, newStatus, { statusOverride: true });
      showToast(`Manual override: ${newStatus.replace(/_/g, ' ')}`);
      triggerRefresh();
    } catch (err: any) {
      setOptimisticStatusMap(prev => {
        const next = new Map(prev);
        next.delete(itemId);
        return next;
      });
      alert(err.message || 'Error updating status');
    }
  };

  // Format date helper (IST)
  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return 'TBD';
    return formatIstDisplay(dateStr, { showDateOnly: true });
  };

  // Format time helper (IST)
  const formatTime = (dateStr?: string | null) => {
    if (!dateStr) return 'TBD';
    return formatIstDisplay(dateStr, { showTimeOnly: true, includeTzLabel: false });
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 animate-in fade-in slide-in-from-top-4 duration-300">
          <div className="bg-[var(--f-saffron)] text-[#090d1a] px-4 py-3 rounded-xl shadow-xl shadow-amber-500/20 [box-shadow:var(--shadow-card),var(--glass-highlight)] flex items-center gap-2.5 text-xs font-bold font-sans">
            <CheckCircle2 className="w-4 h-4 text-[#090d1a]" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}

      {/* Header Banner */}
      <Card className="[box-shadow:var(--shadow-card),var(--glass-highlight)] border-[var(--border-subtle)]">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--f-saffron)] text-[#090d1a] flex items-center justify-center font-bold shadow-md shadow-amber-500/20 shrink-0">
              <Calendar className="w-5 h-5 text-[#090d1a]" />
            </div>
            <div>
              <CardTitle className="text-base font-bold font-heading text-[var(--text-primary)] flex items-center gap-2">
                Fest Events & Stage Schedule Matrix
              </CardTitle>
              <CardDescription className="text-xs text-[var(--text-secondary)] font-sans">
                Configure stage allocations, performance timing, and operational live status for all catalog events.
              </CardDescription>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsPrintModalOpen(true)}
              className="h-8 text-xs font-semibold gap-1.5 cursor-pointer border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] hover:border-[var(--f-saffron)] transition-colors"
              title="Print & export schedule timetable with custom filters"
            >
              <Printer className="w-3.5 h-3.5 text-[var(--f-saffron)]" />
              <span>Print / Export Schedule</span>
            </Button>
            {onNavigateTab && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onNavigateTab('schedule_clash')}
                className="h-8 text-xs font-semibold gap-1.5 cursor-pointer border-rose-500/30 text-rose-400 hover:bg-rose-500/10 hover:border-rose-500/60"
                title="Run schedule clash check for shared students"
              >
                <CalendarClock className="w-3.5 h-3.5 text-rose-400" />
                <span>Schedule Clash Check</span>
              </Button>
            )}
            <div className="px-3.5 py-1.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] font-sans">
              Scheduled: <strong className="text-[var(--f-saffron-text-strong)] font-mono tabular-nums font-bold">{schedules.length}</strong> / <span className="font-mono tabular-nums">{items.length}</span> Events
            </div>
          </div>
        </CardHeader>

        {/* Filter Bar */}
        <CardContent className="pt-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-[var(--bg-subtle)] p-3 rounded-xl border border-[var(--border-subtle)]">
            {/* Search Input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search event code or title..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs font-sans bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-lg text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--f-saffron)]/40 focus:border-[var(--f-saffron)] transition-all"
              />
            </div>

            {/* Stage Filter */}
            <div className="relative">
              <select
                value={selectedStageFilter}
                onChange={e => setSelectedStageFilter(e.target.value)}
                className="w-full px-3 py-1.5 text-xs font-sans bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-lg text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--f-saffron)]/40 focus:border-[var(--f-saffron)] cursor-pointer appearance-none pr-8 transition-all"
              >
                <option value="all">All Venues & Stages ({stages.length})</option>
                {stages.map(st => (
                  <option key={st.stage_number} value={st.stage_number}>
                    Stage {st.stage_number}: {st.name}
                  </option>
                ))}
                <option value="offstage_submission">Off-Stage & Submission (No Stage Venue)</option>
                <option value="unassigned_stage">Unassigned On-Stage</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Phase / Category Filter */}
            <div className="relative">
              <select
                value={selectedPhaseFilter}
                onChange={e => setSelectedPhaseFilter(e.target.value)}
                className="w-full px-3 py-1.5 text-xs font-sans bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-lg text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--f-saffron)]/40 focus:border-[var(--f-saffron)] cursor-pointer appearance-none pr-8 transition-all"
              >
                <option value="all">All Categories</option>
                {phaseOptions.map(cat => (
                  <option key={cat} value={cat}>
                    {cat.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Status Filter */}
            <div className="relative">
              <select
                value={selectedStatusFilter}
                onChange={e => setSelectedStatusFilter(e.target.value)}
                className="w-full px-3 py-1.5 text-xs font-sans bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-lg text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--f-saffron)]/40 focus:border-[var(--f-saffron)] cursor-pointer appearance-none pr-8 transition-all"
              >
                <option value="all">All Statuses</option>
                <option value="Upcoming">Upcoming</option>
                <option value="Starting_Soon">Starting Soon</option>
                <option value="Next_Item">Next Event</option>
                <option value="On_Going">Live / On Going</option>
                <option value="Ended">Ended</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Events Schedule Table */}
      <Card className="[box-shadow:var(--shadow-card),var(--glass-highlight)] border-[var(--border-subtle)]">
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader className="bg-[var(--bg-subtle)]">
              <TableRow className="border-b border-[var(--border-subtle)]">
                <TableHead className="w-12 text-center text-xs font-semibold text-[var(--text-secondary)]">#</TableHead>
                <TableHead className="text-xs font-semibold text-[var(--text-secondary)]">Event Code</TableHead>
                <TableHead className="text-xs font-semibold text-[var(--text-secondary)]">English Name</TableHead>
                <TableHead className="text-xs font-semibold text-[var(--text-secondary)]">Phase</TableHead>
                <TableHead className="text-xs font-semibold text-[var(--text-secondary)]">Stage</TableHead>
                <TableHead className="text-xs font-semibold text-[var(--text-secondary)]">Starting Time</TableHead>
                <TableHead className="text-xs font-semibold text-[var(--text-secondary)]">Ending Time</TableHead>
                <TableHead className="text-center text-xs font-semibold text-[var(--text-secondary)]">Status</TableHead>
                <TableHead className="text-right w-28 text-xs font-semibold text-[var(--text-secondary)]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-12 text-[var(--text-muted)] text-sm font-sans">
                    No events match the selected filters.
                  </TableCell>
                </TableRow>
              ) : (
                filteredRows.map((item, idx) => {
                  const itemIdNum = Number(item.item_id || item.id);
                  const sch = scheduleByItemId.get(itemIdNum);
                  const stageObj = stages.find(st => st.stage_number === sch?.stage_number);
                  const optimisticEntry = optimisticStatusMap.get(itemIdNum);
                  const isOverride = optimisticEntry ? optimisticEntry.status_override : Boolean(sch?.status_override);
                  const currentStatus = optimisticEntry
                    ? optimisticEntry.status
                    : getEffectiveScheduleStatus(sch, nowMs);

                  return (
                    <TableRow key={item.id} className="hover:bg-[var(--bg-hover)] border-b border-[var(--border-subtle)] transition-colors">
                      <TableCell className="text-center font-mono tabular-nums text-[var(--text-muted)] text-xs">
                        {idx + 1}
                      </TableCell>
                      <TableCell className="font-mono font-bold text-xs text-[var(--text-primary)]">
                        {item.item_code || item.code || `ITM-${item.item_id}`}
                      </TableCell>
                      <TableCell>
                        <div className="font-bold font-heading text-xs text-[var(--text-primary)] flex items-center gap-1.5 flex-wrap">
                          <span>{item.name_eng || item.name}</span>
                          {isScreeningEvent(item) && <ScreeningBadge size="sm" />}
                        </div>
                        {item.name_mal && (
                          <div className="text-[11px] text-[var(--text-muted)] font-sans mt-0.5">
                            {item.name_mal}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <CategoryBadge category={item.phase || item.category || 'General'} />
                      </TableCell>
                      <TableCell>
                        {!isStageVenueApplicable(item) ? (
                          <span className="inline-flex items-center text-[11px] font-sans font-medium px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[var(--text-muted)]">
                            N/A ({isSubmissionEvent(item) ? 'Submission' : 'Off-Stage'})
                          </span>
                        ) : sch?.stage_number ? (
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono tabular-nums text-xs font-bold px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[var(--text-primary)]">
                              Stage {sch.stage_number}
                            </span>
                            {stageObj && (
                              <span className="text-[11px] text-[var(--text-muted)] font-sans truncate max-w-[120px]" title={stageObj.name}>
                                {stageObj.name.replace(/^Stage \d+:\s*/, '')}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-[var(--text-muted)] italic font-sans">Unassigned</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs font-mono tabular-nums text-[var(--f-saffron-text-strong)] font-semibold whitespace-nowrap">
                        {sch?.starting ? `${formatDate(sch.starting)} · ${formatTime(sch.starting)}` : 'TBD'}
                      </TableCell>
                      <TableCell className="text-xs font-mono tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                        {sch?.ending ? `${formatDate(sch.ending)} · ${formatTime(sch.ending)}` : 'TBD'}
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="flex flex-col items-center justify-center gap-1">
                          <select
                            value={currentStatus}
                            onChange={e => handleQuickStatusChange(Number(item.item_id || item.id), e.target.value)}
                            className="text-[11px] font-sans font-semibold py-1 px-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--f-saffron)]/40 focus:border-[var(--f-saffron)] transition-all"
                          >
                            {isOverride && <option value="__AUTO__">↺ Reset to Auto (Time)</option>}
                            <option value="Upcoming">Upcoming</option>
                            <option value="Starting_Soon">Starting Soon</option>
                            <option value="Next_Item">Next Item</option>
                            <option value="On_Going">Live / On Going</option>
                            <option value="Ended">Ended</option>
                          </select>
                          {isOverride ? (
                            <button
                              type="button"
                              onClick={() => handleQuickStatusChange(itemIdNum, '__AUTO__')}
                              title="Click to reset to automatic time-based status"
                              className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25 hover:bg-amber-500/25 transition-colors cursor-pointer"
                            >
                              <RotateCcw className="w-2.5 h-2.5" />
                              <span>Manual</span>
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20">
                              <Clock className="w-2.5 h-2.5" />
                              <span>Auto</span>
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => handleOpenEditModal(item)}
                          className="gap-1.5 font-medium border-[var(--border-medium)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--f-saffron)] hover:bg-[var(--bg-hover)]"
                        >
                          <Edit className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Edit Schedule Modal */}
      <Modal
        isOpen={Boolean(editingItem)}
        onClose={() => setEditingItem(null)}
        title={`Edit Schedule: ${editingItem?.name_eng || editingItem?.name}`}
        description={`Event Code: ${editingItem?.item_code || editingItem?.code} · Category: ${editingItem?.phase || editingItem?.category} · Mode: ${isSubmissionEvent(editingItem) ? 'Submission Event' : getEffectiveStageMode(editingItem) === 'onstage' ? 'On Stage' : 'Off Stage'}`}
        maxWidth="lg"
      >
        {editingItem && (
          <form onSubmit={handleSaveSchedule} className="space-y-4">
            {/* Stage Selector or Disabled Banner */}
            {isStageVenueApplicable(editingItem) ? (
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Assigned Stage Venue
                </label>
                <select
                  value={editForm.stageNumber || stages[0]?.stage_number || 1}
                  onChange={e => setEditForm({ ...editForm, stageNumber: parseInt(e.target.value, 10) })}
                  className="w-full px-3 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--f-saffron)]/40 focus:border-[var(--f-saffron)] font-medium transition-all"
                  required
                >
                  {stages.map(st => (
                    <option key={st.stage_number} value={st.stage_number}>
                      Stage {st.stage_number}: {st.name} ({st.location || 'Campus'})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center justify-between text-xs gap-3">
                <div>
                  <span className="font-semibold text-[var(--text-secondary)] block">Stage Venue Allocation</span>
                  <span className="text-[11px] text-[var(--text-muted)] font-sans">
                    {isSubmissionEvent(editingItem)
                      ? 'Digital/Submission event — stage venue allocation is not applicable.'
                      : 'Off-stage event — conducted off-stage (no stage venue allocated).'}
                  </span>
                </div>
                <span className="text-[11px] font-sans font-semibold px-2.5 py-1 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)] shrink-0">
                  Not Applicable
                </span>
              </div>
            )}

            {/* Starting Date & Time */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Starting Date
                </label>
                <input
                  type="date"
                  value={editForm.startDate}
                  onChange={e => setEditForm({ ...editForm, startDate: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--f-saffron)]/40 focus:border-[var(--f-saffron)] font-mono tabular-nums transition-all"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Starting Time
                </label>
                <input
                  type="time"
                  value={editForm.startTime}
                  onChange={e => setEditForm({ ...editForm, startTime: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--f-saffron)]/40 focus:border-[var(--f-saffron)] font-mono tabular-nums transition-all"
                  required
                />
              </div>
            </div>

            {/* Ending Date & Time */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Ending Date
                </label>
                <input
                  type="date"
                  value={editForm.endDate}
                  onChange={e => setEditForm({ ...editForm, endDate: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--f-saffron)]/40 focus:border-[var(--f-saffron)] font-mono tabular-nums transition-all"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Ending Time
                </label>
                <input
                  type="time"
                  value={editForm.endTime}
                  onChange={e => setEditForm({ ...editForm, endTime: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--f-saffron)]/40 focus:border-[var(--f-saffron)] font-mono tabular-nums transition-all"
                  required
                />
              </div>
            </div>

            {/* Stage Status (Auto vs Manual Override) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Operational Stage Status
                </label>
                <div className="inline-flex rounded-lg p-0.5 bg-[var(--bg-subtle)] border border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => setEditForm({ ...editForm, statusOverride: false })}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                      !editForm.statusOverride
                        ? 'bg-[var(--bg-surface)] text-sky-600 dark:text-sky-400 shadow-xs border border-[var(--border-subtle)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Auto (Time)
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditForm({ ...editForm, statusOverride: true })}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                      editForm.statusOverride
                        ? 'bg-[var(--bg-surface)] text-amber-600 dark:text-amber-400 shadow-xs border border-[var(--border-subtle)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Manual Override
                  </button>
                </div>
              </div>

              {!editForm.statusOverride ? (
                <div className="p-3 rounded-xl bg-sky-500/5 border border-sky-500/20 flex items-center justify-between gap-3">
                  <div className="text-[11px] text-[var(--text-secondary)] font-sans">
                    Status updates automatically from start &amp; end times (Upcoming → Starting Soon 15m prior → On Going → Ended).
                  </div>
                  <StageStatusBadge
                    status={
                      editForm.startDate && editForm.startTime
                        ? computeAutoScheduleStatus(
                            new Date(`${editForm.startDate}T${editForm.startTime}:00`).toISOString(),
                            editForm.endDate && editForm.endTime
                              ? new Date(`${editForm.endDate}T${editForm.endTime}:00`).toISOString()
                              : null,
                            nowMs
                          )
                        : 'Upcoming'
                    }
                  />
                </div>
              ) : (
                <select
                  value={editForm.status}
                  onChange={e => setEditForm({ ...editForm, status: e.target.value as StageStatus })}
                  className="w-full px-3 py-2 text-xs bg-[var(--bg-surface)] border border-amber-500/40 rounded-xl text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--f-saffron)]/40 focus:border-[var(--f-saffron)] font-medium transition-all"
                >
                  <option value="Upcoming">Upcoming</option>
                  <option value="Starting_Soon">Starting Soon</option>
                  <option value="Next_Item">Next Event</option>
                  <option value="On_Going">Live / On Going</option>
                  <option value="Ended">Ended</option>
                </select>
              )}
            </div>

            {/* Modal Actions */}
            <div className="pt-4 flex items-center justify-end gap-2 border-t border-[var(--border-subtle)]">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditingItem(null)}
                disabled={isSaving}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                variant="saffron"
                disabled={isSaving}
                className="font-bold shadow-md shadow-amber-500/20"
              >
                {isSaving ? 'Saving...' : 'Save Schedule'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Stage Controller Access Codes (Admin Only) */}
      {currentRole === 'admin' && stageCodes.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-heading font-bold flex items-center gap-2 text-[var(--text-primary)]">
              <KeyRound className="w-4 h-4 text-[var(--f-saffron-text)]" />
              Stage Controller Verification Codes
            </CardTitle>
            <CardDescription className="text-xs text-[var(--text-secondary)]">
              Share each stage&apos;s access code only with that stage&apos;s controller. Controllers must verify this code before accessing or modifying their stage.
              {!hasAccessCodeColumn && ' (Using deterministic codes — run migration 20261219010000_stage_controller_verification.sql to customize codes.)'}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {masterCode && (
              <div className="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 space-y-2 sm:col-span-2 lg:col-span-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      Master Stage Controller (All Stages)
                    </span>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Grants access to view and manage every stage from the Stage Controller portal.
                    </p>
                  </div>
                  <Badge variant="saffron" size="sm" className="font-mono text-[10px]">
                    ALL STAGES
                  </Badge>
                </div>
                {editingMasterCode !== null ? (
                  <div className="flex items-center gap-1.5 max-w-xs">
                    <input
                      type="text"
                      value={editingMasterCode}
                      onChange={e => setEditingMasterCode(e.target.value.toUpperCase())}
                      className="w-full px-2 py-1 text-xs font-mono uppercase rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]"
                    />
                    <Button
                      type="button"
                      size="xs"
                      variant="saffron"
                      disabled={savingMasterCode}
                      onClick={handleSaveMasterCode}
                    >
                      Save
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => setEditingMasterCode(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <code className="text-xs font-mono font-bold text-[var(--f-saffron-text)] bg-[var(--bg-page)] px-2.5 py-1 rounded-lg border border-[var(--border-subtle)]">
                      {masterCode}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(masterCode);
                        setCopiedMaster(true);
                        setTimeout(() => setCopiedMaster(false), 1500);
                      }}
                      title="Copy master access code"
                      className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                    >
                      {copiedMaster ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                    {hasMasterCodeColumn && (
                      <button
                        type="button"
                        onClick={() => setEditingMasterCode(masterCode)}
                        title="Edit master access code"
                        className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
            {stageCodes.map(sc => {
              const draft = editingStageCode[sc.stage_number];
              const isEditing = draft !== undefined;
              return (
                <div
                  key={sc.stage_number}
                  className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                      {sc.name}
                    </span>
                    <Badge variant="outline" size="sm" className="font-mono text-[10px]">
                      #{sc.stage_number}
                    </Badge>
                  </div>
                  {isEditing ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={draft}
                        onChange={e => setEditingStageCode(prev => ({ ...prev, [sc.stage_number]: e.target.value.toUpperCase() }))}
                        className="w-full px-2 py-1 text-xs font-mono uppercase rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]"
                      />
                      <Button
                        type="button"
                        size="xs"
                        variant="saffron"
                        disabled={savingStageCode === sc.stage_number}
                        onClick={() => handleSaveStageCode(sc.stage_number)}
                      >
                        Save
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-1.5">
                      <code className="text-xs font-mono font-bold text-[var(--f-saffron-text)] bg-[var(--bg-page)] px-2 py-1 rounded-lg border border-[var(--border-subtle)]">
                        {sc.access_code}
                      </code>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(sc.access_code);
                            setCopiedStage(sc.stage_number);
                            setTimeout(() => setCopiedStage(null), 1500);
                          }}
                          title="Copy access code"
                          className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                        >
                          {copiedStage === sc.stage_number ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                        {hasAccessCodeColumn && (
                          <button
                            type="button"
                            onClick={() => setEditingStageCode(prev => ({ ...prev, [sc.stage_number]: sc.access_code }))}
                            title="Edit access code"
                            className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Print Schedule Filter & Export Modal */}
      <PrintScheduleModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        items={items}
        stages={stages}
        schedules={schedules}
      />
    </div>
  );
}
