'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Clock,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  SlidersHorizontal,
  DollarSign,
  ShieldAlert,
  Flame,
  Layers,
  Save,
  Power,
  PowerOff,
  Link as LinkIcon,
  Download,
  Building2,
  Search,
  FileText,
  ChevronDown,
  ChevronUp,
  User,
  Check,
  Loader2,
  Video,
  Receipt,
  Eye,
  XCircle,
  ExternalLink,
  CreditCard
} from 'lucide-react';
import { festService } from '@/lib/services/festService';
import { useFest } from '@/lib/context/FestContext';
import { EventKind, EventDeadlineSetting, LateRegistration, Registration, College, Item, Student, CollegePayment, getEventKind } from '@/lib/types/fest';
import {
  formatIstDisplay,
  formatToIstInput,
  parseIstInputToIso,
  evaluateEventDeadlineSetting
} from '@/lib/utils/istDate';
import { findStudentByIdentifier } from '@/lib/utils/studentIdentity';

const EVENT_KIND_LABELS: Record<EventKind, { name: string; icon: any; color: string; desc: string }> = {
  screening: { 
    name: 'Screening', 
    icon: Sparkles, 
    color: 'text-amber-500',
    desc: 'Audio/Video preliminary screening events (YouTube links & registrations).'
  },
  submission: { 
    name: 'Digital Submission', 
    icon: Layers, 
    color: 'text-purple-500',
    desc: 'Digital pre-fest submissions (Drive links, files, manuscript uploads).'
  },
  onstage: { 
    name: 'On-Stage', 
    icon: Flame, 
    color: 'text-rose-500',
    desc: 'Live stage performances (Elocution, Song, Debate, Drama, etc.).'
  },
  offstage: { 
    name: 'Off-Stage', 
    icon: SlidersHorizontal, 
    color: 'text-indigo-500',
    desc: 'Writing, painting, quiz, and campus competitive events.'
  },
  general: { 
    name: 'General Fest', 
    icon: Calendar, 
    color: 'text-emerald-500',
    desc: 'Baseline fest registrations schedule and default fallbacks.'
  },
};

