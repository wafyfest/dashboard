'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { College, Item, Student, CollegePayment, LateRegistration } from '@/lib/types/fest';
import { festService } from '@/lib/services/festService';
import { useFest } from '@/lib/context/FestContext';
import { formatIstDisplay } from '@/lib/utils/istDate';
import { findStudentByIdentifier } from '@/lib/utils/studentIdentity';
import { CollegePaymentModal } from '@/components/college/CollegePaymentModal';
import { PaymentReasonCode } from '@/lib/utils/razorpayUrl';
import {
  CreditCard,
  AlertTriangle,
  CheckCircle2,
  Receipt,
  RotateCcw,
  ExternalLink,
  ShieldAlert,
  Search,
  ArrowRight,
  Clock,
  Send,
  HelpCircle,
  Download,
  Printer,
  Lock,
  Upload,
  FileCheck,
  Loader2,
  Eye
} from 'lucide-react';

interface CollegePaymentsTabProps {
  college?: College;
  allItems?: Item[];
  students?: Student[];
  onRefresh?: () => void;
  onNavigateTab?: (tabId: string) => void;
}

export function CollegePaymentsTab({
  college,
  allItems = [],
  students = [],
  onRefresh,
  onNavigateTab
}: CollegePaymentsTabProps) {
  const { refreshKey, timeTick, triggerRefresh, festSettings } = useFest();
  const afflNo = college?.affl_no || college?.affiliation_no;
  const numAffl = Number(afflNo);
  const isFinePaymentBlocked = Boolean(festSettings?.fine_payment_blocked);

  const [activeSubTab, setActiveSubTab] = useState<'pending' | 'history' | 'submit'>('pending');
  const [historySearch, setHistorySearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'verified' | 'pending' | 'rejected'>('all');

  // Manual payment submission form state
  const [manualPayId, setManualPayId] = useState('');
  const [manualPayAmount, setManualPayAmount] = useState('');
  const [manualPayReason, setManualPayReason] = useState('late_fine');
  const [manualReceiptUrl, setManualReceiptUrl] = useState('');
  const [manualUploadedFileName, setManualUploadedFileName] = useState('');
  const [isUploadingManualFile, setIsUploadingManualFile] = useState(false);
  const [manualPayNotes, setManualPayNotes] = useState('');
  const [isSubmittingManual, setIsSubmittingManual] = useState(false);
  const [manualSubmitSuccess, setManualSubmitSuccess] = useState(false);
  const [manualSubmitError, setManualSubmitError] = useState('');

  // Payment modal state
  const [paymentModalData, setPaymentModalData] = useState<{
    isOpen: boolean;
    amount: number;
    reasonCode: PaymentReasonCode;
    reasonLabel: string;
    itemId?: number;
    itemCode?: string;
    itemName?: string;
    appealId?: string;
  } | null>(null);

  // Prefetch payments on mount or when college changes
  const [paymentsList, setPaymentsList] = useState<CollegePayment[]>([]);

  useEffect(() => {
    if (numAffl && !isNaN(numAffl)) {
      festService.fetchCollegePayments(numAffl).then(res => {
        if (res && res.length > 0) setPaymentsList(res);
      });
      festService.fetchLateRegistrationsForCollege(numAffl);
    }
  }, [numAffl, refreshKey]);

  // Reactive Fine Summary
  const fineSummary = useMemo(() => {
    if (!numAffl || isNaN(numAffl)) {
      return {
        totalAutoFine: 0,
        paidAutoFine: 0,
        waivedAutoFine: 0,
        pendingAutoFine: 0,
        totalAppealFine: 0,
        paidAppealFine: 0,
        waivedAppealFine: 0,
        pendingAppealFine: 0,
        manualFine: 0,
        manualFineReason: '',
        netFine: 0,
        hasActiveFine: false,
      };
    }
    return festService.getCollegeFineSummary(numAffl);
  }, [numAffl, refreshKey, timeTick]);

  // Reactive Late Registrations for this College
  const lateRegistrations = useMemo(() => {
    if (!numAffl || isNaN(numAffl)) return [];
    return festService.getLateRegistrations(numAffl);
  }, [numAffl, refreshKey, timeTick]);

  // Group late entries into pending vs settled (paid/waived)
  const pendingLateEntries = useMemo(() => {
    return lateRegistrations.filter(r => !r.is_waived && !r.is_paid);
  }, [lateRegistrations]);

  const settledLateEntries = useMemo(() => {
    return lateRegistrations.filter(r => Boolean(r.is_waived || r.is_paid));
  }, [lateRegistrations]);

  // Reactive Appeals for this College
  const collegeAppeals = useMemo(() => {
    if (!numAffl || isNaN(numAffl)) return [];
    return festService.getAppeals(numAffl);
  }, [numAffl, refreshKey, timeTick]);

  const pendingAppealEntries = useMemo(() => {
    return collegeAppeals.filter(a => !a.is_waived && !a.is_paid);
  }, [collegeAppeals]);

  const settledAppealEntries = useMemo(() => {
    return collegeAppeals.filter(a => Boolean(a.is_waived || a.is_paid));
  }, [collegeAppeals]);

  // Reactive Payments Ledger (prioritizes fresh server fetch)
  const payments = useMemo(() => {
    if (!numAffl || isNaN(numAffl)) return [];
    if (paymentsList && paymentsList.length > 0) return paymentsList;
    return festService.getCollegePayments(numAffl);
  }, [numAffl, refreshKey, paymentsList]);

  // Pending payments awaiting verification (excluding replacement fees for fine offset)
  const pendingPayments = useMemo(() => {
    return payments.filter(p => p.status === 'pending');
  }, [payments]);

  const pendingFinePayments = useMemo(() => {
    return pendingPayments.filter(p => (p.payment_reason || '').toLowerCase() !== 'replacement');
  }, [pendingPayments]);

  const totalPendingAmount = useMemo(() => {
    return pendingFinePayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
  }, [pendingFinePayments]);

  // Pending payment for manual fine
  const pendingManualPayment = useMemo(() => {
    return pendingPayments.find(p =>
      p.payment_reason === 'manual_fine' ||
      (p.payment_reason as string) === 'manual' ||
      (p.payment_reason as string) === 'admin'
    );
  }, [pendingPayments]);

  // Lookup map for pending payments matching item_id or allocated_to_item_id (non-appeal)
  const itemPendingPaymentMap = useMemo(() => {
    const map = new Map<number, CollegePayment>();
    for (const p of pendingFinePayments) {
      if ((p.payment_reason || '').toLowerCase() === 'appeal') continue;
      const targetId = Number(p.allocated_to_item_id || p.item_id);
      if (targetId && !map.has(targetId)) {
        map.set(targetId, p);
      }
    }
    return map;
  }, [pendingFinePayments]);

  // Lookup for pending appeal payments
  const appealPendingPaymentList = useMemo(() => {
    return pendingFinePayments.filter(p => (p.payment_reason || '').toLowerCase() === 'appeal');
  }, [pendingFinePayments]);

  // Pending payments not tied to a specific item/appeal (bulk / general / late fines)
  const generalPendingPayments = useMemo(() => {
    return pendingFinePayments.filter(p =>
      !p.allocated_to_item_id &&
      !p.item_id &&
      !p.appeal_id &&
      ['late_fine', 'super_fine', 'late', 'super', 'all', 'general'].includes(p.payment_reason?.toLowerCase() || '')
    );
  }, [pendingFinePayments]);

  const totalGeneralPendingFineAmount = useMemo(() => {
    return generalPendingPayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
  }, [generalPendingPayments]);

  // Computed status for each pending late entry
  const lateEntriesWithPaymentStatus = useMemo(() => {
    let pool = totalGeneralPendingFineAmount;
    return pendingLateEntries.map(reg => {
      const itmId = Number(reg.item_id);
      const fineAmt = Number(reg.fine_amount) || (reg.fine_tier === 'super_fine' ? 1000 : 500);
      const explicitPayment = itemPendingPaymentMap.get(itmId);
      if (explicitPayment) {
        return { reg, fineAmt, pendingPayment: explicitPayment, isCovered: true };
      }
      if (pool >= fineAmt && generalPendingPayments.length > 0) {
        pool -= fineAmt;
        return { reg, fineAmt, pendingPayment: generalPendingPayments[0], isCovered: true };
      }
      return { reg, fineAmt, pendingPayment: null, isCovered: false };
    });
  }, [pendingLateEntries, itemPendingPaymentMap, totalGeneralPendingFineAmount, generalPendingPayments]);

  const unsubmittedLateEntries = useMemo(() => {
    return lateEntriesWithPaymentStatus.filter(e => !e.isCovered);
  }, [lateEntriesWithPaymentStatus]);

  // Computed status for each pending appeal
  const appealsWithPaymentStatus = useMemo(() => {
    const usedPaymentIds = new Set<string>();
    const bulkPayments = pendingFinePayments.filter(p =>
      !p.appeal_id && ['all', 'general'].includes((p.payment_reason || '').toLowerCase())
    );
    let generalPool = Math.max(0, totalGeneralPendingFineAmount - pendingLateEntries.reduce((s, r) => s + (Number(r.fine_amount) || 0), 0));

    return pendingAppealEntries.map(ap => {
      const feeAmt = Number(ap.fee_amount) > 0 ? Number(ap.fee_amount) : 500;
      const byAppealId = appealPendingPaymentList.find(p => p.appeal_id === ap.id);
      if (byAppealId) {
        usedPaymentIds.add(byAppealId.id);
        return { appeal: ap, feeAmt, pendingPayment: byAppealId, isCovered: true };
      }
      const byItem = appealPendingPaymentList.find(
        p => !usedPaymentIds.has(p.id) && !p.appeal_id && (Number(p.item_id) === Number(ap.item_id) || !p.item_id)
      );
      if (byItem) {
        usedPaymentIds.add(byItem.id);
        return { appeal: ap, feeAmt, pendingPayment: byItem, isCovered: true };
      }
      if (generalPool >= feeAmt && bulkPayments.length > 0) {
        generalPool -= feeAmt;
        return { appeal: ap, feeAmt, pendingPayment: bulkPayments[0], isCovered: true };
      }
      return { appeal: ap, feeAmt, pendingPayment: null, isCovered: false };
    });
  }, [pendingAppealEntries, appealPendingPaymentList, pendingFinePayments, totalGeneralPendingFineAmount, pendingLateEntries]);

  const unsubmittedAppealEntries = useMemo(() => {
    return appealsWithPaymentStatus.filter(e => !e.isCovered);
  }, [appealsWithPaymentStatus]);

  // Net remaining unpaid fine amount that has NOT been submitted for verification yet
  const unsubmittedFineAmount = useMemo(() => {
    const totalGrossLateFines = pendingLateEntries.reduce((sum, e) =>
      sum + (Number(e.fine_amount) || (e.fine_tier === 'super_fine' ? 1000 : 500)),
      0
    );
    const totalGrossAppealFees = pendingAppealEntries.reduce((sum, a) =>
      sum + (Number(a.fee_amount) > 0 ? Number(a.fee_amount) : 500),
      0
    );
    const unsubmittedManual = pendingManualPayment ? 0 : Number(fineSummary.manualFine || 0);
    const grossTotal = totalGrossLateFines + totalGrossAppealFees + unsubmittedManual;

    // Remaining strictly excludes any already submitted pending fine/appeal payments
    return Math.max(0, grossTotal - totalPendingAmount);
  }, [pendingLateEntries, pendingAppealEntries, pendingManualPayment, fineSummary.manualFine, totalPendingAmount]);

  // Quick lookup maps
  const itemMap = useMemo(() => {
    return new Map(allItems.map(i => [Number(i.item_id || i.id), i]));
  }, [allItems]);

  // Reactive Replacements for this College
  const collegeReplacements = useMemo(() => {
    if (!numAffl || isNaN(numAffl)) return [];
    return festService.getReplacements(numAffl);
  }, [numAffl, refreshKey, timeTick]);

  // Combined Payments (college_payments + paid/submitted replacements)
  const allCollegePayments = useMemo(() => {
    const combined: CollegePayment[] = [...payments];
    const existingRzpIds = new Set(
      payments
        .map(p => p.razorpay_payment_id?.trim().toLowerCase())
        .filter(Boolean)
    );
    const existingPaymentIds = new Set(
      payments.map(p => p.id).filter(Boolean)
    );

    collegeReplacements.forEach(rep => {
      // Include any replacement that has payment details, fee paid, or is verified
      const isPaidOrVerified = rep.payment_status === 'verified' || rep.payment_status === 'paid' || Boolean(rep.razorpay_payment_id || rep.payment_id);
      if (!isPaidOrVerified) return;

      const rzpId = rep.razorpay_payment_id?.trim();
      const payId = rep.payment_id;

      // Avoid duplication if college_payments already tracks this payment
      if (rzpId && existingRzpIds.has(rzpId.toLowerCase())) return;
      if (payId && existingPaymentIds.has(payId)) return;

      const repReg = rep.registration;
      const repItem = repReg ? itemMap.get(Number(repReg.item_id)) : undefined;

      combined.push({
        id: rep.payment_id || `rep-${rep.id}`,
        college_affl_no: numAffl,
        amount: Math.min(100, Number(rep.fee_amount || 100)),
        payment_reason: 'replacement',
        payment_method: 'razorpay',
        razorpay_payment_id: rzpId || 'Replacement Fee',
        receipt_url: rep.receipt_url,
        status: (rep.payment_status === 'verified' || rep.payment_status === 'paid' || rep.status === 'Approved') ? 'verified' : 'pending',
        settled_at: rep.created_at || new Date().toISOString(),
        created_at: rep.created_at || new Date().toISOString(),
        item_id: repReg ? Number(repReg.item_id) : undefined,
        event_code: repItem?.item_code || repItem?.code,
        notes: `Participant Substitution: ${rep.original_student?.name || 'Student'} → ${rep.replacement_student?.name || 'Substitute'} (${rep.reason || 'Medical / Emergency'})`,
      });
    });

    return combined.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
  }, [payments, collegeReplacements, numAffl, itemMap]);

  // Filtered payments list
  const filteredPayments = useMemo(() => {
    return allCollegePayments.filter(p => {
      const matchSearch =
        !historySearch ||
        (p.razorpay_payment_id && p.razorpay_payment_id.toLowerCase().includes(historySearch.toLowerCase())) ||
        (p.tracking_token && p.tracking_token.toLowerCase().includes(historySearch.toLowerCase())) ||
        (p.event_code && p.event_code.toLowerCase().includes(historySearch.toLowerCase())) ||
        (p.notes && p.notes.toLowerCase().includes(historySearch.toLowerCase())) ||
        (p.payment_reason && p.payment_reason.toLowerCase().includes(historySearch.toLowerCase()));

      const matchStatus = statusFilter === 'all' || p.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [allCollegePayments, historySearch, statusFilter]);

  // File upload handler for receipts
  const handleManualFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !numAffl) return;
    setIsUploadingManualFile(true);
    setManualSubmitError('');
    try {
      const res = await festService.uploadReceiptFile(file, numAffl, manualPayId.trim());
      if (res.success && res.url) {
        setManualReceiptUrl(res.url);
        setManualUploadedFileName(file.name);
      } else {
        setManualSubmitError(res.error || 'Failed to upload receipt file.');
      }
    } finally {
      setIsUploadingManualFile(false);
    }
  };

  // Manual payment submit handler
  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!numAffl) return;
    const cleanId = manualPayId.trim();
    const cleanAmt = parseFloat(manualPayAmount);

    if (!cleanId) {
      setManualSubmitError('Please enter a valid Razorpay Payment ID (e.g. pay_...).');
      return;
    }
    if (isNaN(cleanAmt) || cleanAmt <= 0) {
      setManualSubmitError('Please enter a valid payment amount.');
      return;
    }
    if (!manualReceiptUrl.trim() && !manualUploadedFileName) {
      setManualSubmitError('A bank receipt (PDF or screenshot) is required. Please upload the receipt or paste a Drive link before submitting.');
      return;
    }

    setIsSubmittingManual(true);
    setManualSubmitError('');
    try {
      const cleanReceiptUrl = manualReceiptUrl.trim() || undefined;
      const res = await festService.submitCollegePayment({
        collegeAfflNo: numAffl,
        amount: cleanAmt,
        razorpayPaymentId: cleanId,
        paymentReason: manualPayReason,
        receiptUrl: cleanReceiptUrl,
        notes: manualPayNotes ? `Manual submission: ${manualPayNotes}` : 'Manual reference submission from college panel',
      });

      if (res.success) {
        setManualSubmitSuccess(true);
        setManualPayId('');
        setManualPayAmount('');
        setManualReceiptUrl('');
        setManualPayNotes('');
        festService.fetchCollegePayments(numAffl).then(list => {
          if (list && list.length > 0) setPaymentsList(list);
        });
        festService.fetchLateRegistrationsForCollege(numAffl);
        triggerRefresh?.();
        onRefresh?.();
      } else {
        setManualSubmitError(res.error || 'Failed to submit reference. Please check your Payment ID.');
      }
    } catch (err: any) {
      setManualSubmitError(err.message || 'Network error submitting payment reference.');
    } finally {
      setIsSubmittingManual(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. TOP HEADER & SUMMARY METRICS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {/* Net Outstanding Card */}
        <Card className={`border ${fineSummary.netFine > 0 ? 'border-amber-500/50 bg-amber-500/[0.04]' : 'border-emerald-500/30 bg-emerald-500/[0.03]'}`}>
          <CardContent className="p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider font-heading">
                Net Outstanding
              </span>
              {fineSummary.netFine > 0 ? (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-700 dark:text-amber-300">
                  Due Now
                </span>
              ) : (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                  Clear
                </span>
              )}
            </div>
            <div className={`text-2xl font-black font-mono tracking-tight ${fineSummary.netFine > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
              ₹{fineSummary.netFine.toLocaleString('en-IN')}
            </div>
            {fineSummary.netFine > 0 ? (
              unsubmittedFineAmount === 0 ? (
                <div className="mt-2 py-1.5 px-2.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 flex items-center justify-center gap-1.5 text-xs font-bold">
                  <Clock className="w-3.5 h-3.5 animate-pulse text-amber-500" />
                  <span>₹{totalPendingAmount.toLocaleString('en-IN')} Verification Pending</span>
                </div>
              ) : (
                <Button
                  size="xs"
                  disabled={isFinePaymentBlocked}
                  className={`w-full mt-2 font-bold flex items-center justify-center gap-1.5 ${
                    isFinePaymentBlocked
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 cursor-not-allowed'
                      : 'bg-amber-600 hover:bg-amber-700 text-white cursor-pointer shadow-xs'
                  }`}
                  onClick={() => setPaymentModalData({
                    isOpen: true,
                    amount: unsubmittedFineAmount,
                    reasonCode: 'ALL',
                    reasonLabel: totalPendingAmount > 0 ? 'Remaining Outstanding Fines' : 'All Outstanding Fines',
                  })}
                >
                  {isFinePaymentBlocked ? (
                    <>
                      <Lock className="w-3.5 h-3.5" /> Payments Suspended
                    </>
                  ) : (
                    <>
                      <CreditCard className="w-3.5 h-3.5" /> {totalPendingAmount > 0 ? `Pay Remaining (₹${unsubmittedFineAmount.toLocaleString('en-IN')})` : 'Pay All Fines'}
                    </>
                  )}
                </Button>
              )
            ) : (
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1 pt-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> All dues cleared
              </p>
            )}
          </CardContent>
        </Card>

        {/* Pending Late Entry Fines Card */}
        <Card>
          <CardContent className="p-4 space-y-1.5">
            <span className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider font-heading">
              Late Registration Fines
            </span>
            <div className="text-2xl font-black font-mono text-[var(--text-primary)] tracking-tight">
              ₹{fineSummary.pendingAutoFine.toLocaleString('en-IN')}
            </div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              {pendingLateEntries.length} event{pendingLateEntries.length !== 1 ? 's' : ''} total
              {unsubmittedLateEntries.length > 0 && ` · ${unsubmittedLateEntries.length} unpaid`}
              {lateEntriesWithPaymentStatus.some(e => e.isCovered) && ` · ${lateEntriesWithPaymentStatus.filter(e => e.isCovered).length} under verification`}
              {fineSummary.paidAutoFine > 0 && ` · ₹${fineSummary.paidAutoFine.toLocaleString('en-IN')} paid`}
              {fineSummary.waivedAutoFine > 0 && ` · ₹${fineSummary.waivedAutoFine.toLocaleString('en-IN')} waived`}
            </p>
          </CardContent>
        </Card>

        {/* Appeal Fees Card */}
        <Card>
          <CardContent className="p-4 space-y-1.5">
            <span className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider font-heading">
              Appeal Fees (₹500)
            </span>
            <div className="text-2xl font-black font-mono text-[var(--text-primary)] tracking-tight">
              ₹{fineSummary.pendingAppealFine.toLocaleString('en-IN')}
            </div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              {pendingAppealEntries.length} appeal{pendingAppealEntries.length !== 1 ? 's' : ''} unpaid
              {unsubmittedAppealEntries.length > 0 && ` · ${unsubmittedAppealEntries.length} due`}
              {appealsWithPaymentStatus.some(e => e.isCovered) && ` · ${appealsWithPaymentStatus.filter(e => e.isCovered).length} under verification`}
              {fineSummary.paidAppealFine > 0 && ` · ₹${fineSummary.paidAppealFine.toLocaleString('en-IN')} paid`}
              {fineSummary.waivedAppealFine > 0 && ` · ₹${fineSummary.waivedAppealFine.toLocaleString('en-IN')} waived`}
            </p>
          </CardContent>
        </Card>

        {/* Manual Fine Card */}
        <Card>
          <CardContent className="p-4 space-y-1.5">
            <span className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider font-heading">
              Administrative Penalties
            </span>
            <div className="text-2xl font-black font-mono text-[var(--text-primary)] tracking-tight">
              ₹{fineSummary.manualFine.toLocaleString('en-IN')}
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] truncate">
              {fineSummary.manualFineReason || 'No manual administrative penalties'}
            </p>
          </CardContent>
        </Card>

        {/* Payments Recorded */}
        <Card>
          <CardContent className="p-4 space-y-1.5">
            <span className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider font-heading">
              Online Payments Made
            </span>
            <div className="text-2xl font-black font-mono text-[var(--text-primary)] tracking-tight">
              {allCollegePayments.length}
            </div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Total Recorded: ₹{allCollegePayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0).toLocaleString('en-IN')}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 2. SUBTABS NAVIGATION */}
      <div className="flex border-b border-[var(--border-subtle)] gap-2">
        <button
          type="button"
          onClick={() => setActiveSubTab('pending')}
          className={`pb-2.5 px-3 text-xs font-heading font-bold transition-colors cursor-pointer border-b-2 flex items-center gap-1.5 ${
            activeSubTab === 'pending'
              ? 'border-[var(--f-saffron)] text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)]'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          Pending Fines
          {(pendingLateEntries.length + pendingAppealEntries.length) > 0 && (
            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold bg-amber-500/20 text-amber-700 dark:text-amber-300">
              {pendingLateEntries.length + pendingAppealEntries.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('history')}
          className={`pb-2.5 px-3 text-xs font-heading font-bold transition-colors cursor-pointer border-b-2 flex items-center gap-1.5 ${
            activeSubTab === 'history'
              ? 'border-[var(--f-saffron)] text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)]'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Receipt className="w-3.5 h-3.5" />
          Payment History & Receipts
          {allCollegePayments.length > 0 && (
            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
              {allCollegePayments.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('submit')}
          className={`pb-2.5 px-3 text-xs font-heading font-bold transition-colors cursor-pointer border-b-2 flex items-center gap-1.5 ${
            activeSubTab === 'submit'
              ? 'border-[var(--f-saffron)] text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)]'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Send className="w-3.5 h-3.5" />
          Submit Payment ID
        </button>
      </div>

      {/* 3. TAB CONTENT */}

      {/* SUBTAB 1: PENDING FINES */}
      {activeSubTab === 'pending' && (
        <div className="space-y-4">
          {/* Submitted Payment Awaiting Verification Alert Banner */}
          {pendingPayments.length > 0 && (
            <div className="p-4 rounded-xl bg-blue-500/[0.08] dark:bg-blue-950/20 border border-blue-500/30 flex items-start justify-between gap-4 flex-wrap">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 mt-0.5 border border-blue-500/30">
                  <Clock className="w-5 h-5 animate-pulse" />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <strong className="text-sm font-bold text-[var(--text-primary)]">
                      Payment Reference Submitted · Awaiting Verification
                    </strong>
                    <Badge className="bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30 text-[11px] font-mono font-bold">
                      ₹{totalPendingAmount.toLocaleString('en-IN')} Under Review
                    </Badge>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    You have submitted payment proof for {pendingPayments.length} transaction{pendingPayments.length > 1 ? 's' : ''} ({pendingPayments.map(p => p.razorpay_payment_id || 'Reference').join(', ')}). The festival finance committee is currently verifying the bank records and uploaded receipt. Once verified, dues will be cleared automatically.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 self-center sm:self-start">
                {pendingPayments.find(p => p.receipt_url)?.receipt_url && (
                  <a
                    href={pendingPayments.find(p => p.receipt_url)!.receipt_url!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-8 px-3 text-xs font-bold rounded-lg bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>View Submitted Receipt</span>
                  </a>
                )}
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => setActiveSubTab('history')}
                  className="h-8 px-3 text-xs font-semibold cursor-pointer"
                >
                  View in History
                </Button>
              </div>
            </div>
          )}

          {/* Central Admin Suspension Banner */}
          {isFinePaymentBlocked && (fineSummary.manualFine > 0 || pendingLateEntries.length > 0 || pendingAppealEntries.length > 0) && (
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Lock className="w-4 h-4" />
              </div>
              <div>
                <strong className="text-xs font-bold text-[var(--text-primary)] block">
                  Online Fine Payments Suspended
                </strong>
                <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                  The Central Fest Committee has temporarily closed online payment collections for fines. Institutional dues cannot be settled online at this time.
                </p>
              </div>
            </div>
          )}

          {pendingLateEntries.length === 0 && pendingAppealEntries.length === 0 && fineSummary.manualFine === 0 ? (
            <Card>
              <CardContent className="p-8 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h3 className="font-heading font-bold text-sm text-[var(--text-primary)]">
                  No Pending Fines
                </h3>
                <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto">
                  All registrations and fees for your institution are fully cleared. No outstanding dues are currently pending.
                </p>
                {onNavigateTab && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onNavigateTab('registration')}
                    className="text-xs font-heading font-semibold mt-2"
                  >
                    View Registered Events <ArrowRight className="w-3.5 h-3.5 ml-1" />
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Manual Fine Banner if any */}
              {fineSummary.manualFine > 0 && (
                <div className="p-3.5 rounded-xl border border-amber-500/40 bg-amber-500/[0.04] flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-xs font-bold text-[var(--text-primary)]">
                        Administrative Penalty: ₹{fineSummary.manualFine.toLocaleString('en-IN')}
                      </strong>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                        {fineSummary.manualFineReason || 'Central fest committee administrative penalty.'}
                      </p>
                    </div>
                  </div>
                  {pendingManualPayment ? (
                    <div className="flex flex-col sm:flex-row items-center gap-2">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-mono font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                        <Clock className="w-3.5 h-3.5 text-amber-500 animate-pulse" />
                        <span>Verification Pending (₹{pendingManualPayment.amount})</span>
                      </span>
                      {pendingManualPayment.receipt_url && (
                        <a
                          href={pendingManualPayment.receipt_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-2xs"
                        >
                          <Eye className="w-3 h-3" /> View Receipt
                        </a>
                      )}
                    </div>
                  ) : (
                    <Button
                      size="xs"
                      disabled={isFinePaymentBlocked}
                      className={`font-bold ${
                        isFinePaymentBlocked
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 cursor-not-allowed'
                          : 'bg-amber-600 hover:bg-amber-700 text-white cursor-pointer'
                      }`}
                      onClick={() => setPaymentModalData({
                        isOpen: true,
                        amount: fineSummary.manualFine,
                        reasonCode: 'MANUAL',
                        reasonLabel: 'Manual Administrative Penalty',
                      })}
                    >
                      {isFinePaymentBlocked ? (
                        <>
                          <Lock className="w-3 h-3 mr-1" /> Payment Suspended
                        </>
                      ) : (
                        <>
                          <CreditCard className="w-3 h-3 mr-1" /> Pay Penalty (₹{fineSummary.manualFine})
                        </>
                      )}
                    </Button>
                  )}
                </div>
              )}

              {/* Pending Appeal Fees Table */}
              {pendingAppealEntries.length > 0 && (
                <Card>
                  <CardHeader className="p-4 pb-2">
                    <CardTitle className="text-sm font-heading flex items-center justify-between gap-3 flex-wrap">
                      <span>Appeal Registration Fees Pending Clearance ({pendingAppealEntries.length})</span>
                      {unsubmittedAppealEntries.length > 0 && unsubmittedFineAmount > 0 && (
                        <Button
                          size="xs"
                          disabled={isFinePaymentBlocked}
                          className={`font-bold shadow-xs ${
                            isFinePaymentBlocked
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 cursor-not-allowed'
                              : 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer'
                          }`}
                          onClick={() => setPaymentModalData({
                            isOpen: true,
                            amount: unsubmittedAppealEntries.reduce((s, e) => s + e.feeAmt, 0),
                            reasonCode: 'APPEAL',
                            reasonLabel: `All Pending Appeal Fees (${unsubmittedAppealEntries.length} × ₹500)`,
                          })}
                        >
                          {isFinePaymentBlocked ? (
                            <>
                              <Lock className="w-3.5 h-3.5 mr-1" /> Payments Suspended
                            </>
                          ) : (
                            <>
                              <CreditCard className="w-3.5 h-3.5 mr-1" /> Pay All Appeals (₹{unsubmittedAppealEntries.reduce((s, e) => s + e.feeAmt, 0).toLocaleString('en-IN')})
                            </>
                          )}
                        </Button>
                      )}
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Each registered appeal carries a fixed ₹500 fee. The Executive Committee can approve or reject an appeal once its payment is verified.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-0">
                    <Table containerClassName="overflow-x-auto border-t border-[var(--border-subtle)]">
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-12 text-center">#</TableHead>
                          <TableHead>Event Details</TableHead>
                          <TableHead>Participant / Grounds</TableHead>
                          <TableHead className="text-right">Appeal Fee</TableHead>
                          <TableHead className="text-center">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {appealsWithPaymentStatus.map(({ appeal, feeAmt, pendingPayment, isCovered }, idx) => {
                          const itm = itemMap.get(Number(appeal.item_id));
                          const itemCode = itm?.item_code || itm?.code || `ITM-${appeal.item_id}`;
                          const itemName = itm?.name_eng || itm?.name || `Event #${appeal.item_id}`;

                          return (
                            <TableRow key={appeal.id || idx}>
                              <TableCell className="text-center font-mono text-xs text-[var(--text-muted)]">
                                {idx + 1}
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-mono font-bold text-xs px-1.5 py-0.2 rounded bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[var(--text-primary)]">
                                    {itemCode}
                                  </span>
                                  <span className="text-xs font-bold text-[var(--text-primary)]">
                                    {itemName}
                                  </span>
                                </div>
                                {appeal.created_at && (
                                  <div className="text-[10px] text-[var(--text-muted)] mt-0.5">
                                    Filed: {formatIstDisplay(appeal.created_at)}
                                  </div>
                                )}
                              </TableCell>
                              <TableCell>
                                <div className="space-y-0.5 max-w-xs">
                                  {appeal.chest_no && (
                                    <span className="font-mono text-[11px] font-bold text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)] block">
                                      Chest/CIC: {appeal.chest_no}
                                    </span>
                                  )}
                                  <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                                    {appeal.reason || appeal.reason_for_appeal}
                                  </p>
                                </div>
                              </TableCell>
                              <TableCell className="text-right">
                                <span className="font-mono font-bold text-sm text-rose-500">
                                  ₹{feeAmt.toLocaleString('en-IN')}
                                </span>
                              </TableCell>
                              <TableCell className="text-center">
                                {isCovered && pendingPayment ? (
                                  <div className="flex flex-col items-center gap-1">
                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-mono font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                      <Clock className="w-3.5 h-3.5 text-amber-500 animate-pulse" />
                                      <span>Verification Pending</span>
                                    </span>
                                    {pendingPayment.razorpay_payment_id && (
                                      <span className="text-[10px] text-[var(--text-muted)] font-mono max-w-[120px] truncate">
                                        {pendingPayment.razorpay_payment_id}
                                      </span>
                                    )}
                                    {pendingPayment.receipt_url && (
                                      <a
                                        href={pendingPayment.receipt_url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-2xs transition-colors"
                                      >
                                        <Eye className="w-3 h-3" /> View Receipt
                                      </a>
                                    )}
                                  </div>
                                ) : (
                                  <Button
                                    type="button"
                                    size="xs"
                                    variant="outline"
                                    disabled={isFinePaymentBlocked}
                                    onClick={() => setPaymentModalData({
                                      isOpen: true,
                                      amount: feeAmt,
                                      reasonCode: 'APPEAL',
                                      reasonLabel: 'Official Appeal Fee (₹500)',
                                      itemId: appeal.item_id != null && Number(appeal.item_id) > 0 ? Number(appeal.item_id) : undefined,
                                      itemCode,
                                      itemName,
                                      appealId: appeal.id,
                                    })}
                                    className={`h-7 px-2.5 text-xs font-bold ${
                                      isFinePaymentBlocked
                                        ? 'border-[var(--border-subtle)] text-[var(--text-muted)] cursor-not-allowed opacity-60'
                                        : 'border-indigo-500/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/10 cursor-pointer'
                                    }`}
                                  >
                                    {isFinePaymentBlocked ? (
                                      <>
                                        <Lock className="w-3 h-3 mr-1" /> Suspended
                                      </>
                                    ) : (
                                      <>
                                        <CreditCard className="w-3 h-3 mr-1" /> Pay ₹{feeAmt}
                                      </>
                                    )}
                                  </Button>
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              )}

              {/* Pending Late Event Entries Table */}
              {pendingLateEntries.length > 0 && (
                <Card>
                  <CardHeader className="p-4 pb-2">
                    <CardTitle className="text-sm font-heading flex items-center justify-between gap-3 flex-wrap">
                      <span>Itemized Event Fines Pending Clearance ({pendingLateEntries.length})</span>
                      {unsubmittedLateEntries.length === 0 || unsubmittedFineAmount === 0 ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-mono font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                          <Clock className="w-3.5 h-3.5 text-amber-500 animate-pulse" />
                          <span>₹{(totalPendingAmount || fineSummary.pendingAutoFine).toLocaleString('en-IN')} Awaiting Verification</span>
                        </span>
                      ) : (
                        <Button
                          size="xs"
                          disabled={isFinePaymentBlocked}
                          className={`font-bold shadow-xs ${
                            isFinePaymentBlocked
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 cursor-not-allowed'
                              : 'bg-amber-600 hover:bg-amber-700 text-white cursor-pointer'
                          }`}
                          onClick={() => setPaymentModalData({
                            isOpen: true,
                            amount: unsubmittedFineAmount,
                            reasonCode: 'ALL',
                            reasonLabel: 'Remaining Late Registration Fines',
                          })}
                        >
                          {isFinePaymentBlocked ? (
                            <>
                              <Lock className="w-3.5 h-3.5 mr-1" /> Payments Suspended
                            </>
                          ) : (
                            <>
                              <CreditCard className="w-3.5 h-3.5 mr-1" /> Pay Remaining (₹{unsubmittedFineAmount.toLocaleString('en-IN')})
                            </>
                          )}
                        </Button>
                      )}
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Late registration fines incurred for entries submitted during the fine or super fine windows. Pay each fine or clear all in one go.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-0">
                    <Table containerClassName="overflow-x-auto border-t border-[var(--border-subtle)]">
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-12 text-center">#</TableHead>
                          <TableHead>Event Details</TableHead>
                          <TableHead>Participant</TableHead>
                          <TableHead className="text-center">Tier</TableHead>
                          <TableHead className="text-right">Fine Amount</TableHead>
                          <TableHead className="text-center">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {lateEntriesWithPaymentStatus.map(({ reg, fineAmt, pendingPayment, isCovered }, idx) => {
                          const itm = itemMap.get(Number(reg.item_id));
                          const itemCode = itm?.item_code || itm?.code || `ITM-${reg.item_id}`;
                          const itemName = itm?.name_eng || itm?.name || `Event #${reg.item_id}`;
                          const student = findStudentByIdentifier(students, reg.chest_no || (reg as any).cic_no, numAffl);

                          return (
                            <TableRow key={reg.id || idx}>
                              <TableCell className="text-center font-mono text-xs text-[var(--text-muted)]">
                                {idx + 1}
                              </TableCell>
                              <TableCell>
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-mono font-bold text-xs px-1.5 py-0.2 rounded bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[var(--text-primary)]">
                                      {itemCode}
                                    </span>
                                    <span className="text-xs font-bold text-[var(--text-primary)]">
                                      {itemName}
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-[var(--text-muted)] flex items-center gap-2">
                                    <span>{itm?.category || 'General'}</span>
                                    <span>·</span>
                                    <span>{itm?.mode || 'onstage'}</span>
                                    {reg.registered_at && (
                                      <>
                                        <span>·</span>
                                        <span>Registered: {formatIstDisplay(reg.registered_at)}</span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </TableCell>
                              <TableCell>
                                <div className="space-y-0.5">
                                  <span className="font-mono text-xs font-bold text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)]">
                                    {reg.chest_no || '—'}
                                  </span>
                                  {student?.name && (
                                    <p className="text-xs text-[var(--text-primary)] truncate max-w-[160px]">
                                      {student.name}
                                    </p>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell className="text-center">
                                <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                                  reg.fine_tier === 'super_fine'
                                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                                }`}>
                                  {reg.fine_tier === 'super_fine' ? 'Super Fine' : 'Late Fine'}
                                </span>
                              </TableCell>
                              <TableCell className="text-right">
                                <span className="font-mono font-bold text-sm text-rose-500">
                                  ₹{fineAmt.toLocaleString('en-IN')}
                                </span>
                              </TableCell>
                              <TableCell className="text-center">
                                {isCovered && pendingPayment ? (
                                  <div className="flex flex-col items-center gap-1">
                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-mono font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                      <Clock className="w-3.5 h-3.5 text-amber-500 animate-pulse" />
                                      <span>Verification Pending</span>
                                    </span>
                                    {pendingPayment.razorpay_payment_id && (
                                      <span
                                        className="text-[10px] text-[var(--text-muted)] font-mono max-w-[120px] truncate"
                                        title={pendingPayment.razorpay_payment_id}
                                      >
                                        {pendingPayment.razorpay_payment_id}
                                      </span>
                                    )}
                                    {pendingPayment.receipt_url && (
                                      <a
                                        href={pendingPayment.receipt_url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-2xs transition-colors"
                                        title="View uploaded payment receipt"
                                      >
                                        <Eye className="w-3 h-3" /> View Receipt
                                      </a>
                                    )}
                                  </div>
                                ) : (
                                  <Button
                                    type="button"
                                    size="xs"
                                    variant="outline"
                                    disabled={isFinePaymentBlocked}
                                    onClick={() => setPaymentModalData({
                                      isOpen: true,
                                      amount: fineAmt,
                                      reasonCode: reg.fine_tier === 'super_fine' ? 'SUPER' : 'LATE',
                                      reasonLabel: reg.fine_tier === 'super_fine' ? 'Super Fine' : 'Late Registration Fine',
                                      itemId: reg.item_id != null && Number(reg.item_id) > 0 ? Number(reg.item_id) : undefined,
                                      itemCode,
                                      itemName,
                                    })}
                                    className={`h-7 px-2.5 text-xs font-bold ${
                                      isFinePaymentBlocked
                                        ? 'border-[var(--border-subtle)] text-[var(--text-muted)] cursor-not-allowed opacity-60'
                                        : 'border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 cursor-pointer'
                                    }`}
                                  >
                                    {isFinePaymentBlocked ? (
                                      <>
                                        <Lock className="w-3 h-3 mr-1" /> Suspended
                                      </>
                                    ) : (
                                      <>
                                        <CreditCard className="w-3 h-3 mr-1" /> Pay Fine
                                      </>
                                    )}
                                  </Button>
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              )}
            </>
          )}

          {/* Settled / Paid / Waived Fines & Appeal Fees History */}
          {(settledLateEntries.length > 0 || settledAppealEntries.length > 0) && (
            <Card>
              <CardHeader className="p-4 pb-2">
                <CardTitle className="text-xs font-heading uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  Cleared &amp; Settled Fines History ({settledLateEntries.length + settledAppealEntries.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="divide-y divide-[var(--border-subtle)] max-h-56 overflow-y-auto">
                  {settledAppealEntries.map((ap, idx) => {
                    const itm = itemMap.get(Number(ap.item_id));
                    const itemCode = itm?.item_code || itm?.code || `ITM-${ap.item_id}`;
                    const itemName = itm?.name_eng || itm?.name || `Event #${ap.item_id}`;
                    const isPaid = Boolean(ap.is_paid);
                    return (
                      <div key={`ap-${ap.id || idx}`} className="p-2.5 px-4 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
                            APPEAL
                          </span>
                          <span className="font-mono font-bold text-[11px] text-[var(--text-primary)]">
                            {itemCode}
                          </span>
                          <span className="text-[var(--text-secondary)] truncate max-w-xs">
                            {itemName}
                          </span>
                          {ap.chest_no && (
                            <span className="text-[10px] text-[var(--text-muted)] font-mono">
                              ({ap.chest_no})
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="line-through text-[var(--text-muted)] font-mono text-[11px]">
                            ₹{ap.fee_amount || 500}
                          </span>
                          {isPaid ? (
                            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[10px] font-bold font-mono">
                              <CheckCircle2 className="w-2.5 h-2.5 mr-0.5 inline text-emerald-500" /> Paid
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[10px] font-mono text-[var(--text-muted)]">
                              Waived
                            </Badge>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {settledLateEntries.map((reg, idx) => {
                    const itm = itemMap.get(Number(reg.item_id));
                    const itemCode = itm?.item_code || itm?.code || `ITM-${reg.item_id}`;
                    const itemName = itm?.name_eng || itm?.name || `Event #${reg.item_id}`;
                    const isPaid = Boolean(reg.is_paid);
                    return (
                      <div key={reg.id || idx} className="p-2.5 px-4 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-[11px] text-[var(--text-primary)]">
                            {itemCode}
                          </span>
                          <span className="text-[var(--text-secondary)] truncate max-w-xs">
                            {itemName}
                          </span>
                          <span className="text-[10px] text-[var(--text-muted)] font-mono">
                            ({reg.chest_no})
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="line-through text-[var(--text-muted)] font-mono text-[11px]">
                            ₹{reg.fine_amount || 500}
                          </span>
                          {isPaid ? (
                            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[10px] font-bold font-mono">
                              <CheckCircle2 className="w-2.5 h-2.5 mr-0.5 inline text-emerald-500" /> Paid
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[10px] font-mono text-[var(--text-muted)]">
                              Waived
                            </Badge>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* SUBTAB 2: PAYMENT HISTORY & RECEIPTS */}
      {activeSubTab === 'history' && (
        <Card>
          <CardHeader className="p-4 pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-sm font-heading">Online Payment Receipts & History</CardTitle>
                <CardDescription className="text-xs">
                  All transactions captured through Razorpay or submitted for reconciliation.
                </CardDescription>
              </div>

              {/* Search & Filter Controls */}
              <div className="flex items-center gap-2">
                <div className="relative w-44">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    value={historySearch}
                    onChange={e => setHistorySearch(e.target.value)}
                    placeholder="Search ID, event..."
                    className="w-full pl-8 pr-2.5 py-1 text-xs rounded-lg border border-[var(--border-medium)] bg-[var(--bg-surface)] focus:outline-none focus:border-[var(--f-saffron)]"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={e => setStatusFilter(e.target.value as any)}
                  aria-label="Filter payments by status"
                  className="text-xs py-1 px-2 rounded-lg border border-[var(--border-medium)] bg-[var(--bg-surface)] focus:outline-none"
                >
                  <option value="all">All Status</option>
                  <option value="verified">Verified</option>
                  <option value="pending">Pending</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {filteredPayments.length === 0 ? (
              <div className="p-8 text-center text-xs text-[var(--text-muted)] space-y-1.5">
                <Receipt className="w-8 h-8 opacity-40 mx-auto" />
                <p className="font-semibold text-[var(--text-secondary)]">No payment records found.</p>
                <p className="text-[11px]">When you pay online via Razorpay, receipts will appear here automatically.</p>
              </div>
            ) : (
              <Table containerClassName="overflow-x-auto border-t border-[var(--border-subtle)]">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12 text-center">#</TableHead>
                    <TableHead>Payment Reference</TableHead>
                    <TableHead>Purpose & Event</TableHead>
                    <TableHead>Date & Time</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="text-center">Status</TableHead>
                    <TableHead className="text-center">Receipt</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredPayments.map((pay, idx) => (
                    <TableRow key={pay.id || idx}>
                      <TableCell className="text-center font-mono text-xs text-[var(--text-muted)]">
                        {idx + 1}
                      </TableCell>
                      <TableCell>
                        <div className="space-y-0.5">
                          <span className="font-mono text-xs font-bold text-[var(--text-primary)] block">
                            {pay.razorpay_payment_id || 'Direct Manual Submission'}
                          </span>
                          {pay.receipt_url && (
                            <a
                              href={pay.receipt_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[10px] font-sans font-bold text-blue-600 dark:text-blue-400 hover:underline mt-0.5"
                              title="Open Original Uploaded Bank Receipt / Screenshot"
                            >
                              <ExternalLink className="w-2.5 h-2.5" /> Original Receipt
                            </a>
                          )}
                          {pay.tracking_token && (
                            <span className="font-mono text-[10px] text-[var(--text-muted)] block">
                              Token: {pay.tracking_token}
                            </span>
                          )}
                          {pay.payer_email && (
                            <span className="text-[10px] text-[var(--text-muted)] block">
                              Payer: {pay.payer_email}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="space-y-0.5">
                          <span className="text-xs font-semibold uppercase tracking-wider block font-heading">
                            {(pay.payment_reason || 'General Payment').replace(/_/g, ' ')}
                          </span>
                          {pay.event_code && (
                            <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-[var(--bg-subtle)] border border-[var(--border-subtle)] font-bold text-[var(--text-primary)] inline-block">
                              Event: {pay.event_code}
                            </span>
                          )}
                          {pay.allocated_to_item_id && (
                            <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium block">
                              Allocated to Item #{pay.allocated_to_item_id}
                            </span>
                          )}
                          {pay.notes && (
                            <p className="text-[10px] text-[var(--text-muted)] line-clamp-2 max-w-xs mt-0.5" title={pay.notes}>
                              {pay.notes}
                            </p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-[var(--text-secondary)] whitespace-nowrap">
                        {pay.created_at ? formatIstDisplay(pay.created_at) : '—'}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-sm text-emerald-600 dark:text-emerald-400">
                        ₹{Number(pay.amount).toLocaleString('en-IN')}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          className={
                            pay.status === 'verified'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                              : pay.status === 'rejected'
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                          }
                        >
                          {pay.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        {pay.receipt_url ? (
                          <a
                            href={pay.receipt_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-lg bg-blue-600 hover:bg-blue-700 text-white shadow-xs cursor-pointer transition-colors"
                            title="Open the actual receipt file uploaded for this payment"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View Receipt</span>
                          </a>
                        ) : (
                          <span className="text-xs text-[var(--text-muted)] italic font-mono">No receipt</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* SUBTAB 3: SUBMIT PAYMENT REFERENCE ID */}
      {activeSubTab === 'submit' && (
        <Card className="max-w-xl mx-auto">
          <CardHeader className="p-4 sm:p-6 pb-2">
            <CardTitle className="text-base font-heading flex items-center gap-2">
              <Send className="w-4 h-4 text-[var(--f-saffron)]" />
              Submit Razorpay Payment ID
            </CardTitle>
            <CardDescription className="text-xs">
              If you completed a payment on the CIC Razorpay page directly or your webhook confirmation was delayed, enter your Payment ID below for instant reconciliation.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 sm:p-6 pt-2">
            {manualSubmitSuccess ? (
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-900 dark:text-emerald-200 text-xs space-y-2 text-center">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                <h4 className="font-heading font-bold text-sm">Payment Reference Recorded</h4>
                <p>
                  Your payment ID has been logged and submitted for credit reconciliation. It will be verified and matched against your outstanding fines.
                </p>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => {
                    setManualSubmitSuccess(false);
                    setActiveSubTab('history');
                  }}
                  className="mt-2 text-xs font-heading font-semibold"
                >
                  View in Payment History
                </Button>
              </div>
            ) : (
              <form onSubmit={handleManualSubmit} className="space-y-3.5">
                {manualSubmitError && (
                  <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{manualSubmitError}</span>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[var(--text-secondary)] font-heading">
                    Razorpay Payment ID *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. pay_P2K9x8L1mM..."
                    value={manualPayId}
                    onChange={e => setManualPayId(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[var(--border-medium)] bg-[var(--bg-surface)] focus:outline-none focus:border-[var(--f-saffron)]"
                  />
                  <p className="text-[10px] text-[var(--text-muted)]">
                    You can find this in the SMS / Email confirmation sent by Razorpay immediately after payment.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[var(--text-secondary)] font-heading">
                      Amount Paid (₹) *
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      step="1"
                      placeholder="e.g. 500"
                      value={manualPayAmount}
                      onChange={e => setManualPayAmount(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[var(--border-medium)] bg-[var(--bg-surface)] focus:outline-none focus:border-[var(--f-saffron)]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[var(--text-secondary)] font-heading">
                      Payment Purpose
                    </label>
                    <select
                      value={manualPayReason}
                      onChange={e => setManualPayReason(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-medium)] bg-[var(--bg-surface)] focus:outline-none"
                    >
                      <option value="late_fine">Late Registration Fine</option>
                      <option value="super_fine">Super Fine</option>
                      <option value="manual_fine">Manual Administrative Fine</option>
                      <option value="appeal">Appeal Fee</option>
                      <option value="replacement">Participant Replacement Fee</option>
                      <option value="wsf_fund">WSF Event Fund</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-[var(--text-secondary)] font-heading flex items-center gap-1">
                      Receipt Proof (PDF / Screenshot)
                      <span className="text-rose-500 font-bold">*</span>
                    </label>
                    <span className="text-[10px] text-rose-600 dark:text-rose-400 font-semibold">Required</span>
                  </div>
                  <label className={`flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-sans rounded-lg border border-dashed bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors ${
                    !manualReceiptUrl.trim() && !manualUploadedFileName
                      ? 'border-rose-400/60 dark:border-rose-500/40'
                      : 'border-emerald-500/50'
                  }`}>
                    {isUploadingManualFile ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)]" />
                        <span className="text-[var(--text-secondary)]">Uploading PDF / Screenshot...</span>
                      </>
                    ) : manualUploadedFileName ? (
                      <>
                        <FileCheck className="w-4 h-4 text-emerald-500" />
                        <span className="text-emerald-700 dark:text-emerald-300 font-semibold truncate max-w-[240px]">{manualUploadedFileName}</span>
                        <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-normal">(Uploaded)</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                        <span className="text-[var(--text-secondary)]">Click to choose PDF or screenshot (Max 5MB)</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept=".pdf,image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={handleManualFileChange}
                      disabled={isUploadingManualFile}
                    />
                  </label>
                  <input
                    type="url"
                    placeholder="Or paste external receipt URL (e.g. image/document link)..."
                    value={manualReceiptUrl}
                    onChange={e => {
                      setManualReceiptUrl(e.target.value);
                      if (e.target.value) setManualUploadedFileName('');
                    }}
                    className={`w-full px-2.5 py-1.5 text-xs font-sans rounded-lg border bg-[var(--bg-surface)] focus:outline-none focus:border-[var(--f-saffron)] ${
                      !manualReceiptUrl.trim() && !manualUploadedFileName
                        ? 'border-rose-400/50 dark:border-rose-500/40'
                        : 'border-[var(--border-medium)]'
                    }`}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[var(--text-secondary)] font-heading">
                    Notes / Remarks (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Paid for Arabic Essay SE091"
                    value={manualPayNotes}
                    onChange={e => setManualPayNotes(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-medium)] bg-[var(--bg-surface)] focus:outline-none focus:border-[var(--f-saffron)]"
                  />
                </div>

                <Button
                  type="submit"
                  disabled={isSubmittingManual || isUploadingManualFile || (!manualReceiptUrl.trim() && !manualUploadedFileName)}
                  className={`w-full font-bold text-[#090d1a] shadow-xs pt-2 transition-all ${
                    !manualReceiptUrl.trim() && !manualUploadedFileName
                      ? 'bg-[var(--border-medium)] opacity-60 cursor-not-allowed'
                      : 'bg-[var(--f-saffron)] hover:brightness-110 cursor-pointer'
                  }`}
                  title={!manualReceiptUrl.trim() && !manualUploadedFileName ? 'Upload a bank receipt before submitting' : ''}
                >
                  {isSubmittingManual ? 'Submitting...' : !manualReceiptUrl.trim() && !manualUploadedFileName ? '⚠ Upload Receipt to Submit' : 'Submit Payment Reference'}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      )}

      {/* Online Payment Modal */}
      {paymentModalData?.isOpen && college && (
        <CollegePaymentModal
          isOpen={paymentModalData.isOpen}
          onClose={() => setPaymentModalData(null)}
          college={{
            id: college.id,
            name: college.name,
            affl_no: numAffl,
            address: college.address,
          }}
          amount={paymentModalData.amount}
          reasonCode={paymentModalData.reasonCode}
          reasonLabel={paymentModalData.reasonLabel}
          itemId={paymentModalData.itemId}
          itemCode={paymentModalData.itemCode}
          itemName={paymentModalData.itemName}
          appealId={paymentModalData.appealId}
          onPaymentSuccess={() => {
            festService.fetchLateRegistrationsForCollege(numAffl);
            festService.fetchCollegePayments(numAffl).then(res => {
              if (res && res.length > 0) setPaymentsList(res);
            });
            triggerRefresh?.();
            onRefresh?.();
          }}
        />
      )}
    </div>
  );
}
