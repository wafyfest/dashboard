'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Badge, CategoryBadge, StageStatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import {
  Item,
  Stage,
  Schedule,
  Registration,
  College,
  Student,
  StageStatus,
  isStageVenueApplicable,
  isScreeningEvent
} from '@/lib/types/fest';
import { festService } from '@/lib/services/festService';
import { useFest } from '@/lib/context/FestContext';
import {
  findStudentByIdentifier,
  getCanonicalChestNo,
  getStudentDisplayIdentifier,
  isUuid
} from '@/lib/utils/studentIdentity';
import { downloadCsv } from '@/lib/utils/csvExport';
import { formatIstDisplay } from '@/lib/utils/istDate';
import {
  AlertTriangle,
  Clock,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Download,
  Filter,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Flame,
  Users,
  MapPin,
  Edit,
  ShieldCheck,
  ChevronDown,
  Layers
} from 'lucide-react';

export type ConflictType = 'CLASH' | 'WARNING';

export interface ConflictedStudentInfo {
  studentId: string;
  chestNo: string;
  cicNo?: string | number;
  name: string;
  collegeAfflNo: number;
  collegeName?: string;
  eventARole: 'Single' | 'Group';
  eventBRole: 'Single' | 'Group';
}

export interface ScheduleConflictPair {
  id: string;
  conflictType: ConflictType; // 'CLASH' (overlapping) or 'WARNING' (adjacent)
  itemA: Item;
  itemB: Item;
  scheduleA: Schedule;
  scheduleB: Schedule;
  stageNameA: string;
  stageNameB: string;
  startA: Date;
  endA: Date;
  startB: Date;
  endB: Date;
  overlapMinutes?: number;
  gapMinutes?: number;
  isSameStage: boolean;
  sameDay: boolean;
  dateKey: string;
  conflictedStudents: ConflictedStudentInfo[];
}

interface ScheduleClashCheckTabProps {
  items?: Item[];
  stages?: Stage[];
  schedules?: Schedule[];
  registrations?: Registration[];
  colleges?: College[];
  students?: Student[];
  onNavigateTab?: (tab: string) => void;
}

