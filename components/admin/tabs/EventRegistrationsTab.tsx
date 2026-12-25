'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { Card } from '@/components/ui/card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Badge, CategoryBadge, ItemModeBadge, ItemTypeBadge, ScreeningStatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import {
  Award,
  Users,
  Search,
  Building2,
  Download,
  FileText,
  Clock,
  CheckCircle2,
  XCircle,
  ExternalLink,
  RotateCcw,
  Calendar,
  Layers,
  ChevronDown,
  ChevronRight,
  Filter,
  Phone,
  Copy,
  Check,
  Play,
  Video,
  ClipboardList,
  Loader2
} from 'lucide-react';
import {
  Item,
  College,
  Student,
  Registration,
  Replacement,
  SubmissionEntry,
  ScreeningStatus,
  getEffectiveStageMode,
  isSubmissionEvent,
  isScreeningEvent,
  isNoLinkScreeningEvent,
  getItemParticipantBounds,
  isSpecialGroupEvent,
  requiresPreFestSubmission
} from '@/lib/types/fest';
import { useFest } from '@/lib/context/FestContext';
import { festService } from '@/lib/services/festService';
import { findStudentByIdentifier, getCanonicalChestNo } from '@/lib/utils/studentIdentity';
import { formatPdfItemMode, generateParticipantsListPdf, ParticipantPdfRow } from '@/lib/utils/participantsListPdf';
import {
  generateOnStageAttendancePdfDoc,
  generateCombinedOnStageAttendancePdfDoc,
  DebateAttendancePdfRow,
} from '@/lib/utils/debateAttendancePdf';
import { createZipArchive } from '@/lib/utils/zipExport';
import { downloadCsv, getFilenameTimestamp } from '@/lib/utils/csvExport';
import { ExportModal, ExportType } from '../ExportModal';
import { formatIstDisplay, evaluateEventDeadlineSetting } from '@/lib/utils/istDate';
import { getEventKind } from '@/lib/types/fest';
import { getYouTubeEmbedUrl, isValidYouTubeUrl } from '@/lib/utils/youtube';

interface EnrolledParticipantRow {
  id: string;
  registration: Registration;
  student?: Student;
  college?: College;
  codeLetter?: string | null;
  isLate: boolean;
  fineTier?: 'fine' | 'super_fine' | 'override';
  fineAmount?: number;
  registeredAt?: string;
}

