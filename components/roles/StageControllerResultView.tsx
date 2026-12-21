'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useFest } from '@/lib/context/FestContext';
import { festService } from '@/lib/services/festService';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Badge, CategoryBadge, ItemModeBadge, ScreeningStatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AttendanceStatus, StageStatus, isScreeningEvent, isSubmissionEvent, requiresPreFestSubmission } from '@/lib/types/fest';
import { computeAutoScheduleStatus, getEffectiveScheduleStatus, useCurrentTimeMs } from '@/lib/utils/scheduleStatus';
import { getCanonicalChestNo, findStudentByIdentifier } from '@/lib/utils/studentIdentity';
import { TilePattern } from '@/components/fest/FestPattern';
import { downloadDebateAttendancePdf } from '@/lib/utils/debateAttendancePdf';
import { CodeLetterWheel } from './CodeLetterWheel';
import {
  Dices,
  ArrowLeft,
  Calendar,
  Clock,
  MapPin,
  Users,
  CheckCircle2,
  Sparkles,
  Radio,
  UserCheck,
  UserX,
  Check,
  X,
  Loader2,
  RefreshCw,
  RotateCcw,
  FileDown,
  AlertTriangle,
} from 'lucide-react';

interface StageControllerResultViewProps {
  selectedStageNumber?: number | null;
  onSelectStageNumber?: (stageNumber: number | null) => void;
}

function dedupeStageRegistrations<T extends {
  id?: string | number;
  chest_no?: string | null;
  college_affl_no?: number | string | null;
  code_letter?: string | null;
  round2_code_letter?: string | null;
  attendance_status?: string | null;
  screening_status?: string | null;
}>(regs: T[], isGroupEvent: boolean = false): T[] {
  const byKey = new Map<string, T>();
  for (const reg of regs) {
    const cleanChest = String(reg.chest_no ?? '').trim().toUpperCase();
    const key = isGroupEvent && reg.college_affl_no != null
      ? `col-${reg.college_affl_no}`
      : (cleanChest || (reg.college_affl_no != null ? `col-${reg.college_affl_no}` : `id-${reg.id ?? byKey.size}`));
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, reg);
      continue;
    }
    byKey.set(key, {
      ...existing,
      ...reg,
      code_letter: existing.code_letter || reg.code_letter,
      round2_code_letter: existing.round2_code_letter || reg.round2_code_letter,
      attendance_status:
        existing.attendance_status && existing.attendance_status !== 'pending'
          ? existing.attendance_status
          : reg.attendance_status,
      screening_status:
        String(existing.screening_status || '').trim().toLowerCase() === 'qualified'
          ? existing.screening_status
          : reg.screening_status || existing.screening_status,
    });
  }
  return Array.from(byKey.values());
}