export function ScheduleClashCheckTab({
  items: propItems,
  stages: propStages,
  schedules: propSchedules,
  registrations: propRegistrations,
  colleges: propColleges,
  students: propStudents,
  onNavigateTab
}: ScheduleClashCheckTabProps) {
  const { refreshKey, triggerRefresh } = useFest();

  // Resolve base datasets
  const items = useMemo(() => propItems || festService.getItems(), [propItems, refreshKey]);
  const stages = useMemo(() => propStages || festService.getStages(), [propStages, refreshKey]);
  const rawSchedules = useMemo(() => propSchedules || festService.getSchedules(), [propSchedules, refreshKey]);
  const rawRegistrations = useMemo(() => propRegistrations || festService.getRegistrations(), [propRegistrations, refreshKey]);
  const colleges = useMemo(() => propColleges || festService.getColleges(), [propColleges, refreshKey]);
  const students = useMemo(() => propStudents || festService.getStudents(), [propStudents, refreshKey]);

  // Fast lookups
  const collegeMap = useMemo(() => new Map<number, College>(colleges.map(c => [Number(c.affl_no), c])), [colleges]);
  const stageMap = useMemo(() => new Map<number, Stage>(stages.map(s => [Number(s.stage_number), s])), [stages]);

  // Sync state for live database fetch
  const [isSyncing, setIsSyncing] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Sync all registrations on initial mount if needed
  const hasInitialSyncedRef = useRef(false);
  useEffect(() => {
    if (hasInitialSyncedRef.current) return;
    hasInitialSyncedRef.current = true;
    festService.fetchRegistrationsForCollege(undefined).then(() => {
      triggerRefresh();
    }).catch(() => null);
  }, [triggerRefresh]);

  const handleManualSync = async () => {
    setIsSyncing(true);
    try {
      await festService.fetchRegistrationsForCollege(undefined);
      triggerRefresh();
      showToast('Successfully refreshed schedule and student registration rosters.');
    } catch (err: any) {
      showToast(err.message || 'Error syncing latest registrations.');
    } finally {
      setIsSyncing(false);
    }
  };

  // Buffer and duration parameters
  const [adjacencyBufferMinutes, setAdjacencyBufferMinutes] = useState<number>(30); // 15, 30, 45, 60
  const [defaultDurationMinutes, setDefaultDurationMinutes] = useState<number>(45); // default duration if ending time is null

  // Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [conflictTypeFilter, setConflictTypeFilter] = useState<'all' | 'CLASH' | 'WARNING'>('all');
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('all');
  const [selectedStudentKey, setSelectedStudentKey] = useState<string | null>(null);

  // Universal Phase Clash Comparison States
  const [universalCompareItemId, setUniversalCompareItemId] = useState<number | null>(null);
  const [universalFilterMode, setUniversalFilterMode] = useState<'all' | 'with_conflicts' | 'schedule_clashes' | 'conflict_free'>('all');
  const [universalSearchQuery, setUniversalSearchQuery] = useState<string>('');
  const [expandedCompareTargetId, setExpandedCompareTargetId] = useState<number | null>(null);
  const [isCompareSectionExpanded, setIsCompareSectionExpanded] = useState<boolean>(true);

  // Quick Reschedule Modal State
  const [rescheduleItem, setRescheduleItem] = useState<Item | null>(null);
  const [rescheduleForm, setRescheduleForm] = useState<{
    stageNumber: number | null;
    startDate: string;
    startTime: string;
    endDate: string;
    endTime: string;
    status: StageStatus;
  }>({
    stageNumber: 1,
    startDate: '',
    startTime: '09:30',
    endDate: '',
    endTime: '10:15',
    status: 'Upcoming'
  });
  const [isSavingSchedule, setIsSavingSchedule] = useState(false);

  // 1. Build map of enrolled students per item_id
  const enrolledStudentsByItem = useMemo(() => {
    // Map: item_id -> Map of studentKey -> ConflictedStudentInfo
    const map = new Map<number, Map<string, {
      studentId: string;
      chestNo: string;
      cicNo?: string | number;
      name: string;
      collegeAfflNo: number;
      collegeName?: string;
      isGroup: boolean;
    }>>();

    const itemMap = new Map<number, Item>(items.map(i => [Number(i.item_id), i]));

    for (const reg of rawRegistrations) {
      const itmId = Number(reg.item_id);
      if (!itmId || isNaN(itmId)) continue;

      const item = itemMap.get(itmId);
      // For screening/pre-fest events, only qualified participants compete on stage
      if (item && isScreeningEvent(item) && reg.screening_status !== 'qualified') {
        continue;
      }
      const isGroup = item ? (item.point_type === 'group' || item.item_type === 'Group') : false;
      const col = collegeMap.get(Number(reg.college_affl_no));

      if (!map.has(itmId)) {
        map.set(itmId, new Map());
      }
      const itemStudents = map.get(itmId)!;

      // Case A: Group participants array attached to registration
      if (reg.participants && reg.participants.length > 0) {
        for (const p of reg.participants) {
          const resolvedStu = findStudentByIdentifier(students, p.cic_no || p.chest_no || p.id, reg.college_affl_no) || p;
          const canonicalChest = getCanonicalChestNo(resolvedStu);
          const stuChest = (canonicalChest && canonicalChest !== '—') ? canonicalChest : (p.chest_no ? String(p.chest_no).trim() : '');
          const stuCic = resolvedStu.cic_no ?? resolvedStu.admission_no ?? p.cic_no;
          const stuId = resolvedStu.id || p.id || '';
          const name = resolvedStu.name || resolvedStu.full_name || p.name || p.full_name || 'Participant';

          const uniqueKey = stuId || (stuCic ? `cic-${stuCic}` : '') || (stuChest ? `chest-${stuChest}` : '') || `reg-p-${reg.id}-${name}`;

          if (!itemStudents.has(uniqueKey)) {
            itemStudents.set(uniqueKey, {
              studentId: stuId,
              chestNo: stuChest || '—',
              cicNo: stuCic,
              name,
              collegeAfflNo: reg.college_affl_no,
              collegeName: col?.name,
              isGroup: true
            });
          }
        }
      }

      // Case B: Direct student object on registration
      if (reg.student) {
        const stu = reg.student;
        const canonicalChest = getCanonicalChestNo(stu);
        const stuChest = (canonicalChest && canonicalChest !== '—') ? canonicalChest : (stu.chest_no ? String(stu.chest_no).trim() : '');
        const stuCic = stu.cic_no ?? stu.admission_no;
        const stuId = stu.id || '';
        const name = stu.name || stu.full_name || 'Participant';

        const uniqueKey = stuId || (stuCic ? `cic-${stuCic}` : '') || (stuChest ? `chest-${stuChest}` : '') || `reg-s-${reg.id}`;

        if (!itemStudents.has(uniqueKey)) {
          itemStudents.set(uniqueKey, {
            studentId: stuId,
            chestNo: stuChest || '—',
            cicNo: stuCic,
            name,
            collegeAfflNo: reg.college_affl_no,
            collegeName: col?.name,
            isGroup
          });
        }
      }

      // Case C: Resolve student from chest_no or cic_no fields on registration
      const lookupIdentifier = reg.cic_no || reg.chest_no;
      if (lookupIdentifier) {
        const resolvedStu = findStudentByIdentifier(students, lookupIdentifier, reg.college_affl_no);
        if (resolvedStu) {
          const canonicalChest = getCanonicalChestNo(resolvedStu);
          const stuChest = (canonicalChest && canonicalChest !== '—') ? canonicalChest : (resolvedStu.chest_no ? String(resolvedStu.chest_no).trim() : '');
          const stuCic = resolvedStu.cic_no ?? resolvedStu.admission_no;
          const stuId = resolvedStu.id || '';
          const name = resolvedStu.name || resolvedStu.full_name || 'Participant';

          const uniqueKey = stuId || (stuCic ? `cic-${stuCic}` : '') || (stuChest ? `chest-${stuChest}` : '') || `stu-${stuId}`;

          if (!itemStudents.has(uniqueKey)) {
            itemStudents.set(uniqueKey, {
              studentId: stuId,
              chestNo: stuChest || '—',
              cicNo: stuCic,
              name,
              collegeAfflNo: reg.college_affl_no,
              collegeName: col?.name,
              isGroup
            });
          }
        } else {
          // Fallback registration participant row
          const fallbackChest = String(reg.chest_no || '').trim();
          const fallbackCic = reg.cic_no;
          const cleanChest = isUuid(fallbackChest) ? '—' : fallbackChest;
          const uniqueKey = `reg-anon-${reg.college_affl_no}-${fallbackCic || fallbackChest || reg.id}`;

          if (!itemStudents.has(uniqueKey)) {
            itemStudents.set(uniqueKey, {
              studentId: reg.id || uniqueKey,
              chestNo: cleanChest || '—',
              cicNo: fallbackCic,
              name: `Participant #${reg.college_affl_no}`,
              collegeAfflNo: reg.college_affl_no,
              collegeName: col?.name,
              isGroup
            });
          }
        }
      }
    }

    return map;
  }, [rawRegistrations, items, students, collegeMap]);

  // 2. Prepare scheduled events list with calculated start and end times
  const scheduledItemsList = useMemo(() => {
    const list: Array<{
      item: Item;
      schedule: Schedule;
      stageName: string;
      stageNumber: number | null;
      start: Date;
      end: Date;
      dateKey: string;
    }> = [];

    const itemMap = new Map<number, Item>(items.map(i => [Number(i.item_id), i]));

    for (const sch of rawSchedules) {
      if (!sch.starting) continue;

      const startDate = new Date(sch.starting);
      if (isNaN(startDate.getTime())) continue;

      let endDate: Date;
      if (sch.ending) {
        const parsedEnd = new Date(sch.ending);
        if (!isNaN(parsedEnd.getTime()) && parsedEnd.getTime() > startDate.getTime()) {
          endDate = parsedEnd;
        } else {
          endDate = new Date(startDate.getTime() + defaultDurationMinutes * 60000);
        }
      } else {
        endDate = new Date(startDate.getTime() + defaultDurationMinutes * 60000);
      }

      const item = sch.item || itemMap.get(Number(sch.item_id));
      if (!item) continue;

      const stageNumber = sch.stage_number != null ? Number(sch.stage_number) : null;
      let stageName = 'Unassigned Venue';
      if (stageNumber != null && stageMap.has(stageNumber)) {
        stageName = stageMap.get(stageNumber)!.name || `Stage ${stageNumber}`;
      } else if (sch.stage?.name) {
        stageName = sch.stage.name;
      } else if (stageNumber != null) {
        stageName = `Stage ${stageNumber}`;
      } else if (!isStageVenueApplicable(item)) {
        stageName = 'Digital / Off-Stage';
      }

      // Date key in YYYY-MM-DD
      const dateKey = startDate.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

      list.push({
        item,
        schedule: sch,
        stageName,
        stageNumber,
        start: startDate,
        end: endDate,
        dateKey
      });
    }

    // Sort by starting time ascending
    return list.sort((a, b) => a.start.getTime() - b.start.getTime());
  }, [rawSchedules, items, stageMap, defaultDurationMinutes]);

  // Unique scheduled dates for the date filter dropdown
  const uniqueScheduledDates = useMemo(() => {
    const map = new Map<string, string>();
    for (const entry of scheduledItemsList) {
      if (!map.has(entry.dateKey)) {
        map.set(
          entry.dateKey,
          formatIstDisplay(entry.start, { showDateOnly: true })
        );
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [scheduledItemsList]);

  // 3. Find Schedule Clashes and Adjacency Warnings
  const allConflictPairs = useMemo(() => {
    const conflicts: ScheduleConflictPair[] = [];
    const n = scheduledItemsList.length;
    const bufferMs = adjacencyBufferMinutes * 60000;

    for (let i = 0; i < n; i++) {
      const entryA = scheduledItemsList[i];
      const studentsInA = enrolledStudentsByItem.get(Number(entryA.item.item_id));
      if (!studentsInA || studentsInA.size === 0) continue;

      for (let j = i + 1; j < n; j++) {
        const entryB = scheduledItemsList[j];

        // Quick date or distance check: If entryB starts well after entryA ends plus buffer, break early for this i
        const timeDiff = entryB.start.getTime() - entryA.end.getTime();
        if (timeDiff > bufferMs && entryB.start.getTime() > entryA.start.getTime() + 86400000) {
          // If already separated by more than buffer and on later dates, cannot overlap or be adjacent
          // (Since array is sorted by start time)
          continue;
        }

        const studentsInB = enrolledStudentsByItem.get(Number(entryB.item.item_id));
        if (!studentsInB || studentsInB.size === 0) continue;

        // Check time relation
        const startA = entryA.start.getTime();
        const endA = entryA.end.getTime();
        const startB = entryB.start.getTime();
        const endB = entryB.end.getTime();

        let isOverlap = false;
        let isAdjacent = false;
        let overlapMins = 0;
        let gapMins = 0;

        // Overlapping condition: startA < endB && startB < endA
        if (startA < endB && startB < endA) {
          isOverlap = true;
          const overlapStart = Math.max(startA, startB);
          const overlapEnd = Math.min(endA, endB);
          overlapMins = Math.max(1, Math.round((overlapEnd - overlapStart) / 60000));
        } else {
          // Not overlapping. Check if adjacent.
          // Since entryA.start <= entryB.start (because sorted), entryA either ended before entryB started
          if (endA <= startB) {
            gapMins = Math.round((startB - endA) / 60000);
          } else if (endB <= startA) {
            gapMins = Math.round((startA - endB) / 60000);
          } else {
            gapMins = 0;
          }

          // Same calendar day or within adjacency buffer
          const sameDay = entryA.dateKey === entryB.dateKey;
          if (sameDay && gapMins >= 0 && gapMins <= adjacencyBufferMinutes) {
            isAdjacent = true;
          }
        }

        // If neither overlapping nor adjacent, move on
        if (!isOverlap && !isAdjacent) continue;

        // Check if there are any common registered students
        const commonStudents: ConflictedStudentInfo[] = [];
        for (const [key, studentA] of studentsInA.entries()) {
          if (studentsInB.has(key)) {
            const studentB = studentsInB.get(key)!;
            commonStudents.push({
              studentId: studentA.studentId || studentB.studentId,
              chestNo: studentA.chestNo !== '—' ? studentA.chestNo : studentB.chestNo,
              cicNo: studentA.cicNo || studentB.cicNo,
              name: studentA.name || studentB.name,
              collegeAfflNo: studentA.collegeAfflNo || studentB.collegeAfflNo,
              collegeName: studentA.collegeName || studentB.collegeName,
              eventARole: studentA.isGroup ? 'Group' : 'Single',
              eventBRole: studentB.isGroup ? 'Group' : 'Single'
            });
          }
        }

        if (commonStudents.length > 0) {
          const conflictType: ConflictType = isOverlap ? 'CLASH' : 'WARNING';
          const isSameStage = entryA.stageNumber != null && entryB.stageNumber != null && entryA.stageNumber === entryB.stageNumber;

          conflicts.push({
            id: `${entryA.item.item_id}-${entryB.item.item_id}`,
            conflictType,
            itemA: entryA.item,
            itemB: entryB.item,
            scheduleA: entryA.schedule,
            scheduleB: entryB.schedule,
            stageNameA: entryA.stageName,
            stageNameB: entryB.stageName,
            startA: entryA.start,
            endA: entryA.end,
            startB: entryB.start,
            endB: entryB.end,
            overlapMinutes: isOverlap ? overlapMins : undefined,
            gapMinutes: isAdjacent ? gapMins : undefined,
            isSameStage,
            sameDay: entryA.dateKey === entryB.dateKey,
            dateKey: entryA.dateKey,
            conflictedStudents: commonStudents
          });
        }
      }
    }

    // Sort: CLASH first (most critical), then WARNING, then by starting time
    return conflicts.sort((a, b) => {
      if (a.conflictType !== b.conflictType) {
        return a.conflictType === 'CLASH' ? -1 : 1;
      }
      return a.startA.getTime() - b.startA.getTime();
    });
  }, [scheduledItemsList, enrolledStudentsByItem, adjacencyBufferMinutes]);

  // Metric counts
  const clashCount = useMemo(() => allConflictPairs.filter(c => c.conflictType === 'CLASH').length, [allConflictPairs]);
  const warningCount = useMemo(() => allConflictPairs.filter(c => c.conflictType === 'WARNING').length, [allConflictPairs]);

  const uniqueAffectedStudentsCount = useMemo(() => {
    const set = new Set<string>();
    for (const conf of allConflictPairs) {
      for (const s of conf.conflictedStudents) {
        const k = s.studentId || (s.cicNo ? String(s.cicNo) : '') || s.chestNo || s.name;
        if (k) set.add(k);
      }
    }
    return set.size;
  }, [allConflictPairs]);

  // Map for fast item lookup by ID
  const itemByIdMap = useMemo(() => {
    return new Map<number, Item>(items.map(i => [Number(i.item_id || i.id), i]));
  }, [items]);

  // Map for fast schedule lookup by item_id
  const scheduleByItemIdMap = useMemo(() => {
    const map = new Map<number, Schedule>();
    for (const s of rawSchedules) {
      if (s && s.item_id != null) {
        map.set(Number(s.item_id), s);
      }
    }
    return map;
  }, [rawSchedules]);

  // Normalized phase key helper
  const getPhaseKey = (item: Item | null): string => {
    if (!item) return '';
    const p = (item.phase || item.category || '').toLowerCase().trim();
    if (!p || p === 'gen' || p === 'general') return 'general';
    if (p.includes('found') || p === 'fd') return 'foundation';
    if (p.includes('thamheed') || p === 'th') return 'thamheediyya';
    if (p.includes('aliya') || p === 'al') return 'aliya';
    if (p.includes('pg')) return 'pg';
    return p;
  };

  // Group items by phase sorted cleanly for the selector dropdown
  const groupedItemsByPhase = useMemo(() => {
    const groups = new Map<string, { label: string; items: Item[] }>();
    for (const item of items) {
      const key = getPhaseKey(item);
      const rawLabel = (item.phase || item.category || 'General').trim();
      if (!groups.has(key)) {
        groups.set(key, { label: rawLabel, items: [] });
      }
      groups.get(key)!.items.push(item);
    }

    for (const g of groups.values()) {
      g.items.sort((a, b) => {
        const codeCmp = (a.item_code || a.code || '').localeCompare(b.item_code || b.code || '', undefined, { numeric: true });
        if (codeCmp !== 0) return codeCmp;
        return (a.name_eng || a.name || '').localeCompare(b.name_eng || b.name || '');
      });
    }

    return Array.from(groups.entries()).sort((a, b) => a[1].label.localeCompare(b[1].label));
  }, [items]);

  // Selected target item for Universal Phase Clash Comparison
  const universalBaseItem = useMemo(() => {
    if (!universalCompareItemId) return null;
    return itemByIdMap.get(universalCompareItemId) || null;
  }, [universalCompareItemId, itemByIdMap]);

  // Reset expanded row when base event changes
  useEffect(() => {
    setExpandedCompareTargetId(null);
  }, [universalCompareItemId]);

  // Helper to resolve timing and stage info for any item
  const resolveItemScheduleTiming = (item: Item, sch?: Schedule) => {
    let start: Date | null = null;
    let end: Date | null = null;
    let isScheduled = false;
    let stageName = 'Unassigned Venue';

    if (sch?.starting) {
      const s = new Date(sch.starting);
      if (!isNaN(s.getTime())) {
        start = s;
        isScheduled = true;
        if (sch.ending) {
          const e = new Date(sch.ending);
          if (!isNaN(e.getTime()) && e.getTime() > s.getTime()) {
            end = e;
          } else {
            end = new Date(s.getTime() + defaultDurationMinutes * 60000);
          }
        } else {
          end = new Date(s.getTime() + defaultDurationMinutes * 60000);
        }
      }
    }

    const stageNum = sch?.stage_number != null ? Number(sch.stage_number) : null;
    if (stageNum != null && stageMap.has(stageNum)) {
      stageName = stageMap.get(stageNum)!.name || `Stage ${stageNum}`;
    } else if (sch?.stage?.name) {
      stageName = sch.stage.name;
    } else if (stageNum != null) {
      stageName = `Stage ${stageNum}`;
    } else if (!isStageVenueApplicable(item)) {
      stageName = 'Digital / Off-Stage';
    }

    return { start, end, isScheduled, stageNum, stageName };
  };

  // Universal Phase Clash Comparison rows & aggregate counts
  const universalComparisonData = useMemo(() => {
    if (!universalBaseItem) return null;

    const baseId = Number(universalBaseItem.item_id || universalBaseItem.id);
    const basePhaseKey = getPhaseKey(universalBaseItem);
    const isBaseGeneral = basePhaseKey === 'general';
    const baseSchedule = scheduleByItemIdMap.get(baseId);
    const baseTiming = resolveItemScheduleTiming(universalBaseItem, baseSchedule);
    const baseStudents = enrolledStudentsByItem.get(baseId);

    const comparableItems = items.filter(item => {
      const itmId = Number(item.item_id || item.id);
      if (itmId === baseId) return false;
      // General-phase items can share participants across phases, so compare against all items;
      // other phases compare against their own phase plus General items.
      if (isBaseGeneral) return true;
      const targetPhaseKey = getPhaseKey(item);
      return targetPhaseKey === basePhaseKey || targetPhaseKey === 'general';
    });

    const rows = comparableItems.map(targetItem => {
      const targetId = Number(targetItem.item_id || targetItem.id);
      const targetSchedule = scheduleByItemIdMap.get(targetId);
      const targetTiming = resolveItemScheduleTiming(targetItem, targetSchedule);
      const targetStudents = enrolledStudentsByItem.get(targetId);

      // Compute shared students (roster overlap)
      const commonStudents: ConflictedStudentInfo[] = [];
      if (baseStudents && targetStudents) {
        for (const [key, stuA] of baseStudents.entries()) {
          if (targetStudents.has(key)) {
            const stuB = targetStudents.get(key)!;
            commonStudents.push({
              studentId: stuA.studentId || stuB.studentId,
              chestNo: stuA.chestNo !== '—' ? stuA.chestNo : stuB.chestNo,
              cicNo: stuA.cicNo || stuB.cicNo,
              name: stuA.name || stuB.name,
              collegeAfflNo: stuA.collegeAfflNo || stuB.collegeAfflNo,
              collegeName: stuA.collegeName || stuB.collegeName,
              eventARole: stuA.isGroup ? 'Group' : 'Single',
              eventBRole: stuB.isGroup ? 'Group' : 'Single'
            });
          }
        }
      }

      // Compute time relation if both are scheduled
      let isOverlap = false;
      let isAdjacent = false;
      let overlapMins = 0;
      let gapMins = 0;
      let isSameDay = false;
      const isSameStage =
        baseTiming.stageNum != null &&
        targetTiming.stageNum != null &&
        baseTiming.stageNum === targetTiming.stageNum;

      if (baseTiming.start && baseTiming.end && targetTiming.start && targetTiming.end) {
        const sA = baseTiming.start.getTime();
        const eA = baseTiming.end.getTime();
        const sB = targetTiming.start.getTime();
        const eB = targetTiming.end.getTime();

        const dateA = baseTiming.start.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        const dateB = targetTiming.start.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        isSameDay = dateA === dateB;

        if (sA < eB && sB < eA) {
          isOverlap = true;
          const oStart = Math.max(sA, sB);
          const oEnd = Math.min(eA, eB);
          overlapMins = Math.max(1, Math.round((oEnd - oStart) / 60000));
        } else {
          if (eA <= sB) {
            gapMins = Math.round((sB - eA) / 60000);
          } else if (eB <= sA) {
            gapMins = Math.round((sA - eB) / 60000);
          }
          if (isSameDay && gapMins >= 0 && gapMins <= adjacencyBufferMinutes) {
            isAdjacent = true;
          }
        }
      }

      const sharedCount = commonStudents.length;
      const hasScheduleConflict = sharedCount > 0 && (isOverlap || isAdjacent);

      return {
        targetId,
        targetItem,
        targetSchedule,
        targetTiming,
        totalEnrolledTarget: targetStudents ? targetStudents.size : 0,
        commonStudents,
        sharedCount,
        isOverlap,
        isAdjacent,
        overlapMins,
        gapMins,
        isSameDay,
        isSameStage,
        hasScheduleConflict
      };
    });

    // Sort: direct time clash with shared students first, then adjacent warning, then shared count desc, then item code asc
    rows.sort((a, b) => {
      const scoreA = a.sharedCount > 0 ? (a.isOverlap ? 3 : a.isAdjacent ? 2 : 1) : 0;
      const scoreB = b.sharedCount > 0 ? (b.isOverlap ? 3 : b.isAdjacent ? 2 : 1) : 0;
      if (scoreA !== scoreB) return scoreB - scoreA;
      if (a.sharedCount !== b.sharedCount) return b.sharedCount - a.sharedCount;
      const codeA = a.targetItem.item_code || a.targetItem.code || '';
      const codeB = b.targetItem.item_code || b.targetItem.code || '';
      return codeA.localeCompare(codeB, undefined, { numeric: true });
    });

    const eventsWithSharedCount = rows.filter(r => r.sharedCount > 0).length;
    const scheduleClashesCount = rows.filter(r => r.hasScheduleConflict).length;
    const conflictFreeCount = rows.filter(r => r.sharedCount === 0).length;
    const totalSharedRegistrations = rows.reduce((sum, r) => sum + r.sharedCount, 0);

    return {
      baseItem: universalBaseItem,
      baseId,
      basePhaseKey,
      isBaseGeneral,
      baseSchedule,
      baseTiming,
      totalEnrolledBase: baseStudents ? baseStudents.size : 0,
      rows,
      eventsWithSharedCount,
      scheduleClashesCount,
      conflictFreeCount,
      totalSharedRegistrations
    };
  }, [
    universalBaseItem,
    items,
    scheduleByItemIdMap,
    enrolledStudentsByItem,
    defaultDurationMinutes,
    stageMap,
    adjacencyBufferMinutes
  ]);

  // Filtered Universal Comparison rows
  const filteredUniversalRows = useMemo(() => {
    if (!universalComparisonData) return [];
    return universalComparisonData.rows.filter(row => {
      if (universalFilterMode === 'with_conflicts' && row.sharedCount === 0) return false;
      if (universalFilterMode === 'schedule_clashes' && !row.hasScheduleConflict) return false;
      if (universalFilterMode === 'conflict_free' && row.sharedCount > 0) return false;

      if (universalSearchQuery.trim()) {
        const q = universalSearchQuery.toLowerCase().trim();
        const code = (row.targetItem.item_code || row.targetItem.code || '').toLowerCase();
        const name = (row.targetItem.name_eng || row.targetItem.name || '').toLowerCase();
        const nameMal = (row.targetItem.name_mal || '').toLowerCase();
        const phase = (row.targetItem.phase || row.targetItem.category || 'General').toLowerCase();
        const stage = row.targetTiming.stageName.toLowerCase();
        const matchStudent = row.commonStudents.some(s =>
          s.name.toLowerCase().includes(q) ||
          s.chestNo.toLowerCase().includes(q) ||
          (s.cicNo ? String(s.cicNo).toLowerCase().includes(q) : false)
        );
        if (!code.includes(q) && !name.includes(q) && !nameMal.includes(q) && !phase.includes(q) && !stage.includes(q) && !matchStudent) {
          return false;
        }
      }

      return true;
    });
  }, [universalComparisonData, universalFilterMode, universalSearchQuery]);

  // Filtered conflicts
  const filteredConflicts = useMemo(() => {
    return allConflictPairs.filter(c => {
      // 1. Conflict type filter
      if (conflictTypeFilter !== 'all' && c.conflictType !== conflictTypeFilter) {
        return false;
      }

      // 2. Stage filter
      if (stageFilter !== 'all') {
        const stageNum = parseInt(stageFilter, 10);
        const matchA = c.scheduleA.stage_number === stageNum;
        const matchB = c.scheduleB.stage_number === stageNum;
        if (!matchA && !matchB) return false;
      }

      // 3. Date filter
      if (dateFilter !== 'all' && c.dateKey !== dateFilter) {
        return false;
      }

      // 4. Student filter (if a specific student was pinned)
      if (selectedStudentKey) {
        const hasSelectedStudent = c.conflictedStudents.some(s => {
          const k = s.studentId || (s.cicNo ? String(s.cicNo) : '') || s.chestNo;
          return k === selectedStudentKey;
        });
        if (!hasSelectedStudent) return false;
      }

      // 5. Search query match
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const codeA = (c.itemA.item_code || c.itemA.code || '').toLowerCase();
        const nameA = (c.itemA.name_eng || c.itemA.name || '').toLowerCase();
        const codeB = (c.itemB.item_code || c.itemB.code || '').toLowerCase();
        const nameB = (c.itemB.name_eng || c.itemB.name || '').toLowerCase();
        const stageA = c.stageNameA.toLowerCase();
        const stageB = c.stageNameB.toLowerCase();

        const matchItem = codeA.includes(q) || nameA.includes(q) || codeB.includes(q) || nameB.includes(q) || stageA.includes(q) || stageB.includes(q);

        const matchStudent = c.conflictedStudents.some(s => {
          const name = s.name.toLowerCase();
          const chest = s.chestNo.toLowerCase();
          const cic = s.cicNo ? String(s.cicNo).toLowerCase() : '';
          const colName = (s.collegeName || '').toLowerCase();
          const colAffl = String(s.collegeAfflNo);
          return name.includes(q) || chest.includes(q) || cic.includes(q) || colName.includes(q) || colAffl.includes(q);
        });

        if (!matchItem && !matchStudent) {
          return false;
        }
      }

      return true;
    });
  }, [allConflictPairs, conflictTypeFilter, stageFilter, dateFilter, selectedStudentKey, searchQuery]);

  // Export CSV Report
  const handleExportCsv = () => {
    if (allConflictPairs.length === 0) {
      alert('No clashes or warnings available to export.');
      return;
    }

    const headers = [
      'Severity',
      'Event 1 Code',
      'Event 1 Name',
      'Event 1 Stage',
      'Event 1 Timing',
      'Event 2 Code',
      'Event 2 Name',
      'Event 2 Stage',
      'Event 2 Timing',
      'Time Relation',
      'Venue Relation',
      'Student Chest No',
      'Student CIC',
      'Student Name',
      'College Affiliation',
      'College Name',
      'Role in Event 1',
      'Role in Event 2'
    ];

    const rows: (string | number)[][] = [];

    allConflictPairs.forEach(conf => {
      const timeRelation = conf.conflictType === 'CLASH'
        ? `Overlaps by ${conf.overlapMinutes} min(s)`
        : `Adjacent (${conf.gapMinutes} min gap)`;
      const venueRelation = conf.isSameStage
        ? 'Same Stage'
        : `Cross-Venue (${conf.stageNameA} to ${conf.stageNameB})`;

      const time1 = `${formatIstDisplay(conf.startA, { showDateOnly: true })} ${formatIstDisplay(conf.startA, { showTimeOnly: true })} - ${formatIstDisplay(conf.endA, { showTimeOnly: true })}`;
      const time2 = `${formatIstDisplay(conf.startB, { showDateOnly: true })} ${formatIstDisplay(conf.startB, { showTimeOnly: true })} - ${formatIstDisplay(conf.endB, { showTimeOnly: true })}`;

      conf.conflictedStudents.forEach(stu => {
        rows.push([
          conf.conflictType === 'CLASH' ? 'CLASH (Same Time)' : 'WARNING (Adjacent Times)',
          conf.itemA.item_code || conf.itemA.code || `ITM-${conf.itemA.item_id}`,
          conf.itemA.name_eng || conf.itemA.name || '',
          conf.stageNameA,
          time1,
          conf.itemB.item_code || conf.itemB.code || `ITM-${conf.itemB.item_id}`,
          conf.itemB.name_eng || conf.itemB.name || '',
          conf.stageNameB,
          time2,
          timeRelation,
          venueRelation,
          stu.chestNo,
          stu.cicNo || '—',
          stu.name,
          stu.collegeAfflNo,
          stu.collegeName || '',
          stu.eventARole,
          stu.eventBRole
        ]);
      });
    });

    const dateSlug = new Date().toISOString().slice(0, 10);
    downloadCsv(`Schedule_Clashes_and_Warnings_Report_${dateSlug}.csv`, headers, rows);
  };

  // Open Quick Reschedule Modal
  const handleOpenReschedule = (item: Item, sch: Schedule) => {
    const isStageApplicable = isStageVenueApplicable(item);
    let startDateStr = new Date().toISOString().slice(0, 10);
    let startTimeStr = '09:30';
    let endDateStr = startDateStr;
    let endTimeStr = '10:15';
    let stageNum: number | null = isStageApplicable ? (stages[0]?.stage_number || 1) : null;
    let currentStatus: StageStatus = 'Upcoming';

    if (sch) {
      if (isStageApplicable) {
        stageNum = sch.stage_number ?? stageNum;
      }
      currentStatus = (sch.status as StageStatus) || 'Upcoming';

      if (sch.starting) {
        const sDate = new Date(sch.starting);
        startDateStr = sDate.toISOString().slice(0, 10);
        startTimeStr = `${String(sDate.getHours()).padStart(2, '0')}:${String(sDate.getMinutes()).padStart(2, '0')}`;
      }

      if (sch.ending) {
        const eDate = new Date(sch.ending);
        endDateStr = eDate.toISOString().slice(0, 10);
        endTimeStr = `${String(eDate.getHours()).padStart(2, '0')}:${String(eDate.getMinutes()).padStart(2, '0')}`;
      } else {
        endDateStr = startDateStr;
      }
    }

    setRescheduleItem(item);
    setRescheduleForm({
      stageNumber: stageNum,
      startDate: startDateStr,
      startTime: startTimeStr,
      endDate: endDateStr,
      endTime: endTimeStr,
      status: currentStatus
    });
  };

  // Save Schedule updates
  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleItem) return;

    setIsSavingSchedule(true);
    try {
      const isStageApplicable = isStageVenueApplicable(rescheduleItem);
      const resolvedStageNumber = isStageApplicable && rescheduleForm.stageNumber
        ? Number(rescheduleForm.stageNumber)
        : null;

      const startingIso = new Date(`${rescheduleForm.startDate}T${rescheduleForm.startTime}:00`).toISOString();
      const endingIso = rescheduleForm.endDate && rescheduleForm.endTime
        ? new Date(`${rescheduleForm.endDate}T${rescheduleForm.endTime}:00`).toISOString()
        : undefined;

      const res = await festService.saveSchedule({
        item_id: Number(rescheduleItem.item_id || rescheduleItem.id),
        stage_number: resolvedStageNumber,
        starting: startingIso,
        ending: endingIso,
        status: rescheduleForm.status
      });

      if (res.success) {
        showToast(`Schedule adjusted for ${rescheduleItem.name_eng || rescheduleItem.name}`);
        setRescheduleItem(null);
        triggerRefresh();
      } else {
        alert(res.error || 'Failed to update schedule');
      }
    } catch (err: any) {
      alert(err.message || 'Error saving schedule');
    } finally {
      setIsSavingSchedule(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl bg-slate-900 border border-[var(--border-subtle)] text-white text-xs font-heading font-semibold shadow-2xl flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Header Card */}
      <Card className="[box-shadow:var(--shadow-card),var(--glass-highlight)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl overflow-hidden">
        <CardHeader className="pb-4 border-b border-[var(--border-subtle)]/60">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.6)] shrink-0" />
                <span className="text-[11px] font-heading font-bold text-rose-500 uppercase tracking-wider">
                  Live Operations Inspector
                </span>
              </div>
              <CardTitle className="font-heading font-extrabold text-xl text-[var(--text-primary)] mt-1 flex items-center gap-2.5">
                <CalendarClock className="w-5 h-5 text-rose-500 shrink-0" />
                Schedule Clash &amp; Adjacency Check
              </CardTitle>
              <CardDescription className="text-xs text-[var(--text-muted)] font-sans mt-0.5">
                Automatically identifies events running at identical times or tight adjacent slots where registered students share common enrollment.
              </CardDescription>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={handleManualSync}
                disabled={isSyncing}
                className="h-9 text-xs font-semibold gap-1.5 cursor-pointer"
                title="Re-evaluate latest database schedules and student rosters"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-rose-500' : ''}`} />
                <span>{isSyncing ? 'Evaluating...' : 'Sync & Check'}</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={handleExportCsv}
                disabled={allConflictPairs.length === 0}
                className="h-9 text-xs font-semibold gap-1.5 cursor-pointer"
                title="Download CSV export of all schedule conflicts"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Report</span>
              </Button>
            </div>
          </div>
        </CardHeader>

        {/* Quick Metrics Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 bg-[var(--bg-subtle)]/40 border-b border-[var(--border-subtle)]/50">
          {/* 1. Direct Clashes (Overlap) */}
          <div className="p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] [box-shadow:var(--shadow-card)]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-heading font-bold text-rose-500 uppercase tracking-wide flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-rose-500" />
                Direct Clashes
              </span>
              <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md ${clashCount > 0 ? 'bg-rose-500/10 text-rose-500 border border-rose-500/20' : 'bg-slate-500/10 text-slate-400'}`}>
                Same Time
              </span>
            </div>
            <p className="text-2xl font-heading font-extrabold font-mono tabular-nums text-[var(--text-primary)] mt-1.5">
              {clashCount}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              {clashCount === 0 ? 'No simultaneous student conflicts' : `${clashCount} event pair${clashCount === 1 ? '' : 's'} overlap simultaneously`}
            </p>
          </div>

          {/* 2. Adjacency Warnings */}
          <div className="p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] [box-shadow:var(--shadow-card)]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-heading font-bold text-amber-500 uppercase tracking-wide flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                Adjacent Warnings
              </span>
              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-amber-500/10 text-amber-500 border border-amber-500/20">
                &le; {adjacencyBufferMinutes}m Gap
              </span>
            </div>
            <p className="text-2xl font-heading font-extrabold font-mono tabular-nums text-[var(--text-primary)] mt-1.5">
              {warningCount}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              {warningCount === 0 ? 'No tight back-to-back transitions' : `${warningCount} tight transition${warningCount === 1 ? '' : 's'} on roster`}
            </p>
          </div>

          {/* 3. Affected Students */}
          <div className="p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] [box-shadow:var(--shadow-card)]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-heading font-bold text-[var(--text-secondary)] uppercase tracking-wide flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-indigo-400" />
                Students Affected
              </span>
              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                Unique
              </span>
            </div>
            <p className="text-2xl font-heading font-extrabold font-mono tabular-nums text-[var(--text-primary)] mt-1.5">
              {uniqueAffectedStudentsCount}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              Participants enrolled in conflicted slots
            </p>
          </div>

          {/* 4. Total Scheduled Events */}
          <div className="p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] [box-shadow:var(--shadow-card)]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-heading font-bold text-[var(--text-secondary)] uppercase tracking-wide flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                Scheduled Items
              </span>
              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                Active
              </span>
            </div>
            <p className="text-2xl font-heading font-extrabold font-mono tabular-nums text-[var(--text-primary)] mt-1.5">
              {scheduledItemsList.length}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              Of {items.length} total catalog events
            </p>
          </div>
        </div>

        {/* Filter & Configuration Bar */}
        <div className="p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            {/* Search Input */}
            <div className="md:col-span-5 relative">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search student name, chest #, event code, college..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full h-9 pl-9 pr-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-rose-500/60 transition-colors"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  &times;
                </button>
              )}
            </div>

            {/* Severity Filter Pills */}
            <div className="md:col-span-4 flex items-center gap-1 bg-[var(--bg-subtle)] p-1 rounded-xl border border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setConflictTypeFilter('all')}
                className={`flex-1 py-1 px-2 rounded-lg text-xs font-heading font-semibold transition-colors ${
                  conflictTypeFilter === 'all'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                All ({allConflictPairs.length})
              </button>
              <button
                type="button"
                onClick={() => setConflictTypeFilter('CLASH')}
                className={`flex-1 py-1 px-2 rounded-lg text-xs font-heading font-semibold transition-colors flex items-center justify-center gap-1 ${
                  conflictTypeFilter === 'CLASH'
                    ? 'bg-rose-500/10 text-rose-500 border border-rose-500/30'
                    : 'text-[var(--text-muted)] hover:text-rose-500'
                }`}
              >
                <Flame className="w-3 h-3 text-rose-500" />
                Clashes ({clashCount})
              </button>
              <button
                type="button"
                onClick={() => setConflictTypeFilter('WARNING')}
                className={`flex-1 py-1 px-2 rounded-lg text-xs font-heading font-semibold transition-colors flex items-center justify-center gap-1 ${
                  conflictTypeFilter === 'WARNING'
                    ? 'bg-amber-500/10 text-amber-500 border border-amber-500/30'
                    : 'text-[var(--text-muted)] hover:text-amber-500'
                }`}
              >
                <AlertTriangle className="w-3 h-3 text-amber-500" />
                Warnings ({warningCount})
              </button>
            </div>

            {/* Date Filter Dropdown */}
            <div className="md:col-span-3">
              <select
                value={dateFilter}
                onChange={e => setDateFilter(e.target.value)}
                className="w-full h-9 px-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-rose-500/60"
              >
                <option value="all">All Dates ({uniqueScheduledDates.length} days)</option>
                {uniqueScheduledDates.map(([dKey, label]) => (
                  <option key={dKey} value={dKey}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Secondary Parameter Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]/40 text-xs text-[var(--text-muted)]">
            <div className="flex flex-wrap items-center gap-3">
              {/* Adjacency Buffer Selector */}
              <div className="flex items-center gap-1.5">
                <span className="font-heading font-semibold text-[var(--text-secondary)]">Adjacency Buffer:</span>
                <div className="flex items-center gap-1">
                  {[15, 30, 45, 60].map(mins => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setAdjacencyBufferMinutes(mins)}
                      className={`px-2 py-0.5 text-[11px] font-mono rounded-md border transition-colors cursor-pointer ${
                        adjacencyBufferMinutes === mins
                          ? 'bg-amber-500/20 text-amber-400 border-amber-500/40 font-bold'
                          : 'bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                      }`}
                      title={`Flag back-to-back events within ${mins} minutes as adjacency warnings`}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
              </div>

              {/* Default Duration Selector */}
              <div className="flex items-center gap-1.5 pl-3 border-l border-[var(--border-subtle)]">
                <span className="font-heading font-semibold text-[var(--text-secondary)]">Default Duration:</span>
                <div className="flex items-center gap-1">
                  {[30, 45, 60].map(mins => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setDefaultDurationMinutes(mins)}
                      className={`px-2 py-0.5 text-[11px] font-mono rounded-md border transition-colors cursor-pointer ${
                        defaultDurationMinutes === mins
                          ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40 font-bold'
                          : 'bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                      }`}
                      title={`Assumed event duration if no end time is specified: ${mins} minutes`}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
              </div>

              {/* Stage Filter */}
              <div className="flex items-center gap-1.5 pl-3 border-l border-[var(--border-subtle)]">
                <span className="font-heading font-semibold text-[var(--text-secondary)]">Stage:</span>
                <select
                  value={stageFilter}
                  onChange={e => setStageFilter(e.target.value)}
                  className="h-7 px-2 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-primary)] focus:outline-none"
                >
                  <option value="all">All Stages</option>
                  {stages.map(stg => (
                    <option key={stg.id} value={String(stg.stage_number)}>
                      Stage {stg.stage_number} ({stg.name})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selectedStudentKey && (
              <div className="flex items-center gap-1.5 bg-indigo-500/10 border border-indigo-500/20 px-2 py-0.5 rounded-lg text-indigo-300">
                <span>Filtering by student: <strong>{selectedStudentKey}</strong></span>
                <button
                  type="button"
                  onClick={() => setSelectedStudentKey(null)}
                  className="hover:text-white font-bold"
                >
                  &times;
                </button>
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* Universal Phase Clash Comparison Matrix */}
      <Card className="[box-shadow:var(--shadow-card),var(--glass-highlight)] border border-indigo-500/40 bg-gradient-to-b from-indigo-500/[0.03] to-[var(--bg-surface)] rounded-2xl overflow-hidden">
        <CardHeader className="pb-3 border-b border-[var(--border-subtle)]/60">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4" />
              </div>
              <div>
                <CardTitle className="font-heading font-extrabold text-base text-[var(--text-primary)] flex items-center gap-2">
                  <span>Universal Phase Clash Comparison</span>
                  <Badge variant="outline" className="text-[10px] font-mono border-indigo-500/30 text-indigo-400 bg-indigo-500/10">
                    {universalComparisonData
                      ? universalComparisonData.isBaseGeneral
                        ? 'All Phases (General)'
                        : 'Same Phase + General'
                      : 'Same Phase & General'}
                  </Badge>
                </CardTitle>
                <CardDescription className="text-xs text-[var(--text-muted)] font-sans mt-0.5">
                  Select an event to compare it against same-phase and General events (General events compare against all phases), displaying exact shared student conflict counts and schedule overlaps.
                </CardDescription>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsCompareSectionExpanded(prev => !prev)}
              className="text-xs font-heading font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-[var(--bg-subtle)] cursor-pointer transition-colors"
            >
              <span>{isCompareSectionExpanded ? 'Collapse' : 'Expand'}</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isCompareSectionExpanded ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </CardHeader>

        {isCompareSectionExpanded && (
          <CardContent className="p-4 space-y-4">
            {/* Target Event Selector */}
            <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)]/70 border border-[var(--border-subtle)] space-y-3">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex-1 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-heading font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0" />
                      <span>Select Target Event to Compare</span>
                    </label>
                    {universalBaseItem && (
                      <CategoryBadge category={universalBaseItem.phase || universalBaseItem.category} />
                    )}
                  </div>

                  <select
                    value={universalCompareItemId || ''}
                    onChange={e => {
                      const val = e.target.value ? parseInt(e.target.value, 10) : null;
                      setUniversalCompareItemId(val);
                    }}
                    className="w-full h-10 px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-indigo-500/60 font-sans cursor-pointer"
                  >
                    <option value="">-- Choose an Event ({items.length} catalog events) --</option>
                    {groupedItemsByPhase.map(([phaseKey, group]) => (
                      <optgroup key={phaseKey} label={`${group.label.replace(/_/g, ' ')} (${group.items.length})`}>
                        {group.items.map(item => {
                          const itmId = Number(item.item_id || item.id);
                          const code = item.item_code || item.code || `ITM-${itmId}`;
                          const name = item.name_eng || item.name || '';
                          return (
                            <option key={itmId} value={itmId}>
                              {code} — {name}
                            </option>
                          );
                        })}
                      </optgroup>
                    ))}
                  </select>
                </div>

                {universalComparisonData && (
                  <div className="flex flex-wrap items-center gap-2 md:self-end shrink-0">
                    <div className="px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono">
                      <span className="text-[var(--text-muted)]">Registered: </span>
                      <strong className="text-[var(--text-primary)]">{universalComparisonData.totalEnrolledBase}</strong>
                    </div>
                    <div className="px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono">
                      <span className="text-[var(--text-muted)]">Schedule: </span>
                      <strong className="text-[var(--text-primary)]">
                        {universalComparisonData.baseTiming.isScheduled && universalComparisonData.baseTiming.start
                          ? `${formatIstDisplay(universalComparisonData.baseTiming.start, { showDateOnly: true })} ${formatIstDisplay(universalComparisonData.baseTiming.start, { showTimeOnly: true })}`
                          : 'TBD'}
                      </strong>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleOpenReschedule(universalComparisonData.baseItem, universalComparisonData.baseSchedule!)}
                      className="h-9 text-xs font-semibold gap-1.5 cursor-pointer"
                      title="Reschedule selected event"
                    >
                      <Edit className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Reschedule Base</span>
                    </Button>
                  </div>
                )}
              </div>
            </div>

            {/* Universal Comparison Matrix Body */}
            {universalComparisonData ? (
              <div className="space-y-4">
                {/* Summary KPI Strip */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
                  <div className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                    <span className="text-[11px] font-heading font-semibold text-[var(--text-muted)] uppercase">
                      Comparable Events
                    </span>
                    <div className="text-xl font-heading font-extrabold font-mono text-[var(--text-primary)] mt-0.5">
                      {universalComparisonData.rows.length}
                    </div>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {universalComparisonData.isBaseGeneral
                        ? 'Across all phases (General check)'
                        : `In ${(universalComparisonData.baseItem.phase || universalComparisonData.baseItem.category || 'General').replace(/_/g, ' ')} + General`}
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                    <span className="text-[11px] font-heading font-semibold text-indigo-400 uppercase">
                      Roster Overlaps
                    </span>
                    <div className="text-xl font-heading font-extrabold font-mono text-[var(--text-primary)] mt-0.5">
                      {universalComparisonData.eventsWithSharedCount}
                    </div>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Events sharing {universalComparisonData.totalSharedRegistrations} student entry/entries
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                    <span className="text-[11px] font-heading font-semibold text-rose-500 uppercase">
                      Active Time Clashes
                    </span>
                    <div className="text-xl font-heading font-extrabold font-mono text-[var(--text-primary)] mt-0.5">
                      {universalComparisonData.scheduleClashesCount}
                    </div>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Overlapping or tight-adjacent slots
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                    <span className="text-[11px] font-heading font-semibold text-emerald-400 uppercase">
                      Conflict-Free
                    </span>
                    <div className="text-xl font-heading font-extrabold font-mono text-[var(--text-primary)] mt-0.5">
                      {universalComparisonData.conflictFreeCount}
                    </div>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      0 shared students (safe anytime)
                    </span>
                  </div>
                </div>

                {/* Search & Filter Controls for Phase List */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Filter events, phase, or student name..."
                      value={universalSearchQuery}
                      onChange={e => setUniversalSearchQuery(e.target.value)}
                      className="w-full h-8 pl-8 pr-7 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-indigo-500/60"
                    />
                    {universalSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setUniversalSearchQuery('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        &times;
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1 bg-[var(--bg-subtle)] p-1 rounded-xl border border-[var(--border-subtle)] text-[11px] font-heading font-semibold">
                    <button
                      type="button"
                      onClick={() => setUniversalFilterMode('all')}
                      className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                        universalFilterMode === 'all'
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      All ({universalComparisonData.rows.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setUniversalFilterMode('with_conflicts')}
                      className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                        universalFilterMode === 'with_conflicts'
                          ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30'
                          : 'text-[var(--text-muted)] hover:text-indigo-300'
                      }`}
                    >
                      Shared Students ({universalComparisonData.eventsWithSharedCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setUniversalFilterMode('schedule_clashes')}
                      className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                        universalFilterMode === 'schedule_clashes'
                          ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                          : 'text-[var(--text-muted)] hover:text-rose-400'
                      }`}
                    >
                      Time Clashes ({universalComparisonData.scheduleClashesCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setUniversalFilterMode('conflict_free')}
                      className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                        universalFilterMode === 'conflict_free'
                          ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                          : 'text-[var(--text-muted)] hover:text-emerald-400'
                      }`}
                    >
                      Safe ({universalComparisonData.conflictFreeCount})
                    </button>
                  </div>
                </div>

                {/* Comparable Events Comparison Table */}
                {filteredUniversalRows.length === 0 ? (
                  <div className="p-6 rounded-xl border border-dashed border-[var(--border-subtle)] text-center text-xs text-[var(--text-muted)]">
                    No comparable events match your current filter criteria.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                    <Table className="min-w-[740px] text-xs">
                      <TableHeader className="bg-[var(--bg-subtle)]/70">
                        <TableRow>
                          <TableHead className="font-heading font-bold text-[11px] text-[var(--text-secondary)]">Comparable Event</TableHead>
                          <TableHead className="font-heading font-bold text-[11px] text-[var(--text-secondary)]">Schedule &amp; Venue</TableHead>
                          <TableHead className="font-heading font-bold text-[11px] text-[var(--text-secondary)] text-center">Time Relation</TableHead>
                          <TableHead className="font-heading font-bold text-[11px] text-[var(--text-secondary)] text-center">Enrolled</TableHead>
                          <TableHead className="font-heading font-bold text-[11px] text-[var(--text-secondary)] text-center">Conflict Count</TableHead>
                          <TableHead className="font-heading font-bold text-[11px] text-[var(--text-secondary)] text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredUniversalRows.map(row => {
                          const code = row.targetItem.item_code || row.targetItem.code || `ITM-${row.targetId}`;
                          const name = row.targetItem.name_eng || row.targetItem.name || '';
                          const isExpanded = expandedCompareTargetId === row.targetId;
                          const bothScheduled = universalComparisonData.baseTiming.isScheduled && row.targetTiming.isScheduled;

                          return (
                            <React.Fragment key={row.targetId}>
                              <TableRow
                                className={`transition-colors ${
                                  row.sharedCount > 0 && row.isOverlap
                                    ? 'bg-rose-500/[0.04] hover:bg-rose-500/[0.08]'
                                    : row.sharedCount > 0 && row.isAdjacent
                                    ? 'bg-amber-500/[0.04] hover:bg-amber-500/[0.08]'
                                    : 'hover:bg-[var(--bg-hover)]'
                                }`}
                              >
                                <TableCell>
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-mono font-bold text-indigo-400 shrink-0">{code}</span>
                                    <CategoryBadge category={row.targetItem.phase || row.targetItem.category || 'General'} size="sm" />
                                    <Badge variant="outline" className="text-[10px] font-mono shrink-0">
                                      {row.targetItem.point_type === 'group' || row.targetItem.item_type === 'Group' ? 'Group' : 'Single'}
                                    </Badge>
                                  </div>
                                  <div className="font-heading font-semibold text-[var(--text-primary)] mt-0.5">
                                    {name}
                                  </div>
                                </TableCell>

                                <TableCell className="font-mono text-[11px]">
                                  {row.targetTiming.isScheduled && row.targetTiming.start ? (
                                    <div className="space-y-0.5">
                                      <div className="font-semibold text-[var(--text-primary)]">
                                        {formatIstDisplay(row.targetTiming.start, { showDateOnly: true })},{' '}
                                        {formatIstDisplay(row.targetTiming.start, { showTimeOnly: true })} &ndash;{' '}
                                        {row.targetTiming.end ? formatIstDisplay(row.targetTiming.end, { showTimeOnly: true }) : ''}
                                      </div>
                                      <div className="text-[10px] text-[var(--text-muted)] font-sans flex items-center gap-1">
                                        <MapPin className="w-3 h-3 text-indigo-400 shrink-0" />
                                        <span>{row.targetTiming.stageName}</span>
                                      </div>
                                    </div>
                                  ) : (
                                    <span className="text-[var(--text-muted)] italic font-sans">Not Scheduled (TBD)</span>
                                  )}
                                </TableCell>

                                <TableCell className="text-center font-mono text-[11px]">
                                  {!bothScheduled ? (
                                    <span className="text-[var(--text-muted)]">Pending Time</span>
                                  ) : row.isOverlap ? (
                                    <Badge className="bg-rose-500/15 text-rose-400 border border-rose-500/30 text-[10px]">
                                      Overlap (~{row.overlapMins}m)
                                    </Badge>
                                  ) : row.isAdjacent ? (
                                    <Badge className="bg-amber-500/15 text-amber-400 border border-amber-500/30 text-[10px]">
                                      Adjacent ({row.gapMins}m gap)
                                    </Badge>
                                  ) : (
                                    <span className="text-emerald-400/90 text-[11px]">Different Slot</span>
                                  )}
                                </TableCell>

                                <TableCell className="text-center font-mono font-semibold text-[var(--text-secondary)]">
                                  {row.totalEnrolledTarget}
                                </TableCell>

                                <TableCell className="text-center font-mono">
                                  {row.sharedCount === 0 ? (
                                    <Badge className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-[11px] font-bold">
                                      0 Conflicts
                                    </Badge>
                                  ) : row.isOverlap ? (
                                    <Badge className="bg-rose-500 text-white text-[11px] font-bold gap-1">
                                      <Flame className="w-3 h-3" />
                                      {row.sharedCount} Clash{row.sharedCount === 1 ? '' : 'es'}
                                    </Badge>
                                  ) : row.isAdjacent ? (
                                    <Badge className="bg-amber-500 text-black text-[11px] font-bold gap-1">
                                      <AlertTriangle className="w-3 h-3" />
                                      {row.sharedCount} Warning{row.sharedCount === 1 ? '' : 's'}
                                    </Badge>
                                  ) : (
                                    <Badge className="bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 text-[11px] font-bold">
                                      {row.sharedCount} Shared Student{row.sharedCount === 1 ? '' : 's'}
                                    </Badge>
                                  )}
                                </TableCell>

                                <TableCell className="text-right">
                                  <div className="flex items-center justify-end gap-1.5">
                                    {row.sharedCount > 0 && (
                                      <Button
                                        variant={isExpanded ? 'primary' : 'outline'}
                                        size="sm"
                                        onClick={() => setExpandedCompareTargetId(isExpanded ? null : row.targetId)}
                                        className="h-7 px-2 text-[11px] font-semibold cursor-pointer gap-1"
                                      >
                                        <Users className="w-3 h-3" />
                                        <span>{isExpanded ? 'Hide' : `View (${row.sharedCount})`}</span>
                                      </Button>
                                    )}
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() => handleOpenReschedule(row.targetItem, row.targetSchedule!)}
                                      className="h-7 px-2 text-[11px] font-semibold cursor-pointer"
                                      title={`Reschedule ${code}`}
                                    >
                                      <Edit className="w-3 h-3 text-indigo-400" />
                                    </Button>
                                  </div>
                                </TableCell>
                              </TableRow>

                              {isExpanded && row.sharedCount > 0 && (
                                <TableRow className="bg-[var(--bg-subtle)]/50">
                                  <TableCell colSpan={6} className="p-3">
                                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
                                      <div className="px-3 py-2 bg-[var(--bg-subtle)]/80 border-b border-[var(--border-subtle)] flex items-center justify-between text-[11px]">
                                        <span className="font-heading font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                                          <Users className="w-3.5 h-3.5 text-rose-400" />
                                          Conflicted Students Enrolled in Both{' '}
                                          {universalComparisonData.baseItem.item_code || universalComparisonData.baseItem.code} &amp; {code} ({row.sharedCount})
                                        </span>
                                      </div>
                                      <div className="overflow-x-auto">
                                        <Table className="text-xs">
                                          <TableHeader className="bg-[var(--bg-subtle)]/40">
                                            <TableRow>
                                              <TableHead className="font-heading font-bold text-[10px] text-[var(--text-secondary)]">Chest / CIC</TableHead>
                                              <TableHead className="font-heading font-bold text-[10px] text-[var(--text-secondary)]">Student Name</TableHead>
                                              <TableHead className="font-heading font-bold text-[10px] text-[var(--text-secondary)]">Institution</TableHead>
                                              <TableHead className="font-heading font-bold text-[10px] text-[var(--text-secondary)] text-center">
                                                In {universalComparisonData.baseItem.item_code || universalComparisonData.baseItem.code}
                                              </TableHead>
                                              <TableHead className="font-heading font-bold text-[10px] text-[var(--text-secondary)] text-center">
                                                In {code}
                                              </TableHead>
                                            </TableRow>
                                          </TableHeader>
                                          <TableBody>
                                            {row.commonStudents.map((stu, sIdx) => (
                                              <TableRow key={sIdx}>
                                                <TableCell className="font-mono text-[11px]">
                                                  <span className="font-bold text-[var(--text-primary)]">
                                                    {stu.chestNo !== '—' ? stu.chestNo : (stu.cicNo ? `Adm: ${stu.cicNo}` : '—')}
                                                  </span>
                                                  {stu.cicNo && stu.chestNo !== '—' && (
                                                    <span className="text-[10px] text-[var(--text-muted)] block">Adm: {stu.cicNo}</span>
                                                  )}
                                                </TableCell>
                                                <TableCell className="font-heading font-semibold text-[var(--text-primary)]">
                                                  {stu.name}
                                                </TableCell>
                                                <TableCell className="text-[var(--text-secondary)] font-sans">
                                                  {stu.collegeName || `College #${stu.collegeAfflNo}`}{' '}
                                                  <span className="text-[10px] font-mono text-[var(--text-muted)]">(#{stu.collegeAfflNo})</span>
                                                </TableCell>
                                                <TableCell className="text-center font-mono text-[10px]">
                                                  <Badge variant="outline" className={stu.eventARole === 'Group' ? 'border-indigo-500/30 text-indigo-300' : 'border-slate-500/30'}>
                                                    {stu.eventARole}
                                                  </Badge>
                                                </TableCell>
                                                <TableCell className="text-center font-mono text-[10px]">
                                                  <Badge variant="outline" className={stu.eventBRole === 'Group' ? 'border-indigo-500/30 text-indigo-300' : 'border-slate-500/30'}>
                                                    {stu.eventBRole}
                                                  </Badge>
                                                </TableCell>
                                              </TableRow>
                                            ))}
                                          </TableBody>
                                        </Table>
                                      </div>
                                    </div>
                                  </TableCell>
                                </TableRow>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-6 rounded-xl border border-dashed border-[var(--border-subtle)] text-center text-xs text-[var(--text-muted)] space-y-1">
                <Layers className="w-5 h-5 mx-auto text-[var(--text-muted)] opacity-60" />
                <p className="font-heading font-semibold text-[var(--text-secondary)]">
                  Select an Event above to view its universal clash matrix.
                </p>
                <p>
                  Same-phase and General events will be listed with shared student conflict counts and timing overlap status (General events compare against all phases).
                </p>
              </div>
            )}
          </CardContent>
        )}
      </Card>

      {/* Main Content Area */}
      {filteredConflicts.length === 0 ? (
        <Card className="[box-shadow:var(--shadow-card),var(--glass-highlight)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-10 text-center">
          {scheduledItemsList.length === 0 ? (
            <div className="max-w-md mx-auto space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-500 flex items-center justify-center mx-auto">
                <Calendar className="w-6 h-6" />
              </div>
              <h3 className="font-heading font-bold text-base text-[var(--text-primary)]">
                No Events Scheduled Yet
              </h3>
              <p className="text-xs text-[var(--text-muted)] font-sans">
                Please assign dates, timings, and auditoriums to items in the Stages &amp; Schedules tab first. Once events have timing assigned, conflict detection will automatically scan all registered students.
              </p>
              {onNavigateTab && (
                <Button
                  onClick={() => onNavigateTab('schedule')}
                  size="sm"
                  className="mt-2 text-xs font-semibold gap-1.5 cursor-pointer bg-[var(--f-saffron)] text-black hover:opacity-90"
                >
                  <Calendar className="w-4 h-4" />
                  <span>Go to Stages &amp; Schedules</span>
                </Button>
              )}
            </div>
          ) : (
            <div className="max-w-md mx-auto space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="font-heading font-bold text-base text-emerald-400">
                No Schedule Conflicts Detected
              </h3>
              <p className="text-xs text-[var(--text-muted)] font-sans">
                {conflictTypeFilter === 'all'
                  ? 'All evaluated events are either conflict-free or have distinct student rosters. No simultaneous clashes or tight transitions were found matching your current filters.'
                  : `No ${conflictTypeFilter === 'CLASH' ? 'direct clashes' : 'adjacent warnings'} found with the current filter settings.`}
              </p>
              {(searchQuery || conflictTypeFilter !== 'all' || stageFilter !== 'all' || dateFilter !== 'all' || selectedStudentKey) && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSearchQuery('');
                    setConflictTypeFilter('all');
                    setStageFilter('all');
                    setDateFilter('all');
                    setSelectedStudentKey(null);
                  }}
                  className="text-xs font-semibold cursor-pointer mt-2"
                >
                  Clear Filters
                </Button>
              )}
            </div>
          )}
        </Card>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-heading font-semibold text-[var(--text-muted)]">
              Showing <strong className="text-[var(--text-primary)] font-mono">{filteredConflicts.length}</strong> conflict {filteredConflicts.length === 1 ? 'pairing' : 'pairings'}
            </span>
            <span className="text-xs text-[var(--text-muted)]">
              Click &quot;Reschedule&quot; on either event to shift timings in real-time.
            </span>
          </div>

          {filteredConflicts.map(conf => {
            const isClash = conf.conflictType === 'CLASH';

            return (
              <Card
                key={conf.id}
                className={`[box-shadow:var(--shadow-card),var(--glass-highlight)] border rounded-2xl overflow-hidden transition-all duration-200 ${
                  isClash
                    ? 'border-rose-500/40 bg-gradient-to-b from-rose-500/[0.04] to-[var(--bg-surface)]'
                    : 'border-amber-500/40 bg-gradient-to-b from-amber-500/[0.04] to-[var(--bg-surface)]'
                }`}
              >
                {/* Conflict Status Top Bar */}
                <div
                  className={`px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b ${
                    isClash
                      ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                      : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {isClash ? (
                      <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500 text-white text-[11px] font-heading font-extrabold uppercase tracking-wide shadow-sm">
                        <Flame className="w-3.5 h-3.5" />
                        Direct Clash (Same Time)
                      </span>
                    ) : (
                      <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500 text-black text-[11px] font-heading font-extrabold uppercase tracking-wide shadow-sm">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Tight Adjacency Warning
                      </span>
                    )}

                    <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-md bg-[var(--bg-surface)]/80 text-[var(--text-primary)] border border-[var(--border-subtle)]">
                      {isClash
                        ? `Overlaps by ~${conf.overlapMinutes} minute${conf.overlapMinutes === 1 ? '' : 's'}`
                        : `Gap: ${conf.gapMinutes} minute${conf.gapMinutes === 1 ? '' : 's'} (${conf.gapMinutes === 0 ? 'Back-to-back' : 'Tight schedule'})`}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-sans font-medium text-[var(--text-secondary)] flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                      {formatIstDisplay(conf.startA, { showDateOnly: true })}
                    </span>

                    <span className={`text-[11px] font-mono px-2 py-0.5 rounded-md border ${
                      conf.isSameStage
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                        : 'bg-indigo-500/10 text-indigo-300 border-indigo-500/30'
                    }`}>
                      {conf.isSameStage
                        ? `Same Stage (${conf.stageNameA})`
                        : `Different Venues: ${conf.stageNameA} ➔ ${conf.stageNameB}`}
                    </span>
                  </div>
                </div>

                {/* Paired Events Side-by-Side Comparison */}
                <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--border-subtle)]">
                  {/* Event A Details */}
                  <div className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-xs text-rose-400">
                            {conf.itemA.item_code || conf.itemA.code || `ITM-${conf.itemA.item_id}`}
                          </span>
                          <CategoryBadge category={conf.itemA.category || conf.itemA.phase} />
                          <Badge variant="outline" className="text-[10px] font-mono">
                            {conf.itemA.point_type === 'group' || conf.itemA.item_type === 'Group' ? 'Group' : 'Single'}
                          </Badge>
                        </div>
                        <h4 className="font-heading font-bold text-sm text-[var(--text-primary)]">
                          {conf.itemA.name_eng || conf.itemA.name}
                        </h4>
                        {conf.itemA.name_mal && (
                          <p className="text-xs text-[var(--text-muted)] font-sans">
                            {conf.itemA.name_mal}
                          </p>
                        )}
                      </div>

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleOpenReschedule(conf.itemA, conf.scheduleA)}
                        className="h-7 text-[11px] font-semibold gap-1 shrink-0 cursor-pointer hover:border-rose-500/40"
                        title="Reschedule Event 1"
                      >
                        <Edit className="w-3 h-3 text-rose-400" />
                        <span>Reschedule</span>
                      </Button>
                    </div>

                    {/* Timing & Venue Box */}
                    <div className="p-2.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs space-y-1 font-mono">
                      <div className="flex items-center justify-between text-[var(--text-secondary)]">
                        <span className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[var(--f-saffron)]" />
                          Timing:
                        </span>
                        <strong className="text-[var(--text-primary)]">
                          {formatIstDisplay(conf.startA, { showTimeOnly: true })} &ndash; {formatIstDisplay(conf.endA, { showTimeOnly: true })}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between text-[var(--text-secondary)]">
                        <span className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-indigo-400" />
                          Auditorium:
                        </span>
                        <span className="font-heading font-semibold text-[var(--text-primary)]">
                          {conf.stageNameA}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Event B Details */}
                  <div className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-xs text-rose-400">
                            {conf.itemB.item_code || conf.itemB.code || `ITM-${conf.itemB.item_id}`}
                          </span>
                          <CategoryBadge category={conf.itemB.category || conf.itemB.phase} />
                          <Badge variant="outline" className="text-[10px] font-mono">
                            {conf.itemB.point_type === 'group' || conf.itemB.item_type === 'Group' ? 'Group' : 'Single'}
                          </Badge>
                        </div>
                        <h4 className="font-heading font-bold text-sm text-[var(--text-primary)]">
                          {conf.itemB.name_eng || conf.itemB.name}
                        </h4>
                        {conf.itemB.name_mal && (
                          <p className="text-xs text-[var(--text-muted)] font-sans">
                            {conf.itemB.name_mal}
                          </p>
                        )}
                      </div>

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleOpenReschedule(conf.itemB, conf.scheduleB)}
                        className="h-7 text-[11px] font-semibold gap-1 shrink-0 cursor-pointer hover:border-rose-500/40"
                        title="Reschedule Event 2"
                      >
                        <Edit className="w-3 h-3 text-rose-400" />
                        <span>Reschedule</span>
                      </Button>
                    </div>

                    {/* Timing & Venue Box */}
                    <div className="p-2.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs space-y-1 font-mono">
                      <div className="flex items-center justify-between text-[var(--text-secondary)]">
                        <span className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[var(--f-saffron)]" />
                          Timing:
                        </span>
                        <strong className="text-[var(--text-primary)]">
                          {formatIstDisplay(conf.startB, { showTimeOnly: true })} &ndash; {formatIstDisplay(conf.endB, { showTimeOnly: true })}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between text-[var(--text-secondary)]">
                        <span className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-indigo-400" />
                          Auditorium:
                        </span>
                        <span className="font-heading font-semibold text-[var(--text-primary)]">
                          {conf.stageNameB}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Conflicted Registered Students Section */}
                <div className="border-t border-[var(--border-subtle)]/70 bg-[var(--bg-subtle)]/50 p-4">
                  <div className="flex items-center justify-between mb-2.5">
                    <span className="font-heading font-bold text-xs text-[var(--text-primary)] flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-rose-400" />
                      Conflicted Student Participants ({conf.conflictedStudents.length})
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      These students are actively enrolled in both events simultaneously:
                    </span>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                    <Table className="min-w-[620px] text-xs">
                      <TableHeader className="bg-[var(--bg-subtle)]/70">
                        <TableRow>
                          <TableHead className="font-heading font-bold text-[11px] text-[var(--text-secondary)] min-w-[110px]">Chest / CIC</TableHead>
                          <TableHead className="font-heading font-bold text-[11px] text-[var(--text-secondary)] min-w-[180px]">Student Name</TableHead>
                          <TableHead className="font-heading font-bold text-[11px] text-[var(--text-secondary)] min-w-[160px]">Institution</TableHead>
                          <TableHead className="font-heading font-bold text-[11px] text-[var(--text-secondary)] text-center min-w-[100px]">In Event 1</TableHead>
                          <TableHead className="font-heading font-bold text-[11px] text-[var(--text-secondary)] text-center min-w-[100px]">In Event 2</TableHead>
                          <TableHead className="font-heading font-bold text-[11px] text-[var(--text-secondary)] text-right min-w-[80px]">Filter</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {conf.conflictedStudents.map((stu, sIdx) => {
                          const stuKey = stu.studentId || (stu.cicNo ? String(stu.cicNo) : '') || stu.chestNo;

                          return (
                            <TableRow key={sIdx} className="hover:bg-[var(--bg-hover)] transition-colors">
                              <TableCell className="font-mono">
                                <span className="font-bold text-[var(--text-primary)]">
                                  {stu.chestNo !== '—' ? stu.chestNo : (stu.cicNo ? `Adm: ${stu.cicNo}` : '—')}
                                </span>
                                {stu.cicNo && stu.chestNo !== '—' && (
                                  <span className="text-[10px] text-[var(--text-muted)] block">
                                    Adm: {stu.cicNo}
                                  </span>
                                )}
                              </TableCell>
                              <TableCell>
                                <span className="font-heading font-semibold text-[var(--text-primary)]">
                                  {stu.name}
                                </span>
                              </TableCell>
                              <TableCell>
                                <span className="text-[var(--text-secondary)] font-sans">
                                  {stu.collegeName || `College #${stu.collegeAfflNo}`}
                                </span>
                                <span className="text-[10px] font-mono text-[var(--text-muted)] block">
                                  Affl #{stu.collegeAfflNo}
                                </span>
                              </TableCell>
                              <TableCell className="text-center font-mono text-[11px]">
                                <Badge variant="outline" className={stu.eventARole === 'Group' ? 'border-indigo-500/30 text-indigo-300' : 'border-slate-500/30'}>
                                  {stu.eventARole}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-center font-mono text-[11px]">
                                <Badge variant="outline" className={stu.eventBRole === 'Group' ? 'border-indigo-500/30 text-indigo-300' : 'border-slate-500/30'}>
                                  {stu.eventBRole}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-right">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setSelectedStudentKey(stuKey)}
                                  className="h-6 px-2 text-[10px] font-semibold text-indigo-400 hover:text-indigo-300 cursor-pointer"
                                  title="Filter conflicts to only this student"
                                >
                                  Pin
                                </Button>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Quick Reschedule Modal */}
      {rescheduleItem && (
        <Modal
          isOpen={true}
          onClose={() => setRescheduleItem(null)}
          title={`Adjust Schedule: ${rescheduleItem.item_code || rescheduleItem.code || ''} ${rescheduleItem.name_eng || rescheduleItem.name}`}
          description="Update timing or stage assignment to eliminate the schedule conflict."
          maxWidth="lg"
        >
          <form onSubmit={handleSaveSchedule} className="space-y-4 pt-2">
            {/* Stage Selector */}
            {isStageVenueApplicable(rescheduleItem) && (
              <div>
                <label className="block text-xs font-heading font-semibold text-[var(--text-secondary)] mb-1">
                  Stage Auditorium
                </label>
                <select
                  value={rescheduleForm.stageNumber || ''}
                  onChange={e => setRescheduleForm(prev => ({
                    ...prev,
                    stageNumber: e.target.value ? parseInt(e.target.value, 10) : null
                  }))}
                  className="w-full h-9 px-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-rose-500/60"
                  required
                >
                  {stages.map(s => (
                    <option key={s.id} value={s.stage_number}>
                      Stage {s.stage_number} - {s.name} {s.location ? `(${s.location})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Date Pickers */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-heading font-semibold text-[var(--text-secondary)] mb-1">
                  Start Date
                </label>
                <input
                  type="date"
                  value={rescheduleForm.startDate}
                  onChange={e => setRescheduleForm(prev => ({ ...prev, startDate: e.target.value }))}
                  className="w-full h-9 px-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-rose-500/60"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-heading font-semibold text-[var(--text-secondary)] mb-1">
                  Start Time (HH:MM)
                </label>
                <input
                  type="time"
                  value={rescheduleForm.startTime}
                  onChange={e => setRescheduleForm(prev => ({ ...prev, startTime: e.target.value }))}
                  className="w-full h-9 px-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-rose-500/60"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-heading font-semibold text-[var(--text-secondary)] mb-1">
                  End Date
                </label>
                <input
                  type="date"
                  value={rescheduleForm.endDate}
                  onChange={e => setRescheduleForm(prev => ({ ...prev, endDate: e.target.value }))}
                  className="w-full h-9 px-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-rose-500/60"
                />
              </div>

              <div>
                <label className="block text-xs font-heading font-semibold text-[var(--text-secondary)] mb-1">
                  End Time (HH:MM)
                </label>
                <input
                  type="time"
                  value={rescheduleForm.endTime}
                  onChange={e => setRescheduleForm(prev => ({ ...prev, endTime: e.target.value }))}
                  className="w-full h-9 px-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-rose-500/60"
                />
              </div>
            </div>

            {/* Stage Status */}
            <div>
              <label className="block text-xs font-heading font-semibold text-[var(--text-secondary)] mb-1">
                Event Status
              </label>
              <select
                value={rescheduleForm.status}
                onChange={e => setRescheduleForm(prev => ({ ...prev, status: e.target.value as StageStatus }))}
                className="w-full h-9 px-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-rose-500/60"
              >
                <option value="Upcoming">Upcoming</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
                <option value="Delayed">Delayed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRescheduleItem(null)}
                className="text-xs cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSavingSchedule}
                className="text-xs font-semibold gap-1.5 cursor-pointer bg-rose-600 hover:bg-rose-700 text-white"
              >
                {isSavingSchedule ? 'Saving...' : 'Save & Re-evaluate'}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
