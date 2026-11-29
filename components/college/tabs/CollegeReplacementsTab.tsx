'use client';

import React, { useState } from 'react';
import {
  UserPlus,
  PlusCircle,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Users,
  Search,
  ArrowRight,
  FileText,
  Lock,
  CreditCard,
  ExternalLink,
  Eye,
  RefreshCw
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Replacement, Student, Registration, Item, College, CollegePayment } from '@/lib/types/fest';
import { CollegePaymentModal } from '@/components/college/CollegePaymentModal';
import { festService } from '@/lib/services/festService';

interface CollegeReplacementsTabProps {
  replacements: Replacement[];
  students: Student[];
  college?: College;
  allItems: Item[];
  registrations: Registration[];
  onRefresh?: () => void;
  onOpenReplacementModal: () => void;
  isReplacementLocked?: boolean;
}

export function CollegeReplacementsTab({
  replacements,
  students,
  college,
  allItems,
  registrations,
  onRefresh,
  onOpenReplacementModal,
  isReplacementLocked = false
}: CollegeReplacementsTabProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [payingReplacement, setPayingReplacement] = useState<Replacement | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  React.useEffect(() => {
    const affl = college?.affl_no;
    if (affl) {
      festService.fetchReplacements(Number(affl)).then(() => {
        if (onRefresh) onRefresh();
      }).catch(() => null);
    }
  }, [college?.affl_no]);

  const itemMap = React.useMemo(() => {
    const map = new Map<number, Item>();
    allItems.forEach(i => {
      if (i.item_id) map.set(Number(i.item_id), i);
      if (i.id) map.set(Number(i.id), i);
    });
    return map;
  }, [allItems]);

  const regMap = React.useMemo(() => {
    const map = new Map<string, Registration>();
    registrations.forEach(r => {
      if (r.id) map.set(String(r.id), r);
    });
    return map;
  }, [registrations]);

  const pendingCount = replacements.filter(r => r.status === 'Pending').length;
  const approvedCount = replacements.filter(r => r.status === 'Approved').length;
  const rejectedCount = replacements.filter(r => r.status === 'Rejected').length;

  const filteredReplacements = replacements.filter(rep => {
    if (statusFilter !== 'All' && rep.status !== statusFilter) return false;
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    const origName = rep.original_student?.name || rep.original_student?.full_name || '';
    const repName = rep.replacement_student?.name || rep.replacement_student?.full_name || '';
    const reason = rep.reason || '';

    const reg = rep.registration || (rep.registration_id ? regMap.get(String(rep.registration_id)) : undefined);
    const itm = (rep.registration?.item) ||
                (reg?.item) ||
                (reg?.item_id ? itemMap.get(Number(reg.item_id)) : null) ||
                ((rep as any).item_id ? itemMap.get(Number((rep as any).item_id)) : null) ||
                ((rep as any).event_code ? allItems.find(i => i.item_code === (rep as any).event_code || i.code === (rep as any).event_code) : null);
    const eventName = itm?.name_eng || itm?.name || rep.registration?.item?.name || (rep as any).event_name || '';
    const eventCode = itm?.item_code || itm?.code || (rep.registration?.item as any)?.item_code || (rep as any).event_code || '';

    return (
      origName.toLowerCase().includes(term) ||
      repName.toLowerCase().includes(term) ||
      reason.toLowerCase().includes(term) ||
      eventName.toLowerCase().includes(term) ||
      eventCode.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[var(--bg-surface)] p-5 rounded-2xl border border-[var(--border-subtle)] shadow-card [box-shadow:var(--shadow-card),var(--glass-highlight)] backdrop-blur-md transition-colors">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)] shrink-0">
            <UserPlus className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-bold font-heading text-[var(--text-primary)]">
              Participant Emergency Substitutions
            </h3>
            <p className="text-xs font-sans text-[var(--text-secondary)] mt-0.5">
              Request medical or emergency participant replacements for registered arts fest events
            </p>
          </div>
        </div>
        <Button
          onClick={onOpenReplacementModal}
          disabled={isReplacementLocked}
          variant={isReplacementLocked ? 'outline' : 'saffron'}
          className="font-heading font-bold text-xs flex items-center gap-2 self-start sm:self-auto disabled:opacity-50"
        >
          {isReplacementLocked ? <Lock className="w-3.5 h-3.5" /> : <PlusCircle className="w-3.5 h-3.5" />}
          <span>{isReplacementLocked ? 'Replacements Locked' : 'Request New Replacement'}</span>
        </Button>
      </div>

      {isReplacementLocked && (
        <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-200 text-xs flex items-center gap-2.5 font-sans font-medium">
          <Lock className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
          <span>Emergency participant replacements are currently locked by the Fest Directorate.</span>
        </div>
      )}

      {/* Minimalist Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-[var(--bg-surface)] p-4 rounded-xl border border-[var(--border-subtle)] [box-shadow:var(--shadow-card),var(--glass-highlight)] shadow-2xs flex items-center justify-between backdrop-blur-md">
          <div>
            <p className="text-[10px] font-heading font-semibold text-[var(--text-muted)] uppercase tracking-wider">Total Requests</p>
            <p className="text-xl font-bold font-mono text-[var(--text-primary)] mt-1">{replacements.length}</p>
          </div>
          <div className="w-8 h-8 rounded-lg bg-[var(--bg-subtle)] text-[var(--text-secondary)] flex items-center justify-center border border-[var(--border-subtle)]">
            <Users className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] p-4 rounded-xl border border-[var(--border-subtle)] [box-shadow:var(--shadow-card),var(--glass-highlight)] shadow-2xs flex items-center justify-between backdrop-blur-md">
          <div>
            <p className="text-[10px] font-heading font-semibold text-[var(--text-muted)] uppercase tracking-wider">Pending Review</p>
            <p className="text-xl font-bold font-mono text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)] mt-1">{pendingCount}</p>
          </div>
          <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)] flex items-center justify-center border border-amber-500/25">
            <Clock className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] p-4 rounded-xl border border-[var(--border-subtle)] [box-shadow:var(--shadow-card),var(--glass-highlight)] shadow-2xs flex items-center justify-between backdrop-blur-md">
          <div>
            <p className="text-[10px] font-heading font-semibold text-[var(--text-muted)] uppercase tracking-wider">Approved</p>
            <p className="text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">{approvedCount}</p>
          </div>
          <div className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center border border-emerald-500/25">
            <CheckCircle2 className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] p-4 rounded-xl border border-[var(--border-subtle)] [box-shadow:var(--shadow-card),var(--glass-highlight)] shadow-2xs flex items-center justify-between backdrop-blur-md">
          <div>
            <p className="text-[10px] font-heading font-semibold text-[var(--text-muted)] uppercase tracking-wider">Rejected</p>
            <p className="text-xl font-bold font-mono text-rose-600 dark:text-rose-400 mt-1">{rejectedCount}</p>
          </div>
          <div className="w-8 h-8 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center border border-rose-500/25">
            <XCircle className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Main Replacements Table Card */}
      <Card className="[box-shadow:var(--shadow-card),var(--glass-highlight)]">
        <CardHeader className="border-b border-[var(--border-subtle)] pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-[var(--f-saffron)] shadow-[0_0_8px_var(--f-saffron)]" />
                </span>
                <CardTitle className="text-xl sm:text-2xl font-bold font-heading tracking-tight text-[var(--text-primary)]">
                  Replacement History
                </CardTitle>
              </div>
              <CardDescription className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 font-sans">
                Track status of participant emergency substitution requests submitted for Admin verification
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
              {/* Search input */}
              <div className="relative w-full sm:w-auto sm:min-w-[200px]">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-[var(--text-muted)]" />
                <input
                  type="text"
                  placeholder="Search student or reason..."
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  className="w-full bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl pl-8 pr-3 py-1.5 text-xs font-sans text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--f-saffron)] focus:ring-2 focus:ring-amber-500/30 transition-all font-medium"
                />
              </div>

              {/* Status filter */}
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="w-full sm:w-auto bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl px-3 py-1.5 text-xs font-heading font-semibold text-[var(--text-primary)] focus:outline-none focus:border-[var(--f-saffron)] focus:ring-2 focus:ring-amber-500/30 transition-all cursor-pointer"
              >
                <option value="All">All Statuses</option>
                <option value="Pending">Pending</option>
                <option value="Approved">Approved</option>
                <option value="Rejected">Rejected</option>
              </select>

              {/* Refresh Button */}
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isRefreshing}
                onClick={async () => {
                  setIsRefreshing(true);
                  try {
                    const affl = college?.affl_no;
                    if (affl) await festService.fetchReplacements(Number(affl));
                    if (onRefresh) onRefresh();
                  } finally {
                    setIsRefreshing(false);
                  }
                }}
                className="font-heading font-medium text-xs flex items-center gap-1.5 h-8 px-3 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-amber-500' : ''}`} />
                <span>Refresh</span>
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <Table containerClassName="rounded-xl border border-[var(--border-subtle)] overflow-x-auto">
            <TableHeader>
              <TableRow>
                <TableHead>Event</TableHead>
                <TableHead>Original Participant</TableHead>
                <TableHead>Replacement Participant</TableHead>
                <TableHead>Reason / Notes</TableHead>
                <TableHead className="whitespace-nowrap text-center">Fee Status</TableHead>
                <TableHead className="whitespace-nowrap">Status</TableHead>
                <TableHead className="whitespace-nowrap">Requested On</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredReplacements.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-14 text-center">
                    <div className="max-w-sm mx-auto space-y-2">
                      <div className="w-10 h-10 rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] flex items-center justify-center mx-auto border border-[var(--border-subtle)]">
                        <AlertCircle className="w-5 h-5" />
                      </div>
                      <p className="text-xs font-heading font-semibold text-[var(--text-secondary)]">No replacement requests found</p>
                      <p className="text-[11px] font-sans text-[var(--text-muted)] max-w-sm mx-auto">
                        {searchTerm || statusFilter !== 'All'
                          ? 'Try changing your search keywords or status filter options.'
                          : 'You have not submitted any Participant Replacement requests yet.'}
                      </p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                filteredReplacements.map(rep => {
                  const reg = rep.registration || (rep.registration_id ? regMap.get(String(rep.registration_id)) : undefined);
                  const itm = (rep.registration?.item) ||
                              (reg?.item) ||
                              (reg?.item_id ? itemMap.get(Number(reg.item_id)) : null) ||
                              ((rep as any).item_id ? itemMap.get(Number((rep as any).item_id)) : null) ||
                              ((rep as any).event_code ? allItems.find(i => i.item_code === (rep as any).event_code || i.code === (rep as any).event_code) : null);
                  const eventCode = itm?.item_code || itm?.code || (rep.registration?.item as any)?.item_code || (rep.registration?.item as any)?.code || (rep as any).event_code || '';
                  const eventName = itm?.name_eng || itm?.name || rep.registration?.item?.name || (rep as any).event_name || (eventCode ? `Event ${eventCode}` : '—');
                  const category = itm?.category || itm?.phase || '';

                  return (
                    <TableRow key={rep.id}>
                      <TableCell>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {eventCode && (
                            <span className="font-mono text-amber-500 font-bold text-[11px] px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/20">
                              {eventCode}
                            </span>
                          )}
                          <span className="font-heading font-semibold text-xs sm:text-sm text-[var(--text-primary)]">
                            {eventName}
                          </span>
                        </div>
                        {category && (
                          <span className="text-[10px] text-[var(--text-muted)] font-mono block mt-0.5">
                            {category}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="font-heading font-bold text-xs sm:text-sm text-[var(--text-primary)]">
                          {rep.original_student?.name || rep.original_student?.full_name || rep.original_student_id}
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)] font-mono mt-0.5">
                          {(rep.original_student?.cic_no || rep.original_student?.admission_no || rep.original_student?.chest_no)
                            ? `CIC: ${rep.original_student?.cic_no || rep.original_student?.admission_no || rep.original_student?.chest_no}`
                            : `ID: ${rep.original_student_id}`}
                        </div>
                      </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <ArrowRight className="w-3.5 h-3.5 text-[var(--f-saffron)] shrink-0" />
                        <div>
                          <div className="font-heading font-bold text-xs sm:text-sm text-[var(--text-primary)]">
                            {rep.replacement_student?.name || rep.replacement_student?.full_name || rep.replacement_student_id}
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)] font-mono mt-0.5">
                            {(rep.replacement_student?.cic_no || rep.replacement_student?.admission_no || rep.replacement_student?.chest_no)
                              ? `CIC: ${rep.replacement_student?.cic_no || rep.replacement_student?.admission_no || rep.replacement_student?.chest_no}`
                              : `ID: ${rep.replacement_student_id}`}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="max-w-xs">
                      <p className="line-clamp-2 text-[var(--text-secondary)] font-sans text-[11px]">{rep.reason}</p>
                    </TableCell>
                    <TableCell className="text-center whitespace-nowrap">
                      {rep.status === 'Approved' || rep.payment_status === 'verified' || rep.payment_status === 'paid' || rep.payment_id || rep.razorpay_payment_id ? (
                        <div className="inline-flex flex-col items-center">
                          <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[10px] font-bold font-mono">
                            <CheckCircle2 className="w-2.5 h-2.5 mr-0.5 inline" /> {rep.fee_amount !== undefined && rep.fee_amount === 0 ? 'Free (₹0)' : `₹${Math.min(100, Number(rep.fee_amount || 100))} Paid`}
                          </Badge>
                          {rep.receipt_url && (
                            <a
                              href={rep.receipt_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-xs cursor-pointer transition-colors mt-0.5"
                              title="Open original uploaded bank receipt"
                            >
                              <Eye className="w-2.5 h-2.5" /> View Receipt
                            </a>
                          )}
                          {rep.razorpay_payment_id && (
                            <span className="text-[9px] text-[var(--text-muted)] font-mono mt-0.5 max-w-[100px] truncate" title={rep.razorpay_payment_id}>
                              {rep.razorpay_payment_id}
                            </span>
                          )}
                        </div>
                      ) : rep.payment_status === 'waived' ? (
                        <div className="inline-flex flex-col items-center">
                          <Badge variant="outline" className="text-[10px] font-mono">Waived</Badge>
                          {rep.receipt_url && (
                            <a
                              href={rep.receipt_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[9px] font-sans font-medium text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-0.5 mt-0.5"
                              title="Open original uploaded bank receipt"
                            >
                              <Eye className="w-2.5 h-2.5" /> View Receipt
                            </a>
                          )}
                        </div>
                      ) : (
                        <div className="inline-flex flex-col items-center gap-1">
                          <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30 text-[10px] font-mono font-bold">
                            Unpaid (₹{Math.min(100, Number(rep.fee_amount || 100))})
                          </Badge>
                          {rep.receipt_url && (
                            <a
                              href={rep.receipt_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[9px] font-sans font-medium text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-0.5"
                              title="Open original uploaded bank receipt"
                            >
                              <Eye className="w-2.5 h-2.5" /> View Receipt
                            </a>
                          )}
                          {rep.status === 'Pending' && (
                            <Button
                              type="button"
                              size="xs"
                              className="h-6 px-2 text-[10px] font-bold bg-amber-600 hover:bg-amber-700 text-white cursor-pointer shadow-xs flex items-center gap-1"
                              onClick={() => setPayingReplacement(rep)}
                            >
                              <CreditCard className="w-2.5 h-2.5" /> Pay Fee
                            </Button>
                          )}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      {rep.status === 'Approved' ? (
                        <Badge variant="emerald" size="sm" className="font-mono font-semibold flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /> Approved
                        </Badge>
                      ) : rep.status === 'Rejected' ? (
                        <Badge variant="rose" size="sm" className="font-mono font-semibold flex items-center gap-1">
                          <XCircle className="w-3 h-3 text-rose-600 dark:text-rose-400" /> Rejected
                        </Badge>
                      ) : (
                        <Badge variant="saffron" size="sm" className="font-mono font-semibold flex items-center gap-1">
                          <Clock className="w-3 h-3 text-amber-500" /> Pending
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-[var(--text-muted)] font-mono text-[10px]">
                      {rep.created_at ? new Date(rep.created_at).toLocaleDateString() : 'N/A'}
                    </TableCell>
                  </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Online Payment Modal for Unpaid Replacement */}
      {payingReplacement && college && (() => {
        const repReg = registrations.find(r => r.id === payingReplacement.registration_id);
        const repItem = allItems.find(i => Number(i.item_id || i.id) === Number(repReg?.item_id));
        return (
          <CollegePaymentModal
            isOpen={Boolean(payingReplacement)}
            onClose={() => setPayingReplacement(null)}
            college={{
              id: college.id,
              name: college.name,
              affl_no: Number(college.affl_no),
              address: college.address,
            }}
            amount={Math.min(100, Number(payingReplacement.fee_amount || 100))}
            reasonCode="REPLACE"
            reasonLabel="Participant Replacement Fee"
            replacementId={payingReplacement.id}
            itemId={repItem ? Number(repItem.item_id || repItem.id) : undefined}
            itemCode={repItem?.item_code || repItem?.code}
            itemName={repItem?.name_eng || repItem?.name}
            onPaymentSuccess={() => {
              if (onRefresh) onRefresh();
              setPayingReplacement(null);
            }}
          />
        );
      })()}
    </div>
  );
}
