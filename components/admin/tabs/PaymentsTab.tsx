'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { useFest } from '@/lib/context/FestContext';
import { festService } from '@/lib/services/festService';
import { createClient } from '@/lib/supabase/client';
import { formatIstDisplay } from '@/lib/utils/istDate';
import {
  CollegePayment,
  Replacement,
  LateRegistration,
  College,
  Item
} from '@/lib/types/fest';
import {
  Receipt,
  CreditCard,
  CheckCircle2,
  XCircle,
  Clock,
  RotateCcw,
  Search,
  Filter,
  Eye,
  Plus,
  ExternalLink,
  Building2,
  Users,
  ShieldAlert,
  Loader2,
  UserPlus,
  Coins,
  Check,
  Ban,
  FileCheck,
  FileText
} from 'lucide-react';

interface PaymentsTabProps {
  onRefresh?: () => void;
  onNavigateTab?: (tab: string) => void;
}

// Unified interface representing an actual payment submitted by a college
export interface SubmittedPaymentItem {
  id: string;
  source: 'college_payments' | 'replacement';
  collegeAfflNo: number;
  collegeName: string;
  collegePlace?: string;
  amount: number;
  paymentReason: 'late_fine' | 'super_fine' | 'replacement' | 'manual_fine' | 'appeal' | 'general' | string;
  paymentMethod: string;
  referenceId: string;
  receiptUrl?: string | null;
  status: 'verified' | 'pending' | 'rejected';
  createdAt: string;
  settledAt?: string | null;
  itemId?: number | null;
  itemCode?: string | null;
  itemName?: string | null;
  studentName?: string | null;
  notes?: string | null;
  rawPayment?: CollegePayment;
  rawReplacement?: Replacement;
}

function isPdfUrl(url?: string | null): boolean {
  if (!url) return false;
  return url.toLowerCase().includes('.pdf') || url.toLowerCase().includes('application/pdf');
}

