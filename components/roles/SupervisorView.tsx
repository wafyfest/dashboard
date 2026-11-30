'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/components/ui/table';
import {
  Badge,
  CategoryBadge,
  StageStatusBadge,
  ItemModeBadge,
} from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  FileText,
  Calendar,
  Clock,
  Search,
  Maximize2,
  Minimize2,
  RefreshCw,
  MapPin,
  Sparkles,
  Timer,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  LayoutGrid,
  Layers,
} from 'lucide-react';
import {
  Topic,
  Schedule,
  Stage,
  isTopicOuted,
  isSubmissionEvent,
  isScreeningEvent,
  getEffectiveStageMode,
} from '@/lib/types/fest';
import { festService } from '@/lib/services/festService';
import { formatIstDisplay } from '@/lib/utils/istDate';
import { useFest } from '@/lib/context/FestContext';

export type SupervisorTab = 'topics' | 'schedule';

interface SupervisorViewProps {
  activeTab?: SupervisorTab;
  onTabChange?: (tab: SupervisorTab) => void;
}

function formatDurationMs(diffMs: number): string {
  if (diffMs <= 0) return '0s';
  const totalSecs = Math.floor(diffMs / 1000);
  const hours = Math.floor(totalSecs / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  if (hours > 0) return `${hours}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function formatRemainingCountdown(closingIso: string, now: Date): string {
  const closing = new Date(closingIso);
  if (isNaN(closing.getTime())) return '';
  const diffMs = closing.getTime() - now.getTime();
  if (diffMs <= 0) return 'Expired';
  return formatDurationMs(diffMs);
}

function getScheduleTimingState(
  sch: Schedule | null | undefined,
  now: Date
): { state: 'upcoming' | 'active' | 'ended'; label: string } | null {
  if (!sch) return null;
  const startRaw = sch.scheduled_start || sch.starting;
  const endRaw = sch.ending;
  const startMs = startRaw ? new Date(startRaw).getTime() : NaN;
  const endMs = endRaw ? new Date(endRaw).getTime() : NaN;
  const nowMs = now.getTime();

  if (!isNaN(startMs) && nowMs < startMs) {
    return { state: 'upcoming', label: `Starts in ${formatDurationMs(startMs - nowMs)}` };
  }
  if (!isNaN(endMs)) {
    if (nowMs < endMs) {
      return { state: 'active', label: `${formatDurationMs(endMs - nowMs)} left` };
    }
    return { state: 'ended', label: 'Ended' };
  }
  if (!isNaN(startMs) && nowMs >= startMs) {
    return { state: 'active', label: 'In Progress' };
  }
  return null;
}

function formatShortTime(iso: string): string {
  return formatIstDisplay(iso, { showTimeOnly: true, includeTzLabel: false });
}

function formatPresentationWindow(sch?: Schedule | null): string {
  if (!sch) return 'Schedule TBD';
  const startRaw = sch.scheduled_start || sch.starting;
  const endRaw = sch.ending;
  if (!startRaw) return 'Schedule TBD';
  const startStr = formatShortTime(startRaw);
  if (endRaw) {
    const endStr = formatShortTime(endRaw);
    return `${startStr} – ${endStr}`;
  }
  return startStr;
}

function getFitGridDimensions(count: number): { cols: number; rows: number } {
  if (count <= 1) return { cols: 1, rows: 1 };
  if (count === 2) return { cols: 2, rows: 1 };
  if (count <= 4) return { cols: 2, rows: 2 };
  if (count <= 6) return { cols: 3, rows: 2 };
  if (count <= 8) return { cols: 4, rows: 2 };
  if (count === 9) return { cols: 3, rows: 3 };
  if (count <= 12) return { cols: 4, rows: 3 };
  if (count <= 16) return { cols: 4, rows: 4 };
  const cols = 5;
  const rows = Math.ceil(count / cols);
  return { cols, rows };
}

const FS_PAGE_SIZE = 6;

export function SupervisorView({
  activeTab: controlledTab,
  onTabChange,
}: SupervisorViewProps = {}) {
  const { refreshKey } = useFest();
  const [internalTab, setInternalTab] = useState<SupervisorTab>('topics');
  const activeTab = controlledTab ?? internalTab;
  const setActiveTab = (tab: SupervisorTab) => {
    if (onTabChange) {
      onTabChange(tab);
    } else {
      setInternalTab(tab);
    }
  };

  const [topics, setTopics] = useState<Topic[]>(() => festService.getTopics());
  const [isSyncing, setIsSyncing] = useState(false);
  const [currentTime, setCurrentTime] = useState<Date>(() => new Date());
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [fsLayoutMode, setFsLayoutMode] = useState<'fit' | 'paged'>('fit');
  const [fsPage, setFsPage] = useState(0);
  const [fsAutoRotate, setFsAutoRotate] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPhases, setSelectedPhases] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const togglePhase = (phase: string) => {
    setSelectedPhases(prev =>
      prev.includes(phase) ? prev.filter(p => p !== phase) : [...prev, phase]
    );
  };

  // 1-second live clock for IST display, countdowns, and automatic topic release/expiry
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Load topics & subscribe to realtime changes
  const loadTopics = useCallback(async (showIndicator = false, force = false) => {
    if (showIndicator) setIsSyncing(true);
    try {
      const fresh = await festService.fetchAllTopics(force);
      setTopics(fresh);
    } catch (err) {
      console.warn('Failed to fetch topics in supervisor portal:', err);
    } finally {
      if (showIndicator) setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    loadTopics();
    const unsub = festService.subscribeToTopicsChanges(() => {
      loadTopics(false, true);
    });
    return () => {
      unsub();
    };
  }, [loadTopics, refreshKey]);

  // Sync full-screen state with browser fullscreen API + Escape key
  useEffect(() => {
    const handleFsChange = () => {
      if (!document.fullscreenElement && isFullScreen) {
        // Keep overlay if user didn't press Esc, or close if browser exited fullscreen
        setIsFullScreen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullScreen) {
        setIsFullScreen(false);
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFullScreen]);

  const enterFullScreen = async () => {
    setIsFullScreen(true);
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Fallback: fixed full-viewport overlay still renders cleanly
    }
  };

  const exitFullScreen = async () => {
    setIsFullScreen(false);
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore
    }
  };

  const schedules = useMemo(() => festService.getSchedules(), [refreshKey]);
  const stages = useMemo(() => festService.getStages(), [refreshKey]);

  const stageMap = useMemo(() => {
    const map = new Map<string, Stage>();
    stages.forEach(st => {
      map.set(String(st.id), st);
      map.set(`num-${st.stage_number}`, st);
    });
    return map;
  }, [stages]);

  const scheduleByItemId = useMemo(() => {
    const map = new Map<number, Schedule>();
    schedules.forEach(sch => {
      const resolvedStage =
        sch.stage ||
        (sch.stage_id ? stageMap.get(String(sch.stage_id)) : undefined) ||
        (sch.stage_number ? stageMap.get(`num-${sch.stage_number}`) : undefined);
      map.set(Number(sch.item_id), {
        ...sch,
        stage: resolvedStage,
      });
    });
    return map;
  }, [schedules, stageMap]);

  // Active time-bounded topics for off-stage events whose schedule has started (and not ended)
  const activeTopics = useMemo(() => {
    return topics
      .filter(
        t =>
          isTopicOuted(t, currentTime) &&
          t.item &&
          getEffectiveStageMode(t.item) === 'offstage'
      )
      .map(t => ({
        topic: t,
        schedule: scheduleByItemId.get(Number(t.item_id)) || null,
      }))
      .filter(({ schedule }) => {
        if (!schedule || schedule.status === 'Ended') return false;
        const timing = getScheduleTimingState(schedule, currentTime);
        return timing?.state === 'active' || schedule.status === 'On_Going';
      });
  }, [topics, currentTime, scheduleByItemId]);

  const activeTopicByItemId = useMemo(() => {
    const map = new Map<number, Topic>();
    activeTopics.forEach(({ topic }) => {
      map.set(Number(topic.item_id), topic);
    });
    return map;
  }, [activeTopics]);

  const availablePhases = useMemo(() => {
    const set = new Set<string>();
    schedules.forEach(s => {
      if (s.item?.phase) set.add(s.item.phase);
    });
    activeTopics.forEach(({ topic }) => {
      if (topic.item?.phase) set.add(topic.item.phase);
    });
    return Array.from(set).sort();
  }, [schedules, activeTopics]);

  const filteredTopics = useMemo(() => {
    return activeTopics.filter(({ topic, schedule }) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const nameEng = (topic.item?.name_eng || '').toLowerCase();
        const nameMal = (topic.item?.name_mal || '').toLowerCase();
        const itemCode = (topic.item?.item_code || '').toLowerCase();
        const topicTxt = (topic.topic || '').toLowerCase();
        const stageName = (schedule?.stage?.name || '').toLowerCase();
        if (
          !nameEng.includes(q) &&
          !nameMal.includes(q) &&
          !itemCode.includes(q) &&
          !topicTxt.includes(q) &&
          !stageName.includes(q)
        ) {
          return false;
        }
      }
      if (selectedPhases.length > 0) {
        const itemPhase = (topic.item?.phase || '').toLowerCase();
        if (!selectedPhases.some(p => p.toLowerCase() === itemPhase)) return false;
      }
      return true;
    });
  }, [activeTopics, searchQuery, selectedPhases]);

  const filteredSchedules = useMemo(() => {
    return schedules
      .filter(sch => sch.item && getEffectiveStageMode(sch.item) === 'offstage')
      .map(sch => ({
        ...sch,
        stage:
          sch.stage ||
          (sch.stage_id ? stageMap.get(String(sch.stage_id)) : undefined) ||
          (sch.stage_number ? stageMap.get(`num-${sch.stage_number}`) : undefined),
      }))
      .filter(sch => {
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const nameEng = (sch.item?.name_eng || sch.item?.name || '').toLowerCase();
          const code = (sch.item?.item_code || sch.item?.code || '').toLowerCase();
          const stageName = (sch.stage?.name || '').toLowerCase();
          if (!nameEng.includes(q) && !code.includes(q) && !stageName.includes(q)) {
            return false;
          }
        }
        if (selectedPhases.length > 0) {
          const itemPhase = (sch.item?.phase || '').toLowerCase();
          if (!selectedPhases.some(p => p.toLowerCase() === itemPhase)) return false;
        }
        if (statusFilter !== 'all' && sch.status !== statusFilter) {
          return false;
        }
        return true;
      });
  }, [schedules, stageMap, searchQuery, selectedPhases, statusFilter]);

  const liveClockTime = useMemo(() => {
    return currentTime.toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  }, [currentTime]);

  const liveClockDate = useMemo(() => {
    return currentTime.toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }, [currentTime]);

  const fsTotalPages = Math.max(1, Math.ceil(filteredTopics.length / FS_PAGE_SIZE));

  // Clamp page index when topic count changes
  useEffect(() => {
    if (fsPage >= fsTotalPages) {
      setFsPage(0);
    }
  }, [fsPage, fsTotalPages]);

  // Auto-rotate pages in paged mode every 10 seconds
  useEffect(() => {
    if (!isFullScreen || fsLayoutMode !== 'paged' || !fsAutoRotate || fsTotalPages <= 1) {
      return;
    }
    const id = setInterval(() => {
      setFsPage(prev => (prev + 1) % fsTotalPages);
    }, 10_000);
    return () => clearInterval(id);
  }, [isFullScreen, fsLayoutMode, fsAutoRotate, fsTotalPages]);

  const fsDisplayedTopics = useMemo(() => {
    if (fsLayoutMode === 'fit') return filteredTopics;
    const start = fsPage * FS_PAGE_SIZE;
    return filteredTopics.slice(start, start + FS_PAGE_SIZE);
  }, [filteredTopics, fsLayoutMode, fsPage]);

  const fsGridDims = useMemo(() => {
    if (fsLayoutMode === 'paged') {
      return getFitGridDimensions(Math.min(FS_PAGE_SIZE, fsDisplayedTopics.length));
    }
    return getFitGridDimensions(fsDisplayedTopics.length);
  }, [fsLayoutMode, fsDisplayedTopics.length]);

  const isCompactFs = fsDisplayedTopics.length > 4;

  const fsTopicTextSizeClass = useMemo(() => {
    const count = fsDisplayedTopics.length;
    if (count <= 2) return 'text-3xl sm:text-4xl';
    if (count <= 4) return 'text-2xl sm:text-3xl';
    if (count <= 6) return 'text-xl sm:text-2xl';
    if (count <= 12) return 'text-lg sm:text-xl';
    return 'text-base sm:text-lg';
  }, [fsDisplayedTopics.length]);

  return (
    <div className="space-y-6">
      {/* Full-Screen Topics Presentation Overlay (portaled above sidebar & header) */}
      {isFullScreen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[9999] h-screen w-screen bg-[var(--bg-page)] text-[var(--text-primary)] flex flex-col overflow-hidden">
            {/* Top Bar */}
            <header className="px-4 sm:px-6 py-3 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-[var(--f-saffron)]">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-lg sm:text-xl font-heading font-black tracking-tight">
                      Live Off-Stage Topics
                    </h1>
                    <Badge variant="saffron" size="sm">
                      {filteredTopics.length} Active
                    </Badge>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Presentation Schedule &amp; Time-Bounded Topics
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
                {/* Layout Mode Toggle: Fit All vs Paged Auto-Rotate */}
                <div className="inline-flex items-center rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setFsLayoutMode('fit')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      fsLayoutMode === 'fit'
                        ? 'bg-[var(--f-saffron)] text-black'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                    title="Fit all active topics on one screen without scrolling"
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    Fit All
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFsLayoutMode('paged');
                      setFsPage(0);
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      fsLayoutMode === 'paged'
                        ? 'bg-[var(--f-saffron)] text-black'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                    title="Show 6 topics per screen with auto-rotate"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    Paged
                  </button>
                </div>

                {/* Paged Controls */}
                {fsLayoutMode === 'paged' && fsTotalPages > 1 && (
                  <div className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] px-2 py-1">
                    <button
                      type="button"
                      onClick={() => setFsPage(prev => (prev - 1 + fsTotalPages) % fsTotalPages)}
                      className="p-1 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
                      title="Previous page"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="text-xs font-mono font-bold px-1.5 tabular-nums">
                      {fsPage + 1}/{fsTotalPages}
                    </span>
                    <button
                      type="button"
                      onClick={() => setFsPage(prev => (prev + 1) % fsTotalPages)}
                      className="p-1 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
                      title="Next page"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setFsAutoRotate(prev => !prev)}
                      className="p-1 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--f-saffron)]"
                      title={fsAutoRotate ? 'Pause auto-rotate' : 'Resume auto-rotate'}
                    >
                      {fsAutoRotate ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                )}

                {/* Multi-select Phase Filter in Full Screen */}
                {availablePhases.length > 0 && (
                  <div className="inline-flex items-center gap-1 flex-wrap rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] p-1">
                    <button
                      type="button"
                      onClick={() => setSelectedPhases([])}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                        selectedPhases.length === 0
                          ? 'bg-[var(--f-saffron)] text-black'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      All
                    </button>
                    {availablePhases.map(ph => {
                      const isSelected = selectedPhases.includes(ph);
                      return (
                        <button
                          key={ph}
                          type="button"
                          onClick={() => togglePhase(ph)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                            isSelected
                              ? 'bg-[var(--f-saffron)] text-black'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {ph}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Live IST Clock */}
                <div className="px-3.5 py-1.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-right">
                  <div className="text-base sm:text-xl font-mono font-black text-[var(--f-saffron)] tabular-nums leading-none">
                    {liveClockTime}
                  </div>
                  <div className="text-[10px] font-mono text-[var(--text-muted)] mt-0.5">
                    {liveClockDate} (IST)
                  </div>
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={exitFullScreen}
                  className="gap-1.5"
                >
                  <Minimize2 className="w-4 h-4" />
                  Exit
                </Button>
              </div>
            </header>

            {/* Full-Screen Fit-to-Viewport Grid */}
            <main className="flex-1 min-h-0 p-3 sm:p-4 overflow-y-auto md:overflow-hidden">
              {fsDisplayedTopics.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-3">
                  <FileText className="w-12 h-12 text-[var(--text-muted)] opacity-40" />
                  <h2 className="text-xl font-heading font-bold text-[var(--text-secondary)]">
                    No Active Topics Right Now
                  </h2>
                  <p className="text-sm text-[var(--text-muted)]">
                    Topics will appear here automatically when their release time arrives and remain visible until their closing time.
                  </p>
                </div>
              ) : (
                <div
                  className="grid gap-3 sm:gap-4 h-full w-full"
                  style={{
                    gridTemplateColumns: `repeat(${fsGridDims.cols}, minmax(0, 1fr))`,
                    gridTemplateRows: `repeat(${fsGridDims.rows}, minmax(0, 1fr))`,
                  }}
                >
                  {fsDisplayedTopics.map(({ topic, schedule }) => {
                    const presentationTime = formatPresentationWindow(schedule);
                    const scheduleTiming = getScheduleTimingState(schedule, currentTime);
                    const countdown = topic.closing_time
                      ? formatRemainingCountdown(topic.closing_time, currentTime)
                      : null;

                    return (
                      <div
                        key={topic.id}
                        className={`min-h-0 overflow-hidden rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] border-t-4 border-t-[var(--f-saffron)] ${
                          isCompactFs ? 'p-3 sm:p-3.5 gap-2' : 'p-4 sm:p-5 gap-3'
                        } flex flex-col justify-between [box-shadow:var(--shadow-card),var(--glass-highlight)]`}
                      >
                        {/* Top Remaining Time Banner */}
                        {scheduleTiming && (
                          <div
                            className={`px-3 py-1.5 rounded-xl border flex items-center justify-between gap-2 shrink-0 ${
                              scheduleTiming.state === 'active'
                                ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                                : scheduleTiming.state === 'upcoming'
                                ? 'bg-blue-500/10 border-blue-500/30 text-blue-700 dark:text-blue-300'
                                : 'bg-[var(--bg-subtle)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 font-mono font-black text-sm sm:text-base tabular-nums truncate">
                              <Clock className="w-4 h-4 shrink-0" />
                              <span>{scheduleTiming.label}</span>
                            </div>
                            <span className="font-mono text-[11px] font-semibold tabular-nums shrink-0 opacity-90">
                              {presentationTime}
                            </span>
                          </div>
                        )}

                        {/* Top Header & Event Name */}
                        <div className="min-h-0 flex flex-col gap-1.5 flex-1">
                          <div className="flex items-center justify-between gap-1.5 flex-wrap shrink-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-lg bg-amber-500/15 text-[var(--f-saffron-text)] border border-amber-500/30">
                                {topic.item?.item_code || `ITM-${topic.item_id}`}
                              </span>
                              {(topic.item?.phase || topic.item?.category) && (
                                <CategoryBadge
                                  category={topic.item.phase || topic.item.category}
                                  size="sm"
                                />
                              )}
                            </div>
                            {schedule?.status && <StageStatusBadge status={schedule.status} />}
                          </div>

                          <div className="shrink-0">
                            <h2
                              className={`${
                                isCompactFs ? 'text-sm sm:text-base' : 'text-base sm:text-lg'
                              } font-heading font-bold text-[var(--text-primary)] leading-tight truncate`}
                              title={topic.item?.name_eng || `Subject #${topic.item_id}`}
                            >
                              {topic.item?.name_eng || `Subject #${topic.item_id}`}
                            </h2>
                            {topic.item?.name_mal && (
                              <p className="text-[11px] text-[var(--text-muted)] font-malayalam truncate">
                                {topic.item.name_mal}
                              </p>
                            )}
                          </div>

                          {/* Topic Box */}
                          <div
                            className={`flex-1 min-h-0 flex flex-col ${
                              isCompactFs ? 'p-3' : 'p-4'
                            } rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] overflow-y-auto`}
                          >
                            <div className="text-[10px] uppercase tracking-wider font-mono text-[var(--text-muted)] mb-1 shrink-0">
                              Topic / Prompt
                            </div>
                            <p
                              className={`my-auto ${fsTopicTextSizeClass} font-heading font-extrabold text-[var(--text-primary)] leading-snug whitespace-pre-wrap break-words`}
                            >
                              {topic.topic || topic.item?.name_eng || `Subject #${topic.item_id}`}
                            </p>
                          </div>
                        </div>

                        {/* Presentation Time Footer */}
                        <div className="pt-2 border-t border-[var(--border-subtle)] text-xs shrink-0">
                          <div className="px-2.5 py-2 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center justify-between gap-2 min-w-0">
                            <div className="flex items-center gap-1.5 text-[10px] uppercase font-mono text-[var(--text-muted)] shrink-0">
                              <Clock className="w-3.5 h-3.5 text-[var(--f-saffron)] shrink-0" />
                              <span>Presentation</span>
                            </div>
                            <div className="font-mono font-bold text-xs sm:text-sm text-[var(--text-primary)] tabular-nums truncate">
                              {presentationTime}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </main>
          </div>,
          document.body
        )}

      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] [box-shadow:var(--shadow-card),var(--glass-highlight)]">
        <div className="flex items-start gap-3.5">
          <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[var(--f-saffron)] shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-heading font-extrabold text-[var(--text-primary)]">
                Supervisor Control &amp; Topics Console
              </h2>
              <Badge variant="saffron" size="sm">
                {activeTopics.length} Active Topics
              </Badge>
            </div>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Time-bounded off-stage topics linked with presentation schedules, live IST clock, and full off-stage schedule.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="px-3 py-1.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] font-mono text-xs font-bold text-[var(--f-saffron)] tabular-nums">
            {liveClockTime} IST
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadTopics(true, true)}
            disabled={isSyncing}
            className="gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            Sync
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={enterFullScreen}
            className="gap-1.5"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            Full Screen Topics
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <Card className="[box-shadow:var(--shadow-card),var(--glass-highlight)]">
        <CardContent className="pt-5">
          <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                placeholder="Search by event name, code, stage, or topic..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-xs rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--f-saffron)]"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {availablePhases.length > 0 && (
                <div className="inline-flex items-center gap-1 flex-wrap rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] p-1">
                  <button
                    type="button"
                    onClick={() => setSelectedPhases([])}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                      selectedPhases.length === 0
                        ? 'bg-[var(--f-saffron)] text-black'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    All Phases
                  </button>
                  {availablePhases.map(ph => {
                    const isSelected = selectedPhases.includes(ph);
                    return (
                      <button
                        key={ph}
                        type="button"
                        onClick={() => togglePhase(ph)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                          isSelected
                            ? 'bg-[var(--f-saffron)] text-black'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {ph}
                      </button>
                    );
                  })}
                </div>
              )}

              {activeTab === 'schedule' && (
                <select
                  value={statusFilter}
                  onChange={e => setStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--f-saffron)]"
                >
                  <option value="all">All Statuses</option>
                  <option value="Upcoming">Upcoming</option>
                  <option value="Next_Item">Next Item</option>
                  <option value="Starting_Soon">Starting Soon</option>
                  <option value="On_Going">On Going</option>
                  <option value="Ended">Ended</option>
                </select>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tab Content: Active Topics */}
      {activeTab === 'topics' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredTopics.length === 0 ? (
            <Card className="md:col-span-2 [box-shadow:var(--shadow-card),var(--glass-highlight)]">
              <CardContent className="py-12 text-center space-y-2">
                <FileText className="w-8 h-8 mx-auto opacity-40 text-[var(--text-muted)]" />
                <p className="text-sm font-heading font-semibold text-[var(--text-secondary)]">
                  No active topics match your current filter.
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Topics appear automatically at their scheduled outing time and hide after their closing time.
                </p>
              </CardContent>
            </Card>
          ) : (
            filteredTopics.map(({ topic, schedule }) => {
              const presentationTime = formatPresentationWindow(schedule);
              const scheduleTiming = getScheduleTimingState(schedule, currentTime);
              const countdown = topic.closing_time
                ? formatRemainingCountdown(topic.closing_time, currentTime)
                : null;

              return (
                <Card
                  key={topic.id}
                  className="[box-shadow:var(--shadow-card),var(--glass-highlight)] border-t-2 border-t-[var(--f-saffron)]/70 flex flex-col justify-between"
                >
                  <CardHeader className="flex flex-col items-stretch gap-2 pb-3">
                    {scheduleTiming && (
                      <div
                        className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 ${
                          scheduleTiming.state === 'active'
                            ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                            : scheduleTiming.state === 'upcoming'
                            ? 'bg-blue-500/10 border-blue-500/30 text-blue-700 dark:text-blue-300'
                            : 'bg-[var(--bg-subtle)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-mono font-black text-sm sm:text-base tabular-nums">
                          <Clock className="w-4 h-4 shrink-0" />
                          <span>{scheduleTiming.label}</span>
                        </div>
                        <span className="font-mono text-xs font-semibold tabular-nums opacity-90">
                          {presentationTime}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[var(--bg-subtle)] border border-[var(--border-subtle)]">
                          {topic.item?.item_code || `ITM-${topic.item_id}`}
                        </span>
                        {(topic.item?.phase || topic.item?.category) && (
                          <CategoryBadge
                            category={topic.item.phase || topic.item.category}
                            size="sm"
                          />
                        )}
                      </div>
                      {schedule?.status && <StageStatusBadge status={schedule.status} />}
                    </div>
                    <div>
                      <CardTitle className="text-base sm:text-lg font-heading font-bold">
                        {topic.item?.name_eng || `Subject #${topic.item_id}`}
                      </CardTitle>
                      {topic.item?.name_mal && (
                        <CardDescription className="font-malayalam text-xs">
                          {topic.item.name_mal}
                        </CardDescription>
                      )}
                    </div>
                  </CardHeader>

                  <CardContent className="flex-1 flex flex-col justify-between gap-3">
                    <div className="flex-1 flex flex-col justify-center p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)]">
                      <div className="text-[10px] uppercase tracking-wider font-mono text-[var(--text-muted)] mb-1.5">
                        Topic / Prompt
                      </div>
                      <p className="text-lg sm:text-xl font-heading font-extrabold text-[var(--text-primary)] leading-snug whitespace-pre-wrap break-words">
                        {topic.topic || topic.item?.name_eng || `Subject #${topic.item_id}`}
                      </p>
                    </div>

                    <div className="p-2.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs">
                      <div className="text-[10px] uppercase font-mono text-[var(--text-muted)] flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-[var(--f-saffron)]" />
                        Presentation Time
                      </div>
                      <div className="text-right">
                        <div className="font-mono font-bold text-[var(--text-primary)] tabular-nums">
                          {presentationTime}
                        </div>
                        {schedule?.stage?.name && (
                          <div className="text-[11px] text-[var(--text-secondary)]">
                            {schedule.stage.name}
                          </div>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      )}

      {/* Tab Content: Full Schedule */}
      {activeTab === 'schedule' && (
        <Card className="[box-shadow:var(--shadow-card),var(--glass-highlight)]">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg sm:text-xl font-heading font-bold">
              Full Off-Stage Schedule
            </CardTitle>
            <CardDescription className="text-xs sm:text-sm">
              Complete schedule for all off-stage events, with active topic indicators
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table containerClassName="rounded-xl border border-[var(--border-subtle)] overflow-x-auto">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[30%]">Event</TableHead>
                  <TableHead className="whitespace-nowrap">Stage / Venue</TableHead>
                  <TableHead className="whitespace-nowrap">Presentation Time</TableHead>
                  <TableHead className="whitespace-nowrap">Status</TableHead>
                  <TableHead className="whitespace-nowrap">Active Topic</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSchedules.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-12 text-xs text-[var(--text-muted)]">
                      <Calendar className="w-8 h-8 mx-auto mb-2 opacity-40" />
                      No scheduled events match your filters.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredSchedules.map(sch => {
                    const activeTopic = activeTopicByItemId.get(Number(sch.item_id));
                    const scheduleTiming = getScheduleTimingState(sch, currentTime);
                    return (
                      <TableRow key={sch.id}>
                        <TableCell>
                          <div className="font-heading font-bold text-xs sm:text-sm text-[var(--text-primary)]">
                            {sch.item?.name_eng || sch.item?.name || `Event #${sch.item_id}`}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            <span className="text-[10px] font-mono font-semibold text-[var(--f-saffron-text)]">
                              {sch.item?.item_code || sch.item?.code}
                            </span>
                            {sch.item?.mode && (
                              <ItemModeBadge
                                mode={sch.item.mode}
                                isSubmission={isSubmissionEvent(sch.item)}
                                isScreening={isScreeningEvent(sch.item)}
                                size="sm"
                              />
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="font-heading font-semibold text-xs sm:text-sm text-[var(--text-primary)]">
                            {sch.stage?.name || (isSubmissionEvent(sch.item) ? 'Digital Submission' : 'Off-Stage')}
                          </div>
                          <span className="text-[11px] text-[var(--text-secondary)]">
                            {sch.stage?.location || 'Venue TBD'}
                          </span>
                        </TableCell>
                        <TableCell className="font-mono font-semibold text-xs sm:text-sm text-[var(--text-secondary)] tabular-nums">
                          <div>{formatPresentationWindow(sch)}</div>
                          {scheduleTiming && (
                            <div
                              className={`text-[11px] font-bold mt-0.5 ${
                                scheduleTiming.state === 'active'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : scheduleTiming.state === 'upcoming'
                                  ? 'text-blue-600 dark:text-blue-400'
                                  : 'text-[var(--text-muted)]'
                              }`}
                            >
                              {scheduleTiming.label}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <StageStatusBadge status={sch.status} />
                        </TableCell>
                        <TableCell>
                          {activeTopic ? (
                            <button
                              type="button"
                              onClick={() => setActiveTab('topics')}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20 transition-colors"
                            >
                              <FileText className="w-3 h-3" />
                              View Topic
                            </button>
                          ) : (
                            <span className="text-xs text-[var(--text-muted)]">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
