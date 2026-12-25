'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { AppealStatusBadge, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FileText, Download, RefreshCw, Loader2, CheckCircle2, Clock, Lock, Unlock, Eye, AlertCircle } from 'lucide-react';
import { useFest } from '@/lib/context/FestContext';
import { festService } from '@/lib/services/festService';
import { Appeal, AppealStatus, CollegePayment } from '@/lib/types/fest';
import { generateAppealsPdf } from '@/lib/utils/appealsPdf';

interface AppealsTabProps {
  onRefresh?: () => void;
}

type StatusFilter = 'All' | AppealStatus;

export function AppealsTab({ onRefresh }: AppealsTabProps) {
  const { festSettings, refreshKey, triggerRefresh } = useFest();
  const [appeals, setAppeals] = useState<Appeal[]>(() => festService.getAppeals());
  const [payments, setPayments] = useState<CollegePayment[]>(() => festService.getCollegePayments());
  const [appealRemarks, setAppealRemarks] = useState<{ [id: string]: string }>({});
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState<boolean>(false);
  const [downloadingAppealId, setDownloadingAppealId] = useState<string | null>(null);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [isTogglingLock, setIsTogglingLock] = useState<boolean>(false);

  const isAppealLocked = Boolean(festSettings?.appeal_locked);

  // Sync local view with in-memory/storage cache whenever refreshKey changes (0 extra DB calls)
  useEffect(() => {
    setAppeals(festService.getAppeals());
    setPayments(festService.getCollegePayments());
  }, [refreshKey]);

  // Fetch only the needed appeals + referenced events/colleges/students from /api/admin/appeals (30s TTL cached)
  useEffect(() => {
    let mounted = true;
    setIsLoading(true);
    festService
      .fetchAdminAppeals(false)
      .then(async data => {
        if (!mounted || !data) return;
        setAppeals(data);
        if (data.some(a => !a.is_paid && !a.is_waived)) {
          const payList = await festService.fetchCollegePayments(undefined, false);
          if (mounted && payList) setPayments(payList);
        }
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const findPendingPaymentForAppeal = (appealId: string, afflNo?: number | null, itemId?: number) => {
    const pending = payments.filter(p => p.status === 'pending' && Number(p.college_affl_no) === Number(afflNo));
    return (
      pending.find(p => p.appeal_id === appealId) ||
      pending.find(
        p =>
          (p.payment_reason || '').toLowerCase() === 'appeal' &&
          (!p.item_id || Number(p.item_id) === Number(itemId))
      ) ||
      pending.find(p => ['all', 'general'].includes((p.payment_reason || '').toLowerCase())) ||
      null
    );
  };

  const handleManualRefresh = async () => {
    setIsLoading(true);
    try {
      const fresh = await festService.fetchAdminAppeals(true);
      setAppeals(fresh);
      if (fresh.some(a => !a.is_paid && !a.is_waived)) {
        const payList = await festService.fetchCollegePayments(undefined, true);
        if (payList) setPayments(payList);
      }
      if (onRefresh) onRefresh();
      else triggerRefresh();
    } finally {
      setIsLoading(false);
    }
  };

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    appeals.forEach(a => {
      const st = a.status || a.current_status || 'Pending';
      if (st === 'Approved') approved++;
      else if (st === 'Rejected') rejected++;
      else pending++;
    });
    return { total: appeals.length, pending, approved, rejected };
  }, [appeals]);

  const filteredAppeals = useMemo(() => {
    if (statusFilter === 'All') return appeals;
    return appeals.filter(a => (a.status || a.current_status || 'Pending') === statusFilter);
  }, [appeals, statusFilter]);

  const handleReview = async (
    appealId: string,
    status: 'Approved' | 'Rejected',
    defaultRemark: string
  ) => {
    setSubmittingId(appealId);
    try {
      const res = await festService.reviewAppeal(
        appealId,
        status,
        appealRemarks[appealId] || defaultRemark
      );
      if (!res.success) {
        alert(res.error || 'Failed to update appeal decision.');
        return;
      }
      setAppeals(festService.getAppeals());
      if (onRefresh) onRefresh();
      else triggerRefresh();
    } finally {
      setSubmittingId(null);
    }
  };

  const handleToggleAppealLock = async () => {
    const nextLocked = !isAppealLocked;
    const msg = nextLocked
      ? 'Lock appeal applications for all colleges? No more colleges will be able to apply for appeals until unlocked.'
      : 'Unlock appeal applications for all colleges? Colleges will be permitted to submit new appeals.';

    const confirmed = await ((window as any).showThemedConfirm?.({
      title: nextLocked ? 'Lock Appeal Applications' : 'Unlock Appeal Applications',
      message: msg,
      type: nextLocked ? 'warning' : 'info',
      confirmText: nextLocked ? 'Lock Appeals' : 'Unlock Appeals',
    }) ?? window.confirm(msg));

    if (!confirmed) return;

    setIsTogglingLock(true);
    try {
      await festService.setAppealLocked(nextLocked);
      if (onRefresh) onRefresh();
      else triggerRefresh();
    } catch (err: any) {
      alert(err?.message || 'Failed to update appeal lock status.');
    } finally {
      setIsTogglingLock(false);
    }
  };

  const handleDownloadPdf = async () => {
    setIsDownloadingPdf(true);
    try {
      const filterLabel =
        statusFilter === 'All' ? 'All Appeals' : `${statusFilter} Appeals Only`;
      const doc = await generateAppealsPdf({
        appeals: filteredAppeals,
        festTitle: festSettings?.fest_name || "Wafy Wafiyya / State Arts Fest'2026",
        filterLabel,
      });
      const dateStamp = new Date().toISOString().slice(0, 10);
      const suffix = statusFilter.toLowerCase();
      doc.save(`Appeals_Register_${suffix}_${dateStamp}.pdf`);
    } catch (err: any) {
      alert(err?.message || 'Failed to generate Appeals PDF.');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleDownloadSingleAppealPdf = async (appeal: Appeal) => {
    setDownloadingAppealId(appeal.id);
    try {
      const doc = await generateAppealsPdf({
        appeals: [appeal],
        festTitle: festSettings?.fest_name || "Wafy Wafiyya / State Arts Fest'2026",
        filterLabel: 'Individual Appeal',
      });
      const dateStamp = new Date().toISOString().slice(0, 10);
      const rawCode = appeal.item?.item_code || appeal.item?.code || `Item_${appeal.item_id}`;
      const rawChest = appeal.chest_no || appeal.student?.chest_no || appeal.id.slice(0, 8);
      const safePart = (s: string) => s.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
      doc.save(`Appeal_${safePart(String(rawCode))}_${safePart(String(rawChest))}_${dateStamp}.pdf`);
    } catch (err: any) {
      alert(err?.message || 'Failed to generate Appeal PDF.');
    } finally {
      setDownloadingAppealId(null);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="[box-shadow:var(--shadow-card),var(--glass-highlight)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl overflow-hidden">
        <CardHeader className="pb-3 border-b border-[var(--border-subtle)]/60">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <CardTitle className="font-heading font-bold text-base text-[var(--text-primary)]">
                Event Result Appeals &amp; Grievances
              </CardTitle>
              <CardDescription className="text-xs text-[var(--text-muted)] font-sans">
                Review contested decisions, technical glitches, and jury disputes with payment proofs
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Status Filter Pills */}
              <div className="inline-flex items-center p-0.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)]">
                {(['All', 'Pending', 'Approved', 'Rejected'] as StatusFilter[]).map(tab => {
                  const count =
                    tab === 'All'
                      ? counts.total
                      : tab === 'Pending'
                      ? counts.pending
                      : tab === 'Approved'
                      ? counts.approved
                      : counts.rejected;
                  const active = statusFilter === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setStatusFilter(tab)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-heading font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs border border-[var(--border-subtle)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {tab} <span className="font-mono opacity-75">({count})</span>
                    </button>
                  );
                })}
              </div>

              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isTogglingLock}
                onClick={handleToggleAppealLock}
                className={`font-heading font-semibold text-xs cursor-pointer ${
                  isAppealLocked
                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-400 hover:bg-rose-500/20'
                    : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20'
                }`}
                title={
                  isAppealLocked
                    ? 'Appeal applications are LOCKED for all colleges. Click to unlock.'
                    : 'Appeal applications are OPEN for all colleges. Click to lock.'
                }
              >
                {isTogglingLock ? (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                ) : isAppealLocked ? (
                  <Lock className="w-3.5 h-3.5 mr-1.5" />
                ) : (
                  <Unlock className="w-3.5 h-3.5 mr-1.5" />
                )}
                Appeals: {isAppealLocked ? 'Locked' : 'Open'}
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isLoading}
                onClick={handleManualRefresh}
                className="font-heading text-xs cursor-pointer"
                title="Refresh appeals list"
              >
                <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
                Refresh
              </Button>

              <Button
                type="button"
                size="sm"
                variant="saffron"
                disabled={isDownloadingPdf || filteredAppeals.length === 0}
                onClick={handleDownloadPdf}
                className="font-heading font-bold text-xs cursor-pointer"
                title="Download formatted PDF register of appeals to share"
              >
                {isDownloadingPdf ? (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5 mr-1.5" />
                )}
                Download PDF
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0 overflow-x-auto">
          <Table className="min-w-[920px]">
            <TableHeader className="bg-[var(--bg-subtle)]">
              <TableRow>
                <TableHead className="font-heading font-bold text-xs text-[var(--text-secondary)]">College</TableHead>
                <TableHead className="font-heading font-bold text-xs text-[var(--text-secondary)]">Event</TableHead>
                <TableHead className="font-heading font-bold text-xs text-[var(--text-secondary)]">Student &amp; Chest No</TableHead>
                <TableHead className="font-heading font-bold text-xs text-[var(--text-secondary)]">Reason / Complaint</TableHead>
                <TableHead className="font-heading font-bold text-xs text-[var(--text-secondary)]">Fee Status (₹500)</TableHead>
                <TableHead className="font-heading font-bold text-xs text-[var(--text-secondary)]">Status</TableHead>
                <TableHead className="text-right font-heading font-bold text-xs text-[var(--text-secondary)]">Admin Adjudication</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && filteredAppeals.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-xs text-[var(--text-muted)] font-sans">
                    Loading appeals...
                  </TableCell>
                </TableRow>
              ) : filteredAppeals.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-xs text-[var(--text-muted)] font-sans">
                    {statusFilter === 'All' ? 'No appeals submitted' : `No ${statusFilter.toLowerCase()} appeals`}
                  </TableCell>
                </TableRow>
              ) : (
                filteredAppeals.map(appeal => {
                  const eventCode = appeal.item?.item_code || appeal.item?.code;
                  const eventName =
                    appeal.item?.name_eng || appeal.item?.name || `Item #${appeal.item_id}`;
                  const chestNo = appeal.chest_no || appeal.student?.chest_no;
                  const studentName =
                    appeal.participant_name || appeal.student?.full_name || appeal.student?.name;
                  const appealStatus = appeal.status || appeal.current_status || 'Pending';
                  const isPaid = Boolean(appeal.is_paid);
                  const isWaived = Boolean(appeal.is_waived);
                  const canAdjudicate = isPaid || isWaived;
                  const feeAmount = Number(appeal.fee_amount) > 0 ? Number(appeal.fee_amount) : 500;
                  const pendingPay = !canAdjudicate
                    ? findPendingPaymentForAppeal(appeal.id, appeal.college_affl_no, appeal.item_id)
                    : null;
                  const receiptLink = pendingPay?.receipt_url || appeal.fee_receipt_url;
                  const hasDistinctDescription =
                    appeal.appeal_description &&
                    appeal.appeal_description.trim().toLowerCase() !==
                      (appeal.reason || appeal.reason_for_appeal || '').trim().toLowerCase();

                  return (
                    <TableRow key={appeal.id} className="hover:bg-[var(--bg-hover)] transition-colors">
                      {/* College */}
                      <TableCell>
                        <div className="font-heading font-semibold text-xs text-[var(--text-primary)]">
                          {appeal.college?.name || (appeal.college_affl_no ? `College #${appeal.college_affl_no}` : '—')}
                        </div>
                        {appeal.college_affl_no && (
                          <div className="text-[10px] font-mono text-[var(--text-muted)] mt-0.5">
                            Affl #{appeal.college_affl_no}
                          </div>
                        )}
                      </TableCell>

                      {/* Event + Event Code */}
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {eventCode && (
                            <Badge variant="saffron" size="sm" className="font-mono font-bold text-[10px]">
                              {eventCode}
                            </Badge>
                          )}
                          <span className="font-heading font-medium text-xs text-[var(--text-primary)]">
                            {eventName}
                          </span>
                        </div>
                        {(appeal.item?.phase || appeal.phase) && (
                          <div className="text-[10px] text-[var(--text-muted)] font-sans mt-0.5">
                            {appeal.item?.phase || appeal.phase}
                          </div>
                        )}
                      </TableCell>

                      {/* Student Name & Chest No */}
                      <TableCell>
                        <div className="font-heading font-semibold text-xs text-[var(--text-primary)]">
                          {studentName || '—'}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="text-[11px] font-mono font-bold text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)]">
                            {chestNo ? `Chest #${chestNo}` : 'Chest —'}
                          </span>
                          {appeal.code_letter && (
                            <span className="text-[10px] font-mono text-[var(--text-muted)]">
                              • Code {appeal.code_letter}
                            </span>
                          )}
                        </div>
                      </TableCell>

                      {/* Reason / Complaint */}
                      <TableCell
                        className="max-w-xs text-xs text-[var(--text-secondary)] font-sans leading-relaxed"
                        style={{
                          fontFamily:
                            'var(--font-anek-malayalam), var(--font-malayalam), sans-serif',
                        }}
                      >
                        <div>{appeal.reason || appeal.reason_for_appeal}</div>
                        {hasDistinctDescription && (
                          <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                            {appeal.appeal_description}
                          </div>
                        )}
                        {appeal.admin_remarks && (
                          <div className="mt-1 text-[11px] bg-[var(--bg-subtle)] p-1.5 rounded-lg text-[var(--text-primary)] border border-[var(--border-subtle)] font-sans">
                            <strong>Remarks:</strong> {appeal.admin_remarks}
                          </div>
                        )}
                      </TableCell>

                      {/* Fee Status (₹500) */}
                      <TableCell>
                        <div className="flex flex-col items-start gap-1">
                          {isPaid ? (
                            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[10px] font-mono font-bold">
                              <CheckCircle2 className="w-2.5 h-2.5 mr-1 inline" /> Paid (₹{feeAmount})
                            </Badge>
                          ) : isWaived ? (
                            <Badge variant="outline" className="text-[10px] font-mono">
                              Waived
                            </Badge>
                          ) : pendingPay ? (
                            <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[10px] font-mono font-bold">
                              <Clock className="w-2.5 h-2.5 mr-1 inline" /> Pending Verification
                            </Badge>
                          ) : (
                            <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30 text-[10px] font-mono font-bold">
                              <AlertCircle className="w-2.5 h-2.5 mr-1 inline" /> Unpaid (₹{feeAmount})
                            </Badge>
                          )}
                          {receiptLink && (
                            <a
                              href={receiptLink}
                              target="_blank"
                              rel="noreferrer"
                              className="text-blue-600 dark:text-blue-400 hover:underline text-[11px] flex items-center gap-1 font-medium font-sans"
                            >
                              {pendingPay ? <Eye className="w-3 h-3" /> : <FileText className="w-3 h-3" />} View Receipt
                            </a>
                          )}
                        </div>
                      </TableCell>

                      {/* Status */}
                      <TableCell>
                        <AppealStatusBadge status={appealStatus} />
                      </TableCell>

                      {/* Admin Adjudication */}
                      <TableCell className="text-right space-y-1">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {appealStatus === 'Pending' ? (
                            canAdjudicate ? (
                              <div className="flex items-center justify-end gap-1">
                                <input
                                  type="text"
                                  placeholder="Admin remarks..."
                                  value={appealRemarks[appeal.id] || ''}
                                  onChange={e =>
                                    setAppealRemarks({ ...appealRemarks, [appeal.id]: e.target.value })
                                  }
                                  className="px-2.5 py-1 text-xs border border-[var(--border-medium)] rounded-xl bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--f-saffron)] focus:ring-1 focus:ring-amber-500/30 font-sans w-36"
                                />
                                <Button
                                  size="xs"
                                  variant="success"
                                  disabled={submittingId === appeal.id}
                                  onClick={() =>
                                    handleReview(appeal.id, 'Approved', 'Approved by Executive Committee')
                                  }
                                >
                                  Approve
                                </Button>
                                <Button
                                  size="xs"
                                  variant="destructive"
                                  disabled={submittingId === appeal.id}
                                  onClick={() =>
                                    handleReview(
                                      appeal.id,
                                      'Rejected',
                                      'Rejected after jury re-evaluation'
                                    )
                                  }
                                >
                                  Reject
                                </Button>
                              </div>
                            ) : (
                              <span
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)] font-sans"
                                title="Verify the ₹500 appeal payment in the Payments tab before approving or rejecting"
                              >
                                <Lock className="w-3 h-3 text-amber-500" />
                                Verify payment in Payments tab first
                              </span>
                            )
                          ) : (
                            <span className="text-xs text-[var(--text-muted)] font-sans">Adjudicated</span>
                          )}

                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            disabled={downloadingAppealId === appeal.id}
                            onClick={() => handleDownloadSingleAppealPdf(appeal)}
                            className="font-heading font-semibold text-[11px] cursor-pointer shrink-0"
                            title="Download PDF for this appeal"
                          >
                            {downloadingAppealId === appeal.id ? (
                              <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                            ) : (
                              <Download className="w-3 h-3 mr-1" />
                            )}
                            PDF
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
