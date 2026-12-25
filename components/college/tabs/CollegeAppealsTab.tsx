'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { AppealStatusBadge, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CollegePaymentModal } from '@/components/college/CollegePaymentModal';
import { Appeal, Student, Item, College, Registration, CollegePayment } from '@/lib/types/fest';
import { festService } from '@/lib/services/festService';
import { useFest } from '@/lib/context/FestContext';
import { generateAppealsPdf } from '@/lib/utils/appealsPdf';
import { FileText, CheckCircle2, ChevronDown, CreditCard, Clock, Lock, Eye, AlertCircle, Download, Loader2 } from 'lucide-react';

interface CollegeAppealsTabProps {
  appeals: Appeal[];
  students?: Student[];
  college?: College;
  allItems?: Item[];
  registrations?: Registration[];
  onRefresh?: () => void;
  onOpenAppealModal?: () => void;
}

export function CollegeAppealsTab({
  appeals = [],
  students = [],
  college,
  allItems = [],
  registrations = [],
  onRefresh
}: CollegeAppealsTabProps) {
  const { refreshKey, festSettings, triggerRefresh } = useFest();
  const [activeSubTab, setActiveSubTab] = useState<'form' | 'status'>('form');
  const [payingAppeal, setPayingAppeal] = useState<Appeal | null>(null);
  const [downloadingAppealId, setDownloadingAppealId] = useState<string | null>(null);
  const [payments, setPayments] = useState<CollegePayment[]>(() =>
    college?.affl_no ? festService.getCollegePayments(college.affl_no) : []
  );

  // Form State
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [participantName, setParticipantName] = useState<string>('');
  const [chestNo, setChestNo] = useState<string>('');
  const [selectedItemId, setSelectedItemId] = useState<string>('');
  const [grounds, setGrounds] = useState<string>('');
  const [isSubmitted, setIsSubmitted] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');

  const isFineBlocked = Boolean(festSettings?.fine_payment_blocked);
  const isAppealLocked = Boolean(festSettings?.appeal_locked);

  useEffect(() => {
    const affl = college?.affl_no;
    if (affl) {
      festService.fetchCollegePayments(Number(affl)).then(res => {
        if (res) setPayments(res);
      });
    }
  }, [college?.affl_no, refreshKey]);

  const findPendingPaymentForAppeal = (ap: Appeal): CollegePayment | null => {
    const pending = payments.filter(p => p.status === 'pending' && (p.payment_reason || '').toLowerCase() !== 'replacement');
    return (
      pending.find(p => p.appeal_id === ap.id) ||
      pending.find(
        p =>
          (p.payment_reason || '').toLowerCase() === 'appeal' &&
          (!p.item_id || Number(p.item_id) === Number(ap.item_id))
      ) ||
      pending.find(p => ['all', 'general'].includes((p.payment_reason || '').toLowerCase())) ||
      null
    );
  };

  const handleDownloadSingleAppealPdf = async (appeal: Appeal) => {
    setDownloadingAppealId(appeal.id);
    try {
      const matchedItem =
        appeal.item || allItems.find(i => Number(i.item_id || i.id) === Number(appeal.item_id));
      const enrichedAppeal: Appeal = {
        ...appeal,
        college: appeal.college || college,
        item: matchedItem,
      };
      const doc = await generateAppealsPdf({
        appeals: [enrichedAppeal],
        festTitle: festSettings?.fest_name || "Wafy Wafiyya / State Arts Fest'2026",
        filterLabel: 'Individual Appeal',
      });
      const dateStamp = new Date().toISOString().slice(0, 10);
      const rawCode = matchedItem?.item_code || matchedItem?.code || `Item_${appeal.item_id}`;
      const rawChest = appeal.chest_no || appeal.student?.chest_no || appeal.id.slice(0, 8);
      const safePart = (s: string) => s.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
      doc.save(`Appeal_${safePart(String(rawCode))}_${safePart(String(rawChest))}_${dateStamp}.pdf`);
    } catch (err: any) {
      alert(err?.message || 'Failed to generate Appeal PDF.');
    } finally {
      setDownloadingAppealId(null);
    }
  };

  // Auto-fill college name
  const collegeName = college?.name;

  // Active registrations for this college
  const activeRegistrations = useMemo(() => {
    if (registrations && registrations.length > 0) return registrations;
    if (college) return festService.getRegistrations(college.affl_no || college.id);
    return [];
  }, [registrations, college]);

  const isStudentInRegistration = React.useCallback((student: Student, reg: Registration) => {
    const sId = String(student.id || '').trim();
    const sChest = String(student.chest_no || '').trim().toLowerCase();
    const sAdm = String(student.admission_no || '').trim().toLowerCase();
    const sCic = String(student.cic_no || '').trim().toLowerCase();

    const regChest = String(reg.chest_no || '').trim().toLowerCase();
    if (regChest && (regChest === sChest || regChest === sAdm || regChest === sCic)) {
      return true;
    }

    const checkPerson = (p?: Partial<Student> | null) => {
      if (!p) return false;
      if (p.id && sId && String(p.id) === sId) return true;
      const pChest = String(p.chest_no || '').trim().toLowerCase();
      const pAdm = String(p.admission_no || '').trim().toLowerCase();
      const pCic = String(p.cic_no || '').trim().toLowerCase();
      return (
        (pChest && (pChest === sChest || pChest === sAdm || pChest === sCic)) ||
        (pAdm && (pAdm === sAdm || pAdm === sCic || pAdm === sChest)) ||
        (pCic && (pCic === sCic || pCic === sAdm || pCic === sChest))
      );
    };

    if (checkPerson(reg.student)) return true;
    if (reg.participants && reg.participants.some(p => checkPerson(p))) return true;
    return false;
  }, []);

  const isItemInRegistration = React.useCallback((item: Item, reg: Registration) => {
    const numItemId = Number(item.item_id);
    if (!Number.isNaN(numItemId) && Number(reg.item_id) === numItemId) return true;
    if (String(reg.item_id) === String(item.id)) return true;
    if (reg.item) {
      if (!Number.isNaN(numItemId) && Number(reg.item.item_id) === numItemId) return true;
      if (String(reg.item.id) === String(item.id)) return true;
    }
    return false;
  }, []);

  // Only students who have at least one registration in this college
  const registeredStudents = useMemo(() => {
    return students.filter(s => activeRegistrations.some(r => isStudentInRegistration(s, r)));
  }, [students, activeRegistrations, isStudentInRegistration]);

  // Only events that this college has registered for
  const registeredItems = useMemo(() => {
    return allItems.filter(item => activeRegistrations.some(r => isItemInRegistration(item, r)));
  }, [allItems, activeRegistrations, isItemInRegistration]);

  // Filter registered students based on selected event (if any)
  const availableStudents = useMemo(() => {
    if (!selectedItemId) {
      return registeredStudents;
    }
    const selectedItem = registeredItems.find(
      i => String(i.id) === selectedItemId || String(i.item_id) === selectedItemId
    );
    if (!selectedItem) return [];
    return registeredStudents.filter(s =>
      activeRegistrations.some(
        r => isItemInRegistration(selectedItem, r) && isStudentInRegistration(s, r)
      )
    );
  }, [selectedItemId, registeredItems, registeredStudents, activeRegistrations, isItemInRegistration, isStudentInRegistration]);

  // Filter registered events based on selected student (if any)
  const availableItems = useMemo(() => {
    if (!selectedStudentId) {
      return registeredItems;
    }
    const selectedStudent = registeredStudents.find(
      std => String(std.id) === selectedStudentId || String(std.admission_no) === selectedStudentId
    );
    if (!selectedStudent) return [];
    return registeredItems.filter(item =>
      activeRegistrations.some(
        r => isItemInRegistration(item, r) && isStudentInRegistration(selectedStudent, r)
      )
    );
  }, [selectedStudentId, registeredStudents, registeredItems, activeRegistrations, isItemInRegistration, isStudentInRegistration]);

  // Handle Event selection change
  const handleItemSelect = (itemId: string) => {
    setSelectedItemId(itemId);
    if (selectedStudentId && itemId) {
      const item = registeredItems.find(i => String(i.id) === itemId || String(i.item_id) === itemId);
      const student = registeredStudents.find(std => String(std.id) === selectedStudentId);
      const stillMatches =
        item &&
        student &&
        activeRegistrations.some(r => isItemInRegistration(item, r) && isStudentInRegistration(student, r));
      if (!stillMatches) {
        setSelectedStudentId('');
        setParticipantName('');
        setChestNo('');
      }
    }
  };

  // Handle participant selection change
  const handleStudentSelect = (studentId: string) => {
    setSelectedStudentId(studentId);
    if (!studentId) {
      setParticipantName('');
      setChestNo('');
      return;
    }

    const s = registeredStudents.find(
      std => String(std.id) === studentId || String(std.admission_no) === studentId
    );
    if (s) {
      setParticipantName(s.full_name || s.name || '');
      setChestNo(String(s.chest_no ?? s.admission_no ?? ''));
      if (selectedItemId) {
        const item = registeredItems.find(i => String(i.id) === selectedItemId || String(i.item_id) === selectedItemId);
        const stillMatches =
          item &&
          activeRegistrations.some(r => isItemInRegistration(item, r) && isStudentInRegistration(s, r));
        if (!stillMatches) {
          setSelectedItemId('');
        }
      }
    }
  };

  const resetForm = () => {
    setSelectedStudentId('');
    setParticipantName('');
    setChestNo('');
    setSelectedItemId('');
    setGrounds('');
    setErrorMessage('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAppealLocked) {
      setErrorMessage('Appeal applications are currently locked by the Fest Directorate. New appeals can only be submitted after unlocking.');
      return;
    }
    if (!selectedItemId) {
      setErrorMessage('Please select an event.');
      return;
    }
    if (!grounds.trim()) {
      setErrorMessage('Please provide grounds and a brief description of the appeal.');
      return;
    }

    const item = allItems.find(i => String(i.id) === selectedItemId || String(i.item_id) === selectedItemId);

    const res = await festService.submitAppeal({
      college_affl_no: college?.affl_no,
      phase: item?.phase || item?.category || 'Senior',
      item_id: item?.item_id || (item ? Number(item.id) : 1),
      participant_name: participantName || null,
      chest_no: chestNo || null,
      reason_for_appeal: grounds.trim(),
      reason: grounds.trim(),
      appeal_description: grounds.trim(),
      fee_receipt_url: null,
      current_status: 'Pending',
      status: 'Pending',
      team_manager_name: college?.team_manager_name || 'Team Manager',
      mobile_number: college?.team_manager_phone || college?.staff_coordinator_phone || college?.contact_no || ''
    });

    if (!res.success) {
      setErrorMessage(res.error || 'Failed to submit appeal');
      return;
    }

    resetForm();
    setIsSubmitted(true);
    if (onRefresh) onRefresh();
    setTimeout(() => {
      setIsSubmitted(false);
      setActiveSubTab('status');
    }, 1200);
  };

  return (
    <div className="space-y-6">
      {/* Top Segmented Tab Navigation - Fest Saffron/Surface tokens */}
      <div className="bg-[var(--bg-subtle)] p-1 rounded-2xl border border-[var(--border-subtle)] flex items-center shadow-xs">
        <button
          type="button"
          onClick={() => setActiveSubTab('form')}
          className={`flex-1 py-2.5 px-4 text-xs sm:text-sm font-heading rounded-xl transition-all duration-200 text-center flex items-center justify-center gap-1.5 cursor-pointer ${activeSubTab === 'form'
            ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm border border-[var(--border-subtle)] font-bold'
            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] font-medium'
            }`}
        >
          {isAppealLocked && <Lock className="w-3.5 h-3.5 text-rose-500" />}
          Appeal Form
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('status')}
          className={`flex-1 py-2.5 px-4 text-xs sm:text-sm font-heading rounded-xl transition-all duration-200 text-center flex items-center justify-center gap-2 cursor-pointer ${activeSubTab === 'status'
            ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm border border-[var(--border-subtle)] font-bold'
            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] font-medium'
            }`}
        >
          Appeal Status
          {appeals.length > 0 && (
            <Badge variant="saffron" size="sm" className="font-mono font-bold">
              {appeals.length}
            </Badge>
          )}
        </button>
      </div>

      {isAppealLocked && (
        <div className="p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-200 flex items-start gap-3 shadow-sm">
          <Lock className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <div>
            <h4 className="font-bold text-sm font-heading">Appeal Applications Are Locked</h4>
            <p className="text-xs mt-0.5 opacity-90 font-sans leading-relaxed">
              The Fest Directorate has locked new appeal applications for all colleges. You can still view your submitted appeals in Appeal Status; new applications will be possible only after unlocking.
            </p>
          </div>
        </div>
      )}

      {/* SUB-TAB 1: APPEAL FORM */}
      {activeSubTab === 'form' && (
        <Card className="[box-shadow:var(--shadow-card),var(--glass-highlight)]">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-[var(--f-saffron)] shadow-[0_0_8px_var(--f-saffron)]" />
                </span>
                <CardTitle className="text-xl sm:text-2xl font-bold font-heading tracking-tight text-[var(--text-primary)]">
                  Submit a New Appeal
                </CardTitle>
              </div>
              <CardDescription className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 font-sans">
                Fill out the details below to submit a formal appeal for an event.
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent className="space-y-6">
            {isAppealLocked ? (
              <div className="py-12 flex flex-col items-center justify-center text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center border border-rose-500/25">
                  <Lock className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold font-heading text-[var(--text-primary)]">
                  Appeal Applications Locked
                </h3>
                <p className="text-xs font-sans text-[var(--text-secondary)] max-w-md">
                  New appeal submissions are currently closed by the Fest Directorate. Applications will be possible only after unlocking.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setActiveSubTab('status')}
                  className="font-heading font-semibold text-xs mt-1"
                >
                  View Appeal Status ({appeals.length})
                </Button>
              </div>
            ) : isSubmitted ? (
              <div className="py-12 flex flex-col items-center justify-center text-center space-y-3">
                <div className="w-14 h-14 rounded-full bg-emerald-500/10 text-emerald-500 dark:text-emerald-400 flex items-center justify-center border border-emerald-500/20 animate-bounce">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="text-base font-bold font-heading text-[var(--text-primary)]">Appeal Submitted Successfully</h3>
                <p className="text-xs font-sans text-[var(--text-secondary)] max-w-md">
                  Your formal appeal has been lodged with the Fest Executive Committee. Redirecting to Appeal Status...
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-6">
                {errorMessage && (
                  <div className="p-3 text-xs bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-600 dark:text-rose-400 font-medium">
                    {errorMessage}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Name of the Participant - Dynamic filtering based on event selection */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-heading font-semibold text-[var(--text-secondary)]">
                      Name of the Participant
                      {selectedItemId && availableStudents.length > 0 && (
                        <span className="ml-1.5 text-[10px] text-emerald-600 dark:text-emerald-400 font-normal">
                          ({availableStudents.length} registered)
                        </span>
                      )}
                    </label>
                    <div className="relative">
                      <select
                        value={selectedStudentId}
                        onChange={e => handleStudentSelect(e.target.value)}
                        className="w-full bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl px-3.5 py-2.5 text-xs font-sans font-medium text-[var(--text-primary)] focus:outline-none focus:border-[var(--f-saffron)] focus:ring-2 focus:ring-amber-500/30 appearance-none transition-colors"
                      >
                        {availableStudents.length === 0 ? (
                          <option value="">
                            {selectedItemId
                              ? 'No registered students for this event'
                              : 'No registered students found'}
                          </option>
                        ) : (
                          <>
                            <option value="">Select a registered student...</option>
                            {availableStudents.map(s => (
                              <option key={s.id} value={s.id}>
                                {s.full_name || s.name} {(s.cic_no || s.admission_no || s.cic_number || s.chest_no) ? `(CIC: ${s.cic_no || s.admission_no || s.cic_number || s.chest_no})` : ''}
                              </option>
                            ))}
                          </>
                        )}
                      </select>
                      <ChevronDown className="w-4 h-4 text-[var(--text-muted)] absolute right-3 top-3 pointer-events-none" />
                    </div>
                  </div>

                  {/* Name of the College */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-heading font-semibold text-[var(--text-secondary)]">
                      Name of the College
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={collegeName || ''}
                      className="w-full bg-[var(--bg-subtle)] border border-[var(--border-subtle)] rounded-xl px-3.5 py-2.5 text-xs font-heading font-semibold text-[var(--text-muted)] uppercase tracking-wide cursor-not-allowed select-none"
                    />
                  </div>

                  {/* Chest No (Optional) */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-heading font-semibold text-[var(--text-secondary)]">
                      Chest No (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="Enter chest number if applicable"
                      value={chestNo}
                      onChange={e => setChestNo(e.target.value)}
                      className="w-full bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl px-3.5 py-2.5 text-xs font-mono font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--f-saffron)] focus:ring-2 focus:ring-amber-500/30 transition-colors"
                    />
                  </div>

                  {/* Name of the Event */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-heading font-semibold text-[var(--text-secondary)]">
                      Name of the Event
                    </label>
                    <div className="relative">
                      <select
                        value={selectedItemId}
                        onChange={e => handleItemSelect(e.target.value)}
                        className="w-full bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl px-3.5 py-2.5 text-xs font-sans font-medium text-[var(--text-primary)] focus:outline-none focus:border-[var(--f-saffron)] focus:ring-2 focus:ring-amber-500/30 appearance-none transition-colors"
                        required
                      >
                        {availableItems.length === 0 ? (
                          <option value="">
                            {selectedStudentId
                              ? 'No registered events for this student'
                              : 'No registered events found'}
                          </option>
                        ) : (
                          <>
                            <option value="">Select a registered event...</option>
                            {availableItems.map(item => (
                              <option key={item.id} value={item.id}>
                                {item.code || item.item_code} - {item.name_eng || item.name}
                              </option>
                            ))}
                          </>
                        )}
                      </select>
                      <ChevronDown className="w-4 h-4 text-[var(--text-muted)] absolute right-3 top-3 pointer-events-none" />
                    </div>
                  </div>
                </div>

                {/* Grounds and Brief Description of Appeal */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-heading font-semibold text-[var(--text-secondary)]">
                    Grounds and Brief Description of Appeal
                  </label>
                  <textarea
                    rows={4}
                    placeholder="Provide a clear and concise reason for your appeal..."
                    value={grounds}
                    onChange={e => setGrounds(e.target.value)}
                    className="w-full bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl p-3.5 text-xs font-sans font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--f-saffron)] focus:ring-2 focus:ring-amber-500/30 transition-colors resize-none"
                    required
                  />
                </div>

                {/* Appeal Fee Notice */}
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-3">
                  <CreditCard className="w-4 h-4 text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)] shrink-0 mt-0.5" />
                  <div className="space-y-0.5 text-xs">
                    <p className="font-heading font-bold text-[var(--text-primary)]">
                      Fixed Appeal Fee: ₹500 per Appeal
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                      Submitting this appeal automatically adds a ₹500 appeal fee to your institution&apos;s <strong>Payments</strong> tab. You can pay online via Razorpay and upload the receipt immediately after submission. The Executive Committee can approve or reject your appeal once payment is verified.
                    </p>
                  </div>
                </div>

                {/* Form Buttons */}
                <div className="pt-4 flex items-center justify-end gap-3 border-t border-[var(--border-subtle)]">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={resetForm}
                    className="font-heading"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="saffron"
                    className="font-heading font-bold"
                  >
                    Submit Appeal
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      )}

      {/* SUB-TAB 2: APPEAL STATUS TABLE */}
      {activeSubTab === 'status' && (
        <Card className="[box-shadow:var(--shadow-card),var(--glass-highlight)]">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4">
            <div>
              <CardTitle className="text-xl sm:text-2xl font-bold font-heading tracking-tight text-[var(--text-primary)]">
                Submitted Grievances & Appeals
              </CardTitle>
              <CardDescription className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 font-sans">
                Track the status and admin decision for your institution&apos;s submitted appeals
              </CardDescription>
            </div>
            <Button
              size="sm"
              variant={isAppealLocked ? 'outline' : 'saffron'}
              disabled={isAppealLocked}
              onClick={() => setActiveSubTab('form')}
              title={isAppealLocked ? 'Appeal applications are locked by the Fest Directorate' : undefined}
              className="font-heading font-bold self-start sm:self-auto shrink-0 disabled:opacity-60"
            >
              {isAppealLocked ? (
                <>
                  <Lock className="w-3.5 h-3.5 mr-1.5" /> Appeals Locked
                </>
              ) : (
                '+ New Appeal'
              )}
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <Table containerClassName="rounded-xl border border-[var(--border-subtle)] overflow-x-auto">
              <TableHeader>
                <TableRow>
                  <TableHead>Event</TableHead>
                  <TableHead className="whitespace-nowrap">Participant / Chest No</TableHead>
                  <TableHead>Grounds &amp; Description</TableHead>
                  <TableHead className="whitespace-nowrap">Fee Status (₹500)</TableHead>
                  <TableHead className="whitespace-nowrap">Status</TableHead>
                  <TableHead>Admin Remarks</TableHead>
                  <TableHead className="text-right whitespace-nowrap">PDF</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {appeals.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-12 text-[var(--text-muted)] text-xs">
                      No appeals filed by your institution. Click &quot;Appeal Form&quot; to submit a new appeal.
                    </TableCell>
                  </TableRow>
                ) : (
                  appeals.map(a => {
                    const isPaid = Boolean(a.is_paid);
                    const isWaived = Boolean(a.is_waived);
                    const feeAmt = Number(a.fee_amount) > 0 ? Number(a.fee_amount) : 500;
                    const pendingPay = !isPaid && !isWaived ? findPendingPaymentForAppeal(a) : null;

                    return (
                    <TableRow key={a.id}>
                      <TableCell className="text-xs">
                        <div className="font-heading font-bold text-[var(--text-primary)]">
                          {a.item?.name_eng || a.item?.name || `Item #${a.item_id}`}
                        </div>
                        {a.item?.code || a.item?.item_code ? (
                          <div className="text-[10px] text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)] font-mono font-semibold">
                            {a.item?.code || a.item?.item_code}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="font-heading font-semibold text-[var(--text-primary)]">{a.participant_name || 'N/A'}</div>
                        {a.chest_no && (
                          <div className="text-[10px] text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)] font-mono font-semibold">
                            CIC / Chest: {a.chest_no}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-[var(--text-secondary)] font-sans max-w-xs leading-relaxed">
                        {a.reason || a.reason_for_appeal || a.appeal_description || 'N/A'}
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="flex flex-col items-start gap-1">
                          {isPaid ? (
                            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[10px] font-mono font-bold">
                              <CheckCircle2 className="w-2.5 h-2.5 mr-1 inline" /> Paid (₹{feeAmt})
                            </Badge>
                          ) : isWaived ? (
                            <Badge variant="outline" className="text-[10px] font-mono">
                              Waived
                            </Badge>
                          ) : pendingPay ? (
                            <>
                              <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[10px] font-mono font-bold">
                                <Clock className="w-2.5 h-2.5 mr-1 inline animate-pulse" /> Verification Pending
                              </Badge>
                              {pendingPay.receipt_url && (
                                <a
                                  href={pendingPay.receipt_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-blue-600 dark:text-blue-400 text-[10px] hover:underline flex items-center gap-1 font-semibold"
                                >
                                  <Eye className="w-3 h-3" /> View Receipt
                                </a>
                              )}
                            </>
                          ) : (
                            <>
                              <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30 text-[10px] font-mono font-bold">
                                <AlertCircle className="w-2.5 h-2.5 mr-1 inline" /> Unpaid (₹{feeAmt})
                              </Badge>
                              <Button
                                type="button"
                                size="xs"
                                disabled={isFineBlocked}
                                onClick={() => setPayingAppeal(a)}
                                className={`h-6 px-2 text-[10px] font-bold flex items-center gap-1 ${
                                  isFineBlocked
                                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 cursor-not-allowed'
                                    : 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer'
                                }`}
                              >
                                {isFineBlocked ? (
                                  <>
                                    <Lock className="w-2.5 h-2.5" /> Suspended
                                  </>
                                ) : (
                                  <>
                                    <CreditCard className="w-2.5 h-2.5" /> Pay ₹{feeAmt}
                                  </>
                                )}
                              </Button>
                            </>
                          )}
                          {a.fee_receipt_url && !pendingPay?.receipt_url && (
                            <a
                              href={a.fee_receipt_url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)] text-[11px] hover:underline flex items-center gap-1 font-semibold"
                            >
                              <FileText className="w-3 h-3" /> Proof
                            </a>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <AppealStatusBadge status={a.status || a.current_status || 'Pending'} />
                      </TableCell>
                      <TableCell className="text-xs text-[var(--text-muted)] italic font-sans">
                        {a.admin_remarks || 'Pending review'}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          disabled={downloadingAppealId === a.id}
                          onClick={() => handleDownloadSingleAppealPdf(a)}
                          className="font-heading font-semibold text-[11px] cursor-pointer"
                          title="Download PDF for this appeal"
                        >
                          {downloadingAppealId === a.id ? (
                            <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                          ) : (
                            <Download className="w-3 h-3 mr-1" />
                          )}
                          PDF
                        </Button>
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

      {/* Online Payment Modal for Unpaid Appeal */}
      {payingAppeal && college && (() => {
        const itm = allItems.find(i => Number(i.item_id || i.id) === Number(payingAppeal.item_id));
        const feeAmt = Number(payingAppeal.fee_amount) > 0 ? Number(payingAppeal.fee_amount) : 500;
        return (
          <CollegePaymentModal
            isOpen={Boolean(payingAppeal)}
            onClose={() => setPayingAppeal(null)}
            college={{
              id: college.id,
              name: college.name,
              affl_no: Number(college.affl_no),
              address: college.address,
            }}
            amount={feeAmt}
            reasonCode="APPEAL"
            reasonLabel="Official Appeal Fee (₹500)"
            appealId={payingAppeal.id}
            itemId={itm ? Number(itm.item_id || itm.id) : (payingAppeal.item_id ? Number(payingAppeal.item_id) : undefined)}
            itemCode={itm?.item_code || itm?.code}
            itemName={itm?.name_eng || itm?.name}
            onPaymentSuccess={() => {
              if (college.affl_no) {
                festService.fetchCollegePayments(Number(college.affl_no), true).then(res => {
                  if (res) setPayments(res);
                });
              }
              triggerRefresh?.();
              if (onRefresh) onRefresh();
              setPayingAppeal(null);
            }}
          />
        );
      })()}
    </div>
  );
}