export function EventRegistrationsTab() {
  const { festSettings, refreshKey, triggerRefresh } = useFest();

  const items = useMemo(() => festService.getItems(), [refreshKey]);
  const colleges = useMemo(() => festService.getColleges(), [refreshKey]);
  const students = useMemo(() => festService.getStudents(), [refreshKey]);
  const registrations = useMemo(() => festService.getRegistrations(), [refreshKey]);
  const lateRegistrations = useMemo(() => festService.getLateRegistrations(), [refreshKey]);
  const submissions = useMemo(() => festService.getSubmissionEntries(), [refreshKey]);
  const replacements = useMemo(() => festService.getReplacements(), [refreshKey]);
  const [updatingScreeningKey, setUpdatingScreeningKey] = useState<string | null>(null);

  // Pre-index lookups
  const itemMap = useMemo(() => new Map(items.map(i => [Number(i.item_id), i])), [items]);
  const collegeMap = useMemo(() => new Map(colleges.map(c => [Number(c.affl_no), c])), [colleges]);

  // Index approved replacements by item_id and substitute student identifiers
  const substituteMap = useMemo(() => {
    const map = new Map<string, Replacement>();
    replacements.filter(r => r.status === 'Approved').forEach(rep => {
      const itmId = Number(rep.registration?.item_id || (rep.registration?.item as any)?.item_id || (rep as any).item_id || 0);
      const repStu = rep.replacement_student;
      if (repStu) {
        const keys = [
          repStu.id,
          repStu.cic_no,
          repStu.chest_no,
          repStu.admission_no,
          rep.replacement_student_id
        ].filter(Boolean).map(v => String(v).trim().toUpperCase());
        keys.forEach(k => map.set(`${itmId}:${k}`, rep));
      }
    });
    return map;
  }, [replacements]);
  const studentMap = useMemo(() => {
    const map = new Map<string, Student>();
    students.forEach(s => {
      if (s.chest_no) map.set(String(s.chest_no).toLowerCase(), s);
      if (s.admission_no) map.set(String(s.admission_no).toLowerCase(), s);
      if (s.cic_no) map.set(String(s.cic_no).toLowerCase(), s);
      if (s.id) map.set(String(s.id).toLowerCase(), s);
    });
    return map;
  }, [students]);

  // Keep ALL registrations (all colleges) synced on mount.
  // Using a separate tracking ref so we don't re-fetch on every refreshKey tick
  // (which would cause infinite loops), but DO re-fetch if this tab is opened
  // after a per-college scoped fetch has narrowed the cache.
  const hasFetchedAllRef = React.useRef(false);
  useEffect(() => {
    // Reset the flag whenever the component is unmounted so the next mount re-fetches.
    return () => { hasFetchedAllRef.current = false; };
  }, []);
  useEffect(() => {
    if (hasFetchedAllRef.current) return;
    hasFetchedAllRef.current = true;
    let isMounted = true;
    // Force force=true equivalent: clear scoped TTL then fetch all colleges
    festService.fetchRegistrationsForCollege(undefined).then(() => {
      if (isMounted) triggerRefresh();
    }).catch(() => null);
    return () => {
      isMounted = false;
    };
  }, []);

  // Group registrations by item_id (only for items in this roster)
  const itemRegistrationsMap = useMemo(() => {
    const map = new Map<number, EnrolledParticipantRow[]>();
    registrations.forEach(r => {
      const itmId = Number(r.item_id);
      const evt = itemMap.get(itmId);
      if (!evt) return; // skip pre-fest or non-existent items
      if (!map.has(itmId)) {
        map.set(itmId, []);
      }
      const col = collegeMap.get(Number(r.college_affl_no));
      const isInstitutional = (r.chest_no && r.chest_no.startsWith('COL-')) || isSpecialGroupEvent(evt);
      const stu = isInstitutional
        ? ({
          id: `col-entry-${r.college_affl_no}-${itmId}`,
          name: col?.name || `College #${r.college_affl_no}`,
          full_name: `${col?.name || `College #${r.college_affl_no}`} (Institutional Entry)`,
          chest_no: r.chest_no || `COL-${r.college_affl_no}`,
          cic_no: null as any,
          college_affl_no: Number(r.college_affl_no),
          class: 'College Entry',
          phase: 'Special',
        } as Student)
        : (findStudentByIdentifier(students, r.cic_no || r.chest_no, r.college_affl_no) ||
          (r.cic_no ? studentMap.get(String(r.cic_no).toLowerCase()) : undefined) ||
          (r.chest_no ? studentMap.get(r.chest_no.toLowerCase()) : undefined));

      const lateRow = lateRegistrations.find(
        l => Number(l.item_id) === itmId && l.chest_no === r.chest_no
      );
      const kind = getEventKind(evt);
      const deadlineSetting = festService.getEventDeadlineSetting(kind);
      const tierInfo = r.created_at ? evaluateEventDeadlineSetting(deadlineSetting, r.created_at) : null;
      const isLate = Boolean(lateRow) || Boolean(tierInfo && tierInfo.tier !== 'open' && tierInfo.tier !== 'upcoming');
      let fineTier: 'fine' | 'super_fine' | 'override' | undefined;
      let fineAmount: number | undefined;
      if (isLate) {
        if (lateRow?.fine_tier === 'super_fine' || (lateRow?.fine_amount != null && Number(lateRow.fine_amount) >= 1000)) {
          fineTier = 'super_fine';
          fineAmount = Number(lateRow?.fine_amount) || 1000;
        } else if (lateRow?.fine_tier === 'fine' || (lateRow?.fine_amount != null && Number(lateRow.fine_amount) > 0)) {
          fineTier = 'fine';
          fineAmount = Number(lateRow?.fine_amount) || 500;
        } else if (tierInfo && (tierInfo.tier === 'super_fine' || tierInfo.tier === 'closed')) {
          fineTier = 'super_fine';
          fineAmount = tierInfo.fineAmount;
        } else if (tierInfo && tierInfo.tier === 'fine') {
          fineTier = 'fine';
          fineAmount = tierInfo.fineAmount;
        } else if (lateRow) {
          fineTier = (lateRow.fine_tier as any) || 'fine';
          fineAmount = Number(lateRow.fine_amount) || 0;
        }
      }

      map.get(itmId)!.push({
        id: r.id || `${r.college_affl_no}-${r.item_id}-${r.chest_no}`,
        registration: r,
        student: stu,
        college: col,
        codeLetter: r.code_letter,
        isLate,
        fineTier,
        fineAmount,
        registeredAt: r.created_at
      });
    });
    return map;
  }, [registrations, collegeMap, itemMap, students, studentMap, lateRegistrations, festSettings.reg_deadline]);

  // Filters state
  const [eventSearchQuery, setEventSearchQuery] = useState('');
  const [phaseFilter, setPhaseFilter] = useState('All');
  const [modeFilter, setModeFilter] = useState<'All' | 'onstage' | 'offstage' | 'submission' | 'screening'>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Registered' | 'Empty'>('All');

  const submissionLookup = useMemo(() => {
    const byChest = new Map<string, SubmissionEntry>();
    const byCollege = new Map<string, SubmissionEntry>();
    submissions.forEach(s => {
      const candidates = [
        s.chest_no,
        s.student?.chest_no,
        s.student ? getCanonicalChestNo(s.student) : '',
      ]
        .map(v => (v || '').trim().toUpperCase())
        .filter(v => Boolean(v) && v !== '—');
      candidates.forEach(cleanChest => {
        byChest.set(`${s.item_id}:${cleanChest}`, s);
      });
      if (s.college_affl_no) {
        byCollege.set(`${s.item_id}:college:${s.college_affl_no}`, s);
      }
    });
    return { byChest, byCollege };
  }, [submissions]);

  const findSubmissionForParticipant = (item: Item, p: EnrolledParticipantRow): SubmissionEntry | undefined => {
    const itmId = Number(item.item_id);
    const chestCandidates = [
      p.registration.chest_no,
      p.student?.chest_no,
      getCanonicalChestNo(p.student),
    ]
      .map(v => (v || '').trim().toUpperCase())
      .filter(Boolean);
    for (const chest of chestCandidates) {
      const direct = submissionLookup.byChest.get(`${itmId}:${chest}`);
      if (direct) return direct;
    }
    const isGroup = item.point_type === 'group' || item.item_type === 'Group';
    if (isGroup && p.registration.college_affl_no) {
      return submissionLookup.byCollege.get(`${itmId}:college:${p.registration.college_affl_no}`);
    }
    if (p.registration.college_affl_no) {
      const byCol = submissionLookup.byCollege.get(`${itmId}:college:${p.registration.college_affl_no}`);
      if (byCol) return byCol;
    }
    return undefined;
  };

  const handleSetScreeningStatus = async (
    item: Item,
    participants: EnrolledParticipantRow[],
    target: EnrolledParticipantRow,
    status: ScreeningStatus
  ) => {
    if (status === 'qualified' && !isNoLinkScreeningEvent(item)) {
      const sub = findSubmissionForParticipant(item, target);
      if (!sub?.file_url || !sub.file_url.trim()) {
        alert('Cannot qualify participant: Video or submission link has not been uploaded yet.');
        return;
      }
    }
    const isGroup = item.point_type === 'group' || item.item_type === 'Group';
    const matchingRows = isGroup
      ? participants.filter(x => Number(x.registration.college_affl_no) === Number(target.registration.college_affl_no))
      : [target];
    const regIds = matchingRows.map(x => x.registration.id).filter(Boolean);
    if (regIds.length === 0) return;

    setUpdatingScreeningKey(`${target.id}-${status}`);
    try {
      const res = await festService.updateScreeningStatus({
        registrationIds: regIds,
        itemId: Number(item.item_id),
        status
      });
      if (!res.success) {
        alert(res.error || 'Failed to update screening status');
      } else {
        triggerRefresh();
      }
    } finally {
      setUpdatingScreeningKey(null);
    }
  };

  interface ScreeningModalTarget {
    item: Item;
    target: EnrolledParticipantRow;
    matchingParticipants: EnrolledParticipantRow[];
    submission: SubmissionEntry;
    currentStatus: ScreeningStatus;
    remarks: string;
  }

  const [screeningModalTarget, setScreeningModalTarget] = useState<ScreeningModalTarget | null>(null);
  const [selectedModalStatus, setSelectedModalStatus] = useState<ScreeningStatus>('qualified');
  const [modalRemarks, setModalRemarks] = useState<string>('');
  const [isSavingDecision, setIsSavingDecision] = useState<boolean>(false);

  const openScreeningModal = (
    item: Item,
    participants: EnrolledParticipantRow[],
    target: EnrolledParticipantRow,
    submission: SubmissionEntry
  ) => {
    const isGroup = item.point_type === 'group' || item.item_type === 'Group';
    const matchingRows = isGroup
      ? participants.filter(x => Number(x.registration.college_affl_no) === Number(target.registration.college_affl_no))
      : [target];
    const currStatus = (target.registration.screening_status as ScreeningStatus) || 'pending';
    setScreeningModalTarget({
      item,
      target,
      matchingParticipants: matchingRows,
      submission,
      currentStatus: currStatus,
      remarks: target.registration.screening_remarks || '',
    });
    setSelectedModalStatus(currStatus === 'pending' ? 'qualified' : currStatus);
    setModalRemarks(target.registration.screening_remarks || '');
  };

  const handleSaveModalDecision = async () => {
    if (!screeningModalTarget) return;
    const regIds = screeningModalTarget.matchingParticipants
      .map(x => x.registration.id)
      .filter(Boolean);

    if (regIds.length === 0) return;

    setIsSavingDecision(true);
    try {
      const res = await festService.updateScreeningStatus({
        registrationIds: regIds,
        itemId: Number(screeningModalTarget.item.item_id),
        status: selectedModalStatus,
        remarks: modalRemarks.trim() || undefined,
      });
      if (!res.success) {
        alert(res.error || 'Failed to update screening status');
      } else {
        setScreeningModalTarget(null);
        triggerRefresh();
      }
    } finally {
      setIsSavingDecision(false);
    }
  };

  // Expanded items state (set of item_ids)
  const [expandedItemIds, setExpandedItemIds] = useState<Set<number>>(() => {
    const firstWithRegs = items.find(i => (itemRegistrationsMap.get(Number(i.item_id))?.length ?? 0) > 0);
    return new Set(firstWithRegs ? [Number(firstWithRegs.item_id)] : []);
  });

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportModalConfig, setExportModalConfig] = useState<{ eventId?: number; type: ExportType }>({
    type: 'links'
  });
  const handleCopy = (text: string, id: string) => {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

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
    setExpandedItemIds(new Set(items.map(i => Number(i.item_id))));
  };

  const collapseAll = () => {
    setExpandedItemIds(new Set());
  };

  // Distinct phases for filter pills
  const distinctPhases = useMemo(() => {
    const set = new Set<string>();
    items.forEach(i => {
      if (i.phase) set.add(i.phase);
    });
    return ['All', ...Array.from(set)];
  }, [items]);

  // Filtered items list
  const filteredItems = useMemo(() => {
    return items.filter(itm => {
      const itmId = Number(itm.item_id);
      const regs = itemRegistrationsMap.get(itmId) || [];
      const regCount = regs.length;

      // Status filter
      if (statusFilter === 'Registered' && regCount === 0) return false;
      if (statusFilter === 'Empty' && regCount > 0) return false;

      // Phase filter
      if (phaseFilter !== 'All' && (itm.phase || itm.category || '').toLowerCase() !== phaseFilter.toLowerCase()) {
        return false;
      }

      // Mode filter
      if (modeFilter !== 'All') {
        if (modeFilter === 'submission') {
          if (!isSubmissionEvent(itm)) return false;
        } else if (modeFilter === 'screening') {
          if (!isScreeningEvent(itm)) return false;
        } else if (getEffectiveStageMode(itm) !== modeFilter) {
          return false;
        }
      }

      // Search filter
      const q = eventSearchQuery.toLowerCase().trim();
      if (!q) return true;

      const name = (itm.name || itm.name_eng || '').toLowerCase();
      const code = (itm.code || itm.item_code || '').toLowerCase();
      const idStr = String(itm.item_id);

      if (name.includes(q) || code.includes(q) || idStr.includes(q)) return true;

      return regs.some(p => {
        const sName = (p.student?.name || p.student?.full_name || '').toLowerCase();
        const sChest = (p.student?.chest_no || p.registration.chest_no || '').toLowerCase();
        const cName = (p.college?.name || '').toLowerCase();
        const cShort = (p.college?.short_name || p.college?.code || '').toLowerCase();
        const cAffl = String(p.college?.affl_no || '');
        return sName.includes(q) || sChest.includes(q) || cName.includes(q) || cShort.includes(q) || cAffl.includes(q);
      });
    });
  }, [items, itemRegistrationsMap, statusFilter, phaseFilter, modeFilter, eventSearchQuery]);

  // Summary statistics
  const totalRegisteredEvents = useMemo(() => {
    return items.filter(i => (itemRegistrationsMap.get(Number(i.item_id))?.length ?? 0) > 0).length;
  }, [items, itemRegistrationsMap]);

  const totalRegisteredEntries = useMemo(() => {
    let count = 0;
    itemRegistrationsMap.forEach(regs => {
      count += regs.length;
    });
    return count;
  }, [itemRegistrationsMap]);

  const handleExportEventPdf = (itm: Item, participants: EnrolledParticipantRow[]) => {
    if (participants.length === 0) {
      alert(`No registered students found for event "${itm.name || itm.code}".`);
      return;
    }

    const rows: ParticipantPdfRow[] = participants.map(p => ({
      studentName: p.student?.name || p.student?.full_name || 'Participant',
      cicNo: String(p.student?.admission_no || '—'),
      chestNo: p.registration.chest_no || getCanonicalChestNo(p.student),
      category: p.student?.phase || itm.phase || itm.category || '—',
      itemName: itm.name || itm.name_eng || `Event #${itm.item_id}`,
      itemCode: itm.code || itm.item_code || `ITM-${itm.item_id}`,
      itemType: itm.item_type || ((itm.min_participants ?? 1) > 1 ? 'Group' : 'Single'),
      itemMode: formatPdfItemMode(itm),
      blindCode: p.codeLetter || 'Unassigned'
    }));

    const collegesCount = new Set(participants.map(p => p.college?.affl_no).filter(Boolean)).size;
    rows.sort((a, b) => a.studentName.localeCompare(b.studentName));

    const doc = generateParticipantsListPdf({
      collegeName: `Event: ${itm.code} - ${itm.name}`,
      collegeAfflNo: `${collegesCount} Participating Colleges`,
      participants: rows,
      festName: festSettings?.fest_name || '14th Wafy Arts Fest',
      filterSummary: `${rows.length} total participants from ${collegesCount} colleges`
    });

    const safeName = (itm.name || itm.code || 'Event').replace(/[^a-zA-Z0-9]/g, '_');
    doc.save(`Event_${itm.code}_${safeName}_Roster.pdf`);
  };

  const [isOnStageAttendanceMenuOpen, setIsOnStageAttendanceMenuOpen] = useState(false);
  const [isGeneratingOnStageAttendance, setIsGeneratingOnStageAttendance] = useState(false);
  const onStageAttendanceMenuRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOnStageAttendanceMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (onStageAttendanceMenuRef.current && !onStageAttendanceMenuRef.current.contains(e.target as Node)) {
        setIsOnStageAttendanceMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOnStageAttendanceMenuOpen]);

  const filterAttendanceParticipants = (itm: Item, participants: EnrolledParticipantRow[]) =>
    isScreeningEvent(itm)
      ? participants.filter(p => p.registration.screening_status === 'qualified')
      : participants;

  const onStageEventsWithParticipants = useMemo(() => {
    return items
      .filter(itm => getEffectiveStageMode(itm) === 'onstage')
      .map(itm => ({
        item: itm,
        participants: filterAttendanceParticipants(
          itm,
          itemRegistrationsMap.get(Number(itm.item_id)) || []
        ),
      }))
      .filter(entry => entry.participants.length > 0)
      .sort((a, b) => {
        const codeA = String(a.item.item_code || a.item.code || '');
        const codeB = String(b.item.item_code || b.item.code || '');
        return codeA.localeCompare(codeB, undefined, { numeric: true });
      });
  }, [items, itemRegistrationsMap]);

  const toEventAttendanceRows = (itm: Item, participants: EnrolledParticipantRow[]): DebateAttendancePdfRow[] => {
    const eventName = String(itm.name_eng || itm.name || `Event #${itm.item_id}`);
    const seen = new Set<string>();
    const rows: DebateAttendancePdfRow[] = [];

    for (const p of participants) {
      const chestNo = String(p.registration.chest_no || getCanonicalChestNo(p.student) || '—').trim();
      const studentName = String(p.student?.full_name || p.student?.name || 'Participant').trim().toUpperCase();
      const dedupKey = `${chestNo}:${studentName}`;
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);

      rows.push({
        eventName,
        chestNo,
        studentName,
        collegeName: String(
          p.college?.short_name || p.college?.name || `College #${p.registration.college_affl_no}`
        ),
        roundLabel: '',
        codeLetter: p.codeLetter || null,
      });
    }

    return rows.sort((a, b) => {
      const chestCmp = a.chestNo.localeCompare(b.chestNo, undefined, { numeric: true });
      return chestCmp !== 0 ? chestCmp : a.studentName.localeCompare(b.studentName);
    });
  };

  const handleDownloadSingleEventAttendance = async (itm: Item, participants: EnrolledParticipantRow[]) => {
    setIsOnStageAttendanceMenuOpen(false);
    const eligible = filterAttendanceParticipants(itm, participants);
    if (eligible.length === 0) {
      alert(
        isScreeningEvent(itm)
          ? `No qualified participants found for screening event "${itm.name || itm.code}".`
          : `No participants found for event "${itm.name || itm.code}".`
      );
      return;
    }
    setIsGeneratingOnStageAttendance(true);
    try {
      const doc = await generateOnStageAttendancePdfDoc(itm, toEventAttendanceRows(itm, eligible));
      const code = String(itm.item_code || itm.code || `ITM-${itm.item_id}`).replace(/[^a-zA-Z0-9_-]/g, '_');
      const safeName = String(itm.name_eng || itm.name || 'Event').replace(/[^a-zA-Z0-9_-]/g, '_');
      doc.save(`Attendance_Sheet_${code}_${safeName}_${getFilenameTimestamp()}.pdf`);
    } catch (err) {
      console.error('Failed to generate event attendance sheet:', err);
    } finally {
      setIsGeneratingOnStageAttendance(false);
    }
  };

  const handleDownloadAllOnStageAttendanceSinglePdf = async () => {
    setIsOnStageAttendanceMenuOpen(false);
    if (onStageEventsWithParticipants.length === 0) return;
    setIsGeneratingOnStageAttendance(true);
    try {
      const sections = onStageEventsWithParticipants.map(({ item: itm, participants }) => ({
        item: itm,
        rows: toEventAttendanceRows(itm, participants),
      }));
      const doc = await generateCombinedOnStageAttendancePdfDoc(sections);
      doc.save(`OnStage_Attendance_Sheets_All_Events_${getFilenameTimestamp()}.pdf`);
    } catch (err) {
      console.error('Failed to generate combined on-stage event attendance sheet PDF:', err);
    } finally {
      setIsGeneratingOnStageAttendance(false);
    }
  };

  const handleDownloadAllOnStageAttendanceZip = async () => {
    setIsOnStageAttendanceMenuOpen(false);
    if (onStageEventsWithParticipants.length === 0) return;
    setIsGeneratingOnStageAttendance(true);
    try {
      const entries: Array<{ name: string; content: Uint8Array }> = [];
      for (const { item: itm, participants } of onStageEventsWithParticipants) {
        const doc = await generateOnStageAttendancePdfDoc(itm, toEventAttendanceRows(itm, participants));
        const code = String(itm.item_code || itm.code || `ITM-${itm.item_id}`).replace(/[^a-zA-Z0-9_-]/g, '_');
        const safeName = String(itm.name_eng || itm.name || 'Event').replace(/[^a-zA-Z0-9_-]/g, '_');
        const pdfBytes = new Uint8Array(doc.output('arraybuffer'));
        entries.push({
          name: `${code}_${safeName}_Attendance_Sheet.pdf`,
          content: pdfBytes,
        });
      }

      const zipBytes = createZipArchive(entries);
      const blob = new Blob([zipBytes.buffer as ArrayBuffer], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `OnStage_Attendance_Sheets_All_Events_${getFilenameTimestamp()}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to generate all on-stage event attendance sheets ZIP:', err);
    } finally {
      setIsGeneratingOnStageAttendance(false);
    }
  };

  const handleExportEventCsv = (itm: Item, participants: EnrolledParticipantRow[]) => {
    if (participants.length === 0) {
      alert(`No registered students found for event "${itm.name || itm.code}".`);
      return;
    }

    const headers = [
      'Sl No',
      'Event Code',
      'Event Name',
      'Event Phase',
      'Event Category',
      'Event Mode',
      'Event Type',
      'Blind Letter',
      'Chest No',
      'CIC No',
      'Student Name',
      'College Affiliation No',
      'College Code',
      'College Name',
      'Student Class',
      'Student Phase',
      'Screening Status'
    ];

    const rows = participants.map((p, idx) => {
      const studentName = p.student?.name || p.student?.full_name || 'Participant';
      const cicNo = String(p.student?.admission_no || p.student?.cic_no || p.registration.cic_no || '—');
      const chestNo = p.registration.chest_no || getCanonicalChestNo(p.student) || '—';
      const blindLetter = p.codeLetter || p.registration.code_letter || '—';

      return [
        idx + 1,
        itm.code || itm.item_code || `ITM-${itm.item_id}`,
        itm.name || itm.name_eng || `Event #${itm.item_id}`,
        itm.phase || '—',
        itm.category || '—',
        formatPdfItemMode(itm),
        itm.item_type || ((itm.min_participants ?? 1) > 1 ? 'Group' : 'Single'),
        blindLetter,
        chestNo,
        cicNo,
        studentName,
        p.college?.affl_no || p.registration.college_affl_no || '',
        p.college?.short_name || p.college?.code || '',
        p.college?.name || `College #${p.registration.college_affl_no}`,
        p.student?.class || '—',
        p.student?.phase || '—',
        p.registration.screening_status || 'pending'
      ];
    });

    const safeName = (itm.name || itm.code || 'Event').replace(/[^a-zA-Z0-9]/g, '_');
    downloadCsv(`Event_${itm.code}_${safeName}_participants.csv`, headers, rows);
  };

  const handleExportAllEventsCsv = () => {
    const allRegs = festService.getRegistrations();
    if (!allRegs || allRegs.length === 0) {
      alert('No registrations found across events.');
      return;
    }

    const headers = [
      'Sl No',
      'Event Code',
      'Event Name',
      'Event Phase',
      'Event Category',
      'Event Mode',
      'Event Type',
      'Blind Letter',
      'Chest No',
      'CIC No',
      'Student Name',
      'College Affiliation No',
      'College Code',
      'College Name',
      'Student Class',
      'Student Phase',
      'Screening Status'
    ];

    let slNo = 1;
    const rows: (string | number)[][] = [];

    const sortedRegs = [...allRegs].sort(
      (a, b) => Number(a.item_id) - Number(b.item_id) || Number(a.college_affl_no) - Number(b.college_affl_no)
    );

    sortedRegs.forEach(reg => {
      const itm = items.find(i => Number(i.item_id) === Number(reg.item_id));
      const col = colleges.find(c => Number(c.affl_no) === Number(reg.college_affl_no));
      const stu = findStudentByIdentifier(students, reg.cic_no || reg.chest_no);

      const isInstitutional =
        (reg.chest_no && reg.chest_no.startsWith('COL-')) || (itm && isSpecialGroupEvent(itm));
      const studentName = isInstitutional
        ? `${col?.name || 'College'} (College Entry)`
        : stu?.name || stu?.full_name || 'Participant';
      const cicNo = isInstitutional ? '—' : String(stu?.admission_no || stu?.cic_no || reg.cic_no || '—');
      const chestNo = isInstitutional
        ? reg.chest_no || `COL-${reg.college_affl_no}`
        : reg.chest_no || getCanonicalChestNo(stu);

      rows.push([
        slNo++,
        itm?.code || itm?.item_code || `ITM-${reg.item_id}`,
        itm?.name || itm?.name_eng || `Item #${reg.item_id}`,
        itm?.phase || '—',
        itm?.category || '—',
        itm ? formatPdfItemMode(itm) : '—',
        itm?.item_type || ((itm?.min_participants ?? 1) > 1 ? 'Group' : 'Single'),
        reg.code_letter || '—',
        chestNo,
        cicNo,
        studentName,
        reg.college_affl_no || '',
        col?.short_name || col?.code || '',
        col?.name || `College #${reg.college_affl_no}`,
        stu?.class || '—',
        stu?.phase || '—',
        reg.screening_status || 'pending'
      ]);
    });

    downloadCsv('ALL_EVENTS_participants_master.csv', headers, rows);
  };

  const handleExportScreeningSubmissionLinksCsv = (itm: Item, participants: EnrolledParticipantRow[]) => {
    const headers = ['Item Code', 'Chest No', 'Link', 'Event Name', 'Category', 'Mode'];
    const eventName = itm.name_eng || itm.name || itm.code || `Item #${itm.item_id}`;
    const category = itm.category ? `${itm.phase || ''} (${itm.category})` : itm.phase || 'General';
    const itemCode = itm.item_code || itm.code || `ITM-${itm.item_id}`;
    const modeLabel = getEffectiveStageMode(itm) === 'onstage'
      ? isScreeningEvent(itm) || itm.is_screening
        ? 'On Stage (Screening)'
        : 'On Stage'
      : isSubmissionEvent(itm) || itm.is_submission
        ? 'Off Stage (Submission)'
        : 'Off Stage';

    const rows = participants.map(p => {
      const chestNo = p.registration.chest_no || getCanonicalChestNo(p.student) || '—';
      const sub = findSubmissionForParticipant(itm, p);
      const link = sub?.file_url || 'Not Submitted';

      return [
        itemCode,
        String(chestNo),
        link,
        eventName,
        category,
        modeLabel
      ];
    });

    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const timestampStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
    const safeCode = itm.code || `Item_${itm.item_id}`;
    downloadCsv(`${safeCode}_screening_submission_links_${timestampStr}.csv`, headers, rows);
  };

  const handleExportAllScreeningSubmissionLinksCsv = () => {
    const headers = ['Item Code', 'Chest No', 'Link', 'Event Name', 'Category', 'Mode'];
    const rows: string[][] = [];

    const targetItems = items.filter(
      i => isScreeningEvent(i) || isSubmissionEvent(i) || i.is_screening || i.is_submission || i.mode === 'submission'
    );
    const targetItemIds = new Set(targetItems.map(i => Number(i.item_id)));

    const allRegs = festService.getRegistrations().filter(r => targetItemIds.has(Number(r.item_id)));

    allRegs.forEach(reg => {
      const itm = targetItems.find(i => Number(i.item_id) === Number(reg.item_id));
      const stu = findStudentByIdentifier(students, reg.cic_no || reg.chest_no);
      const chestNo = reg.chest_no || getCanonicalChestNo(stu) || '—';

      const isGroupItem = Boolean(itm && ((itm.min_participants ?? 1) > 1 || itm.point_type === 'group' || itm.item_type === 'Group'));
      const cleanChest = String(chestNo).trim().toUpperCase();
      const sub =
        submissions.find(
          s =>
            Number(s.item_id) === Number(reg.item_id) &&
            cleanChest !== '—' &&
            String(s.chest_no || '').trim().toUpperCase() === cleanChest
        ) ??
        (isGroupItem
          ? submissions.find(
              s =>
                Number(s.item_id) === Number(reg.item_id) &&
                Number(s.college_affl_no) === Number(reg.college_affl_no)
            )
          : undefined);

      const link = sub?.file_url || 'Not Submitted';
      const itemCode = itm?.item_code || itm?.code || (itm?.item_id ? `ITM-${itm.item_id}` : `ITM-${reg.item_id}`);
      const eventName = itm?.name_eng || itm?.name || (itm?.code ? `Event ${itm.code}` : `Item #${reg.item_id}`);
      const category = itm?.category ? `${itm.phase || ''} (${itm.category})` : itm?.phase || 'General';
      const modeLabel = itm
        ? getEffectiveStageMode(itm) === 'onstage'
          ? isScreeningEvent(itm) || itm.is_screening
            ? 'On Stage (Screening)'
            : 'On Stage'
          : isSubmissionEvent(itm) || itm.is_submission
            ? 'Off Stage (Submission)'
            : 'Off Stage'
        : '—';

      rows.push([
        itemCode,
        String(chestNo),
        link,
        eventName,
        category,
        modeLabel
      ]);
    });

    if (rows.length === 0) {
      alert('No screening or submission event entries found.');
      return;
    }

    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const timestampStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
    downloadCsv(`screening_and_submission_links_master_${timestampStr}.csv`, headers, rows);
  };

  return (
    <div className="space-y-4 w-full">
      {/* 1. CLEAN HEADER & METRICS BAR */}
      <Card className="p-4 sm:p-5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] [box-shadow:var(--shadow-card),var(--glass-highlight)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-heading font-bold text-[var(--text-primary)]">
                Event Registrations Roster
              </h2>
              <span className="text-xs font-mono px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] font-medium">
                {items.length} Events Total
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)] font-sans">
              Click the arrow (<ChevronRight className="w-3.5 h-3.5 inline text-[var(--text-secondary)]" />) on any event row to view registered students across all participating colleges.
            </p>
          </div>

          {/* Clean Metric Counters & Expand/Collapse */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center gap-3 px-3 py-1.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs">
              <div>
                <span className="text-[var(--text-muted)]">Active Events: </span>
                <strong className="text-[var(--text-primary)] font-mono font-semibold">
                  {totalRegisteredEvents}
                </strong>
                <span className="text-[var(--text-muted)] font-mono"> / {items.length}</span>
              </div>
              <span className="text-[var(--border-subtle)]">|</span>
              <div>
                <span className="text-[var(--text-muted)]">Total Entries: </span>
                <strong className="text-[var(--text-primary)] font-mono font-semibold">
                  {totalRegisteredEntries}
                </strong>
              </div>
            </div>

            <Button
              size="xs"
              variant="outline"
              onClick={expandAll}
              className="h-8 text-xs font-medium"
            >
              Expand All
            </Button>
            <Button
              size="xs"
              variant="outline"
              onClick={collapseAll}
              className="h-8 text-xs font-medium"
            >
              Collapse All
            </Button>
            <Button
              size="xs"
              variant="outline"
              onClick={async () => {
                await festService.fetchRegistrationsForCollege();
                triggerRefresh();
              }}
              className="h-8 text-xs font-semibold gap-1.5 whitespace-nowrap cursor-pointer"
              title="Sync latest live registrations from database"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </Button>
            <div className="relative" ref={onStageAttendanceMenuRef}>
              <Button
                size="xs"
                variant="outline"
                disabled={isGeneratingOnStageAttendance || onStageEventsWithParticipants.length === 0}
                onClick={() => setIsOnStageAttendanceMenuOpen(prev => !prev)}
                className="h-8 text-xs font-bold gap-1.5 whitespace-nowrap shadow-xs border-amber-500/40 text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)] hover:bg-amber-500/10"
                title="Download On-Stage Event-Wise Attendance Sheet PDF for a single event or all events (Single PDF or ZIP)"
              >
                {isGeneratingOnStageAttendance ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ClipboardList className="w-3.5 h-3.5" />
                )}
                <span>{isGeneratingOnStageAttendance ? 'Generating...' : 'On-Stage Attendance'}</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </Button>

              {isOnStageAttendanceMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-80 max-h-80 overflow-y-auto rounded-xl bg-[var(--bg-surface)] border border-[var(--border-medium)] shadow-2xl z-[100] py-1.5">
                  <button
                    type="button"
                    onClick={handleDownloadAllOnStageAttendanceSinglePdf}
                    className="w-full text-left px-3 py-2 text-xs font-bold text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)] hover:bg-[var(--bg-hover)] flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                      <span>All On-Stage Events (Single PDF)</span>
                    </span>
                    <span className="text-[10px] font-mono opacity-80">{onStageEventsWithParticipants.length} Events</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadAllOnStageAttendanceZip}
                    className="w-full text-left px-3 py-2 text-xs font-bold text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)] hover:bg-[var(--bg-hover)] flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Download className="w-3.5 h-3.5 shrink-0" />
                      <span>All On-Stage Events (ZIP)</span>
                    </span>
                    <span className="text-[10px] font-mono opacity-80">{onStageEventsWithParticipants.length} PDFs</span>
                  </button>

                  <div className="py-1">
                    {onStageEventsWithParticipants.map(({ item: itm, participants: evtParts }) => {
                      const code = itm.item_code || itm.code || `ITM-${itm.item_id}`;
                      const title = itm.name_eng || itm.name || `Event #${itm.item_id}`;
                      return (
                        <button
                          key={itm.item_id}
                          type="button"
                          onClick={() => handleDownloadSingleEventAttendance(itm, evtParts)}
                          className="w-full text-left px-3 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center justify-between gap-2 cursor-pointer"
                          title={`${code} - ${title}`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span className="font-mono font-bold text-[11px] text-[var(--text-muted)] shrink-0">
                              {code}
                            </span>
                            <span className="truncate">{title}</span>
                          </span>
                          <span className="text-[10px] font-mono text-[var(--text-muted)] shrink-0">
                            {evtParts.length}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <Button
              size="xs"
              variant="saffron"
              onClick={() => {
                setExportModalConfig({
                  eventId: undefined,
                  type: modeFilter === 'screening' ? 'screening_pdf' : modeFilter === 'submission' ? 'submission' : 'links'
                });
                setIsExportModalOpen(true);
              }}
              className="h-8 text-xs font-bold gap-1.5 whitespace-nowrap shadow-xs"
              title="Open Export Center to download CSV/PDF rosters or screening links"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export...</span>
            </Button>
          </div>
        </div>

        {/* 2. MINIMALIST SEARCH & FILTER TOOLBAR */}
        <div className="mt-3.5 pt-3.5 border-t border-[var(--border-subtle)] flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5">
          {/* Search Input */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search event code, title, student name, chest #, or college..."
              value={eventSearchQuery}
              onChange={e => setEventSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-[var(--bg-subtle)] border border-[var(--border-subtle)] rounded-lg text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--f-saffron)]/40 focus:border-[var(--f-saffron)] font-medium font-sans"
            />
          </div>

          {/* Simple Neutral Filters */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Status Filter */}
            <div className="flex items-center gap-1 bg-[var(--bg-subtle)] p-1 rounded-lg border border-[var(--border-subtle)] text-xs">
              {(['All', 'Registered', 'Empty'] as const).map(st => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition-all cursor-pointer ${statusFilter === st
                    ? 'bg-[var(--f-saffron)] text-[#090d1a] font-bold shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                >
                  {st === 'All'
                    ? `All (${items.length})`
                    : st === 'Registered'
                      ? `Registered (${totalRegisteredEvents})`
                      : `No Entries (${items.length - totalRegisteredEvents})`}
                </button>
              ))}
            </div>

            {/* Mode Filter */}
            <div className="flex items-center gap-1 bg-[var(--bg-subtle)] p-1 rounded-lg border border-[var(--border-subtle)] text-xs flex-wrap">
              {(['All', 'onstage', 'offstage', 'screening', 'submission'] as const).map(m => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setModeFilter(m)}
                  className={`px-2 py-1 rounded text-xs font-semibold capitalize transition-all cursor-pointer ${modeFilter === m
                    ? 'bg-[var(--f-saffron)] text-[#090d1a] font-bold shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                >
                  {m === 'All'
                    ? 'All Modes'
                    : m === 'onstage'
                      ? 'On Stage'
                      : m === 'offstage'
                        ? 'Off Stage'
                        : m === 'screening'
                          ? 'Screening'
                          : 'Submission'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Phase Filter Tabs */}
        {distinctPhases.length > 2 && (
          <div className="flex items-center gap-1 overflow-x-auto text-xs mt-2.5 pt-1">
            <span className="text-[11px] font-heading font-semibold text-[var(--text-muted)] mr-1 shrink-0">Phase:</span>
            {distinctPhases.map(ph => (
              <button
                key={ph}
                type="button"
                onClick={() => setPhaseFilter(ph)}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition-all border shrink-0 cursor-pointer ${phaseFilter.toLowerCase() === ph.toLowerCase()
                  ? 'bg-[var(--f-saffron)] text-[#090d1a] border-[var(--f-saffron)] font-bold shadow-xs'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]'
                  }`}
              >
                {ph}
              </button>
            ))}
          </div>
        )}
      </Card>

      {/* 3. COLLAPSIBLE EVENTS LIST */}
      <div className="space-y-2">
        {filteredItems.length === 0 ? (
          <Card className="p-10 text-center bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
            <div className="flex flex-col items-center justify-center gap-1 text-[var(--text-muted)]">
              <p className="text-sm font-medium text-[var(--text-secondary)]">
                No events matched your search or filter criteria.
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Try resetting your search query or choosing &quot;All&quot; in the filters above.
              </p>
            </div>
          </Card>
        ) : (
          filteredItems.map(item => {
            const itmId = Number(item.item_id);
            const participants = itemRegistrationsMap.get(itmId) || [];
            const isExpanded = expandedItemIds.has(itmId);
            const collegeCount = new Set(participants.map(p => p.college?.affl_no).filter(Boolean)).size;
            const lateCount = participants.filter(p => p.isLate).length;

            return (
              <div
                key={itmId || item.id}
                className={`rounded-xl border transition-all bg-[var(--bg-surface)] overflow-hidden ${isExpanded
                  ? 'border-[var(--f-saffron)]/50 ring-1 ring-[var(--f-saffron)]/30 [box-shadow:var(--shadow-card),var(--glass-highlight)]'
                  : 'border-[var(--border-subtle)] hover:border-[var(--border-medium)]'
                  }`}
              >
                {/* Event Row Header */}
                <div
                  onClick={() => toggleExpand(itmId)}
                  className={`p-3 sm:p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-2.5 cursor-pointer select-none transition-colors ${isExpanded
                    ? 'bg-[var(--bg-subtle)]/75 border-b border-[var(--border-subtle)]'
                    : 'hover:bg-[var(--bg-hover)]'
                    }`}
                >
                  {/* Left: Arrow + Code + Event Name + Metadata Badges */}
                  <div className="flex items-center gap-2.5 min-w-0">
                    {/* Arrow Button */}
                    <button
                      type="button"
                      aria-label={isExpanded ? 'Collapse registered students' : 'Expand registered students'}
                      className={`w-6 h-6 rounded flex items-center justify-center shrink-0 transition-transform duration-150 ${isExpanded
                        ? 'bg-[var(--f-saffron)] text-[#090d1a] font-bold shadow-xs rotate-90'
                        : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                        }`}
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>

                    {/* Event Code Pill */}
                    <span className="font-mono text-xs px-2 py-0.5 rounded bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)] font-bold shrink-0">
                      {item.code}
                    </span>

                    {/* Title & Category Info */}
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <h3 className="font-heading font-bold text-sm text-[var(--text-primary)] truncate" title={item.name}>
                          {item.name}
                        </h3>
                        {item.name_mal && (
                          <span className="text-xs text-[var(--text-muted)] hidden sm:inline truncate max-w-[200px]">
                            ({item.name_mal})
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
                        <CategoryBadge category={item.phase || item.category} />
                        <ItemModeBadge
                          mode={item.mode}
                          isSubmission={isSubmissionEvent(item)}
                          isScreening={isScreeningEvent(item)}
                          size="sm"
                        />
                        <ItemTypeBadge type={item.item_type || 'Single'} size="sm" />
                        <span className="hidden sm:inline">•</span>
                        <span className="text-[11px] font-mono hidden sm:inline">
                          Quota: {(() => {
                            const b = getItemParticipantBounds(item);
                            return b.isOpen ? 'Open' : b.min === b.max ? b.min : `${b.min}-${b.max}`;
                          })()}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Enrolled Count Badge + PDF Download Button */}
                  <div
                    className="flex items-center gap-2 shrink-0 self-end md:self-center"
                    onClick={e => e.stopPropagation()}
                  >
                    {/* Participant Counts Badge */}
                    <div className="flex items-center gap-1.5 text-xs">
                      {participants.length > 0 ? (
                        <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)] font-medium">
                          <span className="font-mono font-semibold">{participants.length}</span>
                          <span className="text-[var(--text-muted)]">{participants.length === 1 ? 'Student' : 'Students'}</span>
                          <span className="text-[var(--text-muted)]">•</span>
                          <span className="font-mono font-semibold">{collegeCount}</span>
                          <span className="text-[var(--text-muted)]">{collegeCount === 1 ? 'College' : 'Colleges'}</span>
                        </div>
                      ) : (
                        <span className="px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-muted)] text-xs italic">
                          No Registrations
                        </span>
                      )}

                      {requiresPreFestSubmission(item) && participants.length > 0 && (() => {
                        const isGroup = item.point_type === 'group' || item.item_type === 'Group';
                        const targetKeys = new Set<string>();
                        const linkedKeys = new Set<string>();
                        participants.forEach((p, idx) => {
                          const key = isGroup
                            ? `college:${p.registration.college_affl_no}`
                            : `chest:${(p.registration.chest_no || getCanonicalChestNo(p.student) || idx).toString().trim().toUpperCase()}`;
                          targetKeys.add(key);
                          if (findSubmissionForParticipant(item, p)?.file_url) {
                            linkedKeys.add(key);
                          }
                        });
                        const totalTargets = targetKeys.size;
                        const linkedCount = linkedKeys.size;
                        const allLinked = linkedCount === totalTargets && totalTargets > 0;
                        return (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border font-mono ${allLinked
                              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                              : 'border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                              }`}
                            title={`${linkedCount} of ${totalTargets} pre-fest ${isGroup ? 'college teams' : 'entries'} have submitted a URL`}
                          >
                            {linkedCount}/{totalTargets} Links
                          </span>
                        );
                      })()}

                      {lateCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300">
                          {lateCount} Late
                        </span>
                      )}
                    </div>

                    {/* Per-event On-Stage Attendance PDF button */}
                    {getEffectiveStageMode(item) === 'onstage' && participants.length > 0 && (
                      <Button
                        size="xs"
                        variant="outline"
                        disabled={isGeneratingOnStageAttendance}
                        onClick={() => handleDownloadSingleEventAttendance(item, participants)}
                        className="h-7 text-xs gap-1 font-semibold whitespace-nowrap border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]"
                        title={`Download On-Stage Attendance Sheet PDF for ${item.name}`}
                      >
                        <ClipboardList className="w-3.5 h-3.5 text-amber-500" />
                        <span>Attendance</span>
                      </Button>
                    )}

                    {/* Unified Export Button */}
                    {participants.length > 0 && (
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => {
                          const isScreen = isScreeningEvent(item) || Boolean(item.is_screening);
                          const isSub = isSubmissionEvent(item) || Boolean(item.is_submission) || item.mode === 'submission';
                          setExportModalConfig({
                            eventId: Number(item.item_id),
                            type: isScreen ? 'screening' : isSub ? 'submission' : 'roster_csv'
                          });
                          setIsExportModalOpen(true);
                        }}
                        className="h-7 text-xs gap-1 font-semibold whitespace-nowrap text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)] border-amber-500/30 hover:bg-amber-500/10"
                        title={`Export options for ${item.name}`}
                      >
                        <Download className="w-3.5 h-3.5 text-amber-500" />
                        <span>Export...</span>
                      </Button>
                    )}
                  </div>
                </div>

                {/* Expanded Students Roll Table */}
                {isExpanded && (
                  <div className="p-3.5 bg-[var(--bg-subtle)]/30 border-t border-[var(--border-subtle)]">
                    {participants.length === 0 ? (
                      <div className="py-8 text-center bg-[var(--bg-surface)] rounded-lg border border-dashed border-[var(--border-subtle)]">
                        <Users className="w-8 h-8 mx-auto text-[var(--text-muted)] opacity-30 mb-2" />
                        <p className="text-xs font-medium text-[var(--text-secondary)]">
                          No students from any college have registered for this event yet.
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                          Colleges can register their delegates before the deadline.
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xs overflow-hidden">
                        <div className="p-2.5 px-3.5 bg-[var(--bg-subtle)]/80 border-b border-[var(--border-subtle)] flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <span className="font-heading font-bold text-[var(--text-primary)]">
                              Enrolled Participants
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-amber-500/15 text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)] border border-amber-500/30">
                              {participants.length}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)] flex-wrap">
                            <span>
                              <strong className="text-[var(--text-primary)] font-mono">{collegeCount}</strong> {collegeCount === 1 ? 'College' : 'Colleges'}
                            </span>
                            {isScreeningEvent(item) && (
                              <span className="flex items-center gap-2 font-mono">
                                <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                  {participants.filter(p => p.registration.screening_status === 'qualified').length} Qualified
                                </span>
                                <span>•</span>
                                <span className="text-rose-600 dark:text-rose-400">
                                  {participants.filter(p => p.registration.screening_status === 'eliminated').length} Eliminated
                                </span>
                                <span>•</span>
                                <span>
                                  {participants.filter(p => !p.registration.screening_status || p.registration.screening_status === 'pending').length} Pending
                                </span>
                              </span>
                            )}
                            {lateCount > 0 && (
                              <span className="text-amber-600 dark:text-amber-400 font-medium">
                                • {lateCount} Late Entries
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="overflow-x-auto">
                          <Table className="w-full text-xs">
                            <TableHeader>
                              <TableRow className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60">
                                <TableHead className="w-10 text-center font-heading font-semibold py-2.5">#</TableHead>
                                <TableHead className="w-56 font-heading font-semibold py-2.5 pl-3">Student & Chest #</TableHead>
                                <TableHead className="w-64 font-heading font-semibold py-2.5">College / Institution</TableHead>
                                <TableHead className="w-36 font-heading font-semibold py-2.5">Admission / Phone</TableHead>
                                <TableHead className="w-24 font-heading font-semibold py-2.5 text-center">Blind Code</TableHead>
                                <TableHead className="w-28 font-heading font-semibold py-2.5 text-center">Entry Status</TableHead>
                                {requiresPreFestSubmission(item) && (
                                  <TableHead className="w-36 font-heading font-semibold py-2.5 text-center">Submission Link</TableHead>
                                )}
                                {isScreeningEvent(item) && (
                                  <TableHead className="w-52 font-heading font-semibold py-2.5 text-center">Screening Shortlist</TableHead>
                                )}
                                <TableHead className="w-40 font-heading font-semibold py-2.5 text-right pr-4">Registered (IST)</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {participants.map((p, pIdx) => {
                                const stuChest = p.student ? getCanonicalChestNo(p.student) : '';
                                const chestNo = (stuChest && stuChest !== '—') ? stuChest : (p.registration.chest_no || '—');
                                const stuName = p.student?.name || p.student?.full_name || 'Participant';
                                const initials = stuName
                                  .split(' ')
                                  .filter(Boolean)
                                  .slice(0, 2)
                                  .map(w => w[0])
                                  .join('')
                                  .toUpperCase() || 'ST';
                                const isCopied = copiedId === `chest-${p.id}`;
                                const subEntry = requiresPreFestSubmission(item)
                                  ? findSubmissionForParticipant(item, p)
                                  : undefined;
                                const screenStatus = p.registration.screening_status || 'pending';

                                const itmId = Number(item.item_id || item.id || 0);
                                const stuKeys = [
                                  p.student?.id,
                                  p.student?.cic_no,
                                  p.student?.admission_no,
                                  p.student?.chest_no,
                                  p.registration.cic_no,
                                  p.registration.chest_no
                                ].filter(Boolean).map(v => String(v).trim().toUpperCase());

                                let matchedRep: Replacement | undefined;
                                for (const k of stuKeys) {
                                  if (substituteMap.has(`${itmId}:${k}`)) {
                                    matchedRep = substituteMap.get(`${itmId}:${k}`);
                                    break;
                                  }
                                }

                                return (
                                  <TableRow
                                    key={p.id}
                                    className="border-b border-[var(--border-subtle)]/40 hover:bg-[var(--bg-hover)] transition-colors"
                                  >
                                    {/* Index */}
                                    <TableCell className="py-2.5 text-center font-mono text-[var(--text-muted)] text-[11px]">
                                      {pIdx + 1}
                                    </TableCell>

                                    {/* Student Name & Chest */}
                                    <TableCell className="py-2.5 pl-3 align-middle">
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <div className="w-7 h-7 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[11px] font-bold text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)] flex items-center justify-center shrink-0">
                                          {initials}
                                        </div>
                                        <div className="space-y-0.5 min-w-0">
                                          <div className="flex items-center gap-1.5 flex-wrap">
                                            <div className="font-heading font-bold text-[var(--text-primary)] text-xs truncate max-w-[170px]" title={stuName}>
                                              {stuName}
                                            </div>
                                            {matchedRep && (
                                              <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[9px] font-bold px-1.5 py-0 shadow-2xs">
                                                Emergency Substitute
                                              </Badge>
                                            )}
                                          </div>
                                          {matchedRep && (
                                            <div className="text-[10px] text-amber-700 dark:text-amber-400 font-sans font-medium">
                                              Replaced: {matchedRep.original_student?.name || matchedRep.original_student?.full_name || 'Original Student'}
                                              {matchedRep.original_student?.cic_no ? ` (CIC: ${matchedRep.original_student.cic_no})` : ''}
                                            </div>
                                          )}
                                          <div className="flex items-center gap-1.5">
                                            <button
                                              type="button"
                                              onClick={() => handleCopy(chestNo, `chest-${p.id}`)}
                                              className="group/btn inline-flex items-center gap-1 font-mono text-[10px] px-1.5 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:border-[var(--f-saffron)] text-[var(--text-secondary)] transition-colors cursor-pointer"
                                              title="Click to copy Chest Number"
                                            >
                                              <span>{chestNo}</span>
                                              {isCopied ? (
                                                <Check className="w-2.5 h-2.5 text-emerald-600 dark:text-emerald-400" />
                                              ) : (
                                                <Copy className="w-2.5 h-2.5 text-[var(--text-muted)] opacity-0 group-hover/btn:opacity-100 transition-opacity" />
                                              )}
                                            </button>
                                            {p.student?.class && (
                                              <span className="text-[10px] text-[var(--text-muted)]">
                                                {p.student.class}
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                      </div>
                                    </TableCell>

                                    {/* College / Institution */}
                                    <TableCell className="py-2.5 align-middle">
                                      {p.college ? (
                                        <div className="space-y-0.5">
                                          <div className="flex items-center gap-1.5">
                                            <span className="font-mono text-[10px] px-1.5 py-0.2 rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)] font-bold">
                                              #{p.college.affl_no}
                                            </span>
                                            <span className="font-heading font-bold text-xs text-[var(--text-primary)] truncate max-w-[190px]" title={p.college.name}>
                                              {p.college.short_name || p.college.name}
                                            </span>
                                          </div>
                                          <div className="text-[10.5px] text-[var(--text-muted)] truncate max-w-[210px] font-sans" title={p.college.name}>
                                            {p.college.name}
                                          </div>
                                        </div>
                                      ) : (
                                        <span className="font-mono text-xs text-[var(--text-muted)]">
                                          College #{p.registration.college_affl_no}
                                        </span>
                                      )}
                                    </TableCell>

                                    {/* Admission & Phone */}
                                    <TableCell className="py-2.5 align-middle">
                                      <div className="text-xs space-y-0.5">
                                        <div className="font-mono font-medium text-[var(--text-secondary)]">
                                          {p.student?.admission_no || '—'}
                                        </div>
                                        {p.student?.phone ? (
                                          <div className="text-[10.5px] text-[var(--text-muted)] font-mono flex items-center gap-1">
                                            <Phone className="w-2.5 h-2.5" />
                                            <span>{p.student.phone}</span>
                                          </div>
                                        ) : (
                                          <span className="text-[10px] text-[var(--text-muted)]">No phone</span>
                                        )}
                                      </div>
                                    </TableCell>

                                    {/* Blind Code */}
                                    <TableCell className="py-2.5 align-middle text-center">
                                      {p.codeLetter ? (
                                        <span className="font-mono font-extrabold text-xs px-2 py-0.5 rounded border border-amber-500/30 bg-amber-500/15 text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)] shadow-xs">
                                          {p.codeLetter}
                                        </span>
                                      ) : (
                                        <span className="text-[11px] text-[var(--text-muted)]">—</span>
                                      )}
                                    </TableCell>

                                    {/* Entry Status & Registration Time */}
                                    <TableCell className="py-2.5 align-middle text-center">
                                      <div className="inline-flex flex-col items-center gap-0.5">
                                        {p.isLate ? (
                                          <span
                                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-bold border ${p.fineTier === 'super_fine'
                                              ? 'border-rose-500/30 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                              : 'border-amber-500/30 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                              }`}
                                          >
                                            <span
                                              className={`w-1.5 h-1.5 rounded-full ${p.fineTier === 'super_fine' ? 'bg-rose-500' : 'bg-amber-500'
                                                }`}
                                            />
                                            {p.fineTier === 'super_fine'
                                              ? `Super Fine ₹${(p.fineAmount ?? 1000).toLocaleString('en-IN')}`
                                              : p.fineTier === 'fine'
                                                ? `Fine ₹${(p.fineAmount ?? 500).toLocaleString('en-IN')}`
                                                : 'Late Entry'}
                                          </span>
                                        ) : (
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-medium border border-emerald-500/30 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300">
                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                            On Time
                                          </span>
                                        )}
                                        {p.registeredAt && (
                                          <span className="text-[10px] font-mono text-[var(--text-muted)]" suppressHydrationWarning>
                                            {formatIstDisplay(p.registeredAt)}
                                          </span>
                                        )}
                                      </div>
                                    </TableCell>

                                    {/* Pre-Fest Submission / Video Link */}
                                    {requiresPreFestSubmission(item) && (
                                      <TableCell className="py-2.5 align-middle text-center">
                                        {subEntry?.file_url ? (
                                          <div className="inline-flex flex-col items-center gap-0.5">
                                            <a
                                              href={subEntry.file_url}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/20 text-[11px] font-semibold transition-colors"
                                              title={subEntry.file_url}
                                            >
                                              <ExternalLink className="w-3 h-3" />
                                              <span>Open Link</span>
                                            </a>
                                            {subEntry.submitted_at && (
                                              <span className="text-[10px] font-mono text-[var(--text-muted)]" suppressHydrationWarning>
                                                {formatIstDisplay(subEntry.submitted_at)}
                                              </span>
                                            )}
                                          </div>
                                        ) : (
                                          <span className="text-[11px] text-[var(--text-muted)] italic">
                                            No link yet
                                          </span>
                                        )}
                                      </TableCell>
                                    )}

                                    {/* Screening Shortlist Decision */}
                                    {isScreeningEvent(item) && (() => {
                                      const hasValidSub = Boolean(subEntry?.file_url && subEntry.file_url.trim());
                                      const canReview = hasValidSub || isNoLinkScreeningEvent(item);
                                      return (
                                        <TableCell className="py-2.5 align-middle text-center">
                                          {canReview ? (
                                            <div className="flex flex-col items-center gap-1.5">
                                              <ScreeningStatusBadge status={screenStatus} size="sm" />
                                              <button
                                                type="button"
                                                onClick={() => openScreeningModal(item, participants, p, subEntry!)}
                                                className="px-2 py-0.5 rounded text-[10.5px] font-semibold border border-indigo-500/35 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/20 cursor-pointer inline-flex items-center gap-1 transition-colors shadow-xs"
                                                title="Open screening review & decision window"
                                              >
                                                {screenStatus === 'pending' ? (
                                                  <>
                                                    <Play className="w-2.5 h-2.5 fill-current" />
                                                    <span>Review & Decide</span>
                                                  </>
                                                ) : (
                                                  <>
                                                    <span>Change Decision</span>
                                                  </>
                                                )}
                                              </button>
                                            </div>
                                          ) : (
                                            <div className="flex flex-col items-center gap-0.5">
                                              <ScreeningStatusBadge status={screenStatus} size="sm" />
                                              <span className="text-[10px] text-[var(--text-muted)] italic font-sans" title="Awaiting college submission upload">
                                                Awaiting link
                                              </span>
                                            </div>
                                          )}
                                        </TableCell>
                                      );
                                    })()}

                                    {/* Registered Date */}
                                    <TableCell className="py-2.5 align-middle text-right pr-4 font-mono text-[11px] text-[var(--text-muted)]">
                                      {p.registeredAt ? formatIstDisplay(p.registeredAt) : '—'}
                                    </TableCell>
                                  </TableRow>
                                );
                              })}
                            </TableBody>
                          </Table>
                        </div>

                        {/* Summary Footer */}
                        <div className="p-2 px-3.5 bg-[var(--bg-subtle)]/40 border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                          <span>
                            Total: <strong className="text-[var(--text-primary)] font-mono">{participants.length}</strong> registered students
                          </span>
                          <span>
                            Event Code: <strong className="text-[var(--text-primary)] font-mono">{item.code}</strong>
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Screening Evaluation & Decision Modal */}
      {screeningModalTarget && (
        <Modal
          isOpen={Boolean(screeningModalTarget)}
          onClose={() => !isSavingDecision && setScreeningModalTarget(null)}
          title={`Screening Decision: ${screeningModalTarget.item.item_code || screeningModalTarget.item.code || screeningModalTarget.item.item_id}`}
          description={`${screeningModalTarget.item.name_eng || screeningModalTarget.item.name} (${screeningModalTarget.item.phase || 'General'})`}
          maxWidth="2xl"
          footer={
            <div className="flex items-center justify-between w-full">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSavingDecision}
                onClick={() => setScreeningModalTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={isSavingDecision}
                onClick={handleSaveModalDecision}
                className={
                  selectedModalStatus === 'qualified'
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : selectedModalStatus === 'eliminated'
                      ? 'bg-rose-600 hover:bg-rose-700 text-white'
                      : 'bg-amber-600 hover:bg-amber-700 text-white'
                }
              >
                {isSavingDecision ? (
                  <span className="flex items-center gap-1.5">
                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Saving...
                  </span>
                ) : (
                  <span>
                    Confirm {selectedModalStatus === 'qualified' ? 'Qualification' : selectedModalStatus === 'eliminated' ? 'Elimination' : 'Pending'}
                  </span>
                )}
              </Button>
            </div>
          }
        >
          <div className="space-y-4 text-xs">
            {/* Candidate & Institution Info Box */}
            <div className="p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-mono text-[var(--text-muted)] uppercase tracking-wide">
                    {screeningModalTarget.item.point_type === 'group' || screeningModalTarget.item.item_type === 'Group'
                      ? 'Group Team'
                      : 'Candidate'}
                  </div>
                  <div className="font-heading font-bold text-sm text-[var(--text-primary)] truncate">
                    {screeningModalTarget.matchingParticipants
                      .map(m => m.student?.name || m.student?.full_name || 'Participant')
                      .join(', ')}
                  </div>
                  <div className="text-[11px] font-mono text-[var(--text-muted)] flex items-center gap-2 mt-0.5">
                    <span>
                      Chest:{' '}
                      {screeningModalTarget.matchingParticipants
                        .map(m => m.registration.chest_no || (m.student ? getCanonicalChestNo(m.student) : '—'))
                        .join(', ')}
                    </span>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-[11px] font-mono text-[var(--text-muted)] uppercase tracking-wide">College</div>
                  <div className="font-heading font-bold text-xs text-[var(--text-primary)]">
                    #{screeningModalTarget.target.college?.affl_no || screeningModalTarget.target.registration.college_affl_no}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] max-w-[200px] truncate">
                    {screeningModalTarget.target.college?.short_name || screeningModalTarget.target.college?.name || 'College'}
                  </div>
                </div>
              </div>

              {(screeningModalTarget.item.point_type === 'group' || screeningModalTarget.item.item_type === 'Group') && (
                <div className="text-[10.5px] text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded px-2 py-1">
                  Notice: This is a group event. Your decision applies to all {screeningModalTarget.matchingParticipants.length} enrolled members of this college team.
                </div>
              )}
            </div>

            {/* Video Submission Preview Section */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-heading font-semibold text-xs text-[var(--text-primary)] flex items-center gap-1.5">
                  <Video className="w-3.5 h-3.5 text-indigo-500" />
                  Submitted Performance Video
                </span>
                <div className="flex items-center gap-2">
                  {screeningModalTarget.submission?.submitted_at && (
                    <span className="text-[10px] font-mono text-[var(--text-muted)]" suppressHydrationWarning>
                      Uploaded: {formatIstDisplay(screeningModalTarget.submission.submitted_at)}
                    </span>
                  )}
                  {screeningModalTarget.submission?.file_url && (
                    <a
                      href={screeningModalTarget.submission.file_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-mono text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      <span>Open link</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>

              {screeningModalTarget.submission?.file_url && isValidYouTubeUrl(screeningModalTarget.submission.file_url) ? (
                <div className="relative w-full pb-[56.25%] bg-black rounded-lg overflow-hidden border border-[var(--border-subtle)] shadow-xs">
                  <iframe
                    src={getYouTubeEmbedUrl(screeningModalTarget.submission.file_url) || ''}
                    title="YouTube video player"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="absolute top-0 left-0 w-full h-full border-0"
                  />
                </div>
              ) : screeningModalTarget.submission?.file_url ? (
                <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-center space-y-2">
                  <p className="text-xs text-[var(--text-secondary)]">External performance link uploaded:</p>
                  <a
                    href={screeningModalTarget.submission.file_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open Submission in New Tab
                  </a>
                </div>
              ) : (
                <div className="p-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-center text-[var(--text-muted)] italic">
                  No submission URL available
                </div>
              )}
            </div>

            {/* Decision Selection Radio Cards */}
            <div className="space-y-1.5">
              <label className="font-heading font-semibold text-xs text-[var(--text-primary)]">
                Screening Verdict
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {/* Qualify Option */}
                <button
                  type="button"
                  onClick={() => setSelectedModalStatus('qualified')}
                  className={`p-2.5 rounded-lg border text-left flex items-start gap-2.5 transition-all cursor-pointer ${selectedModalStatus === 'qualified'
                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-950 dark:text-emerald-100 ring-1 ring-emerald-500'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 hover:border-emerald-500/40 text-[var(--text-secondary)]'
                    }`}
                >
                  <CheckCircle2
                    className={`w-4 h-4 mt-0.5 shrink-0 ${selectedModalStatus === 'qualified'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-[var(--text-muted)]'
                      }`}
                  />
                  <div>
                    <div className="font-bold text-xs">Qualify</div>
                    <div className="text-[10px] text-[var(--text-muted)] mt-0.5 leading-tight">
                      Shortlist as finalist for the stage competition
                    </div>
                  </div>
                </button>

                {/* Eliminate Option */}
                <button
                  type="button"
                  onClick={() => setSelectedModalStatus('eliminated')}
                  className={`p-2.5 rounded-lg border text-left flex items-start gap-2.5 transition-all cursor-pointer ${selectedModalStatus === 'eliminated'
                    ? 'border-rose-500 bg-rose-500/15 text-rose-950 dark:text-rose-100 ring-1 ring-rose-500'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 hover:border-rose-500/40 text-[var(--text-secondary)]'
                    }`}
                >
                  <XCircle
                    className={`w-4 h-4 mt-0.5 shrink-0 ${selectedModalStatus === 'eliminated'
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-[var(--text-muted)]'
                      }`}
                  />
                  <div>
                    <div className="font-bold text-xs">Eliminate</div>
                    <div className="text-[10px] text-[var(--text-muted)] mt-0.5 leading-tight">
                      Mark as not shortlisted for stage finals
                    </div>
                  </div>
                </button>

                {/* Reset to Pending Option */}
                <button
                  type="button"
                  onClick={() => setSelectedModalStatus('pending')}
                  className={`p-2.5 rounded-lg border text-left flex items-start gap-2.5 transition-all cursor-pointer ${selectedModalStatus === 'pending'
                    ? 'border-amber-500 bg-amber-500/15 text-amber-950 dark:text-amber-100 ring-1 ring-amber-500'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 hover:border-amber-500/40 text-[var(--text-secondary)]'
                    }`}
                >
                  <RotateCcw
                    className={`w-4 h-4 mt-0.5 shrink-0 ${selectedModalStatus === 'pending'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-[var(--text-muted)]'
                      }`}
                  />
                  <div>
                    <div className="font-bold text-xs">Pending</div>
                    <div className="text-[10px] text-[var(--text-muted)] mt-0.5 leading-tight">
                      Leave under review / decide later
                    </div>
                  </div>
                </button>
              </div>
            </div>

            {/* Optional Remarks Textarea */}
            <div className="space-y-1">
              <label className="font-heading font-semibold text-xs text-[var(--text-primary)] flex items-center justify-between">
                <span>Evaluation Notes / Remarks (Optional)</span>
                <span className="text-[10px] font-normal text-[var(--text-muted)] font-mono">Visible to organizers</span>
              </label>
              <textarea
                value={modalRemarks}
                onChange={e => setModalRemarks(e.target.value)}
                placeholder="e.g. Scored 84/100, clear pitch and rhythm, recommended for finals..."
                rows={2}
                className="w-full text-xs p-2 rounded-lg border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
            </div>
          </div>
        </Modal>
      )}

      {/* Unified Export Modal Dialog */}
      <ExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        initialEventId={exportModalConfig.eventId}
        initialType={exportModalConfig.type}
        items={items}
        colleges={colleges}
        registrations={registrations}
        submissions={submissions}
        students={students}
      />
    </div>
  );
}
