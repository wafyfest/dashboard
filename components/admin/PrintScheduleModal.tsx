'use client';

import React, { useState, useMemo } from 'react';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Item,
  Stage,
  Schedule
} from '@/lib/types/fest';
import { generateSchedulePdf, prepareScheduleRows, ScheduleGroupBy, SchedulePdfFilterOptions } from '@/lib/utils/schedulePdf';
import { downloadScheduleExcel } from '@/lib/utils/scheduleExcel';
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
  FileSpreadsheet,
  SlidersHorizontal,
  ChevronDown,
  CheckCircle2,
  AlertCircle,
  CheckSquare,
  Square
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
  // Unique available phases across items
  const availablePhases = useMemo(() => {
    const set = new Set<string>();
    items.forEach(i => {
      const p = (i.phase || i.category || '').trim();
      if (p) set.add(p);
    });
    return Array.from(set).sort();
  }, [items]);

  // Selected phases checkboxes state (all selected by default)
  const [selectedPhases, setSelectedPhases] = useState<string[]>(() => {
    const set = new Set<string>();
    items.forEach(i => {
      const p = (i.phase || i.category || '').trim();
      if (p) set.add(p);
    });
    return Array.from(set).sort();
  });

  const hasInitializedPhasesRef = React.useRef(false);
  React.useEffect(() => {
    if (!hasInitializedPhasesRef.current && availablePhases.length > 0) {
      hasInitializedPhasesRef.current = true;
      setSelectedPhases([...availablePhases]);
    }
  }, [availablePhases]);

  const handleTogglePhase = (phase: string) => {
    setSelectedPhases(prev => {
      if (prev.includes(phase)) {
        return prev.filter(p => p !== phase);
      } else {
        return [...prev, phase];
      }
    });
  };

  const handleSelectAllPhases = () => {
    setSelectedPhases([...availablePhases]);
  };

  const handleDeselectAllPhases = () => {
    setSelectedPhases([]);
  };

  // Filter States
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedSubmission, setSelectedSubmission] = useState<'all' | 'submission_only' | 'non_submission_only'>('all');
  const [includeUnscheduled, setIncludeUnscheduled] = useState<boolean>(false);
  const [selectedStage, setSelectedStage] = useState<string>('all');
  const [selectedMode, setSelectedMode] = useState<string>('all');
  const [selectedItemType, setSelectedItemType] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedDate, setSelectedDate] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'time' | 'stage' | 'code' | 'category'>('time');
  const [groupBy, setGroupBy] = useState<ScheduleGroupBy>('none');
  const [pageBreakPerGroup, setPageBreakPerGroup] = useState<boolean>(false);
  const [orientation, setOrientation] = useState<'landscape' | 'portrait'>('landscape');
  const [includeDraftWatermark, setIncludeDraftWatermark] = useState<boolean>(true);

  // Generation loading state
  const [isGenerating, setIsGenerating] = useState(false);
  const [actionType, setActionType] = useState<'download' | 'print' | 'excel' | null>(null);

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

  // Live matching preview count (shares exact filter logic with PDF & Excel exporters)
  const matchingStats = useMemo(() => {
    if (selectedPhases.length === 0) {
      return { matchTotal: 0, matchScheduled: 0 };
    }
    const matchedRows = prepareScheduleRows({
      items,
      stages,
      schedules,
      filters: {
        phases: selectedPhases,
        category: selectedCategory,
        submissionFilter: selectedSubmission,
        includeUnscheduled,
        stageNumber: selectedStage,
        mode: selectedMode,
        itemType: selectedItemType,
        status: selectedStatus,
        date: selectedDate
      }
    });

    return {
      matchTotal: matchedRows.length,
      matchScheduled: matchedRows.filter(r => r.rawStart !== null).length
    };
  }, [items, stages, schedules, selectedPhases, selectedCategory, selectedSubmission, includeUnscheduled, selectedStage, selectedMode, selectedItemType, selectedStatus, selectedDate]);

  // Reset filters
  const handleResetFilters = () => {
    setSelectedPhases([...availablePhases]);
    setSelectedCategory('all');
    setSelectedSubmission('all');
    setIncludeUnscheduled(false);
    setSelectedStage('all');
    setSelectedMode('all');
    setSelectedItemType('all');
    setSelectedStatus('all');
    setSelectedDate('all');
    setSortBy('time');
    setGroupBy('none');
    setPageBreakPerGroup(false);
    setOrientation('landscape');
    setIncludeDraftWatermark(true);
  };

  // Build filter options object
  const buildFilterOptions = (): SchedulePdfFilterOptions => ({
    phases: selectedPhases,
    category: selectedCategory,
    submissionFilter: selectedSubmission,
    includeUnscheduled,
    stageNumber: selectedStage,
    mode: selectedMode,
    itemType: selectedItemType,
    status: selectedStatus,
    date: selectedDate,
    sortBy: groupBy !== 'none' ? 'time' : sortBy,
    groupBy,
    pageBreakPerGroup: groupBy !== 'none' ? pageBreakPerGroup : false,
    orientation,
    includeDraftWatermark
  });

  // Build shared export filename
  const buildExportFilename = (ext: 'pdf' | 'xlsx'): string => {
    const timestamp = getFilenameTimestamp();
    let filterTag = 'All';
    if (selectedPhases.length > 0 && selectedPhases.length < availablePhases.length) {
      filterTag = selectedPhases.map(p => p.replace(/[^a-zA-Z0-9_-]/g, '')).join('_').slice(0, 30);
    } else if (selectedStage !== 'all') {
      filterTag = selectedStage === 'offstage' ? 'Offstage' : `Stage_${selectedStage}`;
    } else if (selectedCategory !== 'all') {
      filterTag = selectedCategory.replace(/[^a-zA-Z0-9_-]/g, '_');
    } else if (selectedDate !== 'all') {
      filterTag = selectedDate;
    }

    const groupTag = groupBy !== 'none' ? `_By${groupBy.charAt(0).toUpperCase() + groupBy.slice(1)}` : '';
    const draftTag = includeDraftWatermark ? '_DRAFT' : '';
    return `Wafy_Fest_Schedule_${filterTag}${groupTag}${draftTag}_${timestamp}.${ext}`;
  };

  // Handle PDF or Excel Export (Download PDF, Direct Print PDF, or Excel .xlsx)
  const handleProceed = async (type: 'download' | 'print' | 'excel') => {
    setIsGenerating(true);
    setActionType(type);

    try {
      const filters = buildFilterOptions();

      if (type === 'excel') {
        const excelFilename = buildExportFilename('xlsx');
        downloadScheduleExcel({
          items,
          stages,
          schedules,
          filters,
          filename: excelFilename
        });
        onClose();
        return;
      }

      const doc = await generateSchedulePdf({
        items,
        stages,
        schedules,
        filters
      });

      const filename = buildExportFilename('pdf');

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
      console.error('Failed to generate schedule export:', err);
      alert(err.message || 'Error creating schedule export document.');
    } finally {
      setIsGenerating(false);
      setActionType(null);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Print & Export Festival Schedule"
      description="Select filters to generate an official formatted PDF timetable or an Excel (.xlsx) workbook for coordinators, stage controllers, and notice boards."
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

        {/* Phase Checking Section (Multi-Select) */}
        <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[var(--f-saffron)]" />
              <span className="font-heading font-bold text-xs text-[var(--text-primary)]">
                Include Phases in Schedule
              </span>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                {selectedPhases.length} of {availablePhases.length} selected
              </span>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={handleSelectAllPhases}
                className="text-[11px] font-heading font-semibold text-[var(--f-saffron-text)] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <CheckSquare className="w-3 h-3" />
                <span>Select All</span>
              </button>
              <span className="text-[var(--border-subtle)]">|</span>
              <button
                type="button"
                onClick={handleDeselectAllPhases}
                className="text-[11px] font-heading font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center gap-1 cursor-pointer"
              >
                <Square className="w-3 h-3" />
                <span>Clear All</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {availablePhases.map(phase => {
              const isChecked = selectedPhases.includes(phase);
              const phaseItemCount = items.filter(i => {
                const p = (i.phase || i.category || '').toLowerCase().trim();
                const target = phase.toLowerCase().trim();
                return p === target || p.includes(target) || target.includes(p);
              }).length;

              return (
                <label
                  key={phase}
                  className={`flex items-center gap-2.5 p-2.5 rounded-xl border transition-all cursor-pointer select-none ${
                    isChecked
                      ? 'bg-[var(--bg-surface)] border-[var(--f-saffron)] text-[var(--text-primary)] [box-shadow:0_0_0_1px_rgba(245,158,11,0.25)]'
                      : 'bg-[var(--bg-subtle)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[var(--border-medium)] opacity-70'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => handleTogglePhase(phase)}
                    className="w-4 h-4 rounded text-amber-500 focus:ring-amber-500 border-[var(--border-subtle)] cursor-pointer accent-amber-500"
                  />
                  <div className="min-w-0 flex-1 flex items-center justify-between gap-1">
                    <span className="text-xs font-heading font-semibold truncate">
                      {phase.replace(/_/g, ' ')}
                    </span>
                    <span className="text-[10px] font-mono text-[var(--text-muted)] shrink-0">
                      ({phaseItemCount})
                    </span>
                  </div>
                </label>
              );
            })}
          </div>

          {selectedPhases.length === 0 && (
            <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              <span>Please check at least one phase to include in the schedule.</span>
            </div>
          )}
        </div>

        {/* Filter Controls Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {/* 1. Category Sub-Filter */}
          <div>
            <label className="block font-heading font-semibold text-[var(--text-secondary)] mb-1 flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-[var(--f-saffron)]" />
              Category Sub-Filter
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

          {/* 3. Submission / Non-Submission Filter */}
          <div>
            <label className="block font-heading font-semibold text-[var(--text-secondary)] mb-1 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              Submission Type
            </label>
            <select
              value={selectedSubmission}
              onChange={e => setSelectedSubmission(e.target.value as any)}
              className="w-full h-9 px-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--f-saffron)] cursor-pointer"
            >
              <option value="all">All Events (Submission &amp; Live)</option>
              <option value="submission_only">Submission Events Only (Digital / Uploads)</option>
              <option value="non_submission_only">Non-Submission Events Only (Live / Stage)</option>
            </select>
          </div>

          {/* 4. Event Mode */}
          <div>
            <label className="block font-heading font-semibold text-[var(--text-secondary)] mb-1 flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              Event Mode (Stage / Off-Stage)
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

          {/* 7. Group By */}
          <div>
            <label className="block font-heading font-semibold text-[var(--text-secondary)] mb-1 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-amber-400" />
              Group By Section
            </label>
            <select
              value={groupBy}
              onChange={e => setGroupBy(e.target.value as ScheduleGroupBy)}
              className="w-full h-9 px-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--f-saffron)] cursor-pointer"
            >
              <option value="none">No Grouping (Sorted by Date &amp; Time)</option>
              <option value="day">Group by Day / Date (AM before PM)</option>
              <option value="stage">Group by Stage / Venue → Day (AM before PM)</option>
              <option value="phase">Group by Phase (Date &amp; Time)</option>
              <option value="category">Group by Category (Date &amp; Time)</option>
              <option value="mode">Group by Event Mode (Date &amp; Time)</option>
            </select>
          </div>

          {/* 8. Sort By */}
          <div>
            <label className="block font-heading font-semibold text-[var(--text-secondary)] mb-1 flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              Sort Sequence
            </label>
            {groupBy !== 'none' ? (
              <div className="w-full h-9 px-3 rounded-xl bg-[var(--bg-subtle)]/60 border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] flex items-center justify-between">
                <span>Date &amp; Time — AM before PM (inside group)</span>
                <span className="text-[10px] font-mono text-emerald-500 font-semibold">Auto</span>
              </div>
            ) : (
              <select
                value={sortBy}
                onChange={e => setSortBy(e.target.value as any)}
                className="w-full h-9 px-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--f-saffron)] cursor-pointer"
              >
                <option value="time">Chronological by Date &amp; Time (AM before PM)</option>
                <option value="stage">Stage Number, then Date &amp; Time</option>
                <option value="code">Event Code (ITM-01...)</option>
                <option value="category">Category / Phase, then Date &amp; Time</option>
              </select>
            )}
          </div>

          {/* 9. Orientation */}
          <div className="sm:col-span-2">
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

        {/* Watermark & Unscheduled Marking Options */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {/* Watermark Option */}
          <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center justify-between transition-colors">
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                id="draft-watermark-checkbox"
                checked={includeDraftWatermark}
                onChange={e => setIncludeDraftWatermark(e.target.checked)}
                className="w-4 h-4 rounded text-rose-600 focus:ring-rose-500 border-[var(--border-subtle)] cursor-pointer accent-rose-600"
              />
              <label htmlFor="draft-watermark-checkbox" className="cursor-pointer select-none">
                <span className="block font-heading font-semibold text-xs text-[var(--text-primary)] flex items-center gap-1.5">
                  Add DRAFT Watermark
                </span>
                <span className="block text-[11px] text-[var(--text-muted)] font-sans">
                  Overlays diagonal watermark with 70% transparency
                </span>
              </label>
            </div>
            {includeDraftWatermark && (
              <Badge variant="outline" className="text-[10px] font-mono border-rose-500/40 text-rose-400 bg-rose-500/10 shrink-0">
                70% Transp.
              </Badge>
            )}
          </div>

          {/* Show / Hide Events Without Schedule */}
          <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center justify-between transition-colors">
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                id="include-unscheduled-checkbox"
                checked={includeUnscheduled}
                onChange={e => setIncludeUnscheduled(e.target.checked)}
                className="w-4 h-4 rounded text-amber-500 focus:ring-amber-500 border-[var(--border-subtle)] cursor-pointer accent-amber-500"
              />
              <label htmlFor="include-unscheduled-checkbox" className="cursor-pointer select-none">
                <span className="block font-heading font-semibold text-xs text-[var(--text-primary)] flex items-center gap-1.5">
                  Include Unscheduled (TBD)
                </span>
                <span className="block text-[11px] text-[var(--text-muted)] font-sans">
                  {includeUnscheduled ? 'Showing all events (including TBD)' : 'Hiding events without schedule'}
                </span>
              </label>
            </div>
            <Badge
              variant="outline"
              className={`text-[10px] font-mono shrink-0 ${
                includeUnscheduled
                  ? 'border-amber-500/40 text-amber-400 bg-amber-500/10'
                  : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
              }`}
            >
              {includeUnscheduled ? 'Show TBD' : 'Scheduled Only'}
            </Badge>
          </div>
        </div>

        {/* Page Break Per Group Option (shown when grouped) */}
        {groupBy !== 'none' && (
          <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center justify-between transition-colors">
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                id="page-break-per-group-checkbox"
                checked={pageBreakPerGroup}
                onChange={e => setPageBreakPerGroup(e.target.checked)}
                className="w-4 h-4 rounded text-amber-500 focus:ring-amber-500 border-[var(--border-subtle)] cursor-pointer accent-amber-500"
              />
              <label htmlFor="page-break-per-group-checkbox" className="cursor-pointer select-none">
                <span className="block font-heading font-semibold text-xs text-[var(--text-primary)]">
                  Start Each Group on a New PDF Page
                </span>
                <span className="block text-[11px] text-[var(--text-muted)] font-sans">
                  Useful when printing separate sheets per {groupBy === 'day' ? 'day' : groupBy === 'stage' ? 'stage' : groupBy}
                </span>
              </label>
            </div>
            <Badge
              variant="outline"
              className={`text-[10px] font-mono shrink-0 ${
                pageBreakPerGroup
                  ? 'border-amber-500/40 text-amber-400 bg-amber-500/10'
                  : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
              }`}
            >
              {pageBreakPerGroup ? '1 Group / Page+' : 'Continuous'}
            </Badge>
          </div>
        )}

        {/* Informative Note */}
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300 font-sans flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>
            The generated schedule follows the official Wafy Arts Fest typography, emblems, and formatting standards (identical to Admit Cards and Attendance Sheets). It includes page numbering, audit timestamps, and timing allocations.
          </span>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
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
            onClick={() => handleProceed('excel')}
            disabled={isGenerating || matchingStats.matchTotal === 0 || selectedPhases.length === 0}
            className="text-xs font-semibold gap-1.5 cursor-pointer border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10 hover:border-emerald-500/70"
            title="Download filtered schedule as an Excel (.xlsx) spreadsheet"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>{isGenerating && actionType === 'excel' ? 'Exporting Excel...' : 'Export Excel (.xlsx)'}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleProceed('print')}
            disabled={isGenerating || matchingStats.matchTotal === 0 || selectedPhases.length === 0}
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
            disabled={isGenerating || matchingStats.matchTotal === 0 || selectedPhases.length === 0}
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