export function EventDeadlinesTab() {
  const { refreshKey, triggerRefresh } = useFest();
  const [settingsList, setSettingsList] = useState<EventDeadlineSetting[]>(() => festService.getEventDeadlineSettings());
  const [activeTab, setActiveTab] = useState<EventKind>('screening');
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Top View Switcher: 'deadlines' vs 'late_fines'
  const [mainSection, setMainSection] = useState<'deadlines' | 'late_fines'>('deadlines');

  // Late Registrations & Fines Data
  const [lateRegistrations, setLateRegistrations] = useState<LateRegistration[]>(() => festService.getLateRegistrations());
  const [registrations, setRegistrations] = useState<Registration[]>(() => festService.getRegistrations());
  const [colleges, setColleges] = useState<College[]>(() => festService.getColleges());
  const [items, setItems] = useState<Item[]>(() => festService.getItems());
  const [students, setStudents] = useState<Student[]>(() => festService.getStudents());
  const [preFestSubmissions, setPreFestSubmissions] = useState<any[]>(() => festService.getPreFestSubmissions());
  const [collegePayments, setCollegePayments] = useState<CollegePayment[]>(() => festService.getCollegePayments());
  const [selectedAllocationItems, setSelectedAllocationItems] = useState<Record<string, number>>({});
  const [isVerifyingPaymentId, setIsVerifyingPaymentId] = useState<string | null>(null);
  const [paymentFilter, setPaymentFilter] = useState<'pending' | 'all' | 'verified' | 'rejected'>('pending');

  // Late Registrations Filters
  const [lateTierFilter, setLateTierFilter] = useState<'all' | 'fine' | 'super_fine' | 'manual_fine'>('all');
  const [lateStatusFilter, setLateStatusFilter] = useState<'all' | 'active' | 'waived'>('all');
  const [lateSearchQuery, setLateSearchQuery] = useState<string>('');
  const [collapsedColleges, setCollapsedColleges] = useState<Record<number, boolean>>({});
  const [waivingKeys, setWaivingKeys] = useState<Record<string, boolean>>({});

  // Form state for current selected category
  const currentSetting = useMemo(() => {
    const found = settingsList.find(s => s.event_kind === activeTab);
    return found || settingsList[0];
  }, [settingsList, activeTab]);

  const [startTime, setStartTime] = useState('');
  const [noFineDeadline, setNoFineDeadline] = useState('');
  const [fineDeadline, setFineDeadline] = useState('');
  const [fineAmount, setFineAmount] = useState<number>(500);
  const [hasSuperFine, setHasSuperFine] = useState<boolean>(false);
  const [superFineDeadline, setSuperFineDeadline] = useState('');
  const [superFineAmount, setSuperFineAmount] = useState<number>(1000);
  const [linkSubmissionDeadline, setLinkSubmissionDeadline] = useState('');
  const [linkStartTime, setLinkStartTime] = useState('');
  const [linkNoFineDeadline, setLinkNoFineDeadline] = useState('');
  const [linkFineDeadline, setLinkFineDeadline] = useState('');
  const [linkFineAmount, setLinkFineAmount] = useState<number>(100);
  const [linkHasSuperFine, setLinkHasSuperFine] = useState<boolean>(false);
  const [linkSuperFineDeadline, setLinkSuperFineDeadline] = useState('');
  const [linkSuperFineAmount, setLinkSuperFineAmount] = useState<number>(250);
  const [isActive, setIsActive] = useState<boolean>(true);

  // Sync state when activeTab or currentSetting changes
  useEffect(() => {
    if (!currentSetting) return;
    setStartTime(currentSetting.start_time ? formatToIstInput(currentSetting.start_time) : '');
    setNoFineDeadline(currentSetting.no_fine_deadline ? formatToIstInput(currentSetting.no_fine_deadline) : '');
    setFineDeadline(currentSetting.fine_deadline ? formatToIstInput(currentSetting.fine_deadline) : '');
    setFineAmount(currentSetting.fine_amount ?? 500);
    setHasSuperFine(Boolean(currentSetting.has_super_fine));
    setSuperFineDeadline(currentSetting.super_fine_deadline ? formatToIstInput(currentSetting.super_fine_deadline) : '');
    setSuperFineAmount(currentSetting.super_fine_amount ?? 1000);
    setLinkSubmissionDeadline(currentSetting.link_submission_deadline ? formatToIstInput(currentSetting.link_submission_deadline) : '');
    setLinkStartTime(
      currentSetting.link_start_time
        ? formatToIstInput(currentSetting.link_start_time)
        : (currentSetting.no_fine_deadline ? formatToIstInput(currentSetting.no_fine_deadline) : '')
    );
    setLinkNoFineDeadline(
      currentSetting.link_no_fine_deadline
        ? formatToIstInput(currentSetting.link_no_fine_deadline)
        : (currentSetting.link_submission_deadline
            ? formatToIstInput(currentSetting.link_submission_deadline)
            : (currentSetting.no_fine_deadline ? formatToIstInput(currentSetting.no_fine_deadline) : ''))
    );
    setLinkFineDeadline(
      currentSetting.link_fine_deadline
        ? formatToIstInput(currentSetting.link_fine_deadline)
        : (currentSetting.link_submission_deadline
            ? formatToIstInput(currentSetting.link_submission_deadline)
            : (currentSetting.fine_deadline ? formatToIstInput(currentSetting.fine_deadline) : ''))
    );
    setLinkFineAmount(currentSetting.link_fine_amount ?? 100);
    setLinkHasSuperFine(Boolean(currentSetting.link_has_super_fine));
    setLinkSuperFineDeadline(
      currentSetting.link_super_fine_deadline ? formatToIstInput(currentSetting.link_super_fine_deadline) : ''
    );
    setLinkSuperFineAmount(currentSetting.link_super_fine_amount ?? 250);
    setIsActive(currentSetting.is_active ?? true);
  }, [currentSetting, activeTab]);

  useEffect(() => {
    loadData();
  }, [refreshKey]);

  // Load latest data from API & sync server
  const loadData = async () => {
    // ── STEP 1: Show cached data instantly so the UI is usable immediately ──
    const cached = {
      lateRegs:   festService.getLateRegistrations(),
      regs:       festService.getRegistrations(),
      submissions: festService.getPreFestSubmissions(),
      payments:   festService.getCollegePayments(),
      colleges:   festService.getColleges(),
      items:      festService.getItems(),
      students:   festService.getStudents(),
    };
    if (cached.lateRegs.length > 0) setLateRegistrations(cached.lateRegs);
    if (cached.regs.length > 0)     setRegistrations(cached.regs);
    if (cached.submissions.length > 0) setPreFestSubmissions(cached.submissions);
    if (cached.payments.length > 0) setCollegePayments(cached.payments);
    setColleges(cached.colleges);
    setItems(cached.items);
    setStudents(cached.students);

    setIsLoading(true);
    try {
      // Fire background sync at most once every 5 minutes (prevents duplicate POSTs on mount/StrictMode)
      const now = Date.now();
      const lastSync = (window as any).__wsfLastDeadlineSyncAt || 0;
      if (now - lastSync > 5 * 60 * 1000) {
        (window as any).__wsfLastDeadlineSyncAt = now;
        fetch('/api/admin/event-deadlines', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'sync' })
        }).catch(() => null);
      }

      // ── STEP 2: Fetch critical deadline data + late registrations in parallel ──
      // Payments are fetched separately after to avoid blocking the main view
      const [deadlinesRes, lateList, regsList, preFestData] = await Promise.all([
        fetch('/api/admin/event-deadlines').then(r => r.ok ? r.json() : null).catch(() => null),
        festService.fetchLateRegistrationsForCollege().catch(() => []),
        festService.fetchRegistrationsForCollege().catch(() => []),
        festService.fetchPreFestEventsData().catch(() => null),
      ]);

      if (deadlinesRes?.settings && Array.isArray(deadlinesRes.settings)) {
        setSettingsList(deadlinesRes.settings);
      }
      if (Array.isArray(lateList) && lateList.length > 0) {
        setLateRegistrations(lateList);
      }
      if (Array.isArray(regsList) && regsList.length > 0) {
        setRegistrations(regsList);
      }
      if (preFestData?.submissions && Array.isArray(preFestData.submissions)) {
        setPreFestSubmissions(preFestData.submissions);
      }
      setColleges(festService.getColleges());
      setItems(festService.getItems());
      setStudents(festService.getStudents());

      // ── STEP 3: Fetch payments in background after main view is rendered ──
      setIsLoading(false);
      festService.fetchCollegePayments().then(paymentsData => {
        if (Array.isArray(paymentsData) && paymentsData.length > 0) {
          setCollegePayments(paymentsData);
        }
      }).catch(() => null);

    } catch {
      // Retain cached data on error
      setIsLoading(false);
    }
  };

  // Pre-index maps for performance
  const collegeMap = useMemo(() => new Map(colleges.map(c => [Number(c.affl_no), c])), [colleges]);
  const itemMap = useMemo(() => new Map(items.map(i => [Number(i.item_id || i.id), i])), [items]);
  const settingsByKind = useMemo(() => new Map(settingsList.map(s => [s.event_kind, s])), [settingsList]);

  // Fast lookup map for prefest video submissions by (college_affl_no, item_id)
  const submissionMap = useMemo(() => {
    const map = new Map<string, any>();
    const itemByEventId = new Map(items.map(i => [String(i.id), i]));
    preFestSubmissions.forEach(sub => {
      const itm = (sub.event_id && itemByEventId.get(String(sub.event_id))) ||
                  items.find(i => Number(i.item_id) === Number(sub.item_id));
      const itmId = itm?.item_id || sub.item_id;
      if (itmId && sub.college_affl_no) {
        map.set(`${Number(sub.college_affl_no)}_${Number(itmId)}`, sub);
      }
    });
    return map;
  }, [preFestSubmissions, items]);

  // Enriched late entries: combines persistent late_registrations table records with all registrations submitted post-deadline
  const enrichedLateEntries = useMemo(() => {
    const combined: Array<any> = [];
    const seenKeys = new Set<string>();

    // 1. Process persisted late registrations first (respects manual waivers & exact DB timestamps)
    lateRegistrations.forEach(l => {
      const isCollegeLevelLink = l.item_id == null || Number(l.item_id) === 0;
      const key = `${Number(l.college_affl_no)}_${isCollegeLevelLink ? 'COLLEGE' : Number(l.item_id)}_${String(l.chest_no).trim()}`;
      seenKeys.add(key);

      const col = collegeMap.get(Number(l.college_affl_no));
      const itm = isCollegeLevelLink ? undefined : itemMap.get(Number(l.item_id));
      const matchedStudent = isCollegeLevelLink
        ? undefined
        : findStudentByIdentifier(students, (l as any).cic_no || l.chest_no, Number(l.college_affl_no));
      const studentName = isCollegeLevelLink
        ? (col?.name || `College #${l.college_affl_no}`)
        : (matchedStudent?.name?.trim() ? matchedStudent.name.trim() : null);
      const fineTier = (l.fine_tier as 'fine' | 'super_fine') || 'fine';
      const fineAmount = Number(l.fine_amount) || (fineTier === 'super_fine' ? 1000 : 500);
      const isLinkSubmission = Boolean((l.late_reason || '').toLowerCase().includes('link'));
      const sub = isCollegeLevelLink ? undefined : submissionMap.get(`${Number(l.college_affl_no)}_${Number(l.item_id)}`);
      const youtubeUrl = sub?.youtube_url || (l as any).youtube_url || null;

      const verifiedPayment = collegePayments.find(p =>
        p.college_affl_no === Number(l.college_affl_no) &&
        ((!isCollegeLevelLink && (p.allocated_to_item_id === Number(l.item_id) || p.item_id === Number(l.item_id))) || (l.payment_id && p.id === l.payment_id)) &&
        p.status === 'verified'
      );
      const isPaid = Boolean(l.is_paid) || Boolean(verifiedPayment);

      combined.push({
        ...l,
        college_name: col?.name || `College #${l.college_affl_no}`,
        college_place: (col as any)?.place || col?.address || '',
        event_code: isCollegeLevelLink ? 'COLLEGE' : (itm?.item_code || itm?.code || `ITM-${l.item_id}`),
        event_name: isCollegeLevelLink ? 'All Link Submissions (College-Wide)' : (itm?.name_eng || itm?.name || `Item #${l.item_id}`),
        event_category: isCollegeLevelLink ? 'Link Submission' : (itm?.category || 'General'),
        event_mode: isCollegeLevelLink ? (fineTier === 'super_fine' ? '2nd Hr Super Fine' : '1st Hr Fine') : (itm?.mode || 'onstage'),
        student_name: studentName,
        fine_tier: fineTier,
        fine_amount: fineAmount,
        is_link_submission: isLinkSubmission,
        is_college_level_link: isCollegeLevelLink,
        youtube_url: youtubeUrl,
        submitted_link_at: sub?.submitted_at || null,
        is_paid: isPaid,
        paid_at: l.paid_at || verifiedPayment?.verified_at || null,
        payment_id: l.payment_id || verifiedPayment?.id || null,
      });
    });

    // 2. Also evaluate all live registrations to ensure zero omitted late entries
    registrations.forEach(r => {
      const key = `${Number(r.college_affl_no)}_${Number(r.item_id)}_${String(r.chest_no).trim()}`;
      if (seenKeys.has(key)) return; // Already present from late_registrations

      const itm = itemMap.get(Number(r.item_id));
      const col = collegeMap.get(Number(r.college_affl_no));
      if (!itm) return;

      const kind = getEventKind(itm);
      const setting = settingsByKind.get(kind) || festService.getEventDeadlineSetting(kind);
      const regTime = r.created_at ? new Date(r.created_at) : null;
      const validRegTime = regTime && !Number.isNaN(regTime.getTime()) ? regTime : null;

      if (!validRegTime || !setting?.no_fine_deadline) return;

      const noFineMs = new Date(setting.no_fine_deadline).getTime();
      const fineMs = setting.fine_deadline ? new Date(setting.fine_deadline).getTime() : noFineMs;

      // A registration is strictly late ONLY IF its timestamp was past the normal registration deadline cutoff
      if (validRegTime.getTime() <= noFineMs) {
        return;
      }

      seenKeys.add(key);
      const matchedStudent = findStudentByIdentifier(students, (r as any).cic_no || r.chest_no, Number(r.college_affl_no));
      const studentName = matchedStudent?.name?.trim() ? matchedStudent.name.trim() : null;

      let fineTier: 'fine' | 'super_fine' = 'fine';
      let fineAmount = Number(setting.fine_amount) || 500;
      let lateReason = `Fine Period (₹${fineAmount.toLocaleString('en-IN')}) — within fine window`;

      if (validRegTime.getTime() > fineMs) {
        fineTier = 'super_fine';
        fineAmount = Number(setting.super_fine_amount) || 1000;
        lateReason = `Super Fine Period (₹${fineAmount.toLocaleString('en-IN')}) — super fine window`;
      }

      const verifiedPayment = collegePayments.find(p =>
        p.college_affl_no === Number(r.college_affl_no) &&
        (p.allocated_to_item_id === Number(r.item_id) || p.item_id === Number(r.item_id)) &&
        p.status === 'verified'
      );
      const isPaid = Boolean(verifiedPayment);

      combined.push({
        id: r.id || `${r.college_affl_no}-${r.item_id}-${r.chest_no}`,
        item_id: Number(r.item_id),
        college_affl_no: Number(r.college_affl_no),
        chest_no: r.chest_no,
        cic_no: (r as any).cic_no || null,
        college_name: col?.name || `College #${r.college_affl_no}`,
        college_place: (col as any)?.place || col?.address || '',
        event_code: itm?.item_code || itm?.code || `ITM-${r.item_id}`,
        event_name: itm?.name_eng || itm?.name || `Item #${r.item_id}`,
        event_category: itm?.category || 'General',
        event_mode: itm?.mode || 'onstage',
        student_name: studentName,
        fine_tier: fineTier,
        fine_amount: fineAmount,
        registered_at: r.created_at || new Date().toISOString(),
        effective_deadline: setting.no_fine_deadline,
        late_reason: lateReason,
        is_waived: false,
        waived_at: null,
        waived_by: null,
        is_paid: isPaid,
        paid_at: verifiedPayment?.verified_at || null,
        payment_id: verifiedPayment?.id || null,
      });
    });

    return combined;
  }, [lateRegistrations, registrations, settingsByKind, collegeMap, itemMap, students, collegePayments]);

  // Group late entries and manual/admin fines by college (Down-to-down list)
  const collegeGroups = useMemo(() => {
    const map = new Map<number, {
      affl_no: number;
      name: string;
      place: string;
      entriesCount: number;
      fineCount: number;
      superFineCount: number;
      waivedCount: number;
      manualFine: number;
      manualFineReason: string;
      totalFines: number;
      entries: typeof enrichedLateEntries;
    }>();

    enrichedLateEntries.forEach(entry => {
      const affl = Number(entry.college_affl_no);
      if (!map.has(affl)) {
        map.set(affl, {
          affl_no: affl,
          name: entry.college_name,
          place: entry.college_place,
          entriesCount: 0,
          fineCount: 0,
          superFineCount: 0,
          waivedCount: 0,
          manualFine: 0,
          manualFineReason: '',
          totalFines: 0,
          entries: []
        });
      }
      const rec = map.get(affl)!;
      rec.entriesCount += 1;
      if (entry.is_waived || entry.is_paid) {
        rec.waivedCount += 1;
      } else {
        rec.totalFines += entry.fine_amount;
        if (entry.fine_tier === 'super_fine') {
          rec.superFineCount += 1;
        } else {
          rec.fineCount += 1;
        }
      }
      rec.entries.push(entry);
    });

    colleges.forEach(col => {
      const manualAmt = Number(col.manual_fine_amount) || 0;
      if (manualAmt <= 0) return;
      const affl = Number(col.affl_no);
      if (!map.has(affl)) {
        map.set(affl, {
          affl_no: affl,
          name: col.name || `College #${affl}`,
          place: (col as any).place || col.address || '',
          entriesCount: 0,
          fineCount: 0,
          superFineCount: 0,
          waivedCount: 0,
          manualFine: 0,
          manualFineReason: '',
          totalFines: 0,
          entries: [],
        });
      }
      const rec = map.get(affl)!;
      rec.manualFine = manualAmt;
      rec.manualFineReason = col.fine_reason || 'Administrative Committee Penalty';
      rec.totalFines += manualAmt;
    });

    return Array.from(map.values()).sort((a, b) => b.totalFines - a.totalFines);
  }, [enrichedLateEntries, colleges]);

  // Filtered College Groups based on search, tier filter, and waiver status filter
  const filteredCollegeGroups = useMemo(() => {
    return collegeGroups.map(col => {
      const filteredEntries = col.entries.filter(entry => {
        if (lateTierFilter === 'manual_fine') {
          return false;
        }
        if (lateTierFilter !== 'all' && entry.fine_tier !== lateTierFilter) {
          return false;
        }
        if (lateStatusFilter === 'active' && (entry.is_waived || entry.is_paid)) {
          return false;
        }
        if (lateStatusFilter === 'waived' && (!entry.is_waived && !entry.is_paid)) {
          return false;
        }
        if (lateSearchQuery.trim()) {
          const q = lateSearchQuery.toLowerCase();
          const matchesEvent = entry.event_name.toLowerCase().includes(q) || entry.event_code.toLowerCase().includes(q);
          const matchesCollege = entry.college_name.toLowerCase().includes(q) || String(entry.college_affl_no).includes(q);
          const matchesStudent = (entry.student_name || '').toLowerCase().includes(q) || String(entry.chest_no).includes(q);
          const matchesReason = (entry.late_reason || '').toLowerCase().includes(q);
          if (!matchesEvent && !matchesCollege && !matchesStudent && !matchesReason) {
            return false;
          }
        }
        return true;
      });

      const q = lateSearchQuery.trim().toLowerCase();
      const manualMatchesTier = lateTierFilter === 'all' || lateTierFilter === 'manual_fine';
      const manualMatchesStatus = lateStatusFilter === 'all' || lateStatusFilter === 'active';
      const manualMatchesSearch = !q ||
        col.name.toLowerCase().includes(q) ||
        String(col.affl_no).includes(q) ||
        col.manualFineReason.toLowerCase().includes(q) ||
        'manual admin administrative penalty'.includes(q);
      const showManualFine = col.manualFine > 0 && manualMatchesTier && manualMatchesStatus && manualMatchesSearch;

      if (filteredEntries.length === 0 && !showManualFine) return null;

      const entriesTotal = filteredEntries.filter(e => !e.is_waived && !e.is_paid).reduce((s, e) => s + e.fine_amount, 0);
      const groupTotal = entriesTotal + (showManualFine ? col.manualFine : 0);
      const groupWaivedCount = filteredEntries.filter(e => e.is_waived || e.is_paid).length;

      return {
        ...col,
        entries: filteredEntries,
        showManualFine,
        groupTotal,
        groupWaivedCount
      };
    }).filter(Boolean) as (typeof collegeGroups[0] & { showManualFine: boolean; groupTotal: number; groupWaivedCount: number })[];
  }, [collegeGroups, lateTierFilter, lateStatusFilter, lateSearchQuery]);

  const totalFinesOverall = useMemo(() => {
    return collegeGroups.reduce((sum, c) => sum + c.totalFines, 0);
  }, [collegeGroups]);

  // Submitted Payments & Verification Logic
  const submittedFinePayments = useMemo(() => {
    return collegePayments.filter(p =>
      ['late_fine', 'super_fine', 'late', 'super', 'all', 'general', 'manual_fine', 'manual'].includes(p.payment_reason?.toLowerCase() || '')
    );
  }, [collegePayments]);

  const pendingFinePayments = useMemo(() => {
    return submittedFinePayments.filter(p => p.status === 'pending');
  }, [submittedFinePayments]);

  const filteredSubmittedPayments = useMemo(() => {
    if (paymentFilter === 'all') return submittedFinePayments;
    return submittedFinePayments.filter(p => p.status === paymentFilter);
  }, [submittedFinePayments, paymentFilter]);

  const handleVerifyAndAllocate = async (payment: CollegePayment, targetItemId?: number) => {
    const afflNo = Number(payment.college_affl_no);
    const colGroup = collegeGroups.find(g => g.affl_no === afflNo);
    const pendingEvents = (colGroup?.entries || []).filter(e => !e.is_waived && !e.is_paid);
    const itemId = targetItemId || selectedAllocationItems[payment.id] || payment.item_id || payment.allocated_to_item_id || pendingEvents[0]?.item_id;
    const isManualFine = ['manual_fine', 'manual', 'admin'].includes((payment.payment_reason || '').toLowerCase());

    if (!itemId && !isManualFine) {
      alert('Please select an event to allocate this fine payment credit to.');
      return;
    }
    setIsVerifyingPaymentId(payment.id);
    try {
      const success = itemId
        ? await festService.allocatePaymentCredit(payment.id, itemId, afflNo)
        : await festService.verifyCollegePayment(payment.id, 'Verified by Admin', afflNo);
      if (success) {
        setToast({
          type: 'success',
          message: itemId
            ? `Payment verified and allocated to Event #${itemId} for College #${afflNo}.`
            : `Manual fine payment verified for College #${afflNo}.`,
        });
        await loadData();
        triggerRefresh();
      } else {
        setToast({ type: 'error', message: 'Failed to verify and allocate credit. Please try again.' });
      }
    } finally {
      setIsVerifyingPaymentId(null);
    }
  };

  const handleWaiveManualFine = async (afflNo: number) => {
    const key = `manual_${afflNo}`;
    setWaivingKeys(prev => ({ ...prev, [key]: true }));
    try {
      await festService.waiveCollegeManualFine(afflNo);
      setColleges(festService.getColleges());
      setToast({ type: 'success', message: `Manual administrative fine waived for College #${afflNo}.` });
      triggerRefresh();
    } catch (err: any) {
      console.error('Error waiving manual fine:', err);
      setToast({ type: 'error', message: 'Failed to waive manual fine.' });
    } finally {
      setWaivingKeys(prev => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
    }
  };

  const handleRejectPayment = async (paymentId: string, afflNo: number) => {
    const reason = prompt('Enter rejection reason (visible to college coordinator):', 'Payment reference or bank receipt mismatch');
    if (!reason) return;
    setIsVerifyingPaymentId(paymentId);
    try {
      const success = await festService.rejectCollegePayment(paymentId, reason, afflNo);
      if (success) {
        setToast({ type: 'success', message: 'Payment marked as rejected.' });
        await loadData();
        triggerRefresh();
      } else {
        setToast({ type: 'error', message: 'Failed to reject payment.' });
      }
    } finally {
      setIsVerifyingPaymentId(null);
    }
  };

  const toggleCollegeCollapse = (affl_no: number) => {
    setCollapsedColleges(prev => ({
      ...prev,
      [affl_no]: !prev[affl_no]
    }));
  };

  const handleExpandAll = () => setCollapsedColleges({});
  const handleCollapseAll = () => {
    const allCollapsed: Record<number, boolean> = {};
    collegeGroups.forEach(c => { allCollapsed[c.affl_no] = true; });
    setCollapsedColleges(allCollapsed);
  };

  // Toggle waiver for individual late registration entry
  const handleToggleWaiver = async (entry: any) => {
    const key = entry.id || `${entry.college_affl_no}_${entry.item_id}_${entry.chest_no}`;
    setWaivingKeys(prev => ({ ...prev, [key]: true }));
    const nextWaived = !entry.is_waived;

    try {
      // 1. Optimistic update
      setLateRegistrations(prev => {
        const index = prev.findIndex(r =>
          (entry.id && r.id === entry.id) ||
          (Number(r.item_id) === Number(entry.item_id) && String(r.chest_no).trim() === String(entry.chest_no).trim() && Number(r.college_affl_no) === Number(entry.college_affl_no))
        );

        if (index !== -1) {
          const updated = [...prev];
          updated[index] = {
            ...updated[index],
            is_waived: nextWaived,
            waived_at: nextWaived ? new Date().toISOString() : null,
          };
          return updated;
        }

        return [
          ...prev,
          {
            id: entry.id || `late-${Date.now()}`,
            item_id: Number(entry.item_id),
            college_affl_no: Number(entry.college_affl_no),
            chest_no: String(entry.chest_no),
            cic_no: entry.cic_no || null,
            late_reason: entry.late_reason || 'Late Registration',
            fine_tier: entry.fine_tier || 'fine',
            fine_amount: Number(entry.fine_amount) || 200,
            effective_deadline: entry.effective_deadline || null,
            registered_at: entry.registered_at || new Date().toISOString(),
            created_at: new Date().toISOString(),
            is_waived: nextWaived,
            waived_at: nextWaived ? new Date().toISOString() : null,
            waived_by: null,
          }
        ];
      });

      // 2. Call service method (syncs memory storage and calls /api/admin/manage)
      await festService.toggleLateRegistrationWaiver(
        entry.id,
        nextWaived,
        Number(entry.college_affl_no),
        Number(entry.item_id),
        String(entry.chest_no)
      );

      // 3. Refresh colleges to reflect updated fine_status
      setColleges(festService.getColleges());
    } catch (err: any) {
      console.error('Error toggling waiver:', err);
      await loadData();
    } finally {
      setWaivingKeys(prev => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
    }
  };

  // CSV Exporter
  const handleExportLateRegistrationsCsv = () => {
    const allFilteredEntries = filteredCollegeGroups.flatMap(g => g.entries);
    if (allFilteredEntries.length === 0) return;
    const headers = [
      'College Affiliation No',
      'College Name',
      'Chest / CIC No',
      'Student Name',
      'Event Code',
      'Event Name',
      'Event Category',
      'Event Mode',
      'Type',
      'Fine Tier',
      'Fine Amount (INR)',
      'Status',
      'Submitted / Reg At (IST)',
      'Effective Deadline (IST)',
      'Late Reason',
      'YouTube Video Link'
    ];

    const rows = allFilteredEntries.map(e => [
      e.college_affl_no,
      `"${(e.college_name || '').replace(/"/g, '""')}"`,
      `"${e.chest_no || ''}"`,
      `"${(e.student_name || 'Unmapped Participant').replace(/"/g, '""')}"`,
      `"${e.event_code || ''}"`,
      `"${(e.event_name || '').replace(/"/g, '""')}"`,
      `"${e.event_category || ''}"`,
      `"${e.event_mode || ''}"`,
      `"${e.is_link_submission ? 'Video Link Submission' : 'Participant Registration'}"`,
      `"${e.fine_tier || 'fine'}"`,
      e.is_waived ? 0 : (e.fine_amount || 0),
      `"${e.is_waived ? 'Waived' : 'Active Fine'}"`,
      `"${e.registered_at ? formatIstDisplay(e.registered_at) : ''}"`,
      `"${e.effective_deadline ? formatIstDisplay(e.effective_deadline) : ''}"`,
      `"${(e.late_reason || '').replace(/"/g, '""')}"`,
      `"${(e.youtube_url || '').replace(/"/g, '""')}"`
    ]);

    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `WafyFest_College_Late_Registrations_and_Fines_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setToast(null);

    const isSpecialLinkKind = activeTab === 'screening' || activeTab === 'submission';
    const payload: Partial<EventDeadlineSetting> = {
      event_kind: activeTab,
      display_name: EVENT_KIND_LABELS[activeTab]?.name || activeTab,
      description: EVENT_KIND_LABELS[activeTab]?.desc,
      start_time: startTime ? parseIstInputToIso(startTime) : new Date().toISOString(),
      no_fine_deadline: noFineDeadline ? parseIstInputToIso(noFineDeadline) : new Date().toISOString(),
      fine_deadline: fineDeadline ? parseIstInputToIso(fineDeadline) : new Date().toISOString(),
      fine_amount: Number(fineAmount) >= 0 ? Number(fineAmount) : 500,
      has_super_fine: hasSuperFine,
      super_fine_deadline: hasSuperFine && superFineDeadline ? parseIstInputToIso(superFineDeadline) : null,
      super_fine_amount: hasSuperFine && Number(superFineAmount) >= 0 ? Number(superFineAmount) : null,
      link_start_time: isSpecialLinkKind && linkStartTime ? parseIstInputToIso(linkStartTime) : null,
      link_no_fine_deadline: isSpecialLinkKind && linkNoFineDeadline ? parseIstInputToIso(linkNoFineDeadline) : null,
      link_fine_deadline: isSpecialLinkKind && linkFineDeadline ? parseIstInputToIso(linkFineDeadline) : null,
      link_fine_amount: isSpecialLinkKind && Number(linkFineAmount) >= 0 ? Number(linkFineAmount) : 0,
      link_has_super_fine: isSpecialLinkKind ? linkHasSuperFine : false,
      link_super_fine_deadline: isSpecialLinkKind && linkHasSuperFine && linkSuperFineDeadline ? parseIstInputToIso(linkSuperFineDeadline) : null,
      link_super_fine_amount: isSpecialLinkKind && linkHasSuperFine && Number(linkSuperFineAmount) >= 0 ? Number(linkSuperFineAmount) : 0,
      link_submission_deadline: isSpecialLinkKind
        ? (linkHasSuperFine && linkSuperFineDeadline
            ? parseIstInputToIso(linkSuperFineDeadline)
            : (linkFineDeadline
                ? parseIstInputToIso(linkFineDeadline)
                : (linkNoFineDeadline
                    ? parseIstInputToIso(linkNoFineDeadline)
                    : (linkSubmissionDeadline ? parseIstInputToIso(linkSubmissionDeadline) : null))))
        : null,
      is_active: isActive,
    };

    const res = await festService.updateEventDeadlineSetting(payload);
    setIsSaving(false);

    if (!res.success) {
      setToast({ type: 'error', message: res.error || 'Failed to update deadlines.' });
    } else {
      setToast({ type: 'success', message: `${EVENT_KIND_LABELS[activeTab].name} deadlines & fine policy saved successfully!` });
      if (res.setting) {
        setSettingsList(prev => {
          const idx = prev.findIndex(s => s.event_kind === activeTab);
          if (idx >= 0) {
            const next = [...prev];
            next[idx] = res.setting!;
            return next;
          }
          return [...prev, res.setting!];
        });
      }
      triggerRefresh();
    }
  };

  const liveEval = useMemo(() => {
    return evaluateEventDeadlineSetting({
      start_time: startTime ? parseIstInputToIso(startTime) : null,
      no_fine_deadline: noFineDeadline ? parseIstInputToIso(noFineDeadline) : null,
      fine_deadline: fineDeadline ? parseIstInputToIso(fineDeadline) : null,
      fine_amount: fineAmount,
      has_super_fine: hasSuperFine,
      super_fine_deadline: hasSuperFine && superFineDeadline ? parseIstInputToIso(superFineDeadline) : null,
      super_fine_amount: hasSuperFine ? superFineAmount : null,
      is_active: isActive,
    });
  }, [startTime, noFineDeadline, fineDeadline, fineAmount, hasSuperFine, superFineDeadline, superFineAmount, isActive]);

  const isLinkEligible = activeTab === 'screening' || activeTab === 'submission';

  return (
    <div className="space-y-4 font-sans">
      {/* 1. Header Bar: Title + Segmented Switcher + Refresh (Fully responsive across Mobile, Tablet, Desktop) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-amber-500 flex-shrink-0" />
            <h1 className="text-lg sm:text-xl font-bold font-heading text-[var(--text-primary)] truncate">
              Deadlines & Fines Management
            </h1>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Configure cutoff schedules, late fees, link submission windows, and review college late registrations.
          </p>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          {/* Segmented Switcher */}
          <div className="flex items-center bg-[var(--bg-subtle)] p-1 rounded-xl border border-[var(--border-subtle)] w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setMainSection('deadlines')}
              className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                mainSection === 'deadlines'
                  ? 'bg-amber-500 text-black shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Clock className="w-3.5 h-3.5 flex-shrink-0" />
              <span>Deadlines Setup</span>
            </button>

            <button
              type="button"
              onClick={() => setMainSection('late_fines')}
              className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                mainSection === 'late_fines'
                  ? 'bg-amber-500 text-black shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Building2 className="w-3.5 h-3.5 flex-shrink-0" />
              <span>Colleges & Fines</span>
              {(enrichedLateEntries.length > 0 || totalFinesOverall > 0) && (
                <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-mono font-black bg-rose-500 text-white">
                  ₹{totalFinesOverall.toLocaleString()}
                </span>
              )}
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={loadData}
            disabled={isLoading}
            className="h-8 text-xs font-semibold gap-1 px-2.5 flex-shrink-0"
            title="Reload latest data from database"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
        </div>
      </div>

      {/* Toast Alert */}
      {toast && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
            toast.type === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-300'
          }`}
        >
          <span>{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} className="font-bold underline ml-3 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SECTION 1: DEADLINES & FINE POLICY CONFIGURATION                         */}
      {/* ========================================================================= */}
      {mainSection === 'deadlines' && (
        <div className="space-y-4">
          {/* Category Tabs Strip - Smooth Horizontal Touch Scroll */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5 scrollbar-thin">
            {(['screening', 'submission', 'onstage', 'offstage', 'general'] as EventKind[]).map((kind) => {
              const info = EVENT_KIND_LABELS[kind];
              const IconComponent = info.icon;
              const isSelected = activeTab === kind;
              const row = settingsList.find(s => s.event_kind === kind);
              const ev = evaluateEventDeadlineSetting(row);
              const isRowActive = row?.is_active ?? true;

              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setActiveTab(kind)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-all border cursor-pointer whitespace-nowrap flex-shrink-0 ${
                    isSelected
                      ? 'bg-amber-500 text-black border-amber-500 shadow-sm'
                      : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <IconComponent className="w-3.5 h-3.5 flex-shrink-0" />
                  <span>{info.name}</span>
                  <span
                    className={`w-2 h-2 rounded-full flex-shrink-0 ${
                      !isRowActive
                        ? 'bg-rose-500'
                        : ev.tier === 'open'
                        ? 'bg-emerald-500'
                        : ev.tier === 'fine'
                        ? 'bg-amber-500'
                        : ev.tier === 'super_fine'
                        ? 'bg-orange-500'
                        : 'bg-blue-500'
                    }`}
                    title={!isRowActive ? 'Disabled' : ev.label}
                  />
                </button>
              );
            })}
          </div>

          {/* Unified Compact Editor Card */}
          <Card className="bg-[var(--bg-surface)] border-[var(--border-subtle)] shadow-sm">
            {/* Header: Title + Responsive Action Bar */}
            <div className="px-3.5 py-3 border-b border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className={`${EVENT_KIND_LABELS[activeTab].color} text-lg leading-none flex-shrink-0`}>●</span>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[var(--text-primary)] truncate">
                    {EVENT_KIND_LABELS[activeTab].name} Deadlines & Policy
                  </h3>
                  <span className="text-[11px] text-[var(--text-muted)] line-clamp-1">
                    {EVENT_KIND_LABELS[activeTab].desc}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
                <button
                  type="button"
                  onClick={() => setIsActive(prev => !prev)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                    isActive
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400'
                  }`}
                  title={isActive ? 'Click to Disable registrations' : 'Click to Enable registrations'}
                >
                  {isActive ? <Power className="w-3 h-3 text-emerald-500" /> : <PowerOff className="w-3 h-3 text-rose-500" />}
                  <span>{isActive ? 'Enabled' : 'Disabled'}</span>
                </button>

                <span className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-bold border ${liveEval.badgeClass}`}>
                  {liveEval.label}
                </span>

                <Button
                  onClick={handleSave}
                  disabled={isSaving}
                  size="sm"
                  className="bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs h-7.5 px-3.5 gap-1.5 shadow-xs"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSaving ? 'Saving...' : 'Save Policy'}</span>
                </Button>
              </div>
            </div>

            <CardContent className="p-3 sm:p-4 space-y-4">
              {!isActive && (
                <div className="p-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-rose-600 dark:text-rose-400">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-500 flex-shrink-0" />
                    <span>Registrations for <strong>{EVENT_KIND_LABELS[activeTab].name}</strong> are currently <strong>DISABLED</strong>.</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsActive(true)}
                    className="font-bold underline text-xs cursor-pointer self-start sm:self-auto"
                  >
                    Enable Now
                  </button>
                </div>
              )}

              {/* PANEL 1: Participant Registration Window */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                  <Calendar className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />
                  <span>1. Participant Registration Window & Late Fines</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 bg-[var(--bg-subtle)] p-3 rounded-xl border border-[var(--border-subtle)]">
                  <div className="space-y-1 min-w-0">
                    <label className="text-[10.5px] font-semibold text-[var(--text-secondary)] block truncate">
                      Opens (IST)
                    </label>
                    <input
                      type="datetime-local"
                      value={startTime}
                      onChange={e => setStartTime(e.target.value)}
                      className="w-full px-2 py-1.5 text-xs rounded-lg border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-mono min-w-0"
                      required
                    />
                  </div>

                  <div className="space-y-1 min-w-0">
                    <label className="text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400 block truncate">
                      Free Cutoff (₹0 Fine) (IST)
                    </label>
                    <input
                      type="datetime-local"
                      value={noFineDeadline}
                      onChange={e => setNoFineDeadline(e.target.value)}
                      className="w-full px-2 py-1.5 text-xs rounded-lg border border-emerald-500/40 bg-[var(--bg-surface)] text-[var(--text-primary)] font-mono min-w-0"
                      required
                    />
                  </div>

                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <label className="text-[10.5px] font-semibold text-amber-600 dark:text-amber-400 block truncate">
                        Late Fine Cutoff (IST)
                      </label>
                      <span className="text-[10px] font-mono font-bold text-amber-500">₹{fineAmount}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="datetime-local"
                        value={fineDeadline}
                        onChange={e => setFineDeadline(e.target.value)}
                        className="flex-1 px-2 py-1.5 text-xs rounded-lg border border-amber-500/40 bg-[var(--bg-surface)] text-[var(--text-primary)] font-mono min-w-0"
                        required
                      />
                      <input
                        type="number"
                        min="0"
                        step="50"
                        value={fineAmount}
                        onChange={e => setFineAmount(Number(e.target.value))}
                        title="Fine ₹ per event"
                        className="w-16 flex-shrink-0 px-1 py-1.5 text-xs rounded-lg border border-amber-500/40 bg-[var(--bg-surface)] text-amber-500 font-mono font-bold text-center"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <label className="text-[10.5px] font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1 truncate">
                        <input
                          type="checkbox"
                          checked={hasSuperFine}
                          onChange={e => setHasSuperFine(e.target.checked)}
                          className="rounded text-rose-500 cursor-pointer flex-shrink-0"
                        />
                        <span className="truncate">Super Fine Cutoff</span>
                      </label>
                      {hasSuperFine && (
                        <span className="text-[10px] font-mono font-bold text-rose-500">₹{superFineAmount}</span>
                      )}
                    </div>
                    {hasSuperFine ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="datetime-local"
                          value={superFineDeadline}
                          onChange={e => setSuperFineDeadline(e.target.value)}
                          className="flex-1 px-2 py-1.5 text-xs rounded-lg border border-rose-500/40 bg-[var(--bg-surface)] text-[var(--text-primary)] font-mono min-w-0"
                          required={hasSuperFine}
                        />
                        <input
                          type="number"
                          min="0"
                          step="50"
                          value={superFineAmount}
                          onChange={e => setSuperFineAmount(Number(e.target.value))}
                          title="Super Fine ₹ per event"
                          className="w-16 flex-shrink-0 px-1 py-1.5 text-xs rounded-lg border border-rose-500/40 bg-[var(--bg-surface)] text-rose-500 font-mono font-bold text-center"
                          required={hasSuperFine}
                        />
                      </div>
                    ) : (
                      <div className="h-8.5 px-2.5 flex items-center rounded-lg border border-dashed border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)] italic truncate">
                        Super Fine disabled (Locks at late cutoff)
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* PANEL 2: Link / Video Submission Window */}
              {isLinkEligible && (
                <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-600 dark:text-cyan-400">
                      <LinkIcon className="w-3.5 h-3.5 flex-shrink-0" />
                      <span>
                        2. {activeTab === 'screening' ? 'Preliminary Video (YouTube Link)' : 'Digital File / Drive Link'} Submission Window
                      </span>
                    </div>
                    <span className="text-[10.5px] text-[var(--text-muted)]">
                      Independent upload cutoff & fine tiers
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 bg-cyan-500/5 p-3 rounded-xl border border-cyan-500/20">
                    <div className="space-y-1 min-w-0">
                      <label className="text-[10.5px] font-semibold text-[var(--text-secondary)] block truncate">
                        Upload Opens (IST)
                      </label>
                      <input
                        type="datetime-local"
                        value={linkStartTime}
                        onChange={e => setLinkStartTime(e.target.value)}
                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-mono min-w-0"
                      />
                    </div>

                    <div className="space-y-1 min-w-0">
                      <label className="text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400 block truncate">
                        Free Link Cutoff (₹0 Fine) (IST)
                      </label>
                      <input
                        type="datetime-local"
                        value={linkNoFineDeadline}
                        onChange={e => setLinkNoFineDeadline(e.target.value)}
                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-emerald-500/40 bg-[var(--bg-surface)] text-[var(--text-primary)] font-mono min-w-0"
                      />
                    </div>

                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <label className="text-[10.5px] font-semibold text-amber-600 dark:text-amber-400 block truncate">
                          Late Link Cutoff (IST)
                        </label>
                        <span className="text-[10px] font-mono font-bold text-amber-500">₹{linkFineAmount}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="datetime-local"
                          value={linkFineDeadline}
                          onChange={e => setLinkFineDeadline(e.target.value)}
                          className="flex-1 px-2 py-1.5 text-xs rounded-lg border border-amber-500/40 bg-[var(--bg-surface)] text-[var(--text-primary)] font-mono min-w-0"
                        />
                        <input
                          type="number"
                          min="0"
                          step="50"
                          value={linkFineAmount}
                          onChange={e => setLinkFineAmount(Number(e.target.value))}
                          title="Link Fine ₹ per entry"
                          className="w-16 flex-shrink-0 px-1 py-1.5 text-xs rounded-lg border border-amber-500/40 bg-[var(--bg-surface)] text-amber-500 font-mono font-bold text-center"
                        />
                      </div>
                    </div>

                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <label className="text-[10.5px] font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1 truncate">
                          <input
                            type="checkbox"
                            checked={linkHasSuperFine}
                            onChange={e => setLinkHasSuperFine(e.target.checked)}
                            className="rounded text-rose-500 cursor-pointer flex-shrink-0"
                          />
                          <span className="truncate">Link Super Fine</span>
                        </label>
                        {linkHasSuperFine && (
                          <span className="text-[10px] font-mono font-bold text-rose-500">₹{linkSuperFineAmount}</span>
                        )}
                      </div>
                      {linkHasSuperFine ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="datetime-local"
                            value={linkSuperFineDeadline}
                            onChange={e => setLinkSuperFineDeadline(e.target.value)}
                            className="flex-1 px-2 py-1.5 text-xs rounded-lg border border-rose-500/40 bg-[var(--bg-surface)] text-[var(--text-primary)] font-mono min-w-0"
                            required={linkHasSuperFine}
                          />
                          <input
                            type="number"
                            min="0"
                            step="50"
                            value={linkSuperFineAmount}
                            onChange={e => setLinkSuperFineAmount(Number(e.target.value))}
                            title="Link Super Fine ₹ per entry"
                            className="w-16 flex-shrink-0 px-1 py-1.5 text-xs rounded-lg border border-rose-500/40 bg-[var(--bg-surface)] text-rose-500 font-mono font-bold text-center"
                            required={linkHasSuperFine}
                          />
                        </div>
                      ) : (
                        <div className="h-8.5 px-2.5 flex items-center rounded-lg border border-dashed border-cyan-500/30 text-[11px] text-[var(--text-muted)] italic truncate">
                          Link Super Fine disabled
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Bottom Callout to College Fines List */}
          <div className="px-3.5 py-3 rounded-xl border border-amber-500/30 bg-amber-500/5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
            <div className="flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-amber-500 flex-shrink-0" />
              <span>
                <strong>₹{totalFinesOverall.toLocaleString()} total late fines</strong> incurred across <strong>{collegeGroups.length} colleges</strong> ({enrichedLateEntries.length} late registrations).
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMainSection('late_fines')}
              className="text-xs font-bold text-amber-500 hover:underline flex items-center gap-1 cursor-pointer self-start sm:self-auto flex-shrink-0"
            >
              <span>View College List Down-to-Down</span>
              <span>➔</span>
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SECTION 2: COLLEGES LIST DOWN-TO-DOWN WITH FULL ITEM DETAILS INSIDE        */}
      {/* ========================================================================= */}
      {mainSection === 'late_fines' && (
        <div className="space-y-4">
          {/* Submitted Fine Payments & Verification Control Card */}
          <Card className="border-amber-500/20 bg-[var(--bg-surface)] shadow-sm overflow-hidden">
            <CardHeader className="p-4 bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent border-b border-[var(--border-subtle)] flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-amber-500" />
                  <CardTitle className="text-base font-bold text-[var(--text-primary)]">
                    Submitted Fine Payments & Verification
                  </CardTitle>
                  {pendingFinePayments.length > 0 ? (
                    <Badge className="bg-amber-500 text-black font-bold animate-pulse text-xs">
                      {pendingFinePayments.length} Pending Review
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-emerald-600 border-emerald-500/30 text-xs">
                      All Verified
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  Review payment receipts submitted by colleges for late & super fines, verify bank transactions, and allocate clearance to events.
                </p>
              </div>

              {/* Status Filter Tabs */}
              <div className="flex items-center gap-1.5 p-1 bg-[var(--bg-subtle)] rounded-lg border border-[var(--border-subtle)] self-start md:self-auto overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setPaymentFilter('pending')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all ${
                    paymentFilter === 'pending'
                      ? 'bg-amber-500 text-white shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Pending ({pendingFinePayments.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentFilter('verified')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all ${
                    paymentFilter === 'verified'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Verified ({submittedFinePayments.filter(p => p.status === 'verified').length})
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentFilter('rejected')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all ${
                    paymentFilter === 'rejected'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Rejected ({submittedFinePayments.filter(p => p.status === 'rejected').length})
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentFilter('all')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all ${
                    paymentFilter === 'all'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-bold shadow-xs border border-[var(--border-medium)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  All ({submittedFinePayments.length})
                </button>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              {filteredSubmittedPayments.length === 0 ? (
                <div className="p-6 text-center text-xs text-[var(--text-muted)] flex flex-col items-center justify-center gap-2">
                  <Receipt className="w-8 h-8 opacity-40 text-amber-500" />
                  <span>No fine payments found under '{paymentFilter}' status.</span>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[var(--bg-subtle)] border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)] font-medium">
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3">College</th>
                        <th className="py-2.5 px-3">Amount</th>
                        <th className="py-2.5 px-3">Reference / UTR</th>
                        <th className="py-2.5 px-3">Allocated Event</th>
                        <th className="py-2.5 px-3">Receipt</th>
                        <th className="py-2.5 px-3 text-right">Verification & Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {filteredSubmittedPayments.map(payment => {
                        const col = collegeMap.get(Number(payment.college_affl_no));
                        const colGroup = collegeGroups.find(g => g.affl_no === Number(payment.college_affl_no));
                        const targetItemId = payment.allocated_to_item_id || payment.item_id;
                        const itm = targetItemId ? itemMap.get(Number(targetItemId)) : null;
                        const pendingEvents = (colGroup?.entries || []).filter(e => !e.is_waived && !e.is_paid);
                        const isProcessing = isVerifyingPaymentId === payment.id;

                        return (
                          <tr key={payment.id} className="hover:bg-[var(--bg-hover)] transition-colors">
                            <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--text-secondary)] whitespace-nowrap">
                              {payment.created_at ? formatIstDisplay(payment.created_at) : '—'}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-bold text-[var(--text-primary)]">
                                {col?.name || `College #${payment.college_affl_no}`}
                              </div>
                              <div className="text-[10px] font-mono text-[var(--text-muted)]">
                                #{payment.college_affl_no} {col?.place ? `• ${col.place}` : ''}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold text-amber-500 text-sm whitespace-nowrap">
                              ₹{Number(payment.amount).toLocaleString('en-IN')}
                            </td>
                            <td className="py-2.5 px-3 text-[11px]">
                              <div className="font-mono text-[var(--text-primary)]">
                                {payment.bank_reference || payment.razorpay_payment_id || 'Manual Ref'}
                              </div>
                              <div className="text-[10px] text-[var(--text-muted)] uppercase">
                                {payment.payment_method || 'receipt_upload'}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-[11px]">
                              {payment.status === 'verified' && itm ? (
                                <div className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                                  <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                                  <span>{itm.item_code || itm.code}: {itm.name_eng || itm.name}</span>
                                </div>
                              ) : payment.status === 'pending' ? (
                                <div className="flex flex-col gap-1 min-w-[180px]">
                                  <select
                                    value={selectedAllocationItems[payment.id] || targetItemId || pendingEvents[0]?.item_id || ''}
                                    onChange={e => setSelectedAllocationItems(prev => ({
                                      ...prev,
                                      [payment.id]: Number(e.target.value)
                                    }))}
                                    className="text-xs py-1 px-2 rounded-lg border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                                  >
                                    {pendingEvents.length === 0 && (
                                      <option value="">No pending events</option>
                                    )}
                                    {pendingEvents.map(e => (
                                      <option key={e.item_id} value={e.item_id}>
                                        {e.event_code} - {e.event_name} (₹{e.fine_amount})
                                      </option>
                                    ))}
                                    {targetItemId && !pendingEvents.some(e => e.item_id === targetItemId) && itm && (
                                      <option value={targetItemId}>
                                        {itm.item_code || itm.code} - {itm.name_eng || itm.name}
                                      </option>
                                    )}
                                  </select>
                                </div>
                              ) : (
                                <span className="text-[var(--text-muted)] italic">
                                  {itm ? `${itm.item_code}: ${itm.name_eng}` : 'Not Allocated'}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              {payment.receipt_url ? (
                                <a
                                  href={payment.receipt_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-amber-500/30 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 transition-colors font-semibold text-[11px]"
                                  title="Open actual submitted receipt"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>View Receipt</span>
                                </a>
                              ) : (
                                <span className="text-[var(--text-muted)] text-[10px] italic">No Receipt</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              {payment.status === 'pending' ? (
                                <div className="flex items-center justify-end gap-1.5">
                                  <Button
                                    size="xs"
                                    disabled={isProcessing}
                                    onClick={() => handleVerifyAndAllocate(payment)}
                                    className="h-7 px-2.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white gap-1 shadow-xs cursor-pointer"
                                  >
                                    {isProcessing ? (
                                      <>
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                        <span>Allocating...</span>
                                      </>
                                    ) : (
                                      <>
                                        <Check className="w-3.5 h-3.5" />
                                        <span>Verify & Clear</span>
                                      </>
                                    )}
                                  </Button>
                                  <Button
                                    size="xs"
                                    variant="ghost"
                                    disabled={isProcessing}
                                    onClick={() => handleRejectPayment(payment.id, payment.college_affl_no)}
                                    className="h-7 px-2 text-rose-600 hover:bg-rose-500/10 text-xs gap-1 cursor-pointer"
                                    title="Reject payment"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                    <span className="hidden sm:inline">Reject</span>
                                  </Button>
                                </div>
                              ) : payment.status === 'verified' ? (
                                <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 gap-1 text-[11px]">
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Verified & Cleared</span>
                                </Badge>
                              ) : (
                                <div className="flex flex-col items-end gap-0.5">
                                  <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30 gap-1 text-[11px]">
                                    <XCircle className="w-3 h-3" />
                                    <span>Rejected</span>
                                  </Badge>
                                  {payment.rejection_reason && (
                                    <span className="text-[10px] text-[var(--text-muted)] max-w-xs truncate" title={payment.rejection_reason}>
                                      {payment.rejection_reason}
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
          {/* Summary Strip & Action Bar */}
          <div className="p-3 bg-[var(--bg-surface)] rounded-xl border border-[var(--border-subtle)] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="text-[var(--text-muted)]">Total Fines:</span>
                <span className="font-mono font-black text-amber-500 text-sm">
                  ₹{totalFinesOverall.toLocaleString()}
                </span>
              </div>
              <span className="text-[var(--border-subtle)] hidden sm:inline">|</span>
              <div className="flex items-center gap-1.5">
                <span className="text-[var(--text-muted)]">Late Entries:</span>
                <span className="font-mono font-bold text-[var(--text-primary)]">
                  {enrichedLateEntries.length}
                </span>
              </div>
              <span className="text-[var(--border-subtle)] hidden sm:inline">|</span>
              <div className="flex items-center gap-1.5">
                <span className="text-[var(--text-muted)]">Penalized Colleges:</span>
                <span className="font-mono font-bold text-purple-500">
                  {collegeGroups.length}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <Button
                size="sm"
                variant="ghost"
                onClick={handleExpandAll}
                className="h-7 text-xs font-semibold px-2 text-[var(--text-secondary)]"
              >
                Expand All
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={handleCollapseAll}
                className="h-7 text-xs font-semibold px-2 text-[var(--text-secondary)]"
              >
                Collapse All
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={handleExportLateRegistrationsCsv}
                className="h-7 text-xs font-semibold gap-1.5 border-amber-500/30 text-amber-500 hover:bg-amber-500/10"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </Button>
            </div>
          </div>

          {/* Search & Filter Toolbar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                placeholder="Search college name, affiliation #, student name, chest #, or event..."
                value={lateSearchQuery}
                onChange={e => setLateSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
              />
              {lateSearchQuery && (
                <button
                  type="button"
                  onClick={() => setLateSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  ✕
                </button>
              )}
            </div>

            <select
              value={lateTierFilter}
              onChange={e => setLateTierFilter(e.target.value as any)}
              className="px-2.5 py-1.5 text-xs rounded-xl border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium"
            >
              <option value="all">All Fine Tiers</option>
              <option value="fine">Late Fine Only</option>
              <option value="super_fine">Super Fine Only (₹1,000)</option>
              <option value="manual_fine">Manual / Admin Fine Only</option>
            </select>

            <select
              value={lateStatusFilter}
              onChange={e => setLateStatusFilter(e.target.value as any)}
              className="px-2.5 py-1.5 text-xs rounded-xl border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium"
            >
              <option value="all">All Statuses (Active & Waived)</option>
              <option value="active">Active Fines Only</option>
              <option value="waived">Waived Only</option>
            </select>
          </div>

          {/* Colleges List Down-To-Down */}
          {filteredCollegeGroups.length === 0 ? (
            <div className="p-8 text-center bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 opacity-60 mx-auto" />
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                No matching college late registration records found.
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                Try adjusting your search query or tier/status filters.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredCollegeGroups.map((college) => {
                const isCollapsed = Boolean(collapsedColleges[college.affl_no]);

                return (
                  <div
                    key={college.affl_no}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xs overflow-hidden transition-all"
                  >
                    {/* College Banner Header */}
                    <div
                      onClick={() => toggleCollegeCollapse(college.affl_no)}
                      className="p-3 sm:p-3.5 bg-[var(--bg-subtle)]/70 hover:bg-[var(--bg-subtle)] border-b border-[var(--border-subtle)] flex items-center justify-between gap-2.5 cursor-pointer select-none"
                    >
                      {/* Left: Affiliation & Name */}
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span className="px-2 py-0.5 rounded-lg text-xs font-mono font-black bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 flex-shrink-0">
                          #{college.affl_no}
                        </span>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm font-bold text-[var(--text-primary)] truncate">
                            {college.name}
                          </h3>
                          {college.place && (
                            <span className="text-[11px] text-[var(--text-muted)] line-clamp-1">
                              {college.place}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Right: Summary Figures & Collapse Arrow */}
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <span className="text-xs font-semibold text-[var(--text-secondary)] hidden md:inline">
                          {college.entries.length > 0 && (
                            <>
                              {college.entries.length} Late Entry{college.entries.length > 1 ? 's' : ''}
                              {college.groupWaivedCount > 0 && (
                                <span className="ml-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                                  ({college.groupWaivedCount} Waived)
                                </span>
                              )}
                            </>
                          )}
                          {college.showManualFine && (
                            <span className={`${college.entries.length > 0 ? 'ml-2' : ''} px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[11px] font-bold`}>
                              Admin Fine ₹{college.manualFine.toLocaleString('en-IN')}
                            </span>
                          )}
                        </span>

                        <span className={`px-2.5 py-1 rounded-lg text-xs font-mono font-black shadow-xs whitespace-nowrap ${
                          college.groupTotal > 0
                            ? 'bg-amber-500 text-black'
                            : 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                        }`}>
                          {college.groupTotal > 0 ? `₹${college.groupTotal.toLocaleString()}` : 'All Waived'}
                        </span>

                        <div className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                          {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                        </div>
                      </div>
                    </div>

                    {/* College Details Table (Visible when not collapsed) */}
                    {!isCollapsed && (
                      <div className="p-0">
                        {college.showManualFine && (
                          <div className="p-3 bg-rose-500/[0.04] border-b border-rose-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="flex items-start gap-2.5">
                              <div className="w-7 h-7 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 mt-0.5">
                                <ShieldAlert className="w-4 h-4" />
                              </div>
                              <div>
                                <div className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-2">
                                  <span>Manual Administrative Fine:</span>
                                  <span className="font-mono font-black text-rose-600 dark:text-rose-400">
                                    ₹{college.manualFine.toLocaleString('en-IN')}
                                  </span>
                                </div>
                                <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                                  Reason: {college.manualFineReason}
                                </p>
                              </div>
                            </div>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={Boolean(waivingKeys[`manual_${college.affl_no}`])}
                              onClick={() => handleWaiveManualFine(college.affl_no)}
                              className="h-7 text-xs border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 font-semibold shrink-0 cursor-pointer"
                            >
                              {waivingKeys[`manual_${college.affl_no}`] ? (
                                <Loader2 className="w-3 h-3 animate-spin mr-1" />
                              ) : (
                                <Check className="w-3 h-3 mr-1" />
                              )}
                              Waive Manual Fine
                            </Button>
                          </div>
                        )}
                        {college.entries.length > 0 && (
                        <div className="overflow-x-auto scrollbar-thin">
                          <table className="w-full text-xs text-left min-w-[700px]">
                            <thead className="bg-[var(--bg-surface)] text-[var(--text-secondary)] font-semibold border-b border-[var(--border-subtle)]">
                              <tr>
                                <th className="py-2.5 px-3 w-8">#</th>
                                <th className="py-2.5 px-3">Student / Participant</th>
                                <th className="py-2.5 px-3">Event Details</th>
                                <th className="py-2.5 px-3">Submitted / Reg (IST)</th>
                                <th className="py-2.5 px-3">Deadline Cutoff (IST)</th>
                                <th className="py-2.5 px-3">Fine Tier & Amount</th>
                                <th className="py-2.5 px-3">Payment Status</th>
                                <th className="py-2.5 px-3">Late Reason</th>
                                <th className="py-2.5 px-3 text-right">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--border-subtle)]">
                              {college.entries.map((entry, idx) => {
                                const entryKey = entry.id || `${entry.college_affl_no}_${entry.item_id}_${entry.chest_no}`;
                                const isWaiving = Boolean(waivingKeys[entryKey]);
                                const matchingPayment = submittedFinePayments.find(p =>
                                  p.college_affl_no === Number(entry.college_affl_no) &&
                                  (p.item_id === Number(entry.item_id) || p.allocated_to_item_id === Number(entry.item_id))
                                );
                                const matchingPendingPayment = matchingPayment?.status === 'pending' ? matchingPayment : undefined;

                                return (
                                  <tr key={entry.id || idx} className="hover:bg-[var(--bg-hover)] transition-colors">
                                    <td className="py-2.5 px-3 font-mono text-[var(--text-muted)] text-[11px]">
                                      {idx + 1}
                                    </td>
                                    <td className="py-2.5 px-3">
                                      {entry.is_college_level_link ? (
                                        <>
                                          <div className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                                            <Video className="w-3.5 h-3.5 text-cyan-500 flex-shrink-0" />
                                            <span>{entry.college_name}</span>
                                          </div>
                                          <span className="text-[10px] font-mono text-cyan-600 dark:text-cyan-400 ml-5">
                                            College-Wide Link Fine (Affl #{entry.college_affl_no})
                                          </span>
                                        </>
                                      ) : (
                                        <>
                                          <div className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                                            <User className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />
                                            {entry.student_name ? (
                                              <span>{entry.student_name}</span>
                                            ) : (
                                              <span className="text-[var(--text-muted)] font-normal italic text-[11px]">
                                                Unmapped Participant
                                              </span>
                                            )}
                                          </div>
                                          <span className="text-[10px] font-mono text-[var(--text-muted)] ml-5">
                                            Chest #{entry.chest_no}
                                          </span>
                                        </>
                                      )}
                                    </td>
                                    <td className="py-2.5 px-3">
                                      <div className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                                        <span className="font-mono text-amber-500 text-[11px] font-bold">
                                          {entry.event_code}
                                        </span>
                                        <span>{entry.event_name}</span>
                                      </div>
                                      <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                                        <span className="text-[9px] px-1 py-0 rounded bg-[var(--bg-subtle)] text-[var(--text-muted)] border border-[var(--border-subtle)]">
                                          Cat {entry.event_category}
                                        </span>
                                        <span className="text-[9px] px-1 py-0 rounded bg-[var(--bg-subtle)] text-[var(--text-muted)] border border-[var(--border-subtle)] uppercase">
                                          {entry.event_mode}
                                        </span>
                                        {entry.is_link_submission && (
                                          <span className="text-[9px] px-1 py-0 rounded bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/20 font-semibold inline-flex items-center gap-0.5">
                                            <Video className="w-2.5 h-2.5" />
                                            Video Link
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-3 font-mono text-[11px]">
                                      {entry.is_link_submission ? (
                                        <div className="flex flex-col gap-0.5">
                                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-cyan-600 dark:text-cyan-400">
                                            <Video className="w-2.5 h-2.5 flex-shrink-0" />
                                            <span>Video Submitted</span>
                                          </span>
                                          <span className="text-[var(--text-primary)]">
                                            {entry.registered_at ? formatIstDisplay(entry.registered_at) : '—'}
                                          </span>
                                        </div>
                                      ) : (
                                        <div className="flex flex-col gap-0.5">
                                          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[var(--text-muted)]">
                                            <User className="w-2.5 h-2.5 flex-shrink-0" />
                                            <span>Registered</span>
                                          </span>
                                          <span className="text-[var(--text-primary)]">
                                            {entry.registered_at ? formatIstDisplay(entry.registered_at) : '—'}
                                          </span>
                                        </div>
                                      )}
                                    </td>
                                    <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--text-muted)]">
                                      {entry.effective_deadline ? formatIstDisplay(entry.effective_deadline) : '—'}
                                    </td>
                                    <td className="py-2.5 px-3">
                                      {entry.is_paid ? (
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          <span className="px-2 py-0.5 rounded text-[11px] font-mono font-bold border inline-flex items-center gap-1 bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400">
                                            <CheckCircle2 className="w-3 h-3" />
                                            Paid & Cleared
                                          </span>
                                          {entry.paid_at && (
                                            <span className="text-[10px] text-[var(--text-muted)] font-mono">
                                              {formatIstDisplay(entry.paid_at)}
                                            </span>
                                          )}
                                        </div>
                                      ) : matchingPendingPayment ? (
                                        <div className="flex flex-col gap-1">
                                          <span className="px-2 py-0.5 rounded text-[11px] font-medium border inline-flex items-center gap-1 bg-amber-500/15 border-amber-500/30 text-amber-700 dark:text-amber-300 animate-pulse">
                                            <Clock className="w-3 h-3" />
                                            Pending Review (₹{matchingPendingPayment.amount || entry.fine_amount})
                                          </span>
                                          {matchingPendingPayment.receipt_url && (
                                            <a
                                              href={matchingPendingPayment.receipt_url}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="inline-flex items-center gap-1 text-[10px] text-amber-600 hover:text-amber-700 underline font-medium"
                                            >
                                              <Eye className="w-2.5 h-2.5" />
                                              View Uploaded Receipt
                                            </a>
                                          )}
                                        </div>
                                      ) : entry.is_waived ? (
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          <span className="px-2 py-0.5 rounded text-[11px] font-mono font-bold border inline-block whitespace-nowrap bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400 line-through opacity-70">
                                            ₹{entry.fine_amount}
                                          </span>
                                          <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                                            Waived
                                          </span>
                                        </div>
                                      ) : (
                                        <span
                                          className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold border inline-block whitespace-nowrap ${
                                            entry.fine_tier === 'super_fine'
                                              ? 'bg-rose-500/15 border-rose-500/30 text-rose-600 dark:text-rose-400'
                                              : 'bg-amber-500/15 border-amber-500/30 text-amber-600 dark:text-amber-400'
                                          }`}
                                        >
                                          ₹{entry.fine_amount} {entry.fine_tier === 'super_fine' ? 'Super Fine' : 'Late Fine'}
                                        </span>
                                      )}
                                    </td>
                                    <td className="py-2.5 px-3 whitespace-nowrap">
                                      {entry.is_paid ? (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400">
                                          <CheckCircle2 className="w-3 h-3" /> Paid & Cleared
                                        </span>
                                      ) : matchingPayment?.status === 'verified' ? (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400">
                                          <CheckCircle2 className="w-3 h-3" /> Verified
                                        </span>
                                      ) : matchingPayment?.status === 'pending' ? (
                                        <div className="flex flex-col gap-0.5">
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 animate-pulse">
                                            <Clock className="w-3 h-3" /> Pending Review
                                          </span>
                                          <span className="text-[10px] font-mono text-[var(--text-muted)]">
                                            ₹{matchingPayment.amount?.toLocaleString('en-IN')}
                                          </span>
                                          {matchingPayment.receipt_url && (
                                            <a href={matchingPayment.receipt_url} target="_blank" rel="noopener noreferrer"
                                              className="inline-flex items-center gap-0.5 text-[10px] text-amber-600 hover:underline font-medium">
                                              <Eye className="w-2.5 h-2.5" /> View Receipt
                                            </a>
                                          )}
                                        </div>
                                      ) : matchingPayment?.status === 'rejected' ? (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/15 border border-rose-500/30 text-rose-700 dark:text-rose-400">
                                          <XCircle className="w-3 h-3" /> Rejected
                                        </span>
                                      ) : entry.is_waived ? (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                                          Waived
                                        </span>
                                      ) : (
                                        <span className="text-[var(--text-muted)] text-[11px]">—</span>
                                      )}
                                    </td>
                                    <td className="py-2.5 px-3 text-[11px] text-[var(--text-secondary)] max-w-xs truncate" title={entry.late_reason}>
                                      {entry.late_reason?.includes('Link Submission') ? (
                                        <span className="inline-flex items-center gap-1 text-cyan-600 dark:text-cyan-400 font-medium">
                                          <LinkIcon className="w-3 h-3 flex-shrink-0" />
                                          <span>{entry.late_reason}</span>
                                        </span>
                                      ) : (
                                        <span>{entry.late_reason || 'Registered In Late Window'}</span>
                                      )}
                                    </td>
                                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                      {entry.is_paid ? (
                                        <div className="flex items-center justify-end gap-1.5">
                                          {entry.payment_id && (
                                            <span className="text-[10px] font-mono text-[var(--text-muted)]">
                                              Ref #{String(entry.payment_id).slice(-6)}
                                            </span>
                                          )}
                                          <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[10px] py-0.5">
                                            Cleared
                                          </Badge>
                                        </div>
                                      ) : matchingPendingPayment ? (
                                        <div className="flex items-center justify-end gap-1.5">
                                          {matchingPendingPayment.receipt_url && (
                                            <a
                                              href={matchingPendingPayment.receipt_url}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="inline-flex items-center gap-1 h-7 px-2 text-[11px] font-semibold rounded-lg border border-amber-500/40 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 transition-colors"
                                              title="Open original uploaded bank receipt"
                                            >
                                              <Eye className="w-3 h-3" />
                                              <span>Receipt</span>
                                            </a>
                                          )}
                                          <Button
                                            size="xs"
                                            disabled={isVerifyingPaymentId === matchingPendingPayment.id}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleVerifyAndAllocate(matchingPendingPayment, entry.item_id);
                                            }}
                                            className="h-7 px-2.5 text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white gap-1 shadow-xs cursor-pointer"
                                          >
                                            {isVerifyingPaymentId === matchingPendingPayment.id ? (
                                              <>
                                                <Loader2 className="w-3 h-3 animate-spin" />
                                                <span>Verifying...</span>
                                              </>
                                            ) : (
                                              <>
                                                <Check className="w-3 h-3" />
                                                <span>Verify & Clear</span>
                                              </>
                                            )}
                                          </Button>
                                          <Button
                                            size="xs"
                                            variant="ghost"
                                            disabled={isVerifyingPaymentId === matchingPendingPayment.id}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleRejectPayment(matchingPendingPayment.id, entry.college_affl_no);
                                            }}
                                            className="h-7 px-2 text-[11px] text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                                            title="Reject payment"
                                          >
                                            <XCircle className="w-3.5 h-3.5" />
                                          </Button>
                                        </div>
                                      ) : (
                                        <Button
                                          size="xs"
                                          variant={entry.is_waived ? 'secondary' : 'outline'}
                                          disabled={isWaiving}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleToggleWaiver(entry);
                                          }}
                                          className={`h-7 px-2.5 text-[11px] font-semibold cursor-pointer transition-all ${
                                            entry.is_waived
                                              ? 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-amber-600 dark:hover:text-amber-400 hover:border-amber-500/40'
                                              : 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 hover:border-emerald-500'
                                          }`}
                                          title={entry.is_waived ? 'Reinstate fine for this entry' : 'Waive fine for this specific entry'}
                                        >
                                          {isWaiving ? (
                                            <span className="flex items-center gap-1">
                                              <Loader2 className="w-3 h-3 animate-spin" />
                                              <span>Saving...</span>
                                            </span>
                                          ) : entry.is_waived ? (
                                            <span className="flex items-center gap-1">
                                              <RefreshCw className="w-3 h-3" />
                                              <span>Reinstate</span>
                                            </span>
                                          ) : (
                                            <span className="flex items-center gap-1">
                                              <Check className="w-3 h-3" />
                                              <span>Waive (₹{entry.fine_amount})</span>
                                            </span>
                                          )}
                                        </Button>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                        )}

                        {/* College Bottom Subtotal Footer */}
                        <div className="px-3 py-2 bg-[var(--bg-subtle)]/40 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs text-[var(--text-secondary)]">
                          <div className="flex items-center gap-3 text-[11px]">
                            <span>
                              Active Late Fines: <strong className="text-[var(--text-primary)]">{college.entries.filter(e => !e.is_waived).length}</strong>
                            </span>
                            {college.groupWaivedCount > 0 && (
                              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                Waived: <strong>{college.groupWaivedCount}</strong>
                              </span>
                            )}
                          </div>
                          <span className="font-mono font-bold text-[var(--text-primary)]">
                            Subtotal: <span className={college.groupTotal > 0 ? "text-amber-500 font-black" : "text-emerald-500 font-bold"}>
                              {college.groupTotal > 0 ? `₹${college.groupTotal.toLocaleString()}` : '₹0 (All Waived)'}
                            </span>
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
