'use client';

import React from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { AppealStatusBadge, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { useFest } from '@/lib/context/FestContext';
import { festService } from '@/lib/services/festService';
import { CheckCircle2, FileText, ExternalLink, Eye, RotateCcw, UserPlus, Users, AlertCircle, Edit2 } from 'lucide-react';
import { CollegePayment, Replacement, Student, isCategoryMatching } from '@/lib/types/fest';

interface ReplacementsTabProps {
  onRefresh?: () => void;
  onNavigateTab?: (tab: string) => void;
}

export function ReplacementsTab({ onRefresh, onNavigateTab }: ReplacementsTabProps) {
  const { refreshKey, triggerRefresh } = useFest();
  const [isRefreshing, setIsRefreshing] = React.useState(false);

  // Assign substitute modal state
  const [assignModalRep, setAssignModalRep] = React.useState<Replacement | null>(null);
  const [selectedSubStudentId, setSelectedSubStudentId] = React.useState<string>('');
  const [assignRemarks, setAssignRemarks] = React.useState<string>('');
  const [isSubmittingAssign, setIsSubmittingAssign] = React.useState<boolean>(false);

  // Edit replacement modal state
  const [editModalRep, setEditModalRep] = React.useState<Replacement | null>(null);
  const [editCollegeAfflNo, setEditCollegeAfflNo] = React.useState<number | undefined>(undefined);
  const [editItemId, setEditItemId] = React.useState<number | undefined>(undefined);
  const [editOriginalStudentId, setEditOriginalStudentId] = React.useState<string>('');
  const [editReplacementStudentId, setEditReplacementStudentId] = React.useState<string>('');
  const [editReason, setEditReason] = React.useState<string>('');
  const [editFeeAmount, setEditFeeAmount] = React.useState<number>(100);
  const [editPaymentStatus, setEditPaymentStatus] = React.useState<'verified' | 'unpaid' | 'waived'>('verified');
  const [editStatus, setEditStatus] = React.useState<'Pending' | 'Approved' | 'Rejected'>('Pending');
  const [isSubmittingEdit, setIsSubmittingEdit] = React.useState<boolean>(false);

  React.useEffect(() => {
    let isMounted = true;
    Promise.all([
      festService.fetchReplacements(),
      festService.fetchCollegePayments(),
      festService.fetchRegistrationsForCollege(undefined)
    ]).then(() => {
      if (isMounted) triggerRefresh();
    }).catch(() => null);

    return () => {
      isMounted = false;
    };
  }, []);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([
        festService.fetchReplacements(),
        festService.fetchCollegePayments(),
        festService.fetchRegistrationsForCollege(undefined)
      ]);
      triggerRefresh();
      if (onRefresh) onRefresh();
    } finally {
      setIsRefreshing(false);
    }
  };

  const replacements = React.useMemo(() => festService.getReplacements(), [refreshKey]);
  const colleges = React.useMemo(() => festService.getColleges(), [refreshKey]);
  const items = React.useMemo(() => festService.getItems(), [refreshKey]);
  const students = React.useMemo(() => festService.getStudents(), [refreshKey]);
  const registrations = React.useMemo(() => festService.getRegistrations(), [refreshKey]);
  const collegeMap = React.useMemo(() => new Map(colleges.map(c => [Number(c.affl_no), c])), [colleges]);
  const itemMap = React.useMemo(() => new Map(items.map(i => [Number(i.item_id || i.id), i])), [items]);

  const handleReview = async (id: string, status: 'Approved' | 'Rejected') => {
    const res = await festService.reviewReplacement(id, status);
    if (!res.success) {
      alert(res.error || `Failed to ${status.toLowerCase()} substitution`);
    } else {
      if (onRefresh) onRefresh();
      else triggerRefresh();
    }
  };

  const handleOpenAssignModal = (rep: Replacement) => {
    setAssignModalRep(rep);
    setSelectedSubStudentId('');
    setAssignRemarks(rep.reason || 'Direct replacement receipt verified by Admin');
  };

  const handleConfirmAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModalRep || !selectedSubStudentId) {
      alert('Please select a substitute student.');
      return;
    }

    setIsSubmittingAssign(true);
    try {
      const regId = assignModalRep.registration_id;
      const origStuId = assignModalRep.original_student_id;
      const cleanPaymentId = assignModalRep.payment_id?.startsWith('pay-')
        ? assignModalRep.payment_id.replace(/^pay-/, '')
        : assignModalRep.payment_id;

      // 1. Submit replacement record with verified payment details
      const submitRes = await festService.submitReplacement(
        regId,
        origStuId,
        selectedSubStudentId,
        assignRemarks || 'Direct replacement payment verified by Admin',
        {
          paymentId: cleanPaymentId || undefined,
          razorpayPaymentId: assignModalRep.razorpay_payment_id || undefined,
        }
      );

      if (!submitRes.success || !submitRes.replacement?.id) {
        alert(submitRes.error || 'Failed to submit substitution.');
        return;
      }

      // 2. Immediately execute approval transaction to update registrations, badges & DB
      const approveRes = await festService.reviewReplacement(submitRes.replacement.id, 'Approved');
      if (!approveRes.success) {
        alert(approveRes.error || 'Substitution created but approval transaction failed.');
      } else {
        alert('Substitution successfully assigned, verified and approved in database!');
        setAssignModalRep(null);
        triggerRefresh();
        if (onRefresh) onRefresh();
      }
    } catch (err: any) {
      alert(`Error assigning substitute: ${err.message || err}`);
    } finally {
      setIsSubmittingAssign(false);
    }
  };

  // Eligible substitute students for the modal
  const eligibleSubstituteCandidates = React.useMemo(() => {
    if (!assignModalRep) return [];
    const afflNo = assignModalRep.registration?.college_affl_no ||
      assignModalRep.original_student?.college_affl_no ||
      (assignModalRep as any).college_affl_no;
    if (!afflNo) return [];

    const itm = assignModalRep.registration?.item ||
      (assignModalRep.registration?.item_id ? itemMap.get(Number(assignModalRep.registration.item_id)) : null);

    const itmId = itm ? Number(itm.item_id || itm.id) : undefined;
    const itmPhase = itm?.phase || itm?.category;

    // Students from this college
    const collegeStudents = students.filter(s => Number(s.college_affl_no) === Number(afflNo));

    // Exclude original student and students already registered in this event
    const registeredStudentKeys = new Set(
      registrations
        .filter(r => Number(r.college_affl_no) === Number(afflNo) && Number(r.item_id) === itmId)
        .map(r => String(r.cic_no || r.chest_no).toLowerCase())
    );

    return collegeStudents.filter(s => {
      if (s.is_blocked) return false;
      if (s.id === assignModalRep.original_student_id) return false;
      if (s.cic_no && registeredStudentKeys.has(String(s.cic_no).toLowerCase())) return false;
      if (s.chest_no && registeredStudentKeys.has(String(s.chest_no).toLowerCase())) return false;

      // Phase/Category matching
      if (itmPhase) {
        const studentCategory = s.category || s.phase;
        if (!isCategoryMatching(studentCategory, itmPhase)) return false;
      }
      return true;
    });
  }, [assignModalRep, students, registrations, itemMap]);

  const handleOpenEditModal = (rep: Replacement) => {
    setEditModalRep(rep);
    const afflNo = rep.registration?.college_affl_no ||
      rep.original_student?.college_affl_no ||
      rep.replacement_student?.college_affl_no ||
      (rep as any).college_affl_no;
    setEditCollegeAfflNo(afflNo ? Number(afflNo) : undefined);

    const itm = rep.registration?.item ||
      (rep.registration?.item_id ? itemMap.get(Number(rep.registration.item_id)) : null) ||
      ((rep as any).item_id ? itemMap.get(Number((rep as any).item_id)) : null);
    setEditItemId(itm ? Number(itm.item_id || itm.id) : undefined);

    setEditOriginalStudentId(rep.original_student_id || rep.original_student?.id || '');
    setEditReplacementStudentId(rep.replacement_student_id || rep.replacement_student?.id || '');
    setEditReason(rep.reason || '');
    setEditFeeAmount(rep.fee_amount !== undefined ? Number(rep.fee_amount) : 100);
    const rawPayStatus = rep.payment_status || (rep.status === 'Approved' ? 'verified' : 'unpaid');
    setEditPaymentStatus(rawPayStatus === 'paid' ? 'verified' : rawPayStatus);
    setEditStatus((rep.status as any) || 'Pending');
  };

  const handleConfirmEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editModalRep) return;

    setIsSubmittingEdit(true);
    try {
      const itm = editItemId ? itemMap.get(editItemId) : null;
      const cleanPaymentId = editModalRep.payment_id?.startsWith('pay-')
        ? editModalRep.payment_id.replace(/^pay-/, '')
        : editModalRep.payment_id;

      const res = await festService.editReplacement({
        replacementId: editModalRep.id,
        paymentId: cleanPaymentId || undefined,
        itemId: editItemId,
        eventCode: itm?.item_code || itm?.code || (editModalRep.registration?.item as any)?.item_code || undefined,
        collegeAfflNo: editCollegeAfflNo,
        originalStudentId: editOriginalStudentId || undefined,
        replacementStudentId: editReplacementStudentId || undefined,
        reason: editReason,
        status: editStatus,
        paymentStatus: editPaymentStatus,
        feeAmount: editFeeAmount,
      });

      if (!res.success) {
        alert(res.error || 'Failed to update replacement.');
      } else {
        alert('Replacement request updated successfully!');
        setEditModalRep(null);
        triggerRefresh();
        if (onRefresh) onRefresh();
      }
    } catch (err: any) {
      alert(`Error updating replacement: ${err.message || err}`);
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  // Students from this college for the edit modal
  const editCollegeStudents = React.useMemo(() => {
    if (!editCollegeAfflNo) return [];
    return students.filter(s => Number(s.college_affl_no) === Number(editCollegeAfflNo));
  }, [students, editCollegeAfflNo]);

  // Original registered students for the selected event & college
  const editEventRegisteredStudents = React.useMemo(() => {
    if (!editCollegeAfflNo || !editItemId) return editCollegeStudents;
    const regStudents = registrations
      .filter(r => Number(r.college_affl_no) === Number(editCollegeAfflNo) && Number(r.item_id) === Number(editItemId))
      .map(r => {
        return students.find(s =>
          (r.cic_no && Number(s.cic_no) === Number(r.cic_no)) ||
          (r.chest_no && s.chest_no && String(s.chest_no).trim() === String(r.chest_no).trim()) ||
          (s.id === (r as any).student_id)
        );
      })
      .filter((s): s is Student => Boolean(s));

    return regStudents.length > 0 ? regStudents : editCollegeStudents;
  }, [registrations, students, editCollegeAfflNo, editItemId, editCollegeStudents]);

  // Eligible substitute students (not original student, not blocked)
  const editEligibleSubstitutes = React.useMemo(() => {
    return editCollegeStudents.filter(s => {
      if (s.is_blocked) return false;
      if (editOriginalStudentId && s.id === editOriginalStudentId) return false;
      return true;
    });
  }, [editCollegeStudents, editOriginalStudentId]);

  return (
    <div className="space-y-6">
      <Card className="[box-shadow:var(--shadow-card),var(--glass-highlight)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl overflow-hidden">
        <CardHeader className="pb-3 border-b border-[var(--border-subtle)]/60 flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle className="font-heading font-bold text-base text-[var(--text-primary)]">
              Participant Replacement Requests
            </CardTitle>
            <CardDescription className="text-xs text-[var(--text-muted)] font-sans">
              Emergency student substitutions (medical reasons, schedule clashes) requiring administrative approval
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            {onNavigateTab && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onNavigateTab('payments')}
                className="h-8 gap-1.5 text-xs font-heading font-medium border-emerald-500/30 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 shrink-0 cursor-pointer"
              >
                <span>Payments &amp; Fines Hub</span>
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className="h-8 gap-1.5 text-xs font-heading font-medium border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table className="min-w-[700px]">
            <TableHeader className="bg-[var(--bg-subtle)]">
              <TableRow>
                <TableHead className="font-heading font-bold text-xs text-[var(--text-secondary)]">College</TableHead>
                <TableHead className="font-heading font-bold text-xs text-[var(--text-secondary)]">Event</TableHead>
                <TableHead className="font-heading font-bold text-xs text-[var(--text-secondary)]">Original Participant</TableHead>
                <TableHead className="font-heading font-bold text-xs text-[var(--text-secondary)]">Replacement Student</TableHead>
                <TableHead className="font-heading font-bold text-xs text-[var(--text-secondary)]">Reason</TableHead>
                <TableHead className="font-heading font-bold text-xs text-[var(--text-secondary)] text-center">Fee Status</TableHead>
                <TableHead className="font-heading font-bold text-xs text-[var(--text-secondary)]">Status</TableHead>
                <TableHead className="text-right font-heading font-bold text-xs text-[var(--text-secondary)]">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {replacements.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8 text-xs text-[var(--text-muted)] font-sans">
                    No replacement requests
                  </TableCell>
                </TableRow>
              ) : (
                replacements.map(rep => {
                  const itm = (rep.registration?.item) || 
                              (rep.registration?.item_id ? itemMap.get(Number(rep.registration.item_id)) : null);
                  const eventCode = itm?.item_code || itm?.code || (rep.registration?.item as any)?.item_code || (rep.registration?.item as any)?.code || '';
                  const eventName = itm?.name_eng || itm?.name || rep.registration?.item?.name || 'Event';

                  const afflNo = rep.registration?.college_affl_no || 
                                 rep.original_student?.college_affl_no || 
                                 rep.replacement_student?.college_affl_no || 
                                 (rep as any).college_affl_no;
                  const college = afflNo ? collegeMap.get(Number(afflNo)) : null;
                  const collegeName = college?.name || (afflNo ? `College #${afflNo}` : '—');
                  const collegePlace = (college as any)?.place || college?.address || '';

                  return (
                    <TableRow key={rep.id} className="hover:bg-[var(--bg-hover)] transition-colors">
                      <TableCell>
                        <div className="font-heading font-semibold text-[var(--text-primary)] leading-tight">
                          {collegeName}
                        </div>
                        {afflNo && (
                          <span className="text-[10px] text-[var(--text-muted)] font-mono">
                            Affl #{afflNo}{collegePlace ? ` • ${collegePlace}` : ''}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {eventCode && (
                            <span className="font-mono text-amber-500 font-bold text-[11px] px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/20">
                              {eventCode}
                            </span>
                          )}
                          <span className="font-heading font-semibold text-[var(--text-primary)]">
                            {eventName}
                          </span>
                          {rep.is_direct_fee_submission && (
                            <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                              Direct Fee Receipt
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="font-heading font-medium text-rose-600 dark:text-rose-400">
                          {rep.original_student?.full_name || rep.original_student?.name || 'Registered Candidate'}
                        </div>
                        <span className="text-[10px] text-[var(--text-muted)] font-mono">
                          CIC: {rep.original_student?.cic_no || rep.original_student?.admission_no || rep.original_student?.chest_no || 'N/A'}
                        </span>
                      </TableCell>
                      <TableCell>
                        {rep.replacement_student ? (
                          <>
                            <div className="font-heading font-medium text-emerald-600 dark:text-emerald-400">
                              {rep.replacement_student?.full_name || rep.replacement_student?.name}
                            </div>
                            <span className="text-[10px] text-[var(--text-muted)] font-mono">
                              CIC: {rep.replacement_student?.cic_no || rep.replacement_student?.admission_no || rep.replacement_student?.chest_no || 'N/A'}
                            </span>
                          </>
                        ) : (
                          <div className="flex flex-col items-start gap-1">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
                              Awaiting Candidate
                            </span>
                            <span className="text-[10px] text-[var(--text-muted)] font-sans">
                              Fee Paid by College
                            </span>
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-[var(--text-secondary)] font-sans">{rep.reason}</TableCell>
                      <TableCell className="text-center whitespace-nowrap">
                        {rep.status === 'Approved' || rep.payment_status === 'verified' || rep.payment_id || rep.razorpay_payment_id ? (
                          <div className="flex flex-col items-center">
                            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[10px] font-bold font-mono">
                              <CheckCircle2 className="w-2.5 h-2.5 mr-0.5 inline" /> {rep.fee_amount !== undefined && rep.fee_amount === 0 ? 'Free (₹0)' : `₹${Math.min(100, Number(rep.fee_amount || 100))} Verified`}
                            </Badge>
                            {rep.razorpay_payment_id && (
                              <span className="text-[9px] text-[var(--text-muted)] font-mono mt-0.5 max-w-[110px] truncate" title={rep.razorpay_payment_id}>
                                {rep.razorpay_payment_id}
                              </span>
                            )}
                            {rep.receipt_url && (
                              <a
                                href={rep.receipt_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-xs cursor-pointer transition-colors mt-0.5"
                                title="Open Original Uploaded Bank Receipt / Screenshot"
                              >
                                <Eye className="w-2.5 h-2.5" /> View Receipt
                              </a>
                            )}
                          </div>
                        ) : rep.payment_status === 'waived' ? (
                          <div className="flex flex-col items-center">
                            <Badge variant="outline" className="text-[10px] font-mono">Waived</Badge>
                            {rep.receipt_url && (
                              <a
                                href={rep.receipt_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-xs cursor-pointer transition-colors mt-0.5"
                                title="Open Original Uploaded Bank Receipt / Screenshot"
                              >
                                <Eye className="w-2.5 h-2.5" /> View Receipt
                              </a>
                            )}
                          </div>
                        ) : (
                          <div className="flex flex-col items-center gap-1">
                            <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30 text-[10px] font-mono font-bold">
                              Unpaid (₹{rep.fee_amount || 100})
                            </Badge>
                            {rep.receipt_url && (
                              <a
                                href={rep.receipt_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[9px] font-sans font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-0.5"
                                title="Open Original Uploaded Bank Receipt / Screenshot"
                              >
                                <ExternalLink className="w-2.5 h-2.5" /> Original Receipt
                              </a>
                            )}
                            {rep.status === 'Pending' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  if (confirm(`Waive the ₹${rep.fee_amount || 100} replacement fee for this request?`)) {
                                    await festService.waiveReplacementFee(rep.id);
                                    if (onRefresh) onRefresh();
                                    else triggerRefresh();
                                  }
                                }}
                                className="text-[9px] font-sans font-medium text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                                title="Exempt / waive fee for this request"
                              >
                                Waive Fee
                              </button>
                            )}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <AppealStatusBadge status={rep.status} />
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {/* Only show Edit button for pending replacements and unassigned direct submissions */}
                          {(rep.status === 'Pending' || (rep.is_direct_fee_submission && !rep.replacement_student)) && (
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() => handleOpenEditModal(rep)}
                              className="h-7 text-xs font-semibold gap-1 border-[var(--border-medium)] hover:bg-[var(--bg-subtle)]"
                              title="Edit event, candidates, reason, or payment"
                            >
                              <Edit2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                              <span>Edit</span>
                            </Button>
                          )}

                          {rep.is_direct_fee_submission && !rep.replacement_student ? (
                            <Button
                              size="xs"
                              variant="saffron"
                              onClick={() => handleOpenAssignModal(rep)}
                              className="h-7 text-xs font-semibold gap-1"
                              title="Assign substitute student from this college"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>Assign Substitute</span>
                            </Button>
                          ) : rep.status === 'Pending' ? (
                            <>
                              <Button
                                size="xs"
                                variant="success"
                                onClick={() => handleReview(rep.id, 'Approved')}
                              >
                                Approve
                              </Button>
                              <Button
                                size="xs"
                                variant="destructive"
                                onClick={() => handleReview(rep.id, 'Rejected')}
                              >
                                Reject
                              </Button>
                            </>
                          ) : (
                            <span className="text-xs text-[var(--text-muted)] font-sans">Resolved</span>
                          )}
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

      {/* Modal for Assigning Substitute Student on Direct Fee Receipt */}
      {assignModalRep && (
        <Modal
          isOpen={Boolean(assignModalRep)}
          onClose={() => setAssignModalRep(null)}
          title="Assign Substitute Participant"
          description="Link an eligible substitute student from this college and approve the substitution."
          maxWidth="lg"
        >
          <form onSubmit={handleConfirmAssignment} className="space-y-4 pt-1">
            <div className="p-3 bg-[var(--bg-subtle)]/70 rounded-xl border border-[var(--border-subtle)] space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-muted)] font-medium">College:</span>
                <span className="font-heading font-bold text-[var(--text-primary)]">
                  #{assignModalRep.registration?.college_affl_no || (assignModalRep as any).college_affl_no} {collegeMap.get(Number(assignModalRep.registration?.college_affl_no || (assignModalRep as any).college_affl_no))?.name}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-muted)] font-medium">Event:</span>
                <span className="font-heading font-bold text-[var(--text-primary)]">
                  {assignModalRep.registration?.item?.item_code || (assignModalRep.registration?.item as any)?.code || ''} - {assignModalRep.registration?.item?.name_eng || assignModalRep.registration?.item?.name || 'Event'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-muted)] font-medium">Current Registered Student:</span>
                <span className="font-heading font-bold text-rose-600 dark:text-rose-400">
                  {assignModalRep.original_student?.name || 'Current Participant'} (CIC: {assignModalRep.original_student?.cic_no || 'N/A'})
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-muted)] font-medium">Fee Payment:</span>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  ₹{assignModalRep.fee_amount || 100} Verified (Ref: {assignModalRep.razorpay_payment_id || 'Direct'})
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-heading font-bold text-[var(--text-primary)]">
                Select Substitute Student <span className="text-rose-500">*</span>
              </label>
              {eligibleSubstituteCandidates.length === 0 ? (
                <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-lg text-xs text-rose-600 dark:text-rose-400 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>No eligible substitute students found matching the category/phase for this college.</span>
                </div>
              ) : (
                <select
                  value={selectedSubStudentId}
                  onChange={e => setSelectedSubStudentId(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--f-saffron)]"
                >
                  <option value="">-- Choose an eligible substitute participant --</option>
                  {eligibleSubstituteCandidates.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name} (CIC: {s.cic_no || 'N/A'}, Class: {s.class || s.phase})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-heading font-bold text-[var(--text-primary)]">
                Remarks / Reason
              </label>
              <input
                type="text"
                value={assignRemarks}
                onChange={e => setAssignRemarks(e.target.value)}
                placeholder="Reason or admin remarks for this substitution..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)] focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAssignModalRep(null)}
                disabled={isSubmittingAssign}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="saffron"
                size="sm"
                disabled={isSubmittingAssign || !selectedSubStudentId}
                className="gap-1.5 font-heading font-bold"
              >
                {isSubmittingAssign ? 'Assigning...' : 'Confirm & Approve Substitution'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Modal for Editing Replacement Request */}
      {editModalRep && (
        <Modal
          isOpen={Boolean(editModalRep)}
          onClose={() => setEditModalRep(null)}
          title="Edit Replacement Request"
          description={`Update details, event, candidates, fee or status for Affiliation #${editCollegeAfflNo || '—'}`}
        >
          <form onSubmit={handleConfirmEdit} className="space-y-4">
            {/* College info banner */}
            <div className="p-2.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center justify-between text-xs">
              <div>
                <span className="font-heading font-bold text-[var(--text-primary)]">
                  {collegeMap.get(Number(editCollegeAfflNo))?.name || `College #${editCollegeAfflNo}`}
                </span>
                <span className="text-[10px] text-[var(--text-muted)] font-mono block">
                  Affiliation #{editCollegeAfflNo}
                </span>
              </div>
              {editModalRep.razorpay_payment_id && (
                <span className="text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                  Ref: {editModalRep.razorpay_payment_id}
                </span>
              )}
            </div>

            {/* Event selector */}
            <div className="space-y-1">
              <label className="text-xs font-heading font-bold text-[var(--text-primary)]">
                Registered Event <span className="text-rose-500 font-bold">*</span>
              </label>
              <select
                value={editItemId || ''}
                onChange={e => {
                  const newItmId = Number(e.target.value);
                  setEditItemId(newItmId || undefined);
                  setEditOriginalStudentId('');
                }}
                className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--f-saffron)]"
                required
              >
                <option value="">-- Select Event --</option>
                {items.map(itm => (
                  <option key={itm.id} value={Number(itm.item_id || itm.id)}>
                    {itm.item_code || itm.code}: {itm.name_eng || itm.name} ({itm.phase || itm.category})
                  </option>
                ))}
              </select>
            </div>

            {/* Students Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Original Student */}
              <div className="space-y-1">
                <label className="text-xs font-heading font-bold text-[var(--text-primary)]">
                  Student to Replace (Original)
                </label>
                <select
                  value={editOriginalStudentId}
                  onChange={e => setEditOriginalStudentId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--f-saffron)]"
                >
                  <option value="">-- Choose Registered Student --</option>
                  {editEventRegisteredStudents.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.full_name || s.name} (CIC: {s.cic_no || s.chest_no || 'N/A'})
                    </option>
                  ))}
                </select>
              </div>

              {/* Substitute Student */}
              <div className="space-y-1">
                <label className="text-xs font-heading font-bold text-[var(--text-primary)]">
                  Replacement Student (Substitute)
                </label>
                <select
                  value={editReplacementStudentId}
                  onChange={e => setEditReplacementStudentId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--f-saffron)]"
                >
                  <option value="">-- Choose Substitute Student --</option>
                  {editEligibleSubstitutes.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.full_name || s.name} ({s.category || s.phase}) - CIC: {s.cic_no || s.chest_no || 'N/A'}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Reason input */}
            <div className="space-y-1">
              <label className="text-xs font-heading font-bold text-[var(--text-primary)]">
                Reason for Substitution / Admin Remarks
              </label>
              <textarea
                value={editReason}
                onChange={e => setEditReason(e.target.value)}
                rows={2}
                placeholder="e.g. Medical emergency, severe clash, or fee receipt reallocation..."
                className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--f-saffron)]"
              />
            </div>

            {/* Fee & Payment Status */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-heading font-bold text-[var(--text-primary)]">
                  Fee Amount (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  step={50}
                  value={editFeeAmount}
                  onChange={e => setEditFeeAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-heading font-bold text-[var(--text-primary)]">
                  Fee Status
                </label>
                <select
                  value={editPaymentStatus}
                  onChange={e => setEditPaymentStatus(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)] focus:outline-none"
                >
                  <option value="verified">Verified / Paid</option>
                  <option value="unpaid">Unpaid</option>
                  <option value="waived">Waived / Exempt</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-heading font-bold text-[var(--text-primary)]">
                  Request Status
                </label>
                <select
                  value={editStatus}
                  onChange={e => setEditStatus(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--border-medium)] bg-[var(--bg-surface)] text-[var(--text-primary)] focus:outline-none"
                >
                  <option value="Pending">Pending</option>
                  <option value="Approved">Approved</option>
                  <option value="Rejected">Rejected</option>
                </select>
              </div>
            </div>

            {/* Modal actions */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditModalRep(null)}
                disabled={isSubmittingEdit}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="saffron"
                size="sm"
                disabled={isSubmittingEdit}
                className="gap-1.5 font-heading font-bold"
              >
                {isSubmittingEdit ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
