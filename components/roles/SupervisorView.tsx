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
  UserCheck,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Loader2,
  Building2,
  LogOut,
} from 'lucide-react';
import {
  Topic,
  Schedule,
  Stage,
  isTopicOuted,
  isSubmissionEvent,
  isScreeningEvent,
  isSupervisorAllowedEvent,
} from '@/lib/types/fest';
import { festService } from '@/lib/services/festService';
import { formatIstDisplay } from '@/lib/utils/istDate';
import { useFest } from '@/lib/context/FestContext';

export type SupervisorTab = 'presence' | 'topics' | 'schedule';

interface SupervisorVerifiedSession {
  code: string;
  cicNo: string;
  supervisorName: string;
  collegeAfflNo: number;
  collegeName: string;
}

interface AttendanceEntry {
  registration_id: string;
  item_id: number;
  chest_no: string | null;
  cic_no: string | number | null;
  student_name: string;
  is_present: boolean;
  marked_at: string | null;
  item: {
    item_id: number;
    item_code: string;
    name_eng: string;
    name_mal?: string | null;
    phase: string;
    category: string;
    mode: string;
  };
}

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

function formatScheduleDate(sch?: Schedule | null): string {
  if (!sch) return 'Date TBD';
  const startRaw = sch.scheduled_start || sch.starting;
  if (!startRaw) return 'Date TBD';
  const d = new Date(startRaw);
  if (isNaN(d.getTime())) return 'Date TBD';
  return d.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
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
  const { refreshKey, triggerRefresh } = useFest();
  const [internalTab, setInternalTab] = useState<SupervisorTab>('presence');
  const activeTab = controlledTab ?? internalTab;
  const setActiveTab = (tab: SupervisorTab) => {
    if (onTabChange) {
      onTabChange(tab);
    } else {
      setInternalTab(tab);
    }
  };

  // Supervisor Code Verification State
  const [isCheckingVerification, setIsCheckingVerification] = useState(true);
  const [verifiedSession, setVerifiedSession] = useState<SupervisorVerifiedSession | null>(null);
  const [verifyCodeInput, setVerifyCodeInput] = useState('');
  const [verifyCicInput, setVerifyCicInput] = useState('');
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  // Per-Student Attendance State
  const [attendanceEntries, setAttendanceEntries] = useState<AttendanceEntry[]>([]);
  const [isLoadingAttendance, setIsLoadingAttendance] = useState(false);
  const [togglingRegIds, setTogglingRegIds] = useState<Set<string>>(new Set());

  const [topics, setTopics] = useState<Topic[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>(() => festService.getSchedules());
  const [stages, setStages] = useState<Stage[]>(() => festService.getStages());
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
      const fresh = await festService.fetchAllTopics(force, 'supervisor');
      setTopics(fresh);
    } catch (err) {
      console.warn('Failed to fetch topics in supervisor portal:', err);
    } finally {
      if (showIndicator) setIsSyncing(false);
    }
  }, []);

  const loadAttendance = useCallback(async () => {
    setIsLoadingAttendance(true);
    try {
      const res = await fetch('/api/supervisor/attendance', {
        credentials: 'same-origin',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (res.ok) {
        const data = await res.json();
        setAttendanceEntries(data.entries || []);
      }
    } catch (err) {
      console.warn('Failed to load attendance:', err);
    } finally {
      setIsLoadingAttendance(false);
    }
  }, []);

  // Check existing verified supervisor session cookie on mount
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/supervisor/verify', { credentials: 'same-origin' });
        if (res.ok) {
          const data = await res.json();
          if (active && data.verified) {
            setVerifiedSession({
              code: data.code,
              cicNo: data.cicNo,
              supervisorName: data.supervisorName,
              collegeAfflNo: data.collegeAfflNo,
              collegeName: data.collegeName,
            });
          }
        }
      } catch {
        // Ignore
      } finally {
        if (active) setIsCheckingVerification(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const loadSchedule = useCallback(async () => {
    try {
      const res = await fetch('/api/supervisor/schedule', {
        credentials: 'same-origin',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.schedules)) setSchedules(data.schedules);
        if (Array.isArray(data.stages)) setStages(data.stages);
      }
    } catch (err) {
      console.warn('Failed to load supervisor schedule:', err);
    }
  }, []);

  const syncAllFromServer = useCallback(
    async (showIndicator = false) => {
      if (showIndicator) setIsSyncing(true);
      try {
        await Promise.all([
          loadSchedule(),
          loadTopics(false, true),
          loadAttendance(),
        ]);
        triggerRefresh();
      } catch (err) {
        console.warn('Failed to sync supervisor data:', err);
      } finally {
        if (showIndicator) setIsSyncing(false);
      }
    },
    [loadSchedule, loadTopics, loadAttendance, triggerRefresh]
  );

  useEffect(() => {
    if (!verifiedSession) return;
    loadAttendance();
    loadTopics(false, true);
    loadSchedule();

    let lastSyncAt = Date.now();
    const intervalId = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      lastSyncAt = Date.now();
      loadSchedule();
      loadTopics(false, true);
    }, 120_000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastSyncAt > 15_000) {
        lastSyncAt = Date.now();
        loadSchedule();
        loadTopics(false, true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [verifiedSession, loadAttendance, loadTopics, loadSchedule]);

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyError(null);
    setIsVerifying(true);
    try {
      const res = await fetch('/api/supervisor/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          code: verifyCodeInput.trim().toUpperCase(),
          cicNo: verifyCicInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setVerifyError(data.error || 'Verification failed.');
        return;
      }
      setVerifiedSession({
        code: data.code,
        cicNo: data.cicNo,
        supervisorName: data.supervisorName,
        collegeAfflNo: data.collegeAfflNo,
        collegeName: data.collegeName,
      });
      setVerifyCodeInput('');
      setVerifyCicInput('');
    } catch (err: any) {
      setVerifyError(err?.message || 'Network error during verification.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleExitVerification = async () => {
    await fetch('/api/supervisor/verify', { method: 'DELETE', credentials: 'same-origin' });
    setVerifiedSession(null);
    setAttendanceEntries([]);
    setTopics([]);
    setVerifyError(null);
    setIsFullScreen(false);
  };

  const handleToggleStudentPresence = async (entry: AttendanceEntry) => {
    const nextPresent = !entry.is_present;
    setTogglingRegIds(prev => new Set(prev).add(entry.registration_id));
    try {
      const res = await fetch('/api/supervisor/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          registration_id: entry.registration_id,
          item_id: entry.item_id,
          chest_no: entry.chest_no,
          cic_no: entry.cic_no,
          is_present: nextPresent,
        }),
      });
      if (res.ok) {
        setAttendanceEntries(prev =>
          prev.map(item =>
            item.registration_id === entry.registration_id
              ? { ...item, is_present: nextPresent }
              : item
          )
        );
        loadTopics(false, true);
      }
    } finally {
      setTogglingRegIds(prev => {
        const next = new Set(prev);
        next.delete(entry.registration_id);
        return next;
      });
    }
  };

  const lockLandscapeOrientation = async () => {
    try {
      const orientation = window.screen?.orientation as
        | (ScreenOrientation & { lock?: (mode: string) => Promise<void> })
        | undefined;
      if (orientation?.lock) {
        await orientation.lock('landscape');
      }
    } catch {
      // Orientation lock is unsupported on desktop / iOS Safari; CSS handles portrait & landscape
    }
  };

  const unlockOrientation = () => {
    try {
      const orientation = window.screen?.orientation as
        | (ScreenOrientation & { unlock?: () => void })
        | undefined;
      orientation?.unlock?.();
    } catch {
      // Ignore
    }
  };

  // Sync full-screen state with browser fullscreen API + Escape key
  useEffect(() => {
    const handleFsChange = () => {
      if (!document.fullscreenElement && isFullScreen) {
        // Keep overlay if user didn't press Esc, or close if browser exited fullscreen
        setIsFullScreen(false);
        unlockOrientation();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullScreen) {
        setIsFullScreen(false);
        unlockOrientation();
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
    await lockLandscapeOrientation();
  };

  const exitFullScreen = async () => {
    setIsFullScreen(false);
    unlockOrientation();
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore
    }
  };

  // schedules & stages are loaded from /api/supervisor/schedule into state above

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

  // Sets of item_ids registered by the verified college, and item_ids with >= 1 student marked present
  const collegeRegisteredItemIds = useMemo(() => {
    const set = new Set<number>();
    attendanceEntries.forEach(e => set.add(Number(e.item_id)));
    return set;
  }, [attendanceEntries]);

  const collegePresentItemIds = useMemo(() => {
    const set = new Set<number>();
    attendanceEntries.forEach(e => {
      if (e.is_present) set.add(Number(e.item_id));
    });
    return set;
  }, [attendanceEntries]);

  // Group attendance entries by event (item_id) for the Confirm Presence tab
  const attendanceByEvent = useMemo(() => {
    const map = new Map<
      number,
      {
        item: AttendanceEntry['item'];
        schedule: Schedule | null;
        students: AttendanceEntry[];
        presentCount: number;
      }
    >();
    attendanceEntries.forEach(entry => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches =
          entry.student_name.toLowerCase().includes(q) ||
          (entry.chest_no || '').toLowerCase().includes(q) ||
          String(entry.cic_no || '').toLowerCase().includes(q) ||
          entry.item.name_eng.toLowerCase().includes(q) ||
          entry.item.item_code.toLowerCase().includes(q);
        if (!matches) return;
      }
      if (selectedPhases.length > 0) {
        const itemPhase = (entry.item.phase || '').toLowerCase();
        if (!selectedPhases.some(p => p.toLowerCase() === itemPhase)) return;
      }
      let group = map.get(entry.item_id);
      if (!group) {
        group = {
          item: entry.item,
          schedule: scheduleByItemId.get(entry.item_id) || null,
          students: [],
          presentCount: 0,
        };
        map.set(entry.item_id, group);
      }
      group.students.push(entry);
      if (entry.is_present) group.presentCount++;
    });
    return Array.from(map.values()).sort((a, b) =>
      a.item.item_code.localeCompare(b.item.item_code)
    );
  }, [attendanceEntries, searchQuery, selectedPhases, scheduleByItemId]);

  // Active time-bounded topics for assigned college's present, off-stage, schedule-started events
  const activeTopics = useMemo(() => {
    return topics
      .filter(
        t =>
          isTopicOuted(t, currentTime, 'supervisor') &&
          t.item &&
          isSupervisorAllowedEvent(t.item) &&
          collegePresentItemIds.has(Number(t.item_id))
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
  }, [topics, currentTime, scheduleByItemId, collegePresentItemIds]);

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
      .filter(
        sch =>
          sch.item &&
          isSupervisorAllowedEvent(sch.item) &&
          collegeRegisteredItemIds.has(Number(sch.item_id))
      )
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
  const isSingleFsTopic = fsDisplayedTopics.length === 1;

  const fsTopicTextSizeClass = useMemo(() => {
    const count = fsDisplayedTopics.length;
    if (count <= 2) return 'text-2xl sm:text-4xl md:text-5xl';
    if (count <= 4) return 'text-xl sm:text-3xl md:text-4xl';
    if (count <= 6) return 'text-lg sm:text-2xl md:text-3xl';
    if (count <= 12) return 'text-base sm:text-xl md:text-2xl';
    return 'text-sm sm:text-lg md:text-xl';
  }, [fsDisplayedTopics.length]);

  const fsTimeLeftTextSizeClass = useMemo(() => {
    const count = fsDisplayedTopics.length;
    if (count <= 2) return 'text-3xl sm:text-5xl md:text-6xl';
    if (count <= 4) return 'text-2xl sm:text-4xl md:text-5xl';
    if (count <= 6) return 'text-xl sm:text-3xl md:text-4xl';
    if (count <= 12) return 'text-lg sm:text-2xl md:text-3xl';
    return 'text-base sm:text-xl md:text-2xl';
  }, [fsDisplayedTopics.length]);

  if (isCheckingVerification) {
    return (
      <Card className="[box-shadow:var(--shadow-card),var(--glass-highlight)]">
        <CardContent className="py-16 flex flex-col items-center justify-center gap-3 text-center">
          <Loader2 className="w-7 h-7 animate-spin text-[var(--f-saffron)]" />
          <p className="text-sm font-heading font-semibold text-[var(--text-secondary)]">
            Checking supervisor verification...
          </p>
        </CardContent>
      </Card>
    );
  }

  if (!verifiedSession) {
    return (
      <div className="max-w-md mx-auto py-8">
        <Card className="[box-shadow:var(--shadow-card),var(--glass-highlight)] border-t-4 border-t-[var(--f-saffron)]">
          <CardHeader className="flex flex-col items-center text-center gap-2 pb-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-[var(--f-saffron)] flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <CardTitle className="text-xl font-heading font-black">
              Supervisor Verification
            </CardTitle>
            <CardDescription className="text-xs">
              Enter your assigned Supervisor Code and CIC No to unlock your college&apos;s off-stage attendance, topics, and schedule.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleVerifySubmit} className="space-y-4">
              {verifyError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-600 dark:text-rose-400">
                  {verifyError}
                </div>
              )}
              <div className="space-y-1.5">
                <label className="block text-xs font-heading font-bold text-[var(--text-primary)]">
                  Supervisor Code
                </label>
                <input
                  type="text"
                  required
                  placeholder="Enter supervisor code"
                  value={verifyCodeInput}
                  onChange={e => setVerifyCodeInput(e.target.value.toUpperCase())}
                  className="w-full px-3.5 py-2.5 text-sm font-mono font-bold uppercase rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--f-saffron)]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-heading font-bold text-[var(--text-primary)]">
                  CIC No
                </label>
                <input
                  type="text"
                  required
                  placeholder="Enter CIC number"
                  value={verifyCicInput}
                  onChange={e => setVerifyCicInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono font-bold rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--f-saffron)]"
                />
              </div>
              <Button
                type="submit"
                variant="primary"
                className="w-full gap-2"
                disabled={isVerifying}
              >
                {isVerifying ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Verifying...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    Verify &amp; Open Portal
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Full-Screen Topics Presentation Overlay (portaled above sidebar & header) */}
      {isFullScreen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[9999] h-dvh w-full bg-[var(--bg-page)] text-[var(--text-primary)] flex flex-col overflow-hidden">
            {/* Top Bar */}
            <header className="px-2.5 sm:px-4 py-1.5 sm:py-2 [@media(max-height:500px)]:py-1 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-1.5 sm:gap-2.5 lg:grid lg:grid-cols-[1fr_auto_1fr] [@media(max-height:500px)]:grid [@media(max-height:500px)]:grid-cols-[auto_auto_1fr] [@media(max-height:500px)]:gap-2 shrink-0">
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 order-1">
                <div className="hidden sm:flex [@media(max-height:500px)]:hidden p-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-[var(--f-saffron)] shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h1 className="text-xs sm:text-base lg:text-lg [@media(max-height:500px)]:text-xs font-heading font-black tracking-tight truncate">
                      Live Off-Stage Topics
                    </h1>
                    <Badge variant="saffron" size="sm">
                      {filteredTopics.length} Active
                    </Badge>
                  </div>
                  <p className="hidden lg:block [@media(max-height:500px)]:hidden text-[10px] text-[var(--text-muted)] leading-tight">
                    Presentation Schedule &amp; Time-Bounded Topics
                  </p>
                </div>
              </div>

              {/* Centered Live IST Clock */}
              <div className="w-full lg:w-auto [@media(max-height:500px)]:w-auto flex justify-center order-2 shrink-0">
                <div className="w-full sm:w-auto px-3.5 sm:px-6 py-1.5 sm:py-3 [@media(max-height:500px)]:px-3 [@media(max-height:500px)]:py-1 rounded-2xl [@media(max-height:500px)]:rounded-xl bg-amber-500/15 border-2 [@media(max-height:500px)]:border border-amber-500/60 text-center shadow-md">
                  <div className="flex items-center justify-center gap-1.5 sm:gap-2 text-xl sm:text-4xl lg:text-5xl [@media(max-height:500px)]:text-lg font-mono font-black text-amber-600 dark:text-amber-300 tabular-nums leading-none tracking-tight">
                    <Clock className="w-4 h-4 sm:w-7 sm:h-7 lg:w-8 lg:h-8 [@media(max-height:500px)]:w-4 [@media(max-height:500px)]:h-4 shrink-0" />
                    <span>{liveClockTime}</span>
                  </div>
                  <div className="text-[11px] sm:text-base lg:text-lg [@media(max-height:500px)]:text-[10px] font-mono font-bold text-[var(--text-primary)] mt-1 sm:mt-1.5 [@media(max-height:500px)]:mt-0.5 leading-none">
                    {liveClockDate} (IST)
                  </div>
                </div>
              </div>

              <div className="w-full lg:w-auto [@media(max-height:500px)]:w-auto flex items-center justify-between lg:justify-end [@media(max-height:500px)]:justify-end gap-1.5 order-3 min-w-0">
                <div className="flex items-center gap-1.5 overflow-x-auto sm:overflow-visible [@media(max-height:500px)]:overflow-x-auto sm:flex-wrap [@media(max-height:500px)]:flex-nowrap min-w-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {/* Layout Mode Toggle: Fit All vs Paged Auto-Rotate */}
                <div className="inline-flex items-center rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-subtle)] p-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setFsLayoutMode('fit')}
                    className={`inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-md text-[10px] sm:text-[11px] font-semibold transition-colors ${
                      fsLayoutMode === 'fit'
                        ? 'bg-[var(--f-saffron)] text-black'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                    title="Fit all active topics on one screen without scrolling"
                  >
                    <LayoutGrid className="w-3 h-3" />
                    Fit All
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFsLayoutMode('paged');
                      setFsPage(0);
                    }}
                    className={`inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-md text-[10px] sm:text-[11px] font-semibold transition-colors ${
                      fsLayoutMode === 'paged'
                        ? 'bg-[var(--f-saffron)] text-black'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                    title="Show 6 topics per screen with auto-rotate"
                  >
                    <Layers className="w-3 h-3" />
                    Paged
                  </button>
                </div>

                {/* Paged Controls */}
                {fsLayoutMode === 'paged' && fsTotalPages > 1 && (
                  <div className="inline-flex items-center gap-0.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-subtle)] px-1 py-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setFsPage(prev => (prev - 1 + fsTotalPages) % fsTotalPages)}
                      className="p-0.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
                      title="Previous page"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[11px] font-mono font-bold px-1 tabular-nums">
                      {fsPage + 1}/{fsTotalPages}
                    </span>
                    <button
                      type="button"
                      onClick={() => setFsPage(prev => (prev + 1) % fsTotalPages)}
                      className="p-0.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
                      title="Next page"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setFsAutoRotate(prev => !prev)}
                      className="p-0.5 rounded hover:bg-[var(--bg-hover)] text-[var(--f-saffron)]"
                      title={fsAutoRotate ? 'Pause auto-rotate' : 'Resume auto-rotate'}
                    >
                      {fsAutoRotate ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    </button>
                  </div>
                )}

                {/* Multi-select Phase Filter in Full Screen */}
                {availablePhases.length > 0 && (
                  <div className="inline-flex items-center gap-0.5 flex-nowrap sm:flex-wrap rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-subtle)] p-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSelectedPhases([])}
                      className={`px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-md text-[10px] sm:text-[11px] font-semibold whitespace-nowrap transition-colors ${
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
                          className={`px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-md text-[10px] sm:text-[11px] font-semibold whitespace-nowrap transition-colors ${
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
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={exitFullScreen}
                  className="h-7 gap-1 px-2 text-[11px] shrink-0"
                  title="Exit full screen"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Exit</span>
                </Button>
              </div>
            </header>

            {/* Full-Screen Fit-to-Viewport Grid */}
            <main className="flex-1 min-h-0 p-2.5 sm:p-4 [@media(max-height:500px)]:p-2 overflow-y-auto [@media(min-width:768px)_and_(min-height:540px)]:overflow-hidden">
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
                  className={`grid gap-3 sm:gap-4 [@media(max-height:500px)]:gap-2 w-full ${
                    fsDisplayedTopics.length === 1
                      ? 'grid-cols-1 min-h-full'
                      : 'grid-cols-1 sm:grid-cols-2'
                  } md:[grid-template-columns:repeat(var(--fs-cols),minmax(0,1fr))] [@media(min-width:768px)_and_(min-height:540px)]:h-full [@media(min-width:768px)_and_(min-height:540px)]:[grid-template-rows:repeat(var(--fs-rows),minmax(0,1fr))] [@media(max-height:500px)]:min-h-full`}
                  style={
                    {
                      '--fs-cols': fsGridDims.cols,
                      '--fs-rows': fsGridDims.rows,
                    } as React.CSSProperties
                  }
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
                        className={`${
                          fsDisplayedTopics.length > 1
                            ? 'min-h-[280px] sm:min-h-[260px] [@media(max-height:500px)]:min-h-[190px] [@media(min-width:768px)_and_(min-height:540px)]:min-h-0'
                            : 'min-h-0'
                        } overflow-hidden rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] border-t-4 border-t-[var(--f-saffron)] ${
                          isCompactFs ? 'p-3 sm:p-3.5 gap-2' : 'p-3.5 sm:p-5 gap-2.5 sm:gap-3'
                        } [@media(max-height:500px)]:p-2.5 [@media(max-height:500px)]:gap-2 flex flex-col justify-between [box-shadow:var(--shadow-card),var(--glass-highlight)]`}
                      >
                        {/* Top Header & Event Name */}
                        <div className={`shrink-0 flex flex-col gap-1 ${isSingleFsTopic ? 'items-center text-center' : ''}`}>
                          <div className={`flex items-center ${isSingleFsTopic ? 'justify-center' : 'justify-between'} gap-1.5 flex-wrap`}>
                            <div className={`flex items-center gap-1.5 flex-wrap ${isSingleFsTopic ? 'justify-center' : ''}`}>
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

                          <div>
                            <h2
                              className={`${
                                isCompactFs ? 'text-sm sm:text-base' : 'text-base sm:text-lg'
                              } font-heading font-bold text-[var(--text-primary)] leading-tight line-clamp-2 md:truncate`}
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
                        </div>

                        {/* Equal 50/50 Split: Time Left & Topic (side-by-side on short landscape screens) */}
                        <div className="flex-1 min-h-0 flex flex-col [@media(max-height:500px)]:flex-row gap-2 sm:gap-3 [@media(max-height:500px)]:gap-2">
                          {scheduleTiming && (
                            <div
                              className={`flex-1 min-h-0 px-3 sm:px-4 py-2 sm:py-3 [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:py-2 rounded-xl border flex flex-col items-center justify-center text-center gap-1 overflow-hidden ${
                                scheduleTiming.state === 'active'
                                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                                  : scheduleTiming.state === 'upcoming'
                                  ? 'bg-blue-500/10 border-blue-500/30 text-blue-700 dark:text-blue-300'
                                  : 'bg-[var(--bg-subtle)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 text-[10px] sm:text-xs uppercase tracking-wider font-mono font-bold opacity-85 shrink-0">
                                <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                                <span>
                                  {scheduleTiming.state === 'active'
                                    ? 'Time Remaining'
                                    : scheduleTiming.state === 'upcoming'
                                    ? 'Starts In'
                                    : 'Status'}
                                </span>
                              </div>
                              <div
                                className={`${fsTimeLeftTextSizeClass} [@media(max-height:500px)]:text-xl font-mono font-black tabular-nums leading-none tracking-tight`}
                              >
                                {scheduleTiming.label}
                              </div>
                              <div className="font-mono text-[11px] sm:text-xs [@media(max-height:500px)]:text-[10px] font-semibold tabular-nums opacity-90 shrink-0">
                                {schedule ? `${formatScheduleDate(schedule)} • ${presentationTime}` : presentationTime}
                              </div>
                            </div>
                          )}

                          {/* Topic Box */}
                          <div
                            className={`flex-1 min-h-0 flex flex-col items-center text-center ${
                              isCompactFs ? 'p-3' : 'p-4'
                            } [@media(max-height:500px)]:p-2.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] overflow-y-auto`}
                          >
                            <div className="text-[10px] sm:text-xs uppercase tracking-wider font-mono text-[var(--text-muted)] mb-1 shrink-0">
                              Topic / Prompt
                            </div>
                            <p
                              className={`my-auto w-full ${fsTopicTextSizeClass} [@media(max-height:500px)]:text-2xl font-heading font-extrabold text-[var(--text-primary)] leading-snug whitespace-pre-wrap break-words`}
                            >
                              {topic.topic || topic.item?.name_eng || `Subject #${topic.item_id}`}
                            </p>
                          </div>
                        </div>

                        {/* Presentation Time Footer (only when scheduleTiming is absent) */}
                        {!scheduleTiming && (
                          <div className="pt-2 border-t border-[var(--border-subtle)] text-xs shrink-0">
                            <div className={`px-2.5 py-2 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center ${isSingleFsTopic ? 'justify-center text-center' : 'justify-between'} flex-wrap gap-1.5 min-w-0`}>
                              <div className="flex items-center gap-1.5 text-[10px] uppercase font-mono text-[var(--text-muted)] shrink-0">
                                <Clock className="w-3.5 h-3.5 text-[var(--f-saffron)] shrink-0" />
                                <span>Presentation</span>
                              </div>
                              <div className="font-mono font-bold text-xs sm:text-sm text-[var(--text-primary)] tabular-nums">
                                {schedule ? `${formatScheduleDate(schedule)} • ${presentationTime}` : presentationTime}
                              </div>
                            </div>
                          </div>
                        )}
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
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                <Building2 className="w-3 h-3" />
                {verifiedSession.collegeName} ({verifiedSession.code})
              </span>
            </div>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Supervisor: <strong>{verifiedSession.supervisorName}</strong> • Confirm participant presence to unlock active off-stage topics.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="px-3 py-1.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-right">
            <div className="font-mono text-xs font-bold text-[var(--f-saffron)] tabular-nums leading-tight">
              {liveClockTime} IST
            </div>
            <div className="font-mono text-[10px] font-semibold text-[var(--text-secondary)] leading-tight">
              {liveClockDate}
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => syncAllFromServer(true)}
            disabled={isSyncing || isLoadingAttendance}
            className="gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing || isLoadingAttendance ? 'animate-spin' : ''}`} />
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
          <Button
            variant="outline"
            size="sm"
            onClick={handleExitVerification}
            className="gap-1.5"
            title="Exit current supervisor code and verify with a new one"
          >
            <LogOut className="w-3.5 h-3.5" />
            Exit Code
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

      {/* Tab Content: Confirm Presence (Per-Student Attendance) */}
      {activeTab === 'presence' && (
        <div className="space-y-4">
          {isLoadingAttendance ? (
            <Card className="[box-shadow:var(--shadow-card),var(--glass-highlight)]">
              <CardContent className="py-12 flex flex-col items-center justify-center gap-2">
                <Loader2 className="w-6 h-6 animate-spin text-[var(--f-saffron)]" />
                <p className="text-xs text-[var(--text-muted)]">Loading college participants...</p>
              </CardContent>
            </Card>
          ) : attendanceByEvent.length === 0 ? (
            <Card className="[box-shadow:var(--shadow-card),var(--glass-highlight)]">
              <CardContent className="py-12 text-center space-y-2">
                <UserCheck className="w-8 h-8 mx-auto opacity-40 text-[var(--text-muted)]" />
                <p className="text-sm font-heading font-semibold text-[var(--text-secondary)]">
                  No off-stage event registrations found for {verifiedSession.collegeName}.
                </p>
              </CardContent>
            </Card>
          ) : (
            attendanceByEvent.map(({ item, schedule, students, presentCount }) => {
              const presentationTime = formatPresentationWindow(schedule);
              const scheduleDate = formatScheduleDate(schedule);
              const scheduleTiming = getScheduleTimingState(schedule, currentTime);
              const isUnlocked = presentCount > 0;
              return (
                <Card
                  key={item.item_id}
                  className="[box-shadow:var(--shadow-card),var(--glass-highlight)] border-t-2 border-t-[var(--f-saffron)]/70"
                >
                  <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[var(--bg-subtle)] border border-[var(--border-subtle)]">
                          {item.item_code}
                        </span>
                        <CategoryBadge category={item.phase || item.category} size="sm" />
                        {schedule?.status && <StageStatusBadge status={schedule.status} />}
                      </div>
                      <CardTitle className="text-base sm:text-lg font-heading font-bold">
                        {item.name_eng}
                      </CardTitle>
                      {item.name_mal && (
                        <CardDescription className="font-malayalam text-xs">
                          {item.name_mal}
                        </CardDescription>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      <div className="px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-subtle)] font-mono text-xs text-[var(--text-secondary)]">
                        {schedule ? `${scheduleDate} • ${presentationTime}` : presentationTime}
                      </div>
                      {scheduleTiming && (
                        <div
                          className={`px-2.5 py-1 rounded-lg border font-mono text-xs font-bold tabular-nums flex items-center gap-1 ${
                            scheduleTiming.state === 'active'
                              ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                              : scheduleTiming.state === 'upcoming'
                              ? 'bg-blue-500/10 border-blue-500/30 text-blue-700 dark:text-blue-300'
                              : 'bg-[var(--bg-subtle)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                          }`}
                        >
                          <Clock className="w-3 h-3 shrink-0" />
                          {scheduleTiming.label}
                        </div>
                      )}
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                          isUnlocked
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                            : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25'
                        }`}
                      >
                        {isUnlocked ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5" />
                        )}
                        {presentCount}/{students.length} Present
                      </span>
                    </div>
                  </CardHeader>

                  <CardContent>
                    <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] overflow-hidden">
                      {students.map(st => {
                        const isToggling = togglingRegIds.has(st.registration_id);
                        return (
                          <div
                            key={st.registration_id}
                            className="px-3.5 py-2.5 bg-[var(--bg-surface)] flex items-center justify-between gap-3 flex-wrap"
                          >
                            <div className="min-w-0">
                              <div className="font-heading font-bold text-sm text-[var(--text-primary)] truncate">
                                {st.student_name}
                              </div>
                              <div className="flex items-center gap-2 text-[11px] font-mono text-[var(--text-muted)]">
                                {st.chest_no && <span>Chest: {st.chest_no}</span>}
                                {st.cic_no && <span>CIC: {st.cic_no}</span>}
                              </div>
                            </div>

                            <Button
                              type="button"
                              size="sm"
                              variant={st.is_present ? 'primary' : 'outline'}
                              disabled={isToggling}
                              onClick={() => handleToggleStudentPresence(st)}
                              className={`gap-1.5 min-w-[130px] ${
                                st.is_present
                                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600'
                                  : ''
                              }`}
                            >
                              {isToggling ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : st.is_present ? (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              ) : (
                                <UserCheck className="w-3.5 h-3.5" />
                              )}
                              {st.is_present ? 'Present' : 'Mark Present'}
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      )}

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
                          {schedule ? `${formatScheduleDate(schedule)} • ${presentationTime}` : presentationTime}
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
                  <TableHead className="w-[28%]">Event</TableHead>
                  <TableHead className="whitespace-nowrap">Date</TableHead>
                  <TableHead className="whitespace-nowrap">Presentation Time</TableHead>
                  <TableHead className="whitespace-nowrap">Timer</TableHead>
                  <TableHead className="whitespace-nowrap">Status</TableHead>
                  <TableHead className="whitespace-nowrap">Active Topic</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSchedules.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-12 text-xs text-[var(--text-muted)]">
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
                        <TableCell className="font-mono font-semibold text-xs sm:text-sm text-[var(--text-primary)] whitespace-nowrap">
                          {formatScheduleDate(sch)}
                        </TableCell>
                        <TableCell className="font-mono font-semibold text-xs sm:text-sm text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
                          {formatPresentationWindow(sch)}
                        </TableCell>
                        <TableCell className="font-mono text-xs sm:text-sm tabular-nums whitespace-nowrap">
                          {scheduleTiming ? (
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-bold ${
                                scheduleTiming.state === 'active'
                                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                                  : scheduleTiming.state === 'upcoming'
                                  ? 'bg-blue-500/10 border-blue-500/30 text-blue-700 dark:text-blue-300'
                                  : 'bg-[var(--bg-subtle)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                              }`}
                            >
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              {scheduleTiming.label}
                            </span>
                          ) : (
                            <span className="text-xs text-[var(--text-muted)]">—</span>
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