export function PaymentsTab({ onRefresh, onNavigateTab }: PaymentsTabProps) {
  const { refreshKey, triggerRefresh } = useFest();

  // Active Category Filter: 'all' | 'fines' | 'replacements'
  const [activeCategory, setActiveCategory] = useState<'all' | 'fines' | 'replacements'>('all');
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'verified' | 'rejected'>('all');
  const [selectedCollegeAffl, setSelectedCollegeAffl] = useState<number | 'all'>('all');

  // Receipt Modal State
  const [previewReceiptUrl, setPreviewReceiptUrl] = useState<string | null>(null);
  const [previewReceiptTitle, setPreviewReceiptTitle] = useState<string>('Payment Receipt');
  const [expandedReceiptId, setExpandedReceiptId] = useState<string | null>(null);

  // Record Offline Payment Modal State
  const [isRecordModalOpen, setIsRecordModalOpen] = useState(false);
  const [recordAfflNo, setRecordAfflNo] = useState<number | ''>('');
  const [recordReason, setRecordReason] = useState<string>('late_fine');
  const [recordItemId, setRecordItemId] = useState<number | ''>('');
  const [recordAmount, setRecordAmount] = useState<string>('');
  const [recordMethod, setRecordMethod] = useState<string>('cash');
  const [recordRefId, setRecordRefId] = useState<string>('');
  const [recordPayerName, setRecordPayerName] = useState<string>('');
  const [recordNotes, setRecordNotes] = useState<string>('');
  const [recordReceiptUrl, setRecordReceiptUrl] = useState<string>('');
  const [recordFile, setRecordFile] = useState<File | null>(null);
  const [isSubmittingRecord, setIsSubmittingRecord] = useState(false);

  // Allocation state for pending fine payments
  const [selectedAllocations, setSelectedAllocations] = useState<Record<string, number>>({});
  const [actionInProgressId, setActionInProgressId] = useState<string | null>(null);

  // Live Database State (Fetched directly from Supabase DB)
  const [dbPayments, setDbPayments] = useState<any[]>([]);
  const [dbReplacements, setDbReplacements] = useState<any[]>([]);
  const [colleges, setColleges] = useState<College[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [lateRegistrations, setLateRegistrations] = useState<LateRegistration[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [dbError, setDbError] = useState<string | null>(null);

  // Direct fetch strictly from live Database (deduped via festService unless force=true)
  const fetchDbData = useCallback(async (force = false) => {
    setIsRefreshing(true);
    setDbError(null);
    try {
      const supabase = createClient();

      // Parallel DB queries strictly targeting PostgreSQL tables
      const [paymentsList, replacementsList, collegesRes, eventsRes, lateRegsRes] = await Promise.all([
        festService.fetchCollegePayments(undefined, force).catch(() => []),
        festService.fetchReplacements(undefined, force).catch(() => []),
        supabase
          ? supabase.from('colleges').select('affl_no, name, address, manual_fine_amount, fine_reason, fine_status').order('affl_no')
          : Promise.resolve({ data: [] }),
        supabase
          ? supabase.from('events').select('item_id, item_code, name_eng').order('item_code')
          : Promise.resolve({ data: [] }),
        supabase
          ? supabase.from('late_registrations').select('id, item_id, college_affl_no, chest_no, fine_amount, is_paid, is_waived')
          : Promise.resolve({ data: [] }),
      ]);

      setDbPayments(paymentsList || []);
      setDbReplacements(replacementsList || []);
      if (collegesRes.data && collegesRes.data.length > 0) setColleges(collegesRes.data as College[]);
      if (eventsRes.data && eventsRes.data.length > 0) setItems(eventsRes.data as Item[]);
      if (lateRegsRes.data) setLateRegistrations(lateRegsRes.data as LateRegistration[]);
    } catch (err: any) {
      console.error('Failed to fetch payments directly from DB:', err);
      setDbError(err.message || 'Failed to query database.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [onRefresh]);

  // On mount & on refreshKey updates: fetch DB data
  useEffect(() => {
    fetchDbData(refreshKey > 0);
  }, [fetchDbData, refreshKey]);

  const handleReloadData = useCallback(() => {
    return fetchDbData(true);
  }, [fetchDbData]);

  // Fast Mappings
  const collegeMap = useMemo(() => new Map(colleges.map(c => [Number(c.affl_no), c])), [colleges]);
  const itemMap = useMemo(() => new Map(items.map(i => [Number(i.item_id || i.id), i])), [items]);

  // Build the unified list of ONLY payments submitted / paid by colleges (from live DB)
  const allSubmittedPayments: SubmittedPaymentItem[] = useMemo(() => {
    const list: SubmittedPaymentItem[] = [];

    // Track existing IDs & Razorpay references to prevent duplicates between college_payments and replacements
    const seenRzpIds = new Set<string>();
    const seenPaymentIds = new Set<string>();

    // 1. All records from college_payments (these are all actual payment transactions submitted in DB)
    dbPayments.forEach(pay => {
      const afflNo = Number(pay.college_affl_no);
      const col = pay.college || collegeMap.get(afflNo);
      let targetItemId = pay.allocated_to_item_id || pay.item_id;
      let itm = pay.event || (targetItemId ? itemMap.get(Number(targetItemId)) : null);

      // Resolve event by event_code if item_id was not explicitly stored
      if (!itm && pay.event_code) {
        itm = items.find(i => (i.item_code || i.code || '').toUpperCase() === pay.event_code.toUpperCase()) || null;
        if (itm) targetItemId = Number(itm.item_id || itm.id);
      }

      // Resolve event by notes if notes mention event code (e.g. [speech malayalam AN054])
      if (!itm && pay.notes) {
        const match = pay.notes.match(/\b([A-Za-z]{2}\d{3})\b/);
        if (match) {
          const code = match[1].toUpperCase();
          itm = items.find(i => (i.item_code || i.code || '').toUpperCase() === code) || null;
          if (itm) targetItemId = Number(itm.item_id || itm.id);
        }
      }

      // If still not linked, check if this college has late registrations matching this payment
      if (!itm && ['late_fine', 'super_fine', 'fine', 'all', 'general', 'late', 'super'].includes((pay.payment_reason || '').toLowerCase())) {
        const collegeLates = lateRegistrations.filter(l => Number(l.college_affl_no) === afflNo);
        const linkedLate =
          collegeLates.find(l => l.payment_id === pay.id) ||
          collegeLates.find(l => !l.is_waived && !l.is_paid && Number(l.fine_amount) === Number(pay.amount)) ||
          collegeLates.find(l => !l.is_waived && !l.is_paid);
        if (linkedLate) {
          targetItemId = Number(linkedLate.item_id);
          itm = itemMap.get(targetItemId) || null;
        }
      }

      const rzpRef = pay.razorpay_payment_id?.trim() || pay.tracking_token?.trim() || pay.bank_reference?.trim();
      if (rzpRef) seenRzpIds.add(rzpRef.toLowerCase());
      if (pay.id) seenPaymentIds.add(pay.id);

      list.push({
        id: pay.id,
        source: 'college_payments',
        collegeAfflNo: afflNo,
        collegeName: col?.name || `College #${afflNo}`,
        collegePlace: (col as any)?.place || (col as any)?.address || '',
        amount: Number(pay.amount) || 0,
        paymentReason: pay.payment_reason || 'general',
        paymentMethod: pay.payment_method || 'Online',
        referenceId: rzpRef || 'Direct Settlement',
        receiptUrl: pay.receipt_url,
        status: pay.status || 'verified',
        createdAt: pay.created_at || new Date().toISOString(),
        settledAt: pay.settled_at,
        itemId: targetItemId,
        itemCode: itm?.item_code || itm?.code || pay.event_code,
        itemName: itm?.name_eng || itm?.name,
        notes: pay.notes,
        rawPayment: pay,
      });
    });

    // 2. Add replacement fee payments submitted by colleges (from live DB)
    dbReplacements.forEach(rep => {
      // ONLY include replacements where a payment was actually made or submitted
      const isPaid = rep.payment_status === 'verified' || rep.payment_status === 'paid' || rep.status === 'Approved';
      const hasReceipt = Boolean(rep.receipt_url);
      const hasPaymentRef = Boolean(rep.razorpay_payment_id || rep.payment_id);

      // If neither paid nor receipt nor reference submitted, it is NOT a submitted payment - skip it!
      if (!isPaid && !hasReceipt && !hasPaymentRef) {
        return;
      }

      const rzpId = rep.razorpay_payment_id?.trim();
      const payId = rep.payment_id;

      // Avoid duplication if already tracked in college_payments
      if (rzpId && seenRzpIds.has(rzpId.toLowerCase())) return;
      if (payId && seenPaymentIds.has(payId)) return;

      const afflNo = Number(
        rep.registration?.college_affl_no ||
        rep.original_student?.college_affl_no ||
        rep.college_affl_no ||
        0
      );
      const col = collegeMap.get(afflNo);
      const repReg = rep.registration;
      const repItem = repReg?.item || (repReg?.item_id ? itemMap.get(Number(repReg.item_id)) : null);

      const status: 'verified' | 'pending' | 'rejected' =
        isPaid ? 'verified' :
        rep.status === 'Rejected' ? 'rejected' : 'pending';

      const origStudentName = rep.orig?.name || rep.original_student?.name || 'Candidate';
      const repStudentName = rep.rep?.name || rep.replacement_student?.name || 'Substitute';

      list.push({
        id: rep.id,
        source: 'replacement',
        collegeAfflNo: afflNo,
        collegeName: col?.name || (afflNo ? `College #${afflNo}` : 'College'),
        collegePlace: (col as any)?.place || (col as any)?.address || '',
        amount: Math.min(100, Number(rep.fee_amount || 100)),
        paymentReason: 'replacement',
        paymentMethod: rzpId ? 'Razorpay' : (rep.receipt_url ? 'Receipt Upload' : 'Online'),
        referenceId: rzpId || (rep.receipt_url ? 'Fee Receipt Uploaded' : 'Replacement Fee'),
        receiptUrl: rep.receipt_url,
        status,
        createdAt: rep.created_at || new Date().toISOString(),
        settledAt: isPaid ? (rep.created_at || new Date().toISOString()) : null,
        itemId: repReg?.item_id ? Number(repReg.item_id) : undefined,
        itemCode: repItem?.item_code || repItem?.code,
        itemName: repItem?.name_eng || repItem?.name,
        studentName: `${origStudentName} → ${repStudentName}`,
        notes: `Substitution Request: ${rep.reason || 'Medical / Emergency'}`,
        rawReplacement: rep,
      });
    });

    // Sort by latest payment date first
    return list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  }, [dbPayments, dbReplacements, collegeMap, itemMap]);

  // Aggregate Metrics based ONLY on submitted/paid payments
  const metrics = useMemo(() => {
    let totalVerified = 0;
    let pendingCount = 0;
    let pendingAmount = 0;
    let finePaidAmount = 0;
    let finePaidCount = 0;
    let replacementPaidAmount = 0;
    let replacementPaidCount = 0;

    allSubmittedPayments.forEach(p => {
      if (p.status === 'verified') {
        totalVerified += p.amount;
        if (p.paymentReason === 'replacement') {
          replacementPaidAmount += p.amount;
          replacementPaidCount++;
        } else {
          finePaidAmount += p.amount;
          finePaidCount++;
        }
      } else if (p.status === 'pending') {
        pendingCount++;
        pendingAmount += p.amount;
      }
    });

    return {
      totalVerified,
      pendingCount,
      pendingAmount,
      finePaidAmount,
      finePaidCount,
      replacementPaidAmount,
      replacementPaidCount,
      totalSubmitted: allSubmittedPayments.length,
    };
  }, [allSubmittedPayments]);

  // Filtered Payments based on category, status, college, search
  const filteredPayments = useMemo(() => {
    return allSubmittedPayments.filter(p => {
      // Category filter
      if (activeCategory === 'fines') {
        if ((p.paymentReason || '').toLowerCase() === 'replacement') {
          return false;
        }
      } else if (activeCategory === 'replacements') {
        if (p.paymentReason !== 'replacement') {
          return false;
        }
      }

      // Status filter
      if (statusFilter !== 'all' && p.status !== statusFilter) {
        return false;
      }

      // College filter
      if (selectedCollegeAffl !== 'all' && p.collegeAfflNo !== Number(selectedCollegeAffl)) {
        return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const match =
          p.collegeName.toLowerCase().includes(q) ||
          String(p.collegeAfflNo).includes(q) ||
          p.referenceId.toLowerCase().includes(q) ||
          (p.itemCode || '').toLowerCase().includes(q) ||
          (p.itemName || '').toLowerCase().includes(q) ||
          (p.studentName || '').toLowerCase().includes(q) ||
          (p.notes || '').toLowerCase().includes(q) ||
          p.paymentReason.toLowerCase().includes(q);

        if (!match) return false;
      }

      return true;
    });
  }, [allSubmittedPayments, activeCategory, statusFilter, selectedCollegeAffl, searchQuery]);

  // Outstanding manual / administrative fines on colleges (not yet cleared)
  const collegesWithManualFine = useMemo(() => {
    return colleges.filter(c => {
      const amt = Number(c.manual_fine_amount) || 0;
      if (amt <= 0) return false;
      if (activeCategory === 'replacements') return false;
      if (selectedCollegeAffl !== 'all' && Number(c.affl_no) !== Number(selectedCollegeAffl)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesCollege = (c.name || '').toLowerCase().includes(q) || String(c.affl_no).includes(q);
        const matchesReason = (c.fine_reason || '').toLowerCase().includes(q) || 'manual admin administrative'.includes(q);
        if (!matchesCollege && !matchesReason) return false;
      }
      return true;
    });
  }, [colleges, activeCategory, selectedCollegeAffl, searchQuery]);

  const handleWaiveManualFine = async (afflNo: number) => {
    const actionId = `manual_${afflNo}`;
    setActionInProgressId(actionId);
    try {
      await festService.waiveCollegeManualFine(afflNo);
      await fetchDbData(true);
      triggerRefresh();
      if (onRefresh) onRefresh();
    } catch (err: any) {
      alert(`Error waiving manual fine: ${err.message || err}`);
    } finally {
      setActionInProgressId(null);
    }
  };

  // --- Actions ---

  // Verify Payment
  const handleVerifyPayment = async (item: SubmittedPaymentItem) => {
    setActionInProgressId(item.id);
    try {
      if (item.source === 'college_payments' && item.rawPayment) {
        const pay = item.rawPayment;
        const collegeLate = lateRegistrations.filter(
          l => Number(l.college_affl_no) === Number(item.collegeAfflNo) && !l.is_waived && !l.is_paid
        );
        const targetItemId =
          item.itemId ||
          pay.allocated_to_item_id ||
          pay.item_id ||
          selectedAllocations[pay.id] ||
          (collegeLate[0]?.item_id ? Number(collegeLate[0].item_id) : undefined);

        const ok = await festService.verifyCollegePayment(
          pay.id,
          targetItemId ? `Verified & allocated to Item #${targetItemId}` : 'Verified by Admin',
          Number(pay.college_affl_no),
          targetItemId ? Number(targetItemId) : undefined
        );
        if (!ok) {
          alert('Could not verify payment via server.');
        }
      } else if (item.source === 'replacement' && item.rawReplacement) {
        const rep = item.rawReplacement;
        const itm = (rep.registration?.item) || (rep.registration?.item_id ? itemMap.get(Number(rep.registration.item_id)) : null);

        await festService.editReplacement({
          replacementId: rep.id,
          paymentStatus: 'verified',
          feeAmount: 100,
          collegeAfflNo: item.collegeAfflNo,
          itemId: itm?.item_id ? Number(itm.item_id) : undefined,
          reason: rep.reason,
          status: (rep.status as any) || 'Pending'
        });
      }

      await festService.fetchLateRegistrationsForCollege(item.collegeAfflNo);
      await festService.fetchCollegePayments(item.collegeAfflNo);
      await festService.syncWithSupabase(undefined, true);
      festService.broadcastGlobalSync('late_registrations', { afflNo: item.collegeAfflNo });
      festService.broadcastGlobalSync('appeals', { afflNo: item.collegeAfflNo });
      festService.broadcastGlobalSync('colleges', { afflNo: item.collegeAfflNo });

      await fetchDbData();
      triggerRefresh();
      if (onRefresh) onRefresh();
    } catch (err: any) {
      alert(`Error verifying payment: ${err.message || err}`);
    } finally {
      setActionInProgressId(null);
    }
  };

  // Reject Payment
  const handleRejectPayment = async (item: SubmittedPaymentItem) => {
    const reason = prompt('Please enter rejection note (visible to college coordinator):', 'Payment reference or receipt mismatched');
    if (!reason) return;

    setActionInProgressId(item.id);
    try {
      if (item.source === 'college_payments' && item.rawPayment) {
        const ok = await festService.rejectCollegePayment(item.rawPayment.id, reason, item.collegeAfflNo);
        if (!ok) alert('Failed to reject payment.');
      } else if (item.source === 'replacement' && item.rawReplacement) {
        await festService.reviewReplacement(item.rawReplacement.id, 'Rejected');
      }

      await festService.fetchLateRegistrationsForCollege(item.collegeAfflNo);
      await festService.fetchCollegePayments(item.collegeAfflNo);
      await festService.syncWithSupabase(undefined, true);
      festService.broadcastGlobalSync('late_registrations', { afflNo: item.collegeAfflNo });
      festService.broadcastGlobalSync('appeals', { afflNo: item.collegeAfflNo });
      festService.broadcastGlobalSync('colleges', { afflNo: item.collegeAfflNo });

      await fetchDbData();
      triggerRefresh();
      if (onRefresh) onRefresh();
    } catch (err: any) {
      alert(`Error rejecting payment: ${err.message || err}`);
    } finally {
      setActionInProgressId(null);
    }
  };

  // Submit Offline Payment Record
  const handleSubmitOfflinePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recordAfflNo) {
      alert('Please select a college.');
      return;
    }
    const amt = Number(recordAmount);
    if (!amt || amt <= 0) {
      alert('Please enter a valid payment amount greater than zero.');
      return;
    }

    setIsSubmittingRecord(true);
    try {
      let uploadedUrl = recordReceiptUrl;

      // Handle file upload if provided
      if (recordFile) {
        const upRes = await festService.uploadReceiptFile(recordFile, Number(recordAfflNo));
        if (upRes.success && upRes.url) {
          uploadedUrl = upRes.url;
        } else {
          console.warn('Receipt upload failed, continuing with submission:', upRes.error);
        }
      }

      const itm = recordItemId ? itemMap.get(Number(recordItemId)) : null;

      const res = await festService.submitCollegePayment({
        collegeAfflNo: Number(recordAfflNo),
        amount: amt,
        paymentReason: recordReason,
        itemId: recordItemId ? Number(recordItemId) : undefined,
        eventCode: itm?.item_code || itm?.code || undefined,
        razorpayPaymentId: recordRefId.trim() || `MANUAL-${Date.now()}`,
        receiptUrl: uploadedUrl || undefined,
        notes: `${recordMethod.toUpperCase()} payment recorded by Admin. ${recordNotes}`.trim(),
      });

      if (!res.success) {
        alert(res.error || 'Failed to record payment.');
      } else {
        alert('Payment settlement successfully recorded and verified!');
        setIsRecordModalOpen(false);
        setRecordAfflNo('');
        setRecordAmount('');
        setRecordRefId('');
        setRecordNotes('');
        setRecordReceiptUrl('');
        setRecordFile(null);
        setRecordItemId('');
        await fetchDbData();
        triggerRefresh();
        if (onRefresh) onRefresh();
      }
    } catch (err: any) {
      alert(`Error recording payment: ${err.message || err}`);
    } finally {
      setIsSubmittingRecord(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Header Banner & Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)] shrink-0" />
            <span className="text-xs font-heading font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
              Payments &amp; Settlements
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Live DB
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-heading font-extrabold text-[var(--text-primary)] mt-1 tracking-tight">
            Paid by Colleges (Fines &amp; Replacements)
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Real-time ledger queried directly from the database showing fee payments and receipts submitted by colleges.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Button
            size="sm"
            onClick={() => setIsRecordModalOpen(true)}
            className="h-9 gap-1.5 text-xs font-heading font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Record Offline Settlement</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleReloadData}
            disabled={isRefreshing}
            className="h-9 gap-1.5 text-xs font-heading font-medium border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0 cursor-pointer"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {/* 2. KPI Cards (Only showing paid & submitted metrics) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Verified Collections */}
        <Card className="p-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] [box-shadow:var(--shadow-card),var(--glass-highlight)] rounded-2xl relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-heading font-bold text-[var(--text-muted)] uppercase tracking-wider">
              Total Verified Paid
            </span>
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
              <Coins className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-heading font-extrabold font-mono text-emerald-600 dark:text-emerald-400 mt-2">
            ₹{metrics.totalVerified.toLocaleString('en-IN')}
          </p>
          <p className="text-[10px] text-[var(--text-muted)] mt-1 font-mono">
            Across {metrics.finePaidCount + metrics.replacementPaidCount} verified transactions
          </p>
        </Card>

        {/* Card 2: Pending Verifications */}
        <Card className={`p-4 border [box-shadow:var(--shadow-card),var(--glass-highlight)] rounded-2xl relative overflow-hidden transition-all ${
          metrics.pendingCount > 0
            ? 'bg-amber-500/5 border-amber-500/30'
            : 'bg-[var(--bg-surface)] border-[var(--border-subtle)]'
        }`}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-heading font-bold text-[var(--text-muted)] uppercase tracking-wider">
              Pending Verification
            </span>
            <div className={`p-2 rounded-xl border ${
              metrics.pendingCount > 0
                ? 'bg-amber-500/15 border-amber-500/30 text-amber-600 dark:text-amber-400'
                : 'bg-zinc-500/10 border-zinc-500/20 text-[var(--text-muted)]'
            }`}>
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-heading font-extrabold font-mono text-amber-600 dark:text-amber-400 mt-2">
            {metrics.pendingCount} <span className="text-xs font-normal text-[var(--text-muted)] font-sans">slips (₹{metrics.pendingAmount.toLocaleString('en-IN')})</span>
          </p>
          <p className="text-[10px] text-[var(--text-muted)] mt-1">
            {metrics.pendingCount > 0 ? 'Submitted by colleges awaiting review' : 'All submitted payments verified'}
          </p>
        </Card>

        {/* Card 3: Fine Payments Submitted */}
        <Card className="p-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] [box-shadow:var(--shadow-card),var(--glass-highlight)] rounded-2xl relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-heading font-bold text-[var(--text-muted)] uppercase tracking-wider">
              Fines Collected
            </span>
            <div className="p-2 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-600 dark:text-purple-400">
              <Receipt className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-heading font-extrabold font-mono text-[var(--text-primary)] mt-2">
            ₹{metrics.finePaidAmount.toLocaleString('en-IN')}
          </p>
          <p className="text-[10px] text-[var(--text-muted)] mt-1 font-mono">
            {metrics.finePaidCount} late / super fine settlements
          </p>
        </Card>

        {/* Card 4: Replacement Fees Submitted */}
        <Card className="p-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] [box-shadow:var(--shadow-card),var(--glass-highlight)] rounded-2xl relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-heading font-bold text-[var(--text-muted)] uppercase tracking-wider">
              Replacement Fees (₹100)
            </span>
            <div className="p-2 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400">
              <UserPlus className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-heading font-extrabold font-mono text-[var(--text-primary)] mt-2">
            ₹{metrics.replacementPaidAmount.toLocaleString('en-IN')}
          </p>
          <p className="text-[10px] text-[var(--text-muted)] mt-1 font-mono">
            {metrics.replacementPaidCount} substitutions paid
          </p>
        </Card>
      </div>

      {/* 3. Category Filter Switcher & Search Bar */}
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2 flex-wrap gap-3">
        <div className="flex items-center gap-1.5 p-1 bg-[var(--bg-subtle)] rounded-xl border border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => setActiveCategory('all')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-heading font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeCategory === 'all'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs border border-[var(--border-medium)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Receipt className="w-3.5 h-3.5 text-emerald-600" />
            <span>All Paid by Colleges</span>
            <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-bold">
              {allSubmittedPayments.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveCategory('fines')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-heading font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeCategory === 'fines'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs border border-[var(--border-medium)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Coins className="w-3.5 h-3.5 text-amber-500" />
            <span>Fines Paid</span>
            <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-amber-500/15 text-amber-700 dark:text-amber-400 font-bold">
              {allSubmittedPayments.filter(p => (p.paymentReason || '').toLowerCase() !== 'replacement').length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveCategory('replacements')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-heading font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeCategory === 'replacements'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs border border-[var(--border-medium)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5 text-blue-500" />
            <span>Replacement Fees Paid</span>
            <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-blue-500/15 text-blue-700 dark:text-blue-400 font-bold">
              {allSubmittedPayments.filter(p => p.paymentReason === 'replacement').length}
            </span>
          </button>
        </div>

        {/* Search & Status Filters */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search ref, college, event..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full text-xs pl-8 pr-3 py-1.5 rounded-xl border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)] focus:outline-hidden focus:ring-1 focus:ring-[var(--f-saffron)]"
            />
          </div>

          <select
            value={selectedCollegeAffl}
            onChange={e => setSelectedCollegeAffl(e.target.value === 'all' ? 'all' : Number(e.target.value))}
            className="text-xs py-1.5 px-2.5 rounded-xl border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)] max-w-[170px]"
          >
            <option value="all">All Institutions</option>
            {colleges.map(c => (
              <option key={c.affl_no} value={c.affl_no}>
                #{c.affl_no} {c.name.slice(0, 20)}...
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value as any)}
            className="text-xs py-1.5 px-2.5 rounded-xl border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending Review</option>
            <option value="verified">Verified Paid</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
      </div>

      {/* 3.5. OUTSTANDING MANUAL / ADMINISTRATIVE FINES */}
      {collegesWithManualFine.length > 0 && (
        <Card className="border border-rose-500/30 bg-rose-500/[0.03] [box-shadow:var(--shadow-card),var(--glass-highlight)] rounded-2xl overflow-hidden">
          <CardHeader className="pb-2.5 border-b border-rose-500/20 flex flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-400">
                <ShieldAlert className="w-4 h-4" />
              </div>
              <div>
                <CardTitle className="font-heading font-bold text-sm text-[var(--text-primary)] flex items-center gap-2">
                  <span>Outstanding Manual / Administrative Fines</span>
                  <Badge className="bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 font-mono text-[10px]">
                    {collegesWithManualFine.length} College{collegesWithManualFine.length > 1 ? 's' : ''}
                  </Badge>
                </CardTitle>
                <CardDescription className="text-xs text-[var(--text-muted)] font-sans">
                  Active institutional penalties applied by administration that are still unpaid or unwaived.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0 divide-y divide-rose-500/15">
            {collegesWithManualFine.map(col => {
              const amt = Number(col.manual_fine_amount) || 0;
              const isWaiving = actionInProgressId === `manual_${col.affl_no}`;
              return (
                <div
                  key={col.affl_no}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-rose-500/[0.03] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 font-mono text-[11px] font-bold">
                        #{col.affl_no}
                      </span>
                      <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                        {col.name}
                      </span>
                      <span className="text-xs font-mono font-black text-rose-600 dark:text-rose-400">
                        ₹{amt.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                      Reason: {col.fine_reason || 'Administrative Committee Penalty'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => {
                        setRecordAfflNo(Number(col.affl_no));
                        setRecordReason('manual_fine');
                        setRecordAmount(String(amt));
                        setRecordNotes(col.fine_reason || 'Administrative Penalty');
                        setIsRecordModalOpen(true);
                      }}
                      className="h-7 px-2.5 text-[11px] font-semibold border-emerald-500/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 cursor-pointer"
                    >
                      <CreditCard className="w-3 h-3 mr-1" />
                      Record Settlement
                    </Button>
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={isWaiving}
                      onClick={() => handleWaiveManualFine(Number(col.affl_no))}
                      className="h-7 px-2.5 text-[11px] font-semibold border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    >
                      {isWaiving ? (
                        <Loader2 className="w-3 h-3 animate-spin mr-1" />
                      ) : (
                        <Check className="w-3 h-3 mr-1" />
                      )}
                      Waive
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* 4. MAIN PAYMENTS TABLE (Showing ONLY paid / submitted by colleges) */}
      <Card className="[box-shadow:var(--shadow-card),var(--glass-highlight)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl overflow-hidden">
        <CardHeader className="pb-3 border-b border-[var(--border-subtle)]/60 flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle className="font-heading font-bold text-base text-[var(--text-primary)]">
              Payments &amp; Receipts Submitted by Colleges ({filteredPayments.length})
            </CardTitle>
            <CardDescription className="text-xs text-[var(--text-muted)] font-sans">
              All online Razorpay settlements, uploaded payment slips, and fees submitted by college teams.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table className="min-w-[850px]">
            <TableHeader className="bg-[var(--bg-subtle)]">
              <TableRow>
                <TableHead className="font-heading font-bold text-xs text-[var(--text-secondary)]">Date &amp; Time</TableHead>
                <TableHead className="font-heading font-bold text-xs text-[var(--text-secondary)]">Institution</TableHead>
                <TableHead className="font-heading font-bold text-xs text-[var(--text-secondary)]">Payment Purpose</TableHead>
                <TableHead className="font-heading font-bold text-xs text-[var(--text-secondary)]">Amount</TableHead>
                <TableHead className="font-heading font-bold text-xs text-[var(--text-secondary)]">Reference / Mode</TableHead>
                <TableHead className="font-heading font-bold text-xs text-[var(--text-secondary)]">Allocated Event / Student</TableHead>
                <TableHead className="font-heading font-bold text-xs text-[var(--text-secondary)] text-center">Receipt</TableHead>
                <TableHead className="font-heading font-bold text-xs text-[var(--text-secondary)]">Status</TableHead>
                <TableHead className="text-right font-heading font-bold text-xs text-[var(--text-secondary)]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && allSubmittedPayments.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-16 text-xs text-[var(--text-muted)] font-sans">
                    <Loader2 className="w-8 h-8 animate-spin text-emerald-600 mx-auto mb-2" />
                    <span className="font-semibold text-[var(--text-primary)]">Querying payments directly from database...</span>
                    <p className="text-[10px] text-[var(--text-muted)] mt-1 font-mono">Connecting to live PostgreSQL ledger</p>
                  </TableCell>
                </TableRow>
              ) : filteredPayments.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-12 text-xs text-[var(--text-muted)] font-sans">
                    <Receipt className="w-8 h-8 opacity-40 text-emerald-500 mx-auto mb-2" />
                    No payments found matching the current filters.
                  </TableCell>
                </TableRow>
              ) : (
                filteredPayments.map(item => {
                  const isProcessing = actionInProgressId === item.id;

                  // Late registrations of this college for allocation dropdown
                  const collegeLateEntries = lateRegistrations.filter(
                    r => Number(r.college_affl_no) === item.collegeAfflNo && !r.is_paid && !r.is_waived
                  );

                  return (
                    <React.Fragment key={`${item.source}-${item.id}`}>
                      <TableRow className="hover:bg-[var(--bg-hover)] transition-colors">
                        {/* 1. Date */}
                        <TableCell className="font-mono text-[11px] text-[var(--text-secondary)] whitespace-nowrap">
                          {item.createdAt ? formatIstDisplay(item.createdAt) : '—'}
                        </TableCell>

                        {/* 2. Institution */}
                        <TableCell>
                          <div className="font-heading font-bold text-xs text-[var(--text-primary)]">
                            {item.collegeName}
                          </div>
                          <span className="text-[10px] text-[var(--text-muted)] font-mono">
                            Affl #{item.collegeAfflNo} {item.collegePlace ? `• ${item.collegePlace}` : ''}
                          </span>
                        </TableCell>

                        {/* 3. Purpose */}
                        <TableCell>
                          <Badge
                            className={`text-[10px] font-mono font-bold capitalize ${
                              item.paymentReason === 'replacement'
                                ? 'bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-500/30'
                                : item.paymentReason === 'appeal'
                                ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-400 border border-indigo-500/30'
                                : item.paymentReason === 'super_fine'
                                ? 'bg-purple-500/15 text-purple-700 dark:text-purple-400 border border-purple-500/30'
                                : item.paymentReason === 'late_fine'
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                                : item.paymentReason === 'manual_fine'
                                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30'
                                : 'bg-zinc-500/15 text-[var(--text-secondary)] border border-zinc-500/30'
                            }`}
                          >
                            {item.paymentReason.replace(/_/g, ' ')}
                          </Badge>
                        </TableCell>

                        {/* 4. Amount */}
                        <TableCell className="font-mono font-extrabold text-sm text-[var(--text-primary)] whitespace-nowrap">
                          ₹{item.amount.toLocaleString('en-IN')}
                        </TableCell>

                        {/* 5. Reference & Mode */}
                        <TableCell className="text-[11px]">
                          <div className="font-mono text-[var(--text-primary)] font-semibold truncate max-w-[150px]" title={item.referenceId}>
                            {item.referenceId}
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)] uppercase font-mono">
                            {item.paymentMethod}
                          </div>
                        </TableCell>

                        {/* 6. Allocated Event / Student */}
                        <TableCell className="text-xs">
                          {item.itemCode || item.itemName ? (
                            <div className="space-y-0.5">
                              <div className="font-semibold text-xs text-[var(--text-primary)] flex items-center gap-1.5">
                                <span className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                  {item.itemCode || `ITM-${item.itemId}`}
                                </span>
                                <span className="truncate max-w-[150px] font-medium text-[var(--text-primary)]" title={item.itemName || undefined}>
                                  {item.itemName}
                                </span>
                              </div>
                              {item.studentName ? (
                                <div className="text-[10px] text-[var(--text-muted)] truncate max-w-[150px]">
                                  {item.studentName}
                                </div>
                              ) : item.status === 'verified' ? (
                                <div className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                                  <span>Settled</span>
                                </div>
                              ) : null}
                            </div>
                          ) : item.studentName ? (
                            <div className="font-medium text-xs text-[var(--text-primary)] truncate max-w-[140px]" title={item.studentName}>
                              {item.studentName}
                            </div>
                          ) : (
                            <span className="text-[var(--text-muted)] italic text-[11px]">
                              {item.paymentReason === 'replacement' ? 'Student Replacement' : 'Late Fine Settlement'}
                            </span>
                          )}
                        </TableCell>

                        {/* 7. Receipt Preview */}
                        <TableCell className="text-center whitespace-nowrap">
                          {item.receiptUrl ? (
                            <div className="flex flex-col items-center gap-1.5 py-1">
                              {isPdfUrl(item.receiptUrl) ? (
                                <button
                                  type="button"
                                  onClick={() => setExpandedReceiptId(expandedReceiptId === item.id ? null : item.id)}
                                  className="group relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 font-semibold text-xs shadow-xs transition-all cursor-pointer"
                                  title="Click to preview PDF receipt inline"
                                >
                                  <FileText className="w-3.5 h-3.5 text-red-500 shrink-0" />
                                  <span className="font-mono text-[10px] font-bold">PDF Slip</span>
                                  <Eye className="w-3 h-3 opacity-60 group-hover:opacity-100" />
                                </button>
                              ) : (
                                <div
                                  className="relative group cursor-pointer"
                                  onClick={() => setExpandedReceiptId(expandedReceiptId === item.id ? null : item.id)}
                                  title="Click to view receipt preview"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={item.receiptUrl}
                                    alt="Payment Receipt"
                                    className="w-12 h-12 object-cover rounded-lg border border-[var(--border-medium)] shadow-xs hover:border-[var(--f-saffron)] transition-all group-hover:scale-105"
                                  />
                                  <div className="absolute inset-0 bg-black/35 rounded-lg opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                    <Eye className="w-4 h-4 text-white" />
                                  </div>
                                </div>
                              )}

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setExpandedReceiptId(expandedReceiptId === item.id ? null : item.id)}
                                  className="text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                                >
                                  {expandedReceiptId === item.id ? 'Hide' : 'Show Slip'}
                                </button>
                                <span className="text-[10px] text-[var(--text-muted)]">•</span>
                                <a
                                  href={item.receiptUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:underline flex items-center gap-0.5"
                                  title="Open in new window"
                                >
                                  <span>Open ↗</span>
                                </a>
                              </div>
                            </div>
                          ) : (
                            <span className="text-[10px] text-[var(--text-muted)] italic font-mono">—</span>
                          )}
                        </TableCell>

                        {/* 8. Status */}
                        <TableCell>
                          <Badge
                            className={`text-[10px] font-bold font-mono ${
                              item.status === 'verified'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                                : item.status === 'rejected'
                                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30'
                                : 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                            }`}
                          >
                            {item.status === 'verified' && <CheckCircle2 className="w-2.5 h-2.5 mr-1 inline" />}
                            {item.status}
                          </Badge>
                        </TableCell>

                        {/* 9. Actions */}
                        <TableCell className="text-right whitespace-nowrap">
                          {item.status === 'pending' ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                size="xs"
                                disabled={isProcessing}
                                onClick={() => handleVerifyPayment(item)}
                                className="h-7 px-2.5 text-xs font-heading font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                              >
                                {isProcessing ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Verify'}
                              </Button>
                              <Button
                                size="xs"
                                variant="ghost"
                                disabled={isProcessing}
                                onClick={() => handleRejectPayment(item)}
                                className="h-7 px-2 text-xs text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                              >
                                Reject
                              </Button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-mono font-semibold">
                              ✓ Verified
                            </span>
                          )}
                        </TableCell>
                      </TableRow>

                      {/* Inline Expanded Receipt View */}
                      {expandedReceiptId === item.id && item.receiptUrl && (
                        <TableRow className="bg-[var(--bg-subtle)]/80 border-y-2 border-emerald-500/30">
                          <TableCell colSpan={9} className="p-4">
                            <div className="flex flex-col lg:flex-row gap-5 items-start bg-[var(--bg-surface)] p-4 rounded-2xl border border-[var(--border-subtle)] shadow-xs">
                              {/* Receipt Visualizer */}
                              <div className="flex-1 w-full max-w-2xl space-y-2">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    <Receipt className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                                    <span className="text-xs font-heading font-bold text-[var(--text-primary)]">
                                      Receipt Proof — {item.collegeName} (₹{item.amount.toLocaleString('en-IN')})
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <Button
                                      size="xs"
                                      variant="outline"
                                      onClick={() => {
                                        setPreviewReceiptUrl(item.receiptUrl || null);
                                        setPreviewReceiptTitle(`Receipt - ${item.collegeName} (₹${item.amount})`);
                                      }}
                                      className="h-6 text-[11px] gap-1 cursor-pointer"
                                    >
                                      <Eye className="w-3 h-3" />
                                      <span>Modal View</span>
                                    </Button>
                                    <a
                                      href={item.receiptUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors"
                                    >
                                      <ExternalLink className="w-3 h-3" />
                                      <span>Full Tab</span>
                                    </a>
                                  </div>
                                </div>

                                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2 flex items-center justify-center overflow-hidden">
                                  {isPdfUrl(item.receiptUrl) ? (
                                    <iframe
                                      src={item.receiptUrl}
                                      title="Receipt PDF"
                                      className="w-full h-[450px] rounded-lg border border-[var(--border-subtle)] bg-white"
                                    />
                                  ) : (
                                    /* eslint-disable-next-line @next/next/no-img-element */
                                    <img
                                      src={item.receiptUrl}
                                      alt="Receipt Preview"
                                      className="max-h-[460px] w-auto max-w-full object-contain rounded-lg shadow-xs"
                                    />
                                  )}
                                </div>
                              </div>

                              {/* Transaction Summary & Quick Action Card */}
                              <div className="w-full lg:w-72 space-y-3 shrink-0 p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 text-xs">
                                <h4 className="font-heading font-bold text-xs text-[var(--text-primary)] uppercase tracking-wider">
                                  Transaction Details
                                </h4>
                                <div className="space-y-1.5 text-[11px]">
                                  <div className="flex justify-between">
                                    <span className="text-[var(--text-muted)]">Institution:</span>
                                    <span className="font-semibold text-[var(--text-primary)]">#{item.collegeAfflNo} {item.collegeName}</span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className="text-[var(--text-muted)]">Purpose:</span>
                                    <span className="font-mono font-bold capitalize">{item.paymentReason.replace(/_/g, ' ')}</span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className="text-[var(--text-muted)]">Amount:</span>
                                    <span className="font-mono font-extrabold text-emerald-600 dark:text-emerald-400 text-sm">₹{item.amount.toLocaleString('en-IN')}</span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className="text-[var(--text-muted)]">Reference:</span>
                                    <span className="font-mono text-[10px] truncate max-w-[150px]" title={item.referenceId}>{item.referenceId}</span>
                                  </div>
                                  {item.notes && (
                                    <div className="pt-1 border-t border-[var(--border-subtle)]">
                                      <span className="text-[var(--text-muted)] block text-[10px]">Notes:</span>
                                      <p className="text-[11px] text-[var(--text-secondary)] italic">{item.notes}</p>
                                    </div>
                                  )}
                                </div>

                                {/* Quick Actions */}
                                {item.status === 'pending' ? (
                                  <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center gap-2">
                                    <Button
                                      size="sm"
                                      disabled={isProcessing}
                                      onClick={() => handleVerifyPayment(item)}
                                      className="flex-1 h-8 text-xs font-heading font-bold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                                    >
                                      {isProcessing ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : <CheckCircle2 className="w-3.5 h-3.5 mr-1" />}
                                      Verify &amp; Clear
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      disabled={isProcessing}
                                      onClick={() => handleRejectPayment(item)}
                                      className="h-8 text-xs text-rose-500 hover:bg-rose-500/10 border-rose-500/30 cursor-pointer"
                                    >
                                      Reject
                                    </Button>
                                  </div>
                                ) : (
                                  <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 font-mono text-[11px] font-bold flex items-center justify-center gap-1.5">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Settlement Verified</span>
                                  </div>
                                )}
                              </div>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* --- MODAL 1: RECORD OFFLINE SETTLEMENT --- */}
      <Modal
        isOpen={isRecordModalOpen}
        onClose={() => setIsRecordModalOpen(false)}
        title="Record Offline Fee Settlement"
        description="Record cash, bank transfer, UPI, or demand draft payments received directly by administration."
        maxWidth="lg"
      >
        <form onSubmit={handleSubmitOfflinePayment} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* College Selection */}
            <div>
              <label className="block text-xs font-heading font-bold text-[var(--text-secondary)] mb-1">
                Institution <span className="text-rose-500">*</span>
              </label>
              <select
                required
                value={recordAfflNo}
                onChange={e => {
                  const affl = Number(e.target.value);
                  setRecordAfflNo(affl);
                  if (recordReason === 'replacement') {
                    setRecordAmount('100');
                  } else if (recordReason === 'appeal') {
                    setRecordAmount('500');
                  } else {
                    const summary = festService.getCollegeFineSummary(affl);
                    if (summary.netFine > 0) setRecordAmount(String(summary.netFine));
                  }
                }}
                className="w-full text-xs py-2 px-3 rounded-xl border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
              >
                <option value="">Select College...</option>
                {colleges.map(c => (
                  <option key={c.affl_no} value={c.affl_no}>
                    #{c.affl_no} - {c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Payment Reason */}
            <div>
              <label className="block text-xs font-heading font-bold text-[var(--text-secondary)] mb-1">
                Payment Reason <span className="text-rose-500">*</span>
              </label>
              <select
                required
                value={recordReason}
                onChange={e => {
                  setRecordReason(e.target.value);
                  if (e.target.value === 'replacement') setRecordAmount('100');
                  if (e.target.value === 'appeal') setRecordAmount('500');
                }}
                className="w-full text-xs py-2 px-3 rounded-xl border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
              >
                <option value="late_fine">Late Registration Fine</option>
                <option value="super_fine">Super Fine</option>
                <option value="replacement">Participant Replacement Fee (₹100)</option>
                <option value="manual_fine">Manual / Disciplinary Fine</option>
                <option value="appeal">Official Stage Appeal Fee (₹500)</option>
                <option value="general">General Settlement</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Amount */}
            <div>
              <label className="block text-xs font-heading font-bold text-[var(--text-secondary)] mb-1">
                Amount (₹) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                required
                min={1}
                placeholder="e.g. 500"
                value={recordAmount}
                onChange={e => setRecordAmount(e.target.value)}
                className="w-full text-xs py-2 px-3 rounded-xl border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-mono font-bold"
              />
            </div>

            {/* Payment Method */}
            <div>
              <label className="block text-xs font-heading font-bold text-[var(--text-secondary)] mb-1">
                Settlement Mode
              </label>
              <select
                value={recordMethod}
                onChange={e => setRecordMethod(e.target.value)}
                className="w-full text-xs py-2 px-3 rounded-xl border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
              >
                <option value="cash">Cash (Direct Collection)</option>
                <option value="bank_transfer">Bank Transfer / NEFT / IMPS</option>
                <option value="upi">UPI / QR Code</option>
                <option value="demand_draft">Demand Draft (DD)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Target Event (Optional) */}
            <div>
              <label className="block text-xs font-heading font-bold text-[var(--text-secondary)] mb-1">
                Allocated Event (Optional)
              </label>
              <select
                value={recordItemId}
                onChange={e => setRecordItemId(e.target.value ? Number(e.target.value) : '')}
                className="w-full text-xs py-2 px-3 rounded-xl border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
              >
                <option value="">General (No specific event)</option>
                {items.map(i => (
                  <option key={i.item_id || i.id} value={i.item_id || i.id}>
                    {i.item_code || i.code} - {i.name_eng || i.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Transaction Ref / Receipt No */}
            <div>
              <label className="block text-xs font-heading font-bold text-[var(--text-secondary)] mb-1">
                Bank Ref / UTR / Cash Slip #
              </label>
              <input
                type="text"
                placeholder="e.g. UTR12345678 or Cash Slip #42"
                value={recordRefId}
                onChange={e => setRecordRefId(e.target.value)}
                className="w-full text-xs py-2 px-3 rounded-xl border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-mono"
              />
            </div>
          </div>

          {/* Receipt Proof Upload or URL */}
          <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 space-y-2">
            <label className="block text-xs font-heading font-bold text-[var(--text-secondary)]">
              Attach Bank Slip / Screenshot (Optional)
            </label>
            <div className="flex items-center gap-3 flex-wrap">
              <input
                type="file"
                accept="image/*,application/pdf"
                onChange={e => setRecordFile(e.target.files?.[0] || null)}
                className="text-xs text-[var(--text-secondary)] file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-emerald-600 file:text-white hover:file:bg-emerald-700 cursor-pointer"
              />
              <span className="text-[10px] text-[var(--text-muted)]">OR</span>
              <input
                type="url"
                placeholder="Direct Receipt URL (https://...)"
                value={recordReceiptUrl}
                onChange={e => setRecordReceiptUrl(e.target.value)}
                className="flex-1 min-w-[180px] text-xs py-1.5 px-2.5 rounded-lg border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-heading font-bold text-[var(--text-secondary)] mb-1">
              Admin Notes / Remarks
            </label>
            <textarea
              rows={2}
              placeholder="e.g. Received from Coordinator at Finance Counter"
              value={recordNotes}
              onChange={e => setRecordNotes(e.target.value)}
              className="w-full text-xs py-2 px-3 rounded-xl border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)] resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsRecordModalOpen(false)}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmittingRecord}
              className="text-xs font-heading font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {isSubmittingRecord ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />
                  Recording...
                </>
              ) : (
                'Confirm & Verify Settlement'
              )}
            </Button>
          </div>
        </form>
      </Modal>

      {/* --- MODAL 2: RECEIPT PREVIEW MODAL --- */}
      <Modal
        isOpen={Boolean(previewReceiptUrl)}
        onClose={() => setPreviewReceiptUrl(null)}
        title={previewReceiptTitle}
        description="Uploaded proof of payment submitted by institution."
        maxWidth="3xl"
      >
        <div className="space-y-4">
          {previewReceiptUrl && (
            <div className="p-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] flex flex-col items-center justify-center min-h-[350px] max-h-[620px] overflow-auto">
              {isPdfUrl(previewReceiptUrl) ? (
                <div className="w-full h-[520px] rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-white">
                  <iframe
                    src={previewReceiptUrl}
                    title="Receipt Document"
                    className="w-full h-full"
                  />
                </div>
              ) : (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={previewReceiptUrl}
                  alt="Receipt Document"
                  className="max-h-[520px] max-w-full object-contain rounded-xl shadow-md"
                />
              )}
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
            <a
              href={previewReceiptUrl || '#'}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open Original in New Tab
            </a>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setPreviewReceiptUrl(null)}
              className="text-xs"
            >
              Close
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