export function StageControllerResultView({
  selectedStageNumber: controlledStageNumber,
  onSelectStageNumber
}: StageControllerResultViewProps) {
  const { refreshKey, triggerRefresh, currentRole } = useFest();
  const isReadOnlyViewer = currentRole === 'result_entry';

  const [eventDataVersion, setEventDataVersion] = useState(0);

  // Load stages, schedules, items, registrations, colleges, students
  const stages = useMemo(() => festService.getStages(), [refreshKey]);
  const schedules = useMemo(() => festService.getSchedules(), [refreshKey]);
  const allItems = useMemo(() => festService.getItems(), [refreshKey]);
  const allRegistrations = useMemo(() => festService.getRegistrations(), [refreshKey, eventDataVersion]);
  const colleges = useMemo(() => festService.getColleges(), [refreshKey]);
  const students = useMemo(() => festService.getStudents(), [refreshKey]);
  const codeLetters = useMemo(() => festService.getCodeLetters(), [refreshKey, eventDataVersion]);
  const chestNosMapping = useMemo(() => festService.getChestNos(), [refreshKey]);
  const submissions = useMemo(() => festService.getSubmissionEntries(), [refreshKey]);

  const collegeMap = useMemo(
    () => new Map(colleges.map(c => [Number(c.affl_no), c])),
    [colleges]
  );
  const chestMappingByChest = useMemo(() => {
    const map = new Map<string, any>();
    for (const cm of chestNosMapping as any[]) {
      const ch = String(cm.chest_no ?? '').trim().toUpperCase();
      if (ch) map.set(ch, cm);
    }
    return map;
  }, [chestNosMapping]);

  const [optimisticAttendance, setOptimisticAttendance] = useState<Record<string, AttendanceStatus>>({});
  const [optimisticCodeLetters, setOptimisticCodeLetters] = useState<Record<string, string | null>>({});
  const [poppingAttendance, setPoppingAttendance] = useState<string | null>(null);

  // Stage selection state (null = Outdoor / Off-Stage)
  const [internalStageNumber, setInternalStageNumber] = useState<number | null>(() => {
    return stages[0] ? stages[0].stage_number : 1;
  });
  const currentStageNumber = controlledStageNumber !== undefined ? controlledStageNumber : internalStageNumber;
  const isOutdoor = currentStageNumber === null;
  const isActiveEventsTab = currentStageNumber === 1;

  // Live clock for schedule status & overrun checks
  const nowMs = useCurrentTimeMs();

  // Selected stage object
  const currentStage = isOutdoor ? null : (stages.find(s => s.stage_number === currentStageNumber) || stages[0]);
  const stageDisplayName = isOutdoor
    ? 'Outdoor'
    : isActiveEventsTab
      ? 'Active Events'
      : (currentStage?.name || `Stage ${currentStageNumber}`);

  // Events scheduled for this stage (Active Events = Stage 1 + any currently On_Going/Starting_Soon/Next_Item; Outdoor = Debate events)
  const stageSchedules = useMemo(() => {
    if (isOutdoor) {
      const debateItems = allItems.filter(item =>
        String(item.name_eng || item.name || '').toLowerCase().includes('debate')
      );
      return debateItems
        .map(item => {
          const existingSch = schedules.find(s => Number(s.item_id) === Number(item.item_id));
          const isGroup = item?.point_type === 'group' || item?.item_type === 'Group';
          const rawRegs = dedupeStageRegistrations(
            allRegistrations.filter(r => Number(r.item_id) === Number(item.item_id)),
            isGroup
          );
          const regs = isScreeningEvent(item)
            ? rawRegs.filter(r => String(r.screening_status || '').trim().toLowerCase() === 'qualified')
            : rawRegs;
          const itemCodeLetters = codeLetters.filter(cl => Number(cl.item_id) === Number(item.item_id));
          const allocatedCount = regs.filter(r => {
            const cleanChest = (r.chest_no || '').trim().toUpperCase();
            return Boolean(r.code_letter) || itemCodeLetters.some(cl => (cl.chest_no || '').trim().toUpperCase() === cleanChest);
          }).length;

          const presentCount = regs.filter(r => r.attendance_status === 'present').length;

          return {
            ...(existingSch || {
              id: `outdoor-${item.item_id}`,
              item_id: Number(item.item_id),
              stage_number: null,
              starting: '',
              ending: '',
              status: 'Upcoming' as StageStatus,
              status_override: false,
            }),
            item,
            registrationsCount: regs.length,
            totalRegisteredCount: rawRegs.length,
            presentCount,
            allocatedCount,
          };
        })
        .sort((a, b) => Number(a.item_id) - Number(b.item_id));
    }

    const filteredSchedules = (isActiveEventsTab && currentRole !== 'stage_controller')
      ? schedules.filter(s => {
        if (s.stage_number === 1) return true;
        const eff = getEffectiveScheduleStatus(s, nowMs);
        return eff === 'On_Going' || eff === 'Starting_Soon' || eff === 'Next_Item';
      })
      : schedules.filter(s => s.stage_number === currentStageNumber);

    return filteredSchedules
      .map(s => {
        const item = s.item || allItems.find(i => Number(i.item_id) === Number(s.item_id));
        const isGroup = item?.point_type === 'group' || item?.item_type === 'Group';
        const rawRegs = dedupeStageRegistrations(
          allRegistrations.filter(r => Number(r.item_id) === Number(s.item_id)),
          isGroup
        );
        const regs = isScreeningEvent(item)
          ? rawRegs.filter(r => String(r.screening_status || '').trim().toLowerCase() === 'qualified')
          : rawRegs;
        const itemCodeLetters = codeLetters.filter(cl => Number(cl.item_id) === Number(s.item_id));
        const allocatedCount = regs.filter(r => {
          const cleanChest = (r.chest_no || '').trim().toUpperCase();
          return Boolean(r.code_letter) || itemCodeLetters.some(cl => (cl.chest_no || '').trim().toUpperCase() === cleanChest);
        }).length;

        const presentCount = regs.filter(r => r.attendance_status === 'present').length;

        return {
          ...s,
          item,
          registrationsCount: regs.length,
          totalRegisteredCount: rawRegs.length,
          presentCount,
          allocatedCount
        };
      })
      .sort((a, b) => new Date(a.starting).getTime() - new Date(b.starting).getTime());
  }, [schedules, currentStageNumber, isOutdoor, isActiveEventsTab, nowMs, allItems, allRegistrations, codeLetters]);

  // Selected event state for detail view
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);
  useEffect(() => {
    setSelectedEventId(null);
  }, [currentStageNumber]);
  const selectedSchedule = stageSchedules.find(s => Number(s.item_id) === Number(selectedEventId));
  const selectedItem = selectedSchedule?.item || allItems.find(i => Number(i.item_id) === Number(selectedEventId));

  // Live per-event loading state
  const [isLoadingParticipants, setIsLoadingParticipants] = useState<boolean>(false);
  const [eventWorkflowTab, setEventWorkflowTab] = useState<'attendance' | 'code_letters'>('attendance');
  const [activeRound, setActiveRound] = useState<1 | 2>(1);
  const [showRound2Selector, setShowRound2Selector] = useState<boolean>(false);
  const [swapCandidate, setSwapCandidate] = useState<{ chestNo: string; inGroupB: boolean; name: string } | null>(null);

  // Debate finals use a single group (Pool B / 2nd group removed)
  const isDebate = false as boolean;
  const debateConfig = null as { r1Target: number; r2Target: number } | null;
  const effectiveRound = 1 as 1 | 2;

  useEffect(() => {
    setActiveRound(1);
    setShowRound2Selector(false);
    setSwapCandidate(null);
    setOptimisticAttendance({});
    setOptimisticCodeLetters({});
  }, [selectedEventId]);

  // Fetch event-specific registrations, chest numbers, and code letters only when selectedEventId changes
  useEffect(() => {
    if (!selectedEventId) return;
    let isCancelled = false;
    setIsLoadingParticipants(true);

    festService
      .fetchEventParticipantsData(selectedEventId)
      .then(() => {
        if (!isCancelled) {
          setEventDataVersion(v => v + 1);
        }
      })
      .finally(() => {
        if (!isCancelled) {
          setIsLoadingParticipants(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [selectedEventId]);

  const isSelectedGroupEvent =
    selectedItem?.point_type === 'group' || selectedItem?.item_type === 'Group';

  const allEventRegistrations = useMemo(() => {
    if (!selectedEventId) return [];
    return dedupeStageRegistrations(
      allRegistrations.filter(r => Number(r.item_id) === Number(selectedEventId)),
      isSelectedGroupEvent
    );
  }, [selectedEventId, allRegistrations, isSelectedGroupEvent]);

  const screeningSummary = useMemo(() => {
    const total = allEventRegistrations.length;
    const qualified = allEventRegistrations.filter(
      r => String(r.screening_status || '').trim().toLowerCase() === 'qualified'
    ).length;
    const eliminated = allEventRegistrations.filter(
      r => String(r.screening_status || '').trim().toLowerCase() === 'eliminated'
    ).length;
    const pending = total - qualified - eliminated;
    return { total, qualified, eliminated, pending };
  }, [allEventRegistrations]);

  // Registered participants for selected event (strictly Qualified finalists only for screening events)
  const allRoundParticipants = useMemo(() => {
    if (!selectedEventId) return [];
    const screeningActive = isScreeningEvent(selectedItem);
    const eventRegs = screeningActive
      ? allEventRegistrations.filter(
          r => String(r.screening_status || '').trim().toLowerCase() === 'qualified'
        )
      : allEventRegistrations;

    const isGroupItem =
      selectedItem?.point_type === 'group' ||
      selectedItem?.item_type === 'Group';
    const itemSubs = submissions.filter(s => Number(s.item_id) === Number(selectedEventId));
    const eventCodeMap = new Map<string, string>();
    const groupCodeMap = new Map<string, string>();
    for (const cl of codeLetters) {
      if (Number(cl.item_id) === Number(selectedEventId) && cl.code_letter) {
        const roundNum = Number(cl.round || 1);
        const clChest = (cl.chest_no || '').trim().toUpperCase();
        if (clChest) {
          eventCodeMap.set(`${roundNum}:${clChest}`, cl.code_letter);
        }
        if (cl.college_affl_no != null) {
          groupCodeMap.set(`${roundNum}:col-${cl.college_affl_no}`, cl.code_letter);
        }
      }
    }

    return eventRegs.map(reg => {
      const col = collegeMap.get(Number(reg.college_affl_no));
      const stu = reg.student || findStudentByIdentifier(students, reg.cic_no || reg.chest_no, reg.college_affl_no);
      const cleanChest = (reg.chest_no || '').trim().toUpperCase();
      const optCodeR1 = optimisticCodeLetters[`${selectedEventId}:${cleanChest}:1`];
      const optCodeR2 = optimisticCodeLetters[`${selectedEventId}:${cleanChest}:2`];
      const r1CodeLetter =
        optCodeR1 !== undefined
          ? optCodeR1
          : (reg.code_letter || eventCodeMap.get(`1:${cleanChest}`) || (isGroupItem ? groupCodeMap.get(`1:col-${reg.college_affl_no}`) : undefined) || null);
      const r2CodeLetter =
        optCodeR2 !== undefined
          ? optCodeR2
          : (reg.round2_code_letter || eventCodeMap.get(`2:${cleanChest}`) || (isGroupItem ? groupCodeMap.get(`2:col-${reg.college_affl_no}`) : undefined) || null);
      const optR1 = optimisticAttendance[`${selectedEventId}:${cleanChest}:1`];
      const optR2 = optimisticAttendance[`${selectedEventId}:${cleanChest}:2`];
      const r1Attendance: AttendanceStatus = optR1 ?? (reg.attendance_status || 'pending');
      const r2Attendance: AttendanceStatus = optR2 ?? (reg.round2_attendance_status || 'pending');
      const round2Qualified = Boolean(reg.round2_qualified);

      // Chest mapping lookup for cic_no
      const chestMapping = chestMappingByChest.get(cleanChest);

      // Submission / screening pre-fest link lookup
      const regCandidates = [
        reg.chest_no,
        stu?.chest_no,
        stu ? getCanonicalChestNo(stu) : '',
      ]
        .map(v => (v || '').trim().toUpperCase())
        .filter(Boolean);
      const submissionEntry =
        itemSubs.find(s => {
          const sCh = (s.chest_no || '').trim().toUpperCase();
          return sCh && regCandidates.includes(sCh);
        }) ||
        (isGroupItem
          ? itemSubs.find(s => Number(s.college_affl_no) === Number(reg.college_affl_no))
          : undefined);

      return {
        registration: reg,
        college: col,
        student: stu,
        chestNo: reg.chest_no,
        canonicalChestNo: stu ? getCanonicalChestNo(stu) : (reg.chest_no || '—'),
        admissionNo: stu?.admission_no || stu?.cic_no || chestMapping?.cic_no || 'N/A',
        codeLetter: effectiveRound === 2 ? r2CodeLetter : r1CodeLetter,
        attendanceStatus: effectiveRound === 2 ? r2Attendance : r1Attendance,
        r1CodeLetter,
        r2CodeLetter,
        r1Attendance,
        r2Attendance,
        round2Qualified,
        submissionEntry
      };
    });
  }, [selectedEventId, selectedItem, effectiveRound, allEventRegistrations, collegeMap, students, codeLetters, chestMappingByChest, submissions, optimisticAttendance, optimisticCodeLetters]);

  const round2QualifiedCount = useMemo(
    () => allRoundParticipants.filter(p => p.round2Qualified).length,
    [allRoundParticipants]
  );
  const round1Count = allRoundParticipants.length - round2QualifiedCount;

  const eventParticipants = useMemo(() => {
    if (isDebate) {
      return effectiveRound === 2
        ? allRoundParticipants.filter(p => p.round2Qualified)
        : allRoundParticipants.filter(p => !p.round2Qualified);
    }
    return allRoundParticipants;
  }, [allRoundParticipants, isDebate, effectiveRound]);

  // Loading/busy feedback for code generation
  const [isProcessing, setIsProcessing] = useState(false);
  const [actionSuccessMessage, setActionSuccessMessage] = useState<string | null>(null);
  const [actionErrorMessage, setActionErrorMessage] = useState<string | null>(null);

  // Styled confirmation dialog state (replaces native window.confirm)
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    tone?: 'danger' | 'saffron';
    onConfirm: () => Promise<void> | void;
  } | null>(null);

  // Modal verification state
  const [verifyingParticipant, setVerifyingParticipant] = useState<any | null>(null);
  const [manualCodeInput, setManualCodeInput] = useState<string>('');

  // Keep active verifying participant synced with live state
  const activeVerifyingParticipant = useMemo(() => {
    if (!verifyingParticipant) return null;
    const fresh = eventParticipants.find(
      p => (p.chestNo || '').trim().toUpperCase() === (verifyingParticipant.chestNo || '').trim().toUpperCase()
    );
    return fresh || verifyingParticipant;
  }, [verifyingParticipant, eventParticipants]);

  useEffect(() => {
    setManualCodeInput(activeVerifyingParticipant?.codeLetter || '');
  }, [activeVerifyingParticipant?.chestNo, activeVerifyingParticipant?.codeLetter]);

  const showTemporaryMessage = (msg: string) => {
    setActionErrorMessage(null);
    setActionSuccessMessage(msg);
    setTimeout(() => setActionSuccessMessage(null), 3000);
  };

  const showErrorMessage = (msg: string) => {
    setActionSuccessMessage(null);
    setActionErrorMessage(msg);
    setTimeout(() => setActionErrorMessage(null), 4500);
  };

  // Single participant code letter allocation via sliding letter picker (persists safely in background)
  const handleSpinDraw = async (chestNo: string, collegeAfflNo: number, chosenLetter?: string): Promise<string | null> => {
    if (!selectedEventId) return null;
    if (isReadOnlyViewer) {
      showErrorMessage('Read-only mode: Result Entry users cannot assign code letters.');
      return null;
    }
    const cleanChest = chestNo.trim().toUpperCase();
    const optKey = `${selectedEventId}:${cleanChest}:${effectiveRound}`;
    try {
      const res = await festService.assignRandomCodeLetter(selectedEventId, collegeAfflNo, chestNo, effectiveRound, chosenLetter, false);
      if (res.success && res.codeLetter) {
        const serverLetter = res.codeLetter.trim().toUpperCase();
        if (chosenLetter && serverLetter !== chosenLetter.trim().toUpperCase()) {
          setOptimisticCodeLetters(prev => ({ ...prev, [optKey]: serverLetter }));
          setVerifyingParticipant((prev: any) =>
            prev && (prev.chestNo || '').trim().toUpperCase() === cleanChest
              ? { ...prev, codeLetter: serverLetter }
              : prev
          );
          showTemporaryMessage(`Updated Chest ${chestNo} to "${serverLetter}" (slot conflict resolved).`);
        }
        setEventDataVersion(v => v + 1);
        return serverLetter;
      }
      setOptimisticCodeLetters(prev => {
        const next = { ...prev };
        delete next[optKey];
        return next;
      });
      setVerifyingParticipant((prev: any) =>
        prev && (prev.chestNo || '').trim().toUpperCase() === cleanChest
          ? { ...prev, codeLetter: null }
          : prev
      );
      showErrorMessage(res.error || 'Failed to assign code letter');
      return null;
    } catch (err: any) {
      setOptimisticCodeLetters(prev => {
        const next = { ...prev };
        delete next[optKey];
        return next;
      });
      setVerifyingParticipant((prev: any) =>
        prev && (prev.chestNo || '').trim().toUpperCase() === cleanChest
          ? { ...prev, codeLetter: null }
          : prev
      );
      showErrorMessage(err.message || 'Error assigning random code letter');
      return null;
    }
  };

  const handleWheelRevealComplete = (chestNo: string, codeLetter: string) => {
    const cleanChest = chestNo.trim().toUpperCase();
    const optKey = `${selectedEventId}:${cleanChest}:${effectiveRound}`;
    setOptimisticCodeLetters(prev => ({ ...prev, [optKey]: codeLetter }));
    showTemporaryMessage(`Assigned${isDebate ? ` Round ${effectiveRound}` : ''} Code Letter "${codeLetter}" to Chest ${chestNo}!`);
    setEventDataVersion(v => v + 1);
    setVerifyingParticipant((prev: any) => (prev ? { ...prev, codeLetter } : null));
  };

  const handleManualCodeLetterSave = async (chestNo: string, collegeAfflNo: number) => {
    if (!selectedEventId) return;
    if (isReadOnlyViewer) {
      showErrorMessage('Read-only mode: Result Entry users cannot assign code letters.');
      return;
    }
    const clean = manualCodeInput.trim().toUpperCase();
    if (!/^[A-Z]{1,3}$/.test(clean)) {
      showErrorMessage('Enter a valid code letter (1 to 3 letters, A-Z).');
      return;
    }
    setIsProcessing(true);
    try {
      const res = await festService.assignRandomCodeLetter(selectedEventId, collegeAfflNo, chestNo, effectiveRound, clean);
      if (res.success && res.codeLetter) {
        const cleanChest = chestNo.trim().toUpperCase();
        const optKey = `${selectedEventId}:${cleanChest}:${effectiveRound}`;
        setOptimisticCodeLetters(prev => {
          if (!(optKey in prev)) return prev;
          const next = { ...prev };
          delete next[optKey];
          return next;
        });
        showTemporaryMessage(`Saved${isDebate ? ` Round ${effectiveRound}` : ''} Code Letter "${res.codeLetter}" for Chest ${chestNo}.`);
        setEventDataVersion(v => v + 1);
        setVerifyingParticipant((prev: any) => (prev ? { ...prev, codeLetter: res.codeLetter } : null));
      } else {
        showErrorMessage(res.error || 'Failed to save manual code letter');
      }
    } catch (err: any) {
      showErrorMessage(err.message || 'Error saving manual code letter');
    } finally {
      setIsProcessing(false);
    }
  };

  // Mark participant attendance (present / absent / pending) with instant optimistic UI
  const handleMarkAttendance = async (chestNo: string, status: AttendanceStatus) => {
    if (!selectedEventId || !chestNo) return;
    if (isReadOnlyViewer) {
      showErrorMessage('Read-only mode: Result Entry users cannot modify attendance.');
      return;
    }
    const cleanChest = chestNo.trim().toUpperCase();
    const optKey = `${selectedEventId}:${cleanChest}:${effectiveRound}`;
    const prevOpt = optimisticAttendance[optKey];

    const popAction = status === 'absent' ? 'absent' : 'present';
    const popId = `${cleanChest}:${popAction}`;
    setPoppingAttendance(popId);
    setTimeout(() => {
      setPoppingAttendance(prev => (prev === popId ? null : prev));
    }, 220);

    setOptimisticAttendance(prev => ({ ...prev, [optKey]: status }));
    setVerifyingParticipant((prev: any) =>
      prev && (prev.chestNo || '').trim().toUpperCase() === cleanChest
        ? { ...prev, attendanceStatus: status }
        : prev
    );

    const label = status === 'present' ? 'Present' : status === 'absent' ? 'Absent' : 'Pending';
    showTemporaryMessage(`Marked Chest ${chestNo} as ${label}${isDebate ? ` (Round ${effectiveRound})` : ''}.`);

    try {
      const res = await festService.updateRegistrationAttendance(selectedEventId, chestNo, status, effectiveRound);
      if (res.success) {
        setEventDataVersion(v => v + 1);
      } else {
        setOptimisticAttendance(prev => {
          const next = { ...prev };
          if (prevOpt !== undefined) next[optKey] = prevOpt;
          else delete next[optKey];
          return next;
        });
        showErrorMessage(res.error || 'Failed to update attendance');
      }
    } catch (err: any) {
      setOptimisticAttendance(prev => {
        const next = { ...prev };
        if (prevOpt !== undefined) next[optKey] = prevOpt;
        else delete next[optKey];
        return next;
      });
      showErrorMessage(err.message || 'Error updating attendance');
    }
  };

  // Move a Debate participant between Round 1 (Batch 1) and Round 2 (Batch 2)
  const handleToggleRound2Qualified = async (chestNo: string, moveToRound2: boolean) => {
    if (!selectedEventId || !chestNo) return;
    const participant = allRoundParticipants.find(p => p.chestNo === chestNo);
    if (moveToRound2 && participant?.r1CodeLetter) {
      showErrorMessage(`Reset Group A code letter "${participant.r1CodeLetter}" before moving Chest ${chestNo} to Group B.`);
      return;
    }
    if (!moveToRound2 && participant?.r2CodeLetter) {
      showErrorMessage(`Reset Group B code letter "${participant.r2CodeLetter}" before moving Chest ${chestNo} to Group A.`);
      return;
    }
    if (moveToRound2 && debateConfig && round2QualifiedCount >= debateConfig.r2Target) {
      showErrorMessage(`Group B quota reached (${debateConfig.r2Target} participants max). Move one to Group A first.`);
      return;
    }
    if (!moveToRound2 && debateConfig && round1Count >= debateConfig.r1Target) {
      showErrorMessage(`Group A quota reached (${debateConfig.r1Target} participants max). Move one to Group B first.`);
      return;
    }
    setIsProcessing(true);
    try {
      const res = await festService.updateRound2Qualified(selectedEventId, [chestNo], moveToRound2);
      if (res.success) {
        showTemporaryMessage(
          moveToRound2
            ? `Moved Chest ${chestNo} to Group B.`
            : `Moved Chest ${chestNo} to Group A.`
        );
        setEventDataVersion(v => v + 1);
      } else {
        showErrorMessage(res.error || 'Failed to move participant between rounds');
      }
    } catch (err: any) {
      showErrorMessage(err.message || 'Error moving participant between rounds');
    } finally {
      setIsProcessing(false);
    }
  };

  // Smart group click in Edit Groups: moves if under quota, or swaps 1-for-1 across Group A <-> Group B when full
  const handleEditGroupClick = async (chestNo: string, inGroupB: boolean, displayName: string) => {
    if (!selectedEventId) return;

    if (swapCandidate) {
      if (swapCandidate.chestNo === chestNo) {
        setSwapCandidate(null);
        return;
      }
      if (swapCandidate.inGroupB === inGroupB) {
        setSwapCandidate({ chestNo, inGroupB, name: displayName });
        return;
      }
      const toGroupB = inGroupB ? swapCandidate.chestNo : chestNo;
      const toGroupA = inGroupB ? chestNo : swapCandidate.chestNo;
      setIsProcessing(true);
      try {
        const res = await festService.swapDebateGroups(selectedEventId, toGroupB, toGroupA);
        if (res.success) {
          showTemporaryMessage(`Swapped Chest ${toGroupB} (→ Group B) with Chest ${toGroupA} (→ Group A).`);
          setSwapCandidate(null);
          setEventDataVersion(v => v + 1);
        } else {
          showErrorMessage(res.error || 'Failed to swap groups');
        }
      } catch (err: any) {
        showErrorMessage(err.message || 'Error swapping groups');
      } finally {
        setIsProcessing(false);
      }
      return;
    }

    const movingToB = !inGroupB;
    const targetFull =
      debateConfig &&
      (movingToB ? round2QualifiedCount >= debateConfig.r2Target : round1Count >= debateConfig.r1Target);

    if (targetFull) {
      setSwapCandidate({ chestNo, inGroupB, name: displayName });
      showTemporaryMessage(
        `Selected ${displayName} (${inGroupB ? 'Group B' : 'Group A'}). Click someone in ${inGroupB ? 'Group A' : 'Group B'} to swap.`
      );
      return;
    }

    await handleToggleRound2Qualified(chestNo, movingToB);
  };

  // Auto-split Debate participants into Round 1 (r1Target) and Round 2 (remaining)
  const handleAutoSplitDebate = async () => {
    if (!selectedEventId || !debateConfig) return;
    const anyHasCode = allRoundParticipants.some(p => Boolean(p.r1CodeLetter || p.r2CodeLetter));
    if (anyHasCode) {
      showErrorMessage('Reset existing code letters before auto-splitting rounds.');
      return;
    }
    const r1Chests = allRoundParticipants.slice(0, debateConfig.r1Target).map(p => p.chestNo);
    const r2Chests = allRoundParticipants.slice(debateConfig.r1Target).map(p => p.chestNo);
    setIsProcessing(true);
    try {
      const [res1, res2] = await Promise.all([
        festService.updateRound2Qualified(selectedEventId, r1Chests, false),
        festService.updateRound2Qualified(selectedEventId, r2Chests, true),
      ]);
      if (res1.success && res2.success) {
        showTemporaryMessage(`Split into Round 1 (${r1Chests.length}) & Round 2 (${r2Chests.length}).`);
        setEventDataVersion(v => v + 1);
      } else {
        showErrorMessage(res1.error || res2.error || 'Failed to auto-split participants');
      }
    } catch (err: any) {
      showErrorMessage(err.message || 'Error auto-splitting participants');
    } finally {
      setIsProcessing(false);
    }
  };

  // Bulk mark attendance with instant optimistic UI
  const handleBulkMarkAttendance = async (chestNos: string[], status: AttendanceStatus, successMsg: string) => {
    if (!selectedEventId || chestNos.length === 0) return;
    if (isReadOnlyViewer) {
      showErrorMessage('Read-only mode: Result Entry users cannot modify attendance.');
      return;
    }
    const cleanChests = chestNos.map(c => c.trim().toUpperCase()).filter(Boolean);
    setOptimisticAttendance(prev => {
      const next = { ...prev };
      for (const ch of cleanChests) {
        next[`${selectedEventId}:${ch}:${effectiveRound}`] = status;
      }
      return next;
    });
    setIsProcessing(true);
    try {
      const res = await festService.bulkUpdateRegistrationAttendance(selectedEventId, chestNos, status, effectiveRound);
      if (res.success) {
        showTemporaryMessage(successMsg);
        setEventDataVersion(v => v + 1);
      } else {
        setOptimisticAttendance({});
        showErrorMessage(res.error || 'Failed to update attendance in bulk');
      }
    } catch (err: any) {
      setOptimisticAttendance({});
      showErrorMessage(err.message || 'Error updating bulk attendance');
    } finally {
      setIsProcessing(false);
    }
  };

  // Confirm full attendance and move to Code Letter Allotment tab
  const handleConfirmFullAttendance = () => {
    if (!selectedEventId) return;
    if (pendingAttendanceCount > 0) {
      const pendingChests = eventParticipants
        .filter(p => p.attendanceStatus === 'pending')
        .map(p => p.chestNo);
      setConfirmDialog({
        title: `Confirm${isDebate ? ` Round ${effectiveRound}` : ''} Full Attendance`,
        message: `${pendingAttendanceCount} participant(s) are still Pending. Mark remaining as Absent and proceed to Code Letter Allotment?`,
        confirmLabel: 'Mark Absent & Proceed',
        tone: 'saffron',
        onConfirm: async () => {
          await handleBulkMarkAttendance(
            pendingChests,
            'absent',
            `Marked ${pendingChests.length} remaining participant(s) Absent & confirmed attendance.`
          );
          setEventWorkflowTab('code_letters');
        },
      });
      return;
    }
    setEventWorkflowTab('code_letters');
  };

  // Reset a single participant's allocated code letter
  const handleResetCodeLetter = (chestNo: string, currentCodeLetter?: string | null) => {
    if (!selectedEventId || !chestNo) return;
    if (isReadOnlyViewer) {
      showErrorMessage('Read-only mode: Result Entry users cannot reset code letters.');
      return;
    }
    setConfirmDialog({
      title: `Reset${isDebate ? ` Round ${effectiveRound}` : ''} Code Letter`,
      message: `Reset${isDebate ? ` Round ${effectiveRound}` : ''} code letter${currentCodeLetter ? ` "${currentCodeLetter}"` : ''} for Chest ${chestNo}? This slot will return to the pool.`,
      confirmLabel: 'Reset Code Letter',
      tone: 'danger',
      onConfirm: async () => {
        const cleanChest = chestNo.trim().toUpperCase();
        const optKey = `${selectedEventId}:${cleanChest}:${effectiveRound}`;
        setOptimisticCodeLetters(prev => ({ ...prev, [optKey]: null }));
        setVerifyingParticipant((prev: any) =>
          prev && (prev.chestNo || '').trim().toUpperCase() === cleanChest
            ? { ...prev, codeLetter: null }
            : prev
        );
        showTemporaryMessage(`Reset${isDebate ? ` Round ${effectiveRound}` : ''} code letter for Chest ${chestNo}.`);

        try {
          const res = await festService.removeCodeLetter(selectedEventId, chestNo, effectiveRound);
          if (res.success) {
            setEventDataVersion(v => v + 1);
          } else {
            setOptimisticCodeLetters(prev => {
              const next = { ...prev };
              delete next[optKey];
              return next;
            });
            showErrorMessage(res.error || 'Failed to reset code letter');
          }
        } catch (err: any) {
          setOptimisticCodeLetters(prev => {
            const next = { ...prev };
            delete next[optKey];
            return next;
          });
          showErrorMessage(err.message || 'Error resetting code letter');
        }
      },
    });
  };

  // Update schedule status by stage controller
  const handleStatusChange = async (itemId: number, value: string) => {
    setIsProcessing(true);
    try {
      if (value === '__AUTO__') {
        const sch = schedules.find(s => Number(s.item_id) === itemId);
        const autoStatus = computeAutoScheduleStatus(sch?.starting, sch?.ending, Date.now());
        await festService.updateScheduleStatus(itemId, autoStatus, { statusOverride: false });
        showTemporaryMessage(`Event status reset to Auto (${autoStatus.replace(/_/g, ' ')})`);
      } else {
        const newStatus = value as StageStatus;
        await festService.updateScheduleStatus(itemId, newStatus, { statusOverride: true });
        showTemporaryMessage(`Manual override: "${newStatus.replace(/_/g, ' ')}"`);
      }
      triggerRefresh();
    } catch (err: any) {
      showErrorMessage(err.message || 'Error updating event status');
    } finally {
      setIsProcessing(false);
    }
  };

  // Format date helper
  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return 'TBD';
    const d = new Date(dateStr);
    return d.toLocaleDateString([], { day: '2-digit', month: 'short', year: 'numeric' });
  };

  // Format time helper
  const formatTime = (dateStr?: string | null) => {
    if (!dateStr) return 'TBD';
    const d = new Date(dateStr);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
  };

  // Format letter pool upper bound (A..Z, AA..AZ, ...)
  const formatLetterPoolEnd = (count: number) => {
    const idx = Math.max(count - 1, 0);
    if (idx < 26) return String.fromCharCode(65 + idx);
    const first = String.fromCharCode(65 + Math.floor(idx / 26) - 1);
    const second = String.fromCharCode(65 + (idx % 26));
    return `${first}${second}`;
  };

  const presentParticipants = useMemo(
    () => eventParticipants.filter(p => p.attendanceStatus === 'present'),
    [eventParticipants]
  );
  const presentCount = presentParticipants.length;
  const absentCount = useMemo(
    () => eventParticipants.filter(p => p.attendanceStatus === 'absent').length,
    [eventParticipants]
  );
  const pendingAttendanceCount = eventParticipants.length - presentCount - absentCount;

  // Auto-select tab when switching events or rounds: open Code Draw if roll call already done, else Attendance
  useEffect(() => {
    if (!selectedEventId) return;
    if (eventParticipants.length > 0 && pendingAttendanceCount === 0 && presentCount > 0) {
      setEventWorkflowTab('code_letters');
    } else {
      setEventWorkflowTab('attendance');
    }
  }, [selectedEventId, isLoadingParticipants, effectiveRound]);

  const letterPoolSize = Math.max(8, eventParticipants.length);

  // Remaining unallocated letters for the Spin Wheel (minimum 8 letters A-H, increments with participants)
  const availableLetters = useMemo(() => {
    const poolSize = letterPoolSize;
    const used = new Set(
      eventParticipants
        .map(p => (p.codeLetter || '').trim().toUpperCase())
        .filter(Boolean)
    );
    const remaining: string[] = [];
    for (let i = 0; i < poolSize; i++) {
      const letter = formatLetterPoolEnd(i + 1);
      if (!used.has(letter)) remaining.push(letter);
    }
    const pool = remaining.length > 0 ? remaining : [formatLetterPoolEnd(poolSize + 1)];
    for (let i = pool.length - 1; i > 0; i--) {
      let j: number;
      if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
        const arr = new Uint32Array(1);
        crypto.getRandomValues(arr);
        j = arr[0] % (i + 1);
      } else {
        j = Math.floor(Math.random() * (i + 1));
      }
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool;
  }, [eventParticipants, letterPoolSize]);

  // Check if an event has overrun its scheduled ending time
  const checkIsOverrun = (endingTime?: string | null, effectiveStatus?: string) => {
    if (!endingTime || effectiveStatus === 'Ended') return false;
    return new Date(endingTime).getTime() < nowMs;
  };

  return (
    <div className="space-y-6">
      {/* Toast Alert Messages */}
      {actionSuccessMessage && (
        <div className="fixed top-20 right-6 z-[120] animate-in fade-in slide-in-from-top-4 duration-300">
          <div className="bg-emerald-600 text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-2.5 text-xs font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-200" />
            <span>{actionSuccessMessage}</span>
          </div>
        </div>
      )}
      {actionErrorMessage && (
        <div className="fixed top-20 right-6 z-[120] animate-in fade-in slide-in-from-top-4 duration-300">
          <div className="bg-rose-600 text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-2.5 text-xs font-semibold">
            <AlertTriangle className="w-4 h-4 text-rose-200" />
            <span>{actionErrorMessage}</span>
          </div>
        </div>
      )}

      {/* VIEW 1: Events Table for Selected Stage */}
      {!selectedEventId && (
        <div className="space-y-6">
          {/* Stage Banner */}
          <div className="relative overflow-hidden bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-5 sm:p-6 [box-shadow:var(--shadow-card),var(--glass-highlight)] backdrop-blur-md flex flex-col sm:flex-row sm:items-center justify-between gap-5 transition-all">
            <TilePattern id="stage-venue-pattern" className="opacity-10 text-[var(--f-saffron)]" />

            <div className="relative z-10 flex items-center gap-4">
              <div className="relative w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-[var(--f-saffron-text)] flex items-center justify-center font-bold shadow-2xs shrink-0">
                <Radio className="w-7 h-7 text-[var(--f-saffron-text)] animate-pulse" />
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[var(--f-saffron)] shadow-[0_0_8px_var(--f-saffron)] ring-2 ring-[var(--bg-surface)]" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] uppercase font-mono tracking-widest text-[var(--f-saffron-text)] font-extrabold flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--f-saffron)] shadow-[0_0_6px_var(--f-saffron)] animate-pulse" />
                    {isOutdoor ? 'OUTDOOR' : isActiveEventsTab ? 'LIVE & STAGE 1' : `STAGE ${currentStage?.stage_number}`}
                  </span>
                  <Badge variant="saffron" size="sm" className="font-semibold">
                    {isOutdoor ? 'Outdoor Venue' : isActiveEventsTab ? 'Active Events' : 'Active Venue'}
                  </Badge>
                </div>
                <h2 className="text-xl sm:text-2xl font-heading font-extrabold text-[var(--text-primary)] tracking-tight mt-0.5">
                  {stageDisplayName}
                </h2>
                <p className="text-xs font-sans text-[var(--text-secondary)] flex items-center gap-1.5 mt-1">
                  <MapPin className="w-3.5 h-3.5 text-[var(--f-saffron-text)]" />
                  <span>
                    {isOutdoor
                      ? 'Outdoor Stage · Debate Events'
                      : isActiveEventsTab
                        ? 'Live, Starting Soon & Stage 1 Events'
                        : (currentStage?.location || 'Campus Fest Ground')}
                  </span>
                </p>
              </div>
            </div>

            <div className="relative z-10 flex items-center gap-3">
              <div className="px-4 py-2.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-right">
                <span className="block text-[11px] font-heading font-semibold text-[var(--text-muted)] uppercase tracking-wider">Events Scheduled</span>
                <span className="text-lg font-extrabold text-[var(--text-primary)] font-mono">{stageSchedules.length}</span>
              </div>
            </div>
          </div>

          {/* Events Schedule Table */}
          <Card className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] [box-shadow:var(--shadow-card),var(--glass-highlight)] overflow-hidden">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4">
              <div>
                <CardTitle className="text-base font-heading font-extrabold flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[var(--f-saffron)]" />
                  {isActiveEventsTab ? 'Active & Stage 1 Events' : `Scheduled Events on ${stageDisplayName}`}
                </CardTitle>
                <CardDescription className="text-xs font-sans">
                  Click on any event row to view registered participants and allocate anonymous blind code letters (A, B, C...)
                </CardDescription>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              {/* Mobile Card List (< md) */}
              <div className="md:hidden divide-y divide-[var(--border-subtle)]">
                {stageSchedules.length === 0 ? (
                  <div className="text-center py-10 px-4 text-[var(--text-muted)] text-sm font-sans">
                    No events are currently scheduled for this stage in the schedule table.
                  </div>
                ) : (
                  stageSchedules.map((sch, idx) => {
                    const item = sch.item;
                    const isComplete = sch.registrationsCount > 0 && sch.allocatedCount >= sch.registrationsCount;
                    const effStatus = getEffectiveScheduleStatus(sch, nowMs);
                    const isOverrun = checkIsOverrun(sch.ending, effStatus);

                    return (
                      <div
                        key={sch.id}
                        onClick={() => setSelectedEventId(Number(sch.item_id))}
                        className="p-4 space-y-3 hover:bg-[var(--bg-hover)] active:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[11px] font-mono text-[var(--text-muted)]">#{idx + 1}</span>
                              <span className="font-mono font-bold text-xs text-[var(--f-saffron-text)] bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded-md">
                                {item?.item_code || item?.code || `ITM-${sch.item_id}`}
                              </span>
                              <CategoryBadge category={item?.phase || item?.category || 'General'} />
                            </div>
                            <div className="font-heading font-bold text-sm text-[var(--text-primary)] leading-snug">
                              {item?.name_eng || item?.name || 'Fest Event'}
                            </div>
                            {item?.name_mal && (
                              <div className="text-[11px] font-sans text-[var(--text-muted)]">
                                {item.name_mal}
                              </div>
                            )}
                          </div>
                          <div className="shrink-0 flex flex-col items-end gap-1">
                            {sch.registrationsCount > 0 && (
                              <Badge
                                variant={sch.presentCount > 0 ? 'success' : 'outline'}
                                size="sm"
                                className="font-mono font-bold text-[10px]"
                              >
                                {sch.presentCount}/{sch.registrationsCount} Present
                              </Badge>
                            )}
                            {sch.registrationsCount === 0 ? (
                              <span className="text-[11px] text-[var(--text-muted)] font-mono">0/0</span>
                            ) : isComplete ? (
                              <Badge variant="saffron" size="sm" className="font-mono font-bold text-[10px]">
                                {sch.allocatedCount}/{sch.registrationsCount} Codes
                              </Badge>
                            ) : sch.allocatedCount > 0 ? (
                              <Badge variant="amber" size="sm" className="font-mono font-bold text-[10px]">
                                {sch.allocatedCount}/{sch.registrationsCount} Codes
                              </Badge>
                            ) : (
                              <Badge variant="outline" size="sm" className="text-[var(--text-muted)] font-mono font-bold text-[10px]">
                                0/{sch.registrationsCount} Codes
                              </Badge>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="text-xs font-mono text-[var(--text-secondary)] flex items-center gap-1.5 flex-wrap">
                            <span>{formatDate(sch.starting)}</span>
                            <span>·</span>
                            <span className="font-semibold text-[var(--f-saffron-text)]">{formatTime(sch.starting)} - {formatTime(sch.ending)}</span>
                            {isOverrun && (
                              <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 text-[9px] px-1 py-0 animate-pulse font-mono">
                                OVERRUN
                              </Badge>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5" onClick={e => e.stopPropagation()}>
                            <select
                              value={effStatus}
                              onChange={(e) => handleStatusChange(Number(sch.item_id), e.target.value)}
                              disabled={isProcessing}
                              className="text-xs font-heading font-semibold rounded-xl px-2.5 py-1.5 border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)] cursor-pointer focus:border-[var(--f-saffron)] focus:ring-2 focus:ring-amber-500/30 focus:outline-none shadow-2xs"
                            >
                              {sch.status_override && <option value="__AUTO__">↺ Reset to Auto (Time)</option>}
                              <option value="Upcoming">Upcoming</option>
                              <option value="Starting_Soon">Starting Soon</option>
                              <option value="Next_Item">Next Event</option>
                              <option value="On_Going">On Going (Live)</option>
                              <option value="Ended">Ended</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Desktop Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12 text-center font-heading font-bold text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">#</TableHead>
                    <TableHead className="font-heading font-bold text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">Event Code</TableHead>
                    <TableHead className="font-heading font-bold text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">English Name</TableHead>
                    <TableHead className="font-heading font-bold text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">Category</TableHead>
                    <TableHead className="font-heading font-bold text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">Date</TableHead>
                    <TableHead className="font-heading font-bold text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">Time Start</TableHead>
                    <TableHead className="font-heading font-bold text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">Time End</TableHead>
                    <TableHead className="font-heading font-bold text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">Status</TableHead>
                    <TableHead className="text-center font-heading font-bold text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">Code Letters</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stageSchedules.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center py-12 text-[var(--text-muted)] text-sm font-sans">
                        No events are currently scheduled for this stage in the schedule table.
                      </TableCell>
                    </TableRow>
                  ) : (
                    stageSchedules.map((sch, idx) => {
                      const item = sch.item;
                      const isComplete = sch.registrationsCount > 0 && sch.allocatedCount >= sch.registrationsCount;

                      return (
                        <TableRow
                          key={sch.id}
                          className="hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                          onClick={() => setSelectedEventId(Number(sch.item_id))}
                        >
                          <TableCell className="text-center font-medium text-[var(--text-muted)] text-xs font-mono">
                            {idx + 1}
                          </TableCell>
                          <TableCell className="font-mono font-bold text-xs text-[var(--text-primary)]">
                            {item?.item_code || item?.code || `ITM-${sch.item_id}`}
                          </TableCell>
                          <TableCell>
                            <div className="font-heading font-bold text-xs text-[var(--text-primary)] flex items-center gap-1.5 flex-wrap">
                              <span>{item?.name_eng || item?.name || 'Fest Event'}</span>
                              {requiresPreFestSubmission(item) && (
                                <ItemModeBadge
                                  mode={item?.mode}
                                  isSubmission={isSubmissionEvent(item)}
                                  isScreening={isScreeningEvent(item)}
                                  size="sm"
                                />
                              )}
                            </div>
                            {item?.name_mal && (
                              <div className="text-[11px] font-sans text-[var(--text-muted)] mt-0.5 font-normal">
                                {item.name_mal}
                              </div>
                            )}
                          </TableCell>
                          <TableCell>
                            <CategoryBadge category={item?.phase || item?.category || 'General'} />
                          </TableCell>
                          <TableCell className="text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap font-sans">
                            {formatDate(sch.starting)}
                          </TableCell>
                          <TableCell className="text-xs font-mono font-semibold text-[var(--f-saffron-text)] whitespace-nowrap">
                            {formatTime(sch.starting)}
                          </TableCell>
                          <TableCell className="text-xs font-mono text-[var(--text-secondary)] whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <span>{formatTime(sch.ending)}</span>
                              {checkIsOverrun(sch.ending, getEffectiveScheduleStatus(sch, nowMs)) && (
                                <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 text-[9px] px-1 py-0 animate-pulse font-mono">
                                  OVERRUN
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell onClick={e => e.stopPropagation()}>
                            <div className="flex items-center gap-1.5">
                              <select
                                value={getEffectiveScheduleStatus(sch, nowMs)}
                                onChange={(e) => handleStatusChange(Number(sch.item_id), e.target.value)}
                                disabled={isProcessing}
                                className="text-xs font-heading font-semibold rounded-xl px-2.5 py-1.5 border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)] cursor-pointer focus:border-[var(--f-saffron)] focus:ring-2 focus:ring-amber-500/30 focus:outline-none shadow-2xs"
                              >
                                {sch.status_override && <option value="__AUTO__">↺ Reset to Auto (Time)</option>}
                                <option value="Upcoming">Upcoming</option>
                                <option value="Starting_Soon">Starting Soon</option>
                                <option value="Next_Item">Next Event</option>
                                <option value="On_Going">On Going (Live)</option>
                                <option value="Ended">Ended</option>
                              </select>
                            </div>
                          </TableCell>
                          <TableCell className="text-center">
                            <div className="inline-flex flex-col items-center gap-1">
                              {sch.registrationsCount > 0 && (
                                <Badge
                                  variant={sch.presentCount > 0 ? 'success' : 'outline'}
                                  size="sm"
                                  className="font-mono font-bold text-[10px]"
                                >
                                  {sch.presentCount}/{sch.registrationsCount} Present
                                </Badge>
                              )}
                              {sch.registrationsCount === 0 ? (
                                <span className="text-[11px] text-[var(--text-muted)] font-mono">0/0</span>
                              ) : isComplete ? (
                                <Badge variant="saffron" size="sm" className="font-mono font-bold">
                                  {sch.allocatedCount}/{sch.registrationsCount} Codes
                                </Badge>
                              ) : sch.allocatedCount > 0 ? (
                                <Badge variant="amber" size="sm" className="font-mono font-bold">
                                  {sch.allocatedCount}/{sch.registrationsCount} Codes
                                </Badge>
                              ) : (
                                <Badge variant="outline" size="sm" className="text-[var(--text-muted)] font-mono font-bold">
                                  0/{sch.registrationsCount} Codes
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* VIEW 2: Selected Event Details & Code Letter Allotment Console */}
      {selectedEventId && selectedItem && (
        <div className="space-y-3 sm:space-y-4 animate-in fade-in duration-200">
          {/* Back Navigation Bar */}
          <div className="flex items-center justify-between gap-2">
            <button
              onClick={() => setSelectedEventId(null)}
              className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-heading font-semibold text-[var(--text-secondary)] hover:text-[var(--f-saffron-text)] hover:border-[var(--f-saffron)] bg-[var(--bg-surface)] px-2.5 sm:px-3.5 py-1.5 rounded-xl border border-[var(--border-subtle)] shadow-2xs transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="sm:hidden">Back</span>
              <span className="hidden sm:inline">Back to {stageDisplayName}</span>
            </button>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={async () => {
                  const eventName = String(selectedItem.name_eng || selectedItem.name || `Item ${selectedItem.item_id}`);
                  const rows = allRoundParticipants
                    .map(p => ({
                      eventName,
                      chestNo: String(p.canonicalChestNo || p.chestNo || '').trim(),
                      studentName: String(
                        p.student?.full_name || p.student?.name || `Participant (${p.canonicalChestNo || p.chestNo})`
                      ),
                      collegeName: String(
                        p.college?.short_name || p.college?.name || `College #${p.registration.college_affl_no}`
                      ),
                      roundNum: isDebate && p.round2Qualified ? 2 : 1,
                      roundLabel: isDebate ? (p.round2Qualified ? 'Group B' : 'Group A') : 'Group A',
                      codeLetter: isDebate && p.round2Qualified ? p.r2CodeLetter : p.r1CodeLetter,
                    }))
                    .sort((a, b) => a.roundNum - b.roundNum || (Number(a.chestNo) - Number(b.chestNo)) || a.chestNo.localeCompare(b.chestNo));
                  await downloadDebateAttendancePdf(selectedItem, rows);
                }}
                disabled={isLoadingParticipants || allRoundParticipants.length === 0}
                className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-heading font-semibold text-[var(--text-secondary)] hover:text-[var(--f-saffron-text)] hover:border-[var(--f-saffron)] bg-[var(--bg-surface)] px-2.5 sm:px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
                title="Download A4 Attendance & Code Letter PDF"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span className="sm:hidden">PDF</span>
                <span className="hidden sm:inline">Attendance PDF</span>
              </button>

              <button
                onClick={() => {
                  if (selectedEventId) {
                    setIsLoadingParticipants(true);
                    festService.fetchEventParticipantsData(selectedEventId, { force: true }).finally(() => {
                      setIsLoadingParticipants(false);
                      triggerRefresh();
                    });
                  }
                }}
                disabled={isLoadingParticipants}
                className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-heading font-semibold text-[var(--text-secondary)] hover:text-[var(--f-saffron-text)] hover:border-[var(--f-saffron)] bg-[var(--bg-surface)] px-2.5 sm:px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] shadow-2xs transition-colors cursor-pointer"
                title="Refresh participants and code letters"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingParticipants ? 'animate-spin text-[var(--f-saffron)]' : ''}`} />
                <span className="sm:hidden">Refresh</span>
                <span className="hidden sm:inline">Refresh Roster</span>
              </button>
            </div>
          </div>

          {/* Event Header Card */}
          <div className="relative overflow-hidden bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-3.5 sm:p-5 [box-shadow:var(--shadow-card),var(--glass-highlight)] backdrop-blur-md">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-5">
              <div className="flex items-start gap-3 sm:gap-4">
                <div className="hidden sm:flex w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-[var(--f-saffron-text)] items-center justify-center font-bold shadow-2xs shrink-0">
                  <Dices className="w-6 h-6 text-[var(--f-saffron-text)]" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono text-[11px] font-bold text-[var(--f-saffron-text)] bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded-md">
                      {selectedItem.item_code || selectedItem.code}
                    </span>
                    <CategoryBadge category={selectedItem.phase || selectedItem.category} />
                    {isScreeningEvent(selectedItem) && (
                      <Badge variant="amber" size="sm" className="text-[10px] font-semibold">
                        Screening
                      </Badge>
                    )}
                    {selectedItem.point_type === 'group' && (
                      <Badge variant="purple" size="sm" className="text-[10px] font-semibold">
                        Group
                      </Badge>
                    )}
                  </div>
                  <h2 className="text-lg sm:text-2xl font-heading font-extrabold text-[var(--text-primary)] mt-1 tracking-tight leading-snug">
                    {selectedItem.name_eng || selectedItem.name}
                  </h2>
                  {selectedItem.name_mal && (
                    <p className="text-xs sm:text-sm font-sans text-[var(--text-secondary)]">
                      {selectedItem.name_mal}
                    </p>
                  )}
                </div>
              </div>

              {/* Event Timing & Allocation Stats */}
              <div className="grid grid-cols-3 sm:flex sm:items-center gap-2 sm:gap-4 bg-[var(--bg-subtle)] p-2.5 sm:p-3.5 rounded-xl border border-[var(--border-subtle)] w-full lg:w-auto">
                <div className="min-w-0">
                  <span className="text-[10px] font-heading font-semibold text-[var(--text-muted)] block">Time</span>
                  <span className="text-[11px] sm:text-xs font-mono font-bold text-[var(--text-primary)] flex items-center gap-1 mt-0.5 truncate">
                    <Clock className="w-3 h-3 text-[var(--f-saffron)] shrink-0 hidden sm:inline" />
                    <span className="truncate">{formatTime(selectedSchedule?.starting)}</span>
                  </span>
                  {checkIsOverrun(selectedSchedule?.ending, getEffectiveScheduleStatus(selectedSchedule, nowMs)) && (
                    <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-[9px] font-mono font-bold bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/40 animate-pulse mt-0.5">
                      Overrun
                    </span>
                  )}
                </div>
                <div className="h-7 w-px bg-[var(--border-subtle)] hidden sm:block" />
                <div>
                  <span className="text-[10px] font-heading font-semibold text-[var(--text-muted)] block">Pool</span>
                  <span className="text-[11px] sm:text-xs font-mono font-bold text-[var(--text-primary)] mt-0.5 block">
                    {`A-${formatLetterPoolEnd(letterPoolSize)} (${letterPoolSize})`}
                  </span>
                </div>
                <div className="h-7 w-px bg-[var(--border-subtle)] hidden sm:block" />
                <div>
                  <span className="text-[10px] font-heading font-semibold text-[var(--text-muted)] block">Allocated</span>
                  <span className="text-[11px] sm:text-xs font-mono font-bold text-[var(--f-saffron-text)] mt-0.5 block">
                    {eventParticipants.filter(p => Boolean(p.codeLetter)).length}/{eventParticipants.length}
                  </span>
                </div>
                <div className="h-7 w-px bg-[var(--border-subtle)] hidden sm:block" />
                <div className="col-span-3 sm:col-span-1 pt-1 sm:pt-0 border-t sm:border-t-0 border-[var(--border-subtle)]">
                  <select
                    value={getEffectiveScheduleStatus(selectedSchedule, nowMs)}
                    onChange={(e) => handleStatusChange(Number(selectedItem.item_id), e.target.value)}
                    disabled={isProcessing}
                    aria-label="Stage Status"
                    className="w-full sm:w-auto text-xs font-heading font-bold rounded-xl px-2.5 py-1.5 border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)] cursor-pointer shadow-2xs focus:border-[var(--f-saffron)] focus:ring-2 focus:ring-amber-500/30 focus:outline-none"
                  >
                    {selectedSchedule?.status_override && <option value="__AUTO__">↺ Reset to Auto (Time)</option>}
                    <option value="Upcoming">Upcoming</option>
                    <option value="Starting_Soon">Starting Soon</option>
                    <option value="Next_Item">Next Event</option>
                    <option value="On_Going">On Going (Live)</option>
                    <option value="Ended">Ended</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Debate 2-Round Participant Split (Thamheediyya: 10 / 8 | Aliya: 8 / 6) */}
          {isDebate && debateConfig && (
            <div className="bg-[var(--bg-surface)] p-3 rounded-2xl border border-[var(--border-subtle)] [box-shadow:var(--shadow-card),var(--glass-highlight)] space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => { setActiveRound(1); setShowRound2Selector(false); }}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-heading font-bold transition-all cursor-pointer ${effectiveRound === 1
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                      }`}
                  >
                    <span>Group A</span>
                    <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${effectiveRound === 1 ? 'bg-white/20 text-white' : 'bg-[var(--bg-surface)] text-[var(--text-muted)]'
                      }`}>
                      {round1Count}/{debateConfig.r1Target}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveRound(2)}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-heading font-bold transition-all cursor-pointer ${effectiveRound === 2
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                      }`}
                  >
                    <span>Group B</span>
                    <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${effectiveRound === 2 ? 'bg-white/20 text-white' : 'bg-[var(--bg-surface)] text-[var(--text-muted)]'
                      }`}>
                      {round2QualifiedCount}/{debateConfig.r2Target}
                    </span>
                  </button>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {round2QualifiedCount === 0 && (
                    <Button
                      type="button"
                      size="xs"
                      variant="saffron"
                      disabled={isProcessing || allRoundParticipants.length === 0}
                      onClick={handleAutoSplitDebate}
                      className="gap-1.5 font-heading font-bold rounded-xl cursor-pointer shrink-0 shadow-sm"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Auto-Split ({debateConfig.r1Target} / {debateConfig.r2Target})</span>
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      setShowRound2Selector(v => !v);
                      setSwapCandidate(null);
                    }}
                    className="gap-1.5 font-heading font-semibold rounded-xl cursor-pointer shrink-0"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>
                      {showRound2Selector
                        ? 'Done Editing Groups'
                        : `Edit Groups (A: ${round1Count} · B: ${round2QualifiedCount})`}
                    </span>
                  </Button>
                </div>
              </div>

              {(showRound2Selector || (effectiveRound === 2 && round2QualifiedCount === 0)) && (
                <div className="p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-heading font-bold text-[var(--text-primary)]">
                      Edit Groups — Group A ({round1Count}/{debateConfig.r1Target}) &amp; Group B ({round2QualifiedCount}/{debateConfig.r2Target})
                    </span>
                    <span className="text-[11px] font-sans text-[var(--text-muted)]">
                      {swapCandidate
                        ? `Swap mode: click a participant in ${swapCandidate.inGroupB ? 'Group A' : 'Group B'} to swap with ${swapCandidate.name} (or click again to cancel)`
                        : 'Click any participant to move or swap between Group A & Group B'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-60 overflow-y-auto pr-1">
                    {allRoundParticipants.map(p => {
                      const inRound2 = p.round2Qualified;
                      const lockedByCode = Boolean(inRound2 ? p.r2CodeLetter : p.r1CodeLetter);
                      const isSwapSelected = swapCandidate?.chestNo === p.chestNo;
                      const displayName = p.student?.full_name || p.student?.name || `Chest ${p.canonicalChestNo}`;
                      return (
                        <button
                          key={p.chestNo}
                          type="button"
                          disabled={isProcessing || lockedByCode}
                          onClick={() => handleEditGroupClick(p.chestNo, inRound2, displayName)}
                          title={lockedByCode ? 'Reset assigned code letter before moving' : ''}
                          className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-left text-xs transition-colors ${
                            isSwapSelected
                              ? 'bg-amber-500/20 border-amber-500 ring-2 ring-amber-500/40 text-[var(--text-primary)]'
                              : inRound2
                              ? 'bg-indigo-500/15 border-indigo-500/40 text-[var(--text-primary)]'
                              : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                          } ${isProcessing || lockedByCode ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                        >
                          <div className="min-w-0">
                            <div className="font-heading font-bold truncate">
                              {displayName}
                            </div>
                            <div className="text-[10px] font-mono text-[var(--text-muted)]">
                              Chest {p.canonicalChestNo} {p.r1CodeLetter ? `· A: ${p.r1CodeLetter}` : ''}{p.r2CodeLetter ? `· B: ${p.r2CodeLetter}` : ''}
                            </div>
                          </div>
                          <span className={`px-2 py-0.5 rounded-lg text-[10px] font-heading font-bold shrink-0 ${
                            isSwapSelected
                              ? 'bg-amber-500 text-[#090d1a]'
                              : inRound2
                              ? 'bg-indigo-600 text-white'
                              : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                          }`}>
                            {isSwapSelected ? 'Swap...' : inRound2 ? 'Group B' : 'Group A'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 2-Step Workflow Switcher: 1. Attendance | 2. Code Letters */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[var(--bg-surface)] p-1.5 sm:p-2 rounded-2xl border border-[var(--border-subtle)] [box-shadow:var(--shadow-card),var(--glass-highlight)]">
            <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setEventWorkflowTab('attendance')}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-heading font-bold transition-all cursor-pointer ${eventWorkflowTab === 'attendance'
                  ? 'bg-[var(--f-saffron)] text-[#090d1a] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
              >
                <span className="truncate">1. Attendance</span>
                <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono shrink-0 ${eventWorkflowTab === 'attendance'
                  ? 'bg-black/15 text-[#090d1a]'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                  }`}>
                  {presentCount}/{eventParticipants.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setEventWorkflowTab('code_letters')}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-heading font-bold transition-all cursor-pointer ${eventWorkflowTab === 'code_letters'
                  ? 'bg-[var(--f-saffron)] text-[#090d1a] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
              >
                <Dices className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
                <span className="truncate">2. Code Letters</span>
                <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono shrink-0 ${eventWorkflowTab === 'code_letters'
                  ? 'bg-black/15 text-[#090d1a]'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                  }`}>
                  {presentParticipants.filter(p => Boolean(p.codeLetter)).length}/{presentCount}
                </span>
              </button>
            </div>

            <div className="hidden sm:flex items-center gap-2 px-2 text-[11px] font-mono text-[var(--text-muted)]">
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{presentCount} Present</span>
              <span>·</span>
              <span className="text-rose-600 dark:text-rose-400 font-semibold">{absentCount} Absent</span>
              <span>·</span>
              <span>{pendingAttendanceCount} Pending</span>
            </div>
          </div>

          {/* STEP 1: Separate Attendance Roll Call Card */}
          {eventWorkflowTab === 'attendance' && (
            <Card className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] [box-shadow:var(--shadow-card),var(--glass-highlight)] overflow-hidden">
              <CardHeader className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-4 p-3 sm:p-6 pb-2.5 sm:pb-4">
                <div>
                  <CardTitle className="text-sm sm:text-base font-heading font-extrabold flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-[var(--f-saffron)]" />
                    Step 1: Confirm Attendance
                  </CardTitle>
                  <CardDescription className="hidden sm:block text-xs font-sans">
                    {isScreeningEvent(selectedItem)
                      ? `Screening round event: ${screeningSummary.qualified} Qualified · ${screeningSummary.pending} Pending · ${screeningSummary.eliminated} Eliminated.`
                      : 'Mark each participant Present or Absent first. The code letter pool (A to N) is sized strictly to Present participants.'}
                  </CardDescription>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={isProcessing || isReadOnlyViewer || eventParticipants.length === 0}
                    onClick={() =>
                      handleBulkMarkAttendance(
                        eventParticipants.map(p => p.chestNo),
                        'present',
                        `Marked all ${eventParticipants.length} participants Present.`
                      )
                    }
                    className="gap-1.5 font-heading font-semibold border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 rounded-xl cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Mark All Present</span>
                  </Button>

                  <Button
                    type="button"
                    size="xs"
                    variant="saffron"
                    disabled={isProcessing || isReadOnlyViewer || eventParticipants.length === 0}
                    onClick={handleConfirmFullAttendance}
                    className="gap-1.5 font-heading font-bold rounded-xl cursor-pointer shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Confirm Full Attendance →</span>
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="p-0">
                {isLoadingParticipants ? (
                  <div className="py-16 text-center space-y-3">
                    <Loader2 className="w-8 h-8 text-[var(--f-saffron)] animate-spin mx-auto" />
                    <p className="text-xs font-sans text-[var(--text-muted)]">
                      Loading registered participants from Supabase database...
                    </p>
                  </div>
                ) : (
                  <>
                  {/* Mobile Attendance Cards (< md) */}
                  <div className="md:hidden divide-y divide-[var(--border-subtle)]">
                    {eventParticipants.length === 0 ? (
                      <div className="text-center py-10 px-4 text-[var(--text-muted)] text-sm font-sans">
                        {effectiveRound === 2
                          ? 'No participants assigned to Group B yet. Use "Auto-Split" or "Manage Groups" above.'
                          : 'No students are currently registered for this event in the registrations table.'}
                      </div>
                    ) : (
                      eventParticipants.map((p, idx) => {
                        const student = p.student;
                        const college = p.college;
                        const hasCode = Boolean(p.codeLetter);
                        const attendanceStatus: AttendanceStatus = p.attendanceStatus || 'pending';
                        const isPresent = attendanceStatus === 'present';

                        return (
                          <div key={p.registration.id || p.chestNo} className="p-4 space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-[11px] font-mono text-[var(--text-muted)]">#{idx + 1}</span>
                                  <span className="font-mono font-bold text-xs text-[var(--f-saffron-text)]">
                                    Chest {p.canonicalChestNo}
                                  </span>
                                  {hasCode && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/15 text-[var(--f-saffron-text)] border border-amber-500/30">
                                      Code: {p.codeLetter}
                                    </span>
                                  )}
                                </div>
                                <div className="font-heading font-bold text-sm text-[var(--text-primary)] mt-0.5">
                                  {isSelectedGroupEvent
                                    ? (college?.name || `College #${p.registration.college_affl_no}`)
                                    : (student?.full_name || student?.name || `Participant (${p.canonicalChestNo || p.chestNo})`)}
                                </div>
                                {!isSelectedGroupEvent && (
                                  <div className="text-xs text-[var(--text-secondary)] truncate">
                                    {college?.name || `College #${p.registration.college_affl_no}`}
                                  </div>
                                )}
                                <div className="text-[11px] font-mono text-[var(--text-muted)] mt-0.5">
                                  CIC/Adm: {p.admissionNo} · Affl #{p.registration.college_affl_no}
                                </div>
                              </div>
                              {isDebate && (
                                <button
                                  type="button"
                                  disabled={isProcessing || Boolean(effectiveRound === 2 ? p.r2CodeLetter : p.r1CodeLetter)}
                                  onClick={() => handleToggleRound2Qualified(p.chestNo, effectiveRound === 1)}
                                  className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-heading font-semibold border transition-colors ${(effectiveRound === 2 ? p.r2CodeLetter : p.r1CodeLetter) ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'} bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-subtle)]`}
                                >
                                  {effectiveRound === 2 ? 'Move to A' : 'Move to B'}
                                </button>
                              )}
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                disabled={isProcessing}
                                onClick={() => handleMarkAttendance(p.chestNo, isPresent ? 'pending' : 'present')}
                                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-heading font-semibold border transition-all duration-150 active:scale-95 cursor-pointer ${
                                  poppingAttendance === `${(p.chestNo || '').trim().toUpperCase()}:present`
                                    ? 'scale-105 ring-2 ring-emerald-400/70 shadow-md'
                                    : ''
                                } ${isPresent
                                  ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                                  : 'bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-subtle)] hover:text-emerald-600'
                                  }`}
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Present</span>
                              </button>
                              <button
                                type="button"
                                disabled={isProcessing || hasCode}
                                onClick={() => handleMarkAttendance(p.chestNo, attendanceStatus === 'absent' ? 'pending' : 'absent')}
                                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-heading font-semibold border transition-all duration-150 active:scale-95 ${hasCode ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'} ${
                                  poppingAttendance === `${(p.chestNo || '').trim().toUpperCase()}:absent`
                                    ? 'scale-105 ring-2 ring-rose-400/70 shadow-md'
                                    : ''
                                } ${attendanceStatus === 'absent'
                                  ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500/40'
                                  : 'bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-subtle)] hover:text-rose-600'
                                  }`}
                              >
                                <UserX className="w-3.5 h-3.5" />
                                <span>Absent</span>
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Desktop Attendance Table (>= md) */}
                  <div className="hidden md:block overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-12 text-center font-heading font-bold text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">#</TableHead>
                        <TableHead className="font-heading font-bold text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">Student Name</TableHead>
                        <TableHead className="font-heading font-bold text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">College / Institution</TableHead>
                        <TableHead className="font-heading font-bold text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">Chest No</TableHead>
                        <TableHead className="font-heading font-bold text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">Adm / CIC No</TableHead>
                        {isDebate && (
                          <TableHead className="text-center font-heading font-bold text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">Group</TableHead>
                        )}
                        <TableHead className="text-right font-heading font-bold text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">Attendance</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {eventParticipants.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={isDebate ? 7 : 6} className="text-center py-12 text-[var(--text-muted)] text-sm font-sans">
                            {effectiveRound === 2
                              ? 'No participants assigned to Group B yet. Use "Auto-Split" or "Manage Groups" above.'
                              : 'No students are currently registered for this event in the registrations table.'}
                          </TableCell>
                        </TableRow>
                      ) : (
                        eventParticipants.map((p, idx) => {
                          const student = p.student;
                          const college = p.college;
                          const hasCode = Boolean(p.codeLetter);
                          const attendanceStatus: AttendanceStatus = p.attendanceStatus || 'pending';
                          const isPresent = attendanceStatus === 'present';

                          return (
                            <TableRow key={p.registration.id || p.chestNo} className="hover:bg-[var(--bg-hover)] transition-colors">
                              <TableCell className="text-center font-medium text-[var(--text-muted)] text-xs font-mono">
                                {idx + 1}
                              </TableCell>
                              <TableCell>
                                <div className="font-heading font-bold text-xs text-[var(--text-primary)]">
                                  {isSelectedGroupEvent
                                    ? (college?.name || `College #${p.registration.college_affl_no}`)
                                    : (student?.full_name || student?.name || `Participant (${p.canonicalChestNo || p.chestNo})`)}
                                </div>
                                <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                                  <span className="text-[11px] font-sans text-[var(--text-muted)]">
                                    {isSelectedGroupEvent ? 'Group Team' : (student?.category || student?.phase || selectedItem.phase || 'Senior')}
                                  </span>
                                  {isScreeningEvent(selectedItem) && (
                                    <ScreeningStatusBadge status={p.registration.screening_status} size="sm" />
                                  )}
                                  {hasCode && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/15 text-[var(--f-saffron-text)] border border-amber-500/30">
                                      Code: {p.codeLetter}
                                    </span>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell>
                                <div className="font-medium text-xs font-sans text-[var(--text-primary)]">
                                  {college?.name || `College #${p.registration.college_affl_no}`}
                                </div>
                                <span className="text-[10px] font-mono text-[var(--text-muted)]">
                                  Affl No: {p.registration.college_affl_no}
                                </span>
                              </TableCell>
                              <TableCell className="font-mono font-bold text-xs text-[var(--text-primary)]">
                                {p.canonicalChestNo}
                              </TableCell>
                              <TableCell className="font-mono text-xs text-[var(--text-secondary)]">
                                {p.admissionNo}
                              </TableCell>
                              {isDebate && (
                                <TableCell className="text-center">
                                  <button
                                    type="button"
                                    disabled={isProcessing || Boolean(effectiveRound === 2 ? p.r2CodeLetter : p.r1CodeLetter)}
                                    onClick={() => handleToggleRound2Qualified(p.chestNo, effectiveRound === 1)}
                                    title={
                                      (effectiveRound === 2 ? p.r2CodeLetter : p.r1CodeLetter)
                                        ? `Reset Group ${effectiveRound === 2 ? 'B' : 'A'} code letter before moving`
                                        : `Move participant to Group ${effectiveRound === 2 ? 'A' : 'B'}`
                                    }
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-heading font-semibold border transition-colors ${(effectiveRound === 2 ? p.r2CodeLetter : p.r1CodeLetter) ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                                      } bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-subtle)] hover:text-indigo-600`}
                                  >
                                    <span>{effectiveRound === 2 ? 'Move to A' : 'Move to B'}</span>
                                  </button>
                                </TableCell>
                              )}
                              <TableCell className="text-right">
                                <div className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-subtle)] p-1 border border-[var(--border-subtle)]">
                                  <button
                                    type="button"
                                    disabled={isProcessing}
                                    onClick={() =>
                                      handleMarkAttendance(p.chestNo, isPresent ? 'pending' : 'present')
                                    }
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-heading font-semibold transition-all duration-150 active:scale-95 cursor-pointer ${
                                      poppingAttendance === `${(p.chestNo || '').trim().toUpperCase()}:present`
                                        ? 'scale-110 ring-2 ring-emerald-400/70 shadow-md'
                                        : ''
                                    } ${isPresent
                                      ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40'
                                      : 'text-[var(--text-muted)] hover:text-emerald-600 hover:bg-emerald-500/10'
                                      }`}
                                  >
                                    <Check className="w-3 h-3" />
                                    <span>Present</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isProcessing || hasCode}
                                    onClick={() =>
                                      handleMarkAttendance(
                                        p.chestNo,
                                        attendanceStatus === 'absent' ? 'pending' : 'absent'
                                      )
                                    }
                                    title={hasCode ? 'Reset code letter before marking absent' : 'Mark Absent'}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-heading font-semibold transition-all duration-150 active:scale-95 ${hasCode ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
                                      } ${
                                        poppingAttendance === `${(p.chestNo || '').trim().toUpperCase()}:absent`
                                          ? 'scale-110 ring-2 ring-rose-400/70 shadow-md'
                                          : ''
                                      } ${attendanceStatus === 'absent'
                                        ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/40'
                                        : 'text-[var(--text-muted)] hover:text-rose-600 hover:bg-rose-500/10'
                                      }`}
                                  >
                                    <UserX className="w-3 h-3" />
                                    <span>Absent</span>
                                  </button>
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })
                      )}
                    </TableBody>
                  </Table>
                  </div>
                  </>
                )}
              </CardContent>
            </Card>
          )}

          {/* STEP 2: Code Letter Allotment (Present Participants Only) */}
          {eventWorkflowTab === 'code_letters' && (
            <Card className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] [box-shadow:var(--shadow-card),var(--glass-highlight)] overflow-hidden">
              <CardHeader className="flex flex-row items-center justify-between gap-2 p-3 sm:p-6 pb-2.5 sm:pb-4">
                <div className="min-w-0">
                  <CardTitle className="text-sm sm:text-base font-heading font-extrabold flex items-center gap-2">
                    <Dices className="w-4 h-4 text-[var(--f-saffron)] shrink-0" />
                    <span className="truncate">Step 2: Code Letters</span>
                  </CardTitle>
                  <CardDescription className="text-[11px] sm:text-xs font-sans">
                    {presentCount} Present · Pool: A–{formatLetterPoolEnd(letterPoolSize)}
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() => setEventWorkflowTab('attendance')}
                  className="gap-1.5 font-heading font-semibold rounded-xl cursor-pointer shrink-0"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Edit Attendance</span>
                </Button>
              </CardHeader>

              <CardContent className="p-0">
                {isLoadingParticipants ? (
                  <div className="py-16 text-center space-y-3">
                    <Loader2 className="w-8 h-8 text-[var(--f-saffron)] animate-spin mx-auto" />
                    <p className="text-xs font-sans text-[var(--text-muted)]">
                      Loading registered participants and code letters from Supabase database...
                    </p>
                  </div>
                ) : (
                  <>
                  {/* Mobile Code Letter Cards (< md) */}
                  <div className="md:hidden divide-y divide-[var(--border-subtle)]">
                    {presentParticipants.length === 0 ? (
                      <div className="text-center py-10 px-4 text-[var(--text-muted)] text-sm font-sans">
                        No participants are marked Present yet. Go to <strong>1. Attendance</strong> to confirm attendance.
                      </div>
                    ) : (
                      presentParticipants.map((p, idx) => {
                        const student = p.student;
                        const college = p.college;
                        const hasCode = Boolean(p.codeLetter);

                        return (
                          <div
                            key={p.registration.id || p.chestNo}
                            onClick={() => setVerifyingParticipant(p)}
                            className="p-4 space-y-3 hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-[11px] font-mono text-[var(--text-muted)]">#{idx + 1}</span>
                                  <span className="font-mono font-bold text-xs text-[var(--f-saffron-text)]">
                                    Chest {p.canonicalChestNo}
                                  </span>
                                </div>
                                <div className="font-heading font-bold text-sm text-[var(--text-primary)] mt-0.5">
                                  {isSelectedGroupEvent
                                    ? (college?.name || `College #${p.registration.college_affl_no}`)
                                    : (student?.full_name || student?.name || `Participant (${p.canonicalChestNo || p.chestNo})`)}
                                </div>
                                {!isSelectedGroupEvent && (
                                  <div className="text-xs text-[var(--text-secondary)] truncate">
                                    {college?.name || `College #${p.registration.college_affl_no}`}
                                  </div>
                                )}
                              </div>

                              <div className="shrink-0">
                                {hasCode ? (
                                  <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[var(--f-saffron-text)]">
                                    <Sparkles className="w-3 h-3 text-[var(--f-saffron)]" />
                                    <span className="font-mono text-sm font-extrabold">{p.codeLetter}</span>
                                  </div>
                                ) : (
                                  <span className="text-[11px] font-mono text-[var(--text-muted)] italic">Unassigned</span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2" onClick={e => e.stopPropagation()}>
                              {hasCode ? (
                                <>
                                  <Button
                                    size="xs"
                                    variant="outline"
                                    onClick={() => setVerifyingParticipant(p)}
                                    className="flex-1 gap-1.5 font-heading font-semibold border-amber-500/40 text-[var(--f-saffron-text)] hover:bg-amber-500/10 rounded-xl"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5 text-[var(--f-saffron)]" />
                                    <span>Verified ({p.codeLetter})</span>
                                  </Button>
                                  <Button
                                    size="xs"
                                    variant="outline"
                                    disabled={isProcessing || isReadOnlyViewer}
                                    onClick={() => handleResetCodeLetter(p.chestNo, p.codeLetter)}
                                    aria-label={`Reset code letter for Chest ${p.canonicalChestNo}`}
                                    className="px-2.5 font-heading font-semibold border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 rounded-xl cursor-pointer disabled:opacity-50"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                  </Button>
                                </>
                              ) : (
                                <Button
                                  size="xs"
                                  variant="saffron"
                                  disabled={isProcessing || isReadOnlyViewer}
                                  onClick={() => setVerifyingParticipant(p)}
                                  className="w-full gap-1.5 font-heading font-bold shadow-sm cursor-pointer rounded-xl disabled:opacity-50"
                                >
                                  <Dices className="w-3.5 h-3.5" />
                                  <span>Draw Code Letter</span>
                                </Button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Desktop Code Letter Table (>= md) */}
                  <div className="hidden md:block overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-12 text-center font-heading font-bold text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">#</TableHead>
                        <TableHead className="font-heading font-bold text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">Student Name</TableHead>
                        <TableHead className="font-heading font-bold text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">College / Institution</TableHead>
                        <TableHead className="font-heading font-bold text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">Chest No</TableHead>
                        <TableHead className="font-heading font-bold text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">Adm / CIC No</TableHead>
                        <TableHead className="text-center font-heading font-bold text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">Assigned Code Letter</TableHead>
                        <TableHead className="text-right w-44 font-heading font-bold text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {presentParticipants.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={7} className="text-center py-12 text-[var(--text-muted)] text-sm font-sans">
                            No participants are marked Present yet. Go to <strong>1. Attendance Roll Call</strong> to confirm attendance.
                          </TableCell>
                        </TableRow>
                      ) : (
                        presentParticipants.map((p, idx) => {
                          const student = p.student;
                          const college = p.college;
                          const hasCode = Boolean(p.codeLetter);

                          return (
                            <TableRow
                              key={p.registration.id || p.chestNo}
                              className="hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                              onClick={() => setVerifyingParticipant(p)}
                            >
                              <TableCell className="text-center font-medium text-[var(--text-muted)] text-xs font-mono">
                                {idx + 1}
                              </TableCell>
                              <TableCell>
                                <div className="font-heading font-bold text-xs text-[var(--text-primary)]">
                                  {isSelectedGroupEvent
                                    ? (college?.name || `College #${p.registration.college_affl_no}`)
                                    : (student?.full_name || student?.name || `Participant (${p.canonicalChestNo || p.chestNo})`)}
                                </div>
                                <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                                  <span className="text-[11px] font-sans text-[var(--text-muted)]">
                                    {isSelectedGroupEvent ? 'Group Team' : (student?.category || student?.phase || selectedItem.phase || 'Senior')}
                                  </span>
                                  {isScreeningEvent(selectedItem) && (
                                    <ScreeningStatusBadge status={p.registration.screening_status} size="sm" />
                                  )}
                                </div>
                              </TableCell>
                              <TableCell>
                                <div className="font-medium text-xs font-sans text-[var(--text-primary)]">
                                  {college?.name || `College #${p.registration.college_affl_no}`}
                                </div>
                                <span className="text-[10px] font-mono text-[var(--text-muted)]">
                                  Affl No: {p.registration.college_affl_no}
                                </span>
                              </TableCell>
                              <TableCell className="font-mono font-bold text-xs text-[var(--text-primary)]">
                                {p.canonicalChestNo}
                              </TableCell>
                              <TableCell className="font-mono text-xs text-[var(--text-secondary)]">
                                {p.admissionNo}
                              </TableCell>
                              <TableCell className="text-center">
                                {hasCode ? (
                                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[var(--f-saffron-text)]">
                                    <Sparkles className="w-3.5 h-3.5 text-[var(--f-saffron)]" />
                                    <span className="font-mono text-base font-extrabold tracking-wider">
                                      {p.codeLetter}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-xs font-mono text-[var(--text-muted)] italic">
                                    Unassigned
                                  </span>
                                )}
                              </TableCell>
                              <TableCell className="text-right" onClick={e => e.stopPropagation()}>
                                <div className="flex items-center justify-end gap-1.5">
                                  {hasCode ? (
                                    <>
                                      <Button
                                        size="xs"
                                        variant="outline"
                                        onClick={() => setVerifyingParticipant(p)}
                                        className="gap-1.5 font-heading font-semibold border-amber-500/40 text-[var(--f-saffron-text)] hover:bg-amber-500/10 rounded-xl"
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5 text-[var(--f-saffron)]" />
                                        <span>Verified ({p.codeLetter})</span>
                                      </Button>
                                      <Button
                                        size="xs"
                                        variant="outline"
                                        disabled={isProcessing || isReadOnlyViewer}
                                        onClick={() => handleResetCodeLetter(p.chestNo, p.codeLetter)}
                                        title={`Reset code letter for Chest ${p.canonicalChestNo}`}
                                        aria-label={`Reset code letter for Chest ${p.canonicalChestNo}`}
                                        className="px-2 font-heading font-semibold border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 rounded-xl cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                      >
                                        <RotateCcw className="w-3.5 h-3.5" />
                                      </Button>
                                    </>
                                  ) : (
                                    <Button
                                      size="xs"
                                      variant="saffron"
                                      disabled={isProcessing || isReadOnlyViewer}
                                      onClick={() => setVerifyingParticipant(p)}
                                      title={isReadOnlyViewer ? 'Read-only mode for Result Entry' : 'Open Draw reel to pick random blind code letter'}
                                      className="gap-1.5 font-heading font-bold shadow-sm cursor-pointer rounded-xl disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                      <Dices className="w-3.5 h-3.5" />
                                      <span>Draw</span>
                                    </Button>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })
                      )}
                    </TableBody>
                  </Table>
                  </div>
                  </>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Participant Verification & Single Lot Draw Modal Popup */}
      {activeVerifyingParticipant && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-2.5 sm:p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-[var(--bg-elevated)] w-full max-w-lg max-h-[92dvh] flex flex-col rounded-2xl border border-[var(--border-subtle)] [box-shadow:var(--shadow-elevated),var(--glass-highlight)] overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="shrink-0 px-4 py-3 sm:p-4 border-b border-[var(--border-subtle)] flex items-center justify-between bg-gradient-to-r from-amber-500/10 via-[var(--bg-subtle)] to-transparent">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-amber-500/15 text-[var(--f-saffron-text)] border border-amber-500/30 flex items-center justify-center shrink-0">
                  <UserCheck className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-heading font-bold text-[var(--text-primary)] leading-tight">
                    Participant Verification
                  </h3>
                  <p className="hidden sm:block text-xs font-sans text-[var(--text-muted)]">
                    Confirm scholar identity before drawing random code letter
                  </p>
                </div>
              </div>
              <button
                onClick={() => setVerifyingParticipant(null)}
                className="p-1.5 sm:p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                aria-label="Close participant verification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body: Verified Credentials */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-2.5 sm:space-y-4">
              <div className="grid grid-cols-2 gap-2 sm:gap-3 p-2.5 sm:p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs">
                <div className="col-span-2 sm:col-span-1">
                  <span className="text-[10px] font-heading font-semibold text-[var(--text-muted)] block">
                    {isSelectedGroupEvent ? 'College / Team' : 'Candidate Name'}
                  </span>
                  <span className="font-heading font-bold text-[var(--text-primary)] text-xs sm:text-sm block truncate">
                    {isSelectedGroupEvent
                      ? (activeVerifyingParticipant.college?.name || `College #${activeVerifyingParticipant.registration.college_affl_no}`)
                      : (activeVerifyingParticipant.student?.full_name || activeVerifyingParticipant.student?.name || `Participant (${activeVerifyingParticipant.canonicalChestNo})`)}
                  </span>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <span className="text-[10px] font-heading font-semibold text-[var(--text-muted)] block">College (#{activeVerifyingParticipant.registration.college_affl_no})</span>
                  <span className="font-semibold text-[var(--text-primary)] font-sans block truncate">
                    {activeVerifyingParticipant.college?.name || `College #${activeVerifyingParticipant.registration.college_affl_no}`}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-heading font-semibold text-[var(--text-muted)] block">Chest Number</span>
                  <span className="font-mono font-bold text-xs sm:text-sm text-[var(--f-saffron-text)] block">
                    {activeVerifyingParticipant.canonicalChestNo || activeVerifyingParticipant.chestNo}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-heading font-semibold text-[var(--text-muted)] block">CIC / Adm No</span>
                  <span className="font-mono font-semibold text-[var(--text-primary)] block">
                    {activeVerifyingParticipant.admissionNo || 'N/A'}
                  </span>
                </div>
                <div className="col-span-2 pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-sans font-semibold text-[var(--text-primary)] truncate">
                    {selectedItem?.item_code}: {selectedItem?.name_eng || selectedItem?.name}
                  </span>
                  <CategoryBadge category={selectedItem?.phase || selectedItem?.category || 'General'} />
                </div>
              </div>

              {/* Status / Spin Wheel Section */}
              {activeVerifyingParticipant.codeLetter ? (
                <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-center space-y-2">
                  <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-[var(--f-saffron)] text-[#090d1a] font-mono font-extrabold text-2xl shadow-md shadow-amber-500/25">
                    {activeVerifyingParticipant.codeLetter}
                  </div>
                  <div>
                    <span className="text-xs font-heading font-bold text-[var(--f-saffron-text)] block">
                      {isDebate ? `Round ${effectiveRound} ` : ''}Code Letter Allotted: {activeVerifyingParticipant.codeLetter}
                    </span>
                    <p className="text-[11px] font-sans text-[var(--text-muted)] mt-1">
                      This participant has drawn their lot and it is saved to the database. You can reset it below if needed.
                    </p>
                  </div>
                </div>
              ) : activeVerifyingParticipant.attendanceStatus !== 'present' ? (
                <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1.5">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <div className="text-xs font-sans">
                      <span className="font-heading font-bold text-[var(--f-saffron-text)] block">
                        Attendance Required
                      </span>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                        Mark this participant as <strong>Present</strong> above to unlock the draw reel and pick their blind code letter.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <CodeLetterWheel
                  key={`${selectedEventId}-r${effectiveRound}-${activeVerifyingParticipant.chestNo}`}
                  availableLetters={availableLetters}
                  disabled={isProcessing}
                  onSpinDraw={(chosenLetter) =>
                    handleSpinDraw(
                      activeVerifyingParticipant.chestNo,
                      activeVerifyingParticipant.registration.college_affl_no,
                      chosenLetter
                    )
                  }
                  onRevealComplete={(letter) =>
                    handleWheelRevealComplete(activeVerifyingParticipant.chestNo, letter)
                  }
                />
              )}

              {/* Manual Code Letter Edit (available whenever participant is Present) */}
              {activeVerifyingParticipant.attendanceStatus === 'present' && !isReadOnlyViewer && (
                <div className="pt-3 border-t border-[var(--border-subtle)] space-y-1.5">
                  <label className="text-[11px] font-heading font-semibold text-[var(--text-secondary)] block">
                    Manual Code Letter Edit
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={3}
                      value={manualCodeInput}
                      onChange={e => setManualCodeInput(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
                      placeholder="e.g. A"
                      disabled={isProcessing}
                      className="w-24 px-3 py-1.5 text-sm font-mono font-bold uppercase text-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={
                        isProcessing ||
                        !/^[A-Z]{1,3}$/.test(manualCodeInput.trim()) ||
                        manualCodeInput.trim() === (activeVerifyingParticipant.codeLetter || '')
                      }
                      onClick={() =>
                        handleManualCodeLetterSave(
                          activeVerifyingParticipant.chestNo,
                          activeVerifyingParticipant.registration.college_affl_no
                        )
                      }
                      className="flex-1 text-xs font-heading font-bold cursor-pointer"
                    >
                      {activeVerifyingParticipant.codeLetter ? 'Update Code Letter' : 'Set Manually'}
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-[var(--bg-subtle)] border-t border-[var(--border-subtle)] flex items-center justify-end gap-2.5">
              {activeVerifyingParticipant.codeLetter && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isProcessing}
                  onClick={() =>
                    handleResetCodeLetter(
                      activeVerifyingParticipant.chestNo,
                      activeVerifyingParticipant.codeLetter
                    )
                  }
                  className="mr-auto gap-1.5 text-xs font-heading font-semibold border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                >
                  {isProcessing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="w-3.5 h-3.5" />
                  )}
                  <span>Reset Code Letter</span>
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setVerifyingParticipant(null)}
                className="text-xs font-heading"
              >
                {activeVerifyingParticipant.codeLetter ? 'Done' : 'Close'}
              </Button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Styled Confirmation Modal (replaces native browser confirm) */}
      {confirmDialog && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-150"
          onClick={() => { if (!isProcessing) setConfirmDialog(null); }}
        >
          <div
            className="bg-[var(--bg-elevated)] w-full max-w-md rounded-2xl border border-[var(--border-subtle)] [box-shadow:var(--shadow-elevated),var(--glass-highlight)] overflow-hidden animate-in zoom-in-95 duration-150"
            onClick={e => e.stopPropagation()}
          >
            <div className={`p-5 border-b border-[var(--border-subtle)] flex items-center gap-3 ${confirmDialog.tone === 'danger'
              ? 'bg-gradient-to-r from-rose-500/10 via-[var(--bg-subtle)] to-transparent'
              : 'bg-gradient-to-r from-amber-500/10 via-[var(--bg-subtle)] to-transparent'
              }`}>
              <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${confirmDialog.tone === 'danger'
                ? 'bg-rose-500/15 text-rose-500 border-rose-500/30'
                : 'bg-amber-500/15 text-[var(--f-saffron-text)] border-amber-500/30'
                }`}>
                {confirmDialog.tone === 'danger' ? (
                  <RotateCcw className="w-5 h-5" />
                ) : (
                  <AlertTriangle className="w-5 h-5" />
                )}
              </div>
              <div>
                <h3 className="text-base font-heading font-bold text-[var(--text-primary)]">
                  {confirmDialog.title}
                </h3>
                <p className="text-xs font-sans text-[var(--text-muted)]">
                  Please confirm this action
                </p>
              </div>
            </div>

            <div className="p-5">
              <p className="text-sm font-sans text-[var(--text-secondary)] leading-relaxed">
                {confirmDialog.message}
              </p>
            </div>

            <div className="p-4 bg-[var(--bg-subtle)] border-t border-[var(--border-subtle)] flex items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isProcessing}
                onClick={() => setConfirmDialog(null)}
                className="text-xs font-heading cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                variant={confirmDialog.tone === 'danger' ? 'outline' : 'saffron'}
                disabled={isProcessing}
                onClick={async () => {
                  const fn = confirmDialog.onConfirm;
                  setConfirmDialog(null);
                  await fn();
                }}
                className={`gap-1.5 text-xs font-heading font-bold cursor-pointer ${confirmDialog.tone === 'danger'
                  ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-600'
                  : 'shadow-sm'
                  }`}
              >
                {isProcessing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{confirmDialog.confirmLabel}</span>
              </Button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
