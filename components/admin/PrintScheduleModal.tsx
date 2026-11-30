'use client';

import React, { useState, useMemo } from 'react';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Item,
  Stage,
  Schedule,
  StageStatus,
  getEffectiveStageMode,
  isSubmissionEvent,
  isScreeningEvent,
  isStageVenueApplicable
} from '@/lib/types/fest';
import { generateSchedulePdf, SchedulePdfFilterOptions } from '@/lib/utils/schedulePdf';
import { formatIstDisplay } from '@/lib/utils/istDate';
import { getFilenameTimestamp } from '@/lib/utils/csvExport';
import {
  Printer,
  Download,
  Calendar,
  Layers,
  MapPin,
  Clock,
  Filter,
  RotateCcw,
  Sparkles,
  FileText,
  SlidersHorizontal,
  ChevronDown,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';

interface PrintScheduleModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: Item[];
  stages: Stage[];
  schedules: Schedule[];
}

export function PrintScheduleModal({
  isOpen,
  onClose,
  items,
  stages,
  schedules
}: PrintScheduleModalProps) {
  // Filter States
  const [selectedPhase, setSelectedPhase] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedStage, setSelectedStage] = useState<string>('all');
  const [selectedMode, setSelectedMode] = useState<string>('all');
  const [selectedItemType, setSelectedItemType] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedDate, setSelectedDate] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'time' | 'stage' | 'code' | 'category'>('time');
  const [orientation, setOrientation] = useState<'landscape' | 'portrait'>('landscape');

  // Generation loading state
  const [isGenerating, setIsGenerating] = useState(false);
  const [actionType, setActionType] = useState<'download' | 'print' | null>(null);

  // Fast maps
  const scheduleByItemId = useMemo(() => {
    const map = new Map<number, Schedule>();
    for (const sch of schedules) {
      if (sch && sch.item_id != null) {
        map.set(Number(sch.item_id), sch);
      }
    }
    return map;
  }, [schedules]);

  // Unique phase options
  const phaseOptions = useMemo(() => {
    const set = new Set<string>();
    items.forEach(i => {
      if (i.phase) set.add(i.phase);
    });
    return Array.from(set).sort();
  }, [items]);

  // Unique category options
  const categoryOptions = useMemo(() => {
    const set = new Set<string>();
    items.forEach(i => {
      const c = i.category || i.phase;
      if (c) set.add(c);
    });
    return Array.from(set).sort();
  }, [items]);

  // Unique scheduled dates options
  const dateOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const sch of schedules) {
      if (sch?.starting) {
        const s = new Date(sch.starting);
        if (!isNaN(s.getTime())) {
          const key = s.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
          if (!map.has(key)) {
            map.set(key, formatIstDisplay(s, { showDateOnly: true }));
          }
        }
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [schedules]);

  // Live matching preview count
  const matchingStats = useMemo(() => {
    let matchTotal = 0;
    let matchScheduled = 0;

    for (const item of items) {
      const itmId = Number(item.item_id || item.id);
      const sch = scheduleByItemId.get(itmId);

      // Phase
      if (selectedPhase !== 'all') {
        const p = (item.phase || '').toLowerCase().trim();
        if (p !== selectedPhase.toLowerCase().trim()) continue;
      }

      // Category
      if (selectedCategory !== 'all') {
        const c = (item.category || item.phase || '').toLowerCase().trim();
        if (c !== selectedCategory.toLowerCase().trim()) continue;
      }

      // Mode
      if (selectedMode !== 'all') {
        const effMode = getEffectiveStageMode(item);
        const isSub = isSubmissionEvent(item);
        const isScr = isScreeningEvent(item);

        if (selectedMode === 'onstage' && effMode !== 'onstage') continue;
        if (selectedMode === 'offstage' && effMode !== 'offstage') continue;
        if (selectedMode === 'submission' && !isSub) continue;
        if (selectedMode === 'screening' && !isScr) continue;
      }

      // Type
      if (selectedItemType !== 'all') {
        const isGroup = item.point_type === 'group' || item.item_type === 'Group';
        if (selectedItemType === 'Group' && !isGroup) continue;
        if (selectedItemType === 'Single' && isGroup) continue;
      }

      // Stage
      if (selectedStage !== 'all') {
        const isStageApp = isStageVenueApplicable(item);
        if (selectedStage === 'offstage') {
          if (isStageApp) continue;
        } else if (selectedStage === 'unassigned') {
          if (!isStageApp || (sch && sch.stage_number != null)) continue;
        } else {
          const targetNum = parseInt(selectedStage, 10);
          if (!sch || sch.stage_number !== targetNum) continue;
        }
      }

      // Status
      if (selectedStatus !== 'all') {
        const currentStatus = sch?.status || 'Upcoming';
        if (currentStatus !== selectedStatus) continue;
      }

      // Date
      if (selectedDate !== 'all') {
        if (!sch?.starting) continue;
        const s = new Date(sch.starting);
        if (isNaN(s.getTime())) continue;
        const key = s.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        if (key !== selectedDate) continue;
      }

      matchTotal++;
      if (sch?.starting) matchScheduled++;
    }

    return { matchTotal, matchScheduled };
  }, [items, scheduleByItemId, selectedPhase, selectedCategory, selectedStage, selectedMode, selectedItemType, selectedStatus, selectedDate]);

  // Reset filters
  const handleResetFilters = () => {
    setSelectedPhase('all');
    setSelectedCategory('all');
    setSelectedStage('all');
    setSelectedMode('all');
    setSelectedItemType('all');
    setSelectedStatus('all');
    setSelectedDate('all');
    setSortBy('time');
    setOrientation('landscape');
  };

  // Build filter options object
  const buildFilterOptions = (): SchedulePdfFilterOptions => ({
    phase: selectedPhase,
    category: selectedCategory,
    stageNumber: selectedStage,
    mode: selectedMode,
    itemType: selectedItemType,
    status: selectedStatus,
    date: selectedDate,
    sortBy,
    orientation
  });

  // Handle PDF Generation (Download or Direct Print)
  const handleProceed = async (type: 'download' | 'print') => {
    setIsGenerating(true);
    setActionType(type);

    try {
      const filters = buildFilterOptions();
      const doc = await generateSchedulePdf({
        items,
        stages,
        schedules,
        filters
      });

      const timestamp = getFilenameTimestamp();
      let filterTag = 'All';
      if (selectedStage !== 'all') {
        filterTag = selectedStage === 'offstage' ? 'Offstage' : `Stage_${selectedStage}`;
      } else if (selectedCategory !== 'all') {
        filterTag = selectedCategory.replace(/[^a-zA-Z0-9_-]/g, '_');
      } else if (selectedDate !== 'all') {
        filterTag = selectedDate;
      }

      const filename = `Wafy_Fest_Schedule_${filterTag}_${timestamp}.pdf`;

      if (type === 'download') {
        doc.save(filename);
        onClose();
      } else {
        // Direct print via Blob URL in new window/tab
        const blob = doc.output('blob');
        const blobUrl = URL.createObjectURL(blob);
        const printWindow = window.open(blobUrl, '_blank');
        if (printWindow) {
          printWindow.focus();
        } else {
          // If popup blocked, fall back to save
          doc.save(filename);
        }
        onClose();
      }
    } catch (err: any) {
      console.error('Failed to generate schedule PDF:', err);
      alert(err.message || 'Error creating schedule PDF document.');
    } finally {
      setIsGenerating(false);
      setActionType(null);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Print & Share Festival Schedule"
      description="Select filters to generate an official formatted PDF schedule timetable for coordinators, stage controllers, and notice boards."
      maxWidth="2xl"
    >
      <div className="space-y-4 pt-2">
        {/* Real-time Preview Counter Bar */}
        <div className="p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
            <span className="text-xs font-heading font-bold text-[var(--text-primary)]">
              Matching Events: <strong className="font-mono text-emerald-400">{matchingStats.matchTotal}</strong> items
            </span>
            <span className="text-[11px] text-[var(--text-muted)] font-mono">
              ({matchingStats.matchScheduled} timed)
            </span>
          </div>

          <button
            type="button"
            onClick={handleResetFilters}
            className="text-xs font-heading font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center gap-1 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Filters</span>
          </button>
        </div>

        {/* Filter Controls Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {/* 1. Category / Phase */}
          <div>
            <label className="block font-heading font-semibold text-[var(--text-secondary)] mb-1 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[var(--f-saffron)]" />
              Category / Phase
            </label>
            <select
              value={selectedCategory}
              onChange={e => setSelectedCategory(e.target.value)}
              className="w-full h-9 px-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--f-saffron)] cursor-pointer"
            >
              <option value="all">All Categories ({categoryOptions.length})</option>
              {categoryOptions.map(cat => (
                <option key={cat} value={cat}>
                  {cat.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>

          {/* 2. Stage / Venue */}
          <div>
            <label className="block font-heading font-semibold text-[var(--text-secondary)] mb-1 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-indigo-400" />
              Stage Auditorium / Venue
            </label>
            <select
              value={selectedStage}
              onChange={e => setSelectedStage(e.target.value)}
              className="w-full h-9 px-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--f-saffron)] cursor-pointer"
            >
              <option value="all">All Stages &amp; Venues ({stages.length})</option>
              {stages.map(st => (
                <option key={st.id} value={String(st.stage_number)}>
                  Stage {st.stage_number}: {st.name} {st.location ? `(${st.location})` : ''}
                </option>
              ))}
              <option value="offstage">Off-Stage &amp; Digital Submission</option>
              <option value="unassigned">Unassigned On-Stage</option>
            </select>
          </div>

          {/* 3. Event Mode */}
          <div>
            <label className="block font-heading font-semibold text-[var(--text-secondary)] mb-1 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              Event Mode
            </label>
            <select
              value={selectedMode}
              onChange={e => setSelectedMode(e.target.value)}
              className="w-full h-9 px-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--f-saffron)] cursor-pointer"
            >
              <option value="all">All Event Modes</option>
              <option value="onstage">On-Stage Events</option>
              <option value="offstage">Off-Stage Events</option>
              <option value="submission">Digital Submission Events</option>
              <option value="screening">Screening Shortlisted Events</option>
            </select>
          </div>

          {/* 4. Single vs Group */}
          <div>
            <label className="block font-heading font-semibold text-[var(--text-secondary)] mb-1 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-rose-400" />
              Participation Type
            </label>
            <select
              value={selectedItemType}
              onChange={e => setSelectedItemType(e.target.value)}
              className="w-full h-9 px-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--f-saffron)] cursor-pointer"
            >
              <option value="all">All Participation Types</option>
              <option value="Single">Individual / Single Events</option>
              <option value="Group">Group Team Events</option>
            </select>
          </div>

          {/* 5. Schedule Date */}
          <div>
            <label className="block font-heading font-semibold text-[var(--text-secondary)] mb-1 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-emerald-400" />
              Scheduled Date
            </label>
            <select
              value={selectedDate}
              onChange={e => setSelectedDate(e.target.value)}
              className="w-full h-9 px-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--f-saffron)] cursor-pointer"
            >
              <option value="all">All Dates ({dateOptions.length} festival days)</option>
              {dateOptions.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {/* 6. Schedule Status */}
          <div>
            <label className="block font-heading font-semibold text-[var(--text-secondary)] mb-1 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-sky-400" />
              Operational Status
            </label>
            <select
              value={selectedStatus}
              onChange={e => setSelectedStatus(e.target.value)}
              className="w-full h-9 px-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--f-saffron)] cursor-pointer"
            >
              <option value="all">All Operational Statuses</option>
              <option value="Upcoming">Upcoming</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Delayed">Delayed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>

          {/* 7. Sort By */}
          <div>
            <label className="block font-heading font-semibold text-[var(--text-secondary)] mb-1 flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              Sort Sequence
            </label>
            <select
              value={sortBy}
              onChange={e => setSortBy(e.target.value as any)}
              className="w-full h-9 px-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--f-saffron)] cursor-pointer"
            >
              <option value="time">Chronological by Scheduled Time</option>
              <option value="stage">Group by Stage &amp; Time</option>
              <option value="code">Event Code (ITM-01...)</option>
              <option value="category">Category / Phase</option>
            </select>
          </div>

          {/* 8. Orientation */}
          <div>
            <label className="block font-heading font-semibold text-[var(--text-secondary)] mb-1 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              Page Orientation
            </label>
            <div className="grid grid-cols-2 gap-2 h-9">
              <button
                type="button"
                onClick={() => setOrientation('landscape')}
                className={`flex items-center justify-center gap-1.5 rounded-xl border text-xs font-heading font-semibold transition-colors cursor-pointer ${
                  orientation === 'landscape'
                    ? 'bg-[var(--f-saffron)]/15 border-[var(--f-saffron)] text-[var(--f-saffron-text)]'
                    : 'bg-[var(--bg-subtle)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>Landscape</span>
                <span className="text-[10px] font-mono opacity-80">(Recommended)</span>
              </button>

              <button
                type="button"
                onClick={() => setOrientation('portrait')}
                className={`flex items-center justify-center gap-1.5 rounded-xl border text-xs font-heading font-semibold transition-colors cursor-pointer ${
                  orientation === 'portrait'
                    ? 'bg-[var(--f-saffron)]/15 border-[var(--f-saffron)] text-[var(--f-saffron-text)]'
                    : 'bg-[var(--bg-subtle)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>Portrait</span>
              </button>
            </div>
          </div>
        </div>

        {/* Informative Note */}
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300 font-sans flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>
            The generated schedule follows the official Wafy Arts Fest typography, emblems, and formatting standards (identical to Admit Cards and Attendance Sheets). It includes page numbering, audit timestamps, and timing allocations.
          </span>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={isGenerating}
            className="text-xs font-semibold cursor-pointer"
          >
            Cancel
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleProceed('print')}
            disabled={isGenerating || matchingStats.matchTotal === 0}
            className="text-xs font-semibold gap-1.5 cursor-pointer border-[var(--border-subtle)] text-[var(--text-primary)]"
            title="Open in new window for direct physical printing"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{isGenerating && actionType === 'print' ? 'Preparing...' : 'Print Preview'}</span>
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={() => handleProceed('download')}
            disabled={isGenerating || matchingStats.matchTotal === 0}
            className="text-xs font-semibold gap-1.5 cursor-pointer bg-[var(--f-saffron)] text-black hover:opacity-90"
            title="Download PDF file"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isGenerating && actionType === 'download' ? 'Generating PDF...' : 'Download Schedule PDF'}</span>
          </Button>
        </div>
      </div>
    </Modal>
  );
}
