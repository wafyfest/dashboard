'use client';

import React, { useState } from 'react';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { College } from '@/lib/types/fest';
import {
  buildRazorpayPaymentUrl,
  PaymentReasonCode,
  RAZORPAY_SHORT_URL
} from '@/lib/utils/razorpayUrl';
import { festService } from '@/lib/services/festService';
import {
  CreditCard,
  ExternalLink,
  CheckCircle2,
  Copy,
  Check,
  ShieldCheck,
  Building2,
  Receipt,
  AlertCircle,
  Lock,
  Upload,
  FileCheck,
  Loader2
} from 'lucide-react';

export interface CollegePaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  college: Partial<College> & Pick<College, 'name' | 'affl_no'>;
  amount: number;
  reasonCode: PaymentReasonCode;
  reasonLabel: string;
  itemId?: number;
  itemCode?: string;
  itemName?: string;
  replacementId?: string;
  appealId?: string;
  onSuccess?: () => void;
  onPaymentSuccess?: () => void;
}

export function CollegePaymentModal({
  isOpen,
  onClose,
  college,
  amount,
  reasonCode,
  reasonLabel,
  itemId,
  itemCode,
  itemName,
  replacementId,
  appealId,
  onSuccess,
  onPaymentSuccess,
}: CollegePaymentModalProps) {
  const [copiedToken, setCopiedToken] = useState(false);
  const [showManualRef, setShowManualRef] = useState(false);
  const [razorpayPaymentId, setRazorpayPaymentId] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const isFinePayment = reasonCode !== 'REPLACE';
  const isFineBlocked = isFinePayment && festService.isFinePaymentBlocked();

  const payerName =
    (college as any).staff_coordinator_name ||
    (college as any).coordinator_name ||
    (college as any).team_manager_name ||
    college.name;

  const phone =
    (college as any).staff_coordinator_phone ||
    (college as any).coordinator_phone ||
    (college as any).contact_no ||
    '';

  const email = (college as any).union_email || (college as any).coordinator_email || college.email || '';

  const { url, token, collegeDropdown } = buildRazorpayPaymentUrl({
    collegeAfflNo: college.affl_no,
    collegeName: college.name,
    amount,
    reasonCode,
    itemCode,
    itemId,
    payerName,
    phone,
    email,
  });

  const handleCopyToken = () => {
    navigator.clipboard.writeText(token);
    setCopiedToken(true);
    setTimeout(() => setCopiedToken(false), 2000);
  };

  const handleProceedToRazorpay = () => {
    window.open(url, '_blank', 'noopener,noreferrer');
    setShowManualRef(true);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingFile(true);
    setErrorMessage('');
    try {
      const res = await festService.uploadReceiptFile(file, Number(college.affl_no), razorpayPaymentId.trim());
      if (res.success && res.url) {
        setReceiptUrl(res.url);
        setUploadedFileName(file.name);
      } else {
        setErrorMessage(res.error || 'Failed to upload receipt file.');
      }
    } finally {
      setIsUploadingFile(false);
    }
  };

  const handleSubmitReference = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = razorpayPaymentId.trim();
    if (!cleanId) return;

    if (!receiptUrl.trim() && !uploadedFileName) {
      setErrorMessage('A bank receipt (PDF or screenshot) is required. Please upload the receipt or paste a link.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage('');
    try {
      const cleanReceiptUrl = receiptUrl.trim() || undefined;
      const normalizedReason =
        reasonCode === 'REPLACE' ? 'replacement' :
        reasonCode === 'LATE' ? 'late_fine' :
        reasonCode === 'SUPER' ? 'super_fine' :
        reasonCode === 'APPEAL' ? 'appeal' : 'general';

      const res = await festService.submitCollegePayment({
        collegeAfflNo: college.affl_no,
        amount,
        razorpayPaymentId: cleanId,
        paymentReason: normalizedReason,
        itemId: itemId != null && Number(itemId) > 0 ? Number(itemId) : undefined,
        eventCode: itemCode,
        appealId: appealId || undefined,
        trackingToken: token,
        receiptUrl: cleanReceiptUrl,
        notes: `Paid online for ${reasonLabel} - ${itemCode || ''} (ID: ${cleanId})`,
      });

      if (res.success) {
        if (replacementId) {
          await festService.payReplacement(replacementId, cleanId, cleanReceiptUrl);
        }
        setSubmitSuccess(true);
        if (onPaymentSuccess) onPaymentSuccess();
        if (onSuccess) onSuccess();
        setTimeout(() => {
          onClose();
          setSubmitSuccess(false);
          setShowManualRef(false);
          setRazorpayPaymentId('');
          setReceiptUrl('');
        }, 2500);
      } else {
        setErrorMessage(res.error || 'Failed to record payment reference.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Official Online Payment (Razorpay)"
      description="Pay fee/fine securely through the official Coordination of Islamic Colleges payment portal."
      maxWidth="lg"
    >
      <div className="space-y-4">
        {/* Payment Summary Header */}
        <div className="p-4 rounded-xl bg-gradient-to-br from-amber-500/10 via-amber-500/5 to-transparent border border-amber-500/25 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[var(--f-saffron)] text-[#090d1a] flex items-center justify-center font-bold">
                <Receipt className="w-4 h-4" />
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  {reasonLabel}
                </span>
                <h4 className="text-sm font-bold text-[var(--text-primary)]">
                  {itemCode ? `${itemCode} • ${itemName || 'Event Fine'}` : 'Institutional Penalty / Fee'}
                </h4>
              </div>
            </div>

            <div className="text-right">
              <span className="text-[10px] font-semibold text-[var(--text-muted)] block uppercase">
                Payable Amount
              </span>
              <span className="text-xl font-black font-mono text-[var(--text-primary)]">
                ₹{amount.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          {/* Auto-filled details review */}
          <div className="pt-2 border-t border-amber-500/15 grid grid-cols-2 gap-2 text-xs">
            <div>
              <span className="text-[10px] text-[var(--text-muted)] block">Institution</span>
              <span className="font-semibold text-[var(--text-primary)] truncate block" title={collegeDropdown}>
                #{college.affl_no} {college.name}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-[var(--text-muted)] block">Payment Purpose</span>
              <span className="font-semibold text-[var(--text-primary)] block">
                Wafy Wafiyya Fest – Payment
              </span>
            </div>
          </div>
        </div>

        {/* Tracking Token Badge */}
        <div className="p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              <span>Event Tracking Token:</span>
              <code className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] font-mono font-bold text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)] border border-[var(--border-subtle)]">
                {token}
              </code>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              Auto-filled into Razorpay remarks so our system instantly waives this exact fine.
            </p>
          </div>

          <Button
            size="xs"
            variant="outline"
            onClick={handleCopyToken}
            className="shrink-0 h-7 text-xs font-semibold cursor-pointer"
            title="Copy token to clipboard"
          >
            {copiedToken ? (
              <>
                <Check className="w-3 h-3 text-emerald-500 mr-1" /> Copied
              </>
            ) : (
              <>
                <Copy className="w-3 h-3 mr-1" /> Copy
              </>
            )}
          </Button>
        </div>

        {/* Main Action Button / Blocked Banner */}
        {isFineBlocked ? (
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-center space-y-2">
            <div className="w-10 h-10 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
              <Lock className="w-5 h-5" />
            </div>
            <h5 className="font-bold text-sm text-[var(--text-primary)]">Online Fine Payments Suspended</h5>
            <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto leading-relaxed">
              Online settlement for institutional fines is currently closed by the Central Fest Committee. For manual fine verification, waivers, or queries, please report to the administrative desk.
            </p>
          </div>
        ) : !submitSuccess && (
          <div className="space-y-2">
            <Button
              size="lg"
              className="w-full bg-[var(--f-saffron)] hover:bg-[#e58a00] text-[#090d1a] font-bold text-sm shadow-md cursor-pointer flex items-center justify-center gap-2"
              onClick={handleProceedToRazorpay}
            >
              <CreditCard className="w-4 h-4" />
              <span>Proceed to Razorpay (₹{amount.toLocaleString('en-IN')})</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-70" />
            </Button>
            <p className="text-[11px] text-center text-[var(--text-muted)]">
              Opens the official CIC Razorpay gateway (`rzp.io/rzp/colleges`) with all fields pre-filled.
            </p>
          </div>
        )}

        {/* Success Banner */}
        {submitSuccess && (
          <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-center space-y-1">
            <CheckCircle2 className="w-6 h-6 mx-auto text-emerald-500" />
            <h5 className="font-bold text-sm">Payment Reference Recorded!</h5>
            <p className="text-xs text-emerald-700 dark:text-emerald-400">
              Your payment reference has been submitted. The fine will be settled momentarily.
            </p>
          </div>
        )}

        {/* Fallback Reference Input Form */}
        {showManualRef && !submitSuccess && !isFineBlocked && (
          <form onSubmit={handleSubmitReference} className="pt-3 border-t border-[var(--border-subtle)] space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
              <AlertCircle className="w-3.5 h-3.5 text-amber-500" />
              <span>Completed payment? Enter Payment ID to confirm instantly:</span>
            </div>

            {errorMessage && (
              <p className="text-xs text-rose-500 font-medium">{errorMessage}</p>
            )}

            <div className="space-y-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                  Razorpay Payment ID / Bank UTR <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={razorpayPaymentId}
                  onChange={e => setRazorpayPaymentId(e.target.value)}
                  placeholder="e.g. pay_Q8s7D9f0a or Bank UTR"
                  className="w-full px-3 py-2 text-xs font-mono font-bold bg-[var(--bg-subtle)] border border-[var(--border-subtle)] rounded-xl text-[var(--text-primary)] focus:outline-none focus:border-[var(--f-saffron)]"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1 flex items-center justify-between">
                  <span>Receipt Proof (PDF / Screenshot) <span className="text-rose-500">*</span></span>
                  <span className="text-[10px] text-rose-600 dark:text-rose-400 font-semibold">Required</span>
                </label>
                <label className={`flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-sans rounded-xl border border-dashed bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors ${
                  !receiptUrl.trim() && !uploadedFileName
                    ? 'border-rose-400/60 dark:border-rose-500/40'
                    : 'border-emerald-500/50'
                }`}>
                  {isUploadingFile ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)]" />
                      <span className="text-[var(--text-secondary)]">Uploading Receipt...</span>
                    </>
                  ) : uploadedFileName ? (
                    <>
                      <FileCheck className="w-4 h-4 text-emerald-500" />
                      <span className="text-emerald-700 dark:text-emerald-300 font-semibold truncate max-w-[240px]">{uploadedFileName}</span>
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
                    onChange={handleFileChange}
                    disabled={isUploadingFile}
                  />
                </label>

                <div className="mt-1.5">
                  <input
                    type="url"
                    value={receiptUrl}
                    onChange={e => {
                      setReceiptUrl(e.target.value);
                      if (e.target.value) setUploadedFileName('');
                    }}
                    placeholder="Or paste external receipt URL (e.g. image/document link)..."
                    className={`w-full px-2.5 py-1 text-[11px] font-sans bg-[var(--bg-subtle)] border rounded-lg text-[var(--text-primary)] focus:outline-none focus:border-[var(--f-saffron)] ${
                      !receiptUrl.trim() && !uploadedFileName
                        ? 'border-rose-400/50 dark:border-rose-500/40'
                        : 'border-[var(--border-subtle)]'
                    }`}
                  />
                </div>
              </div>

              <div className="pt-1 flex items-center justify-between">
                <p className="text-[10px] text-[var(--text-muted)]">
                  Tip: Payment ID starts with <code className="font-mono font-bold">pay_</code> on your Razorpay receipt.
                </p>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isSubmitting || !razorpayPaymentId.trim() || (!receiptUrl.trim() && !uploadedFileName)}
                  className={`shrink-0 font-bold text-white transition-all ${
                    !receiptUrl.trim() && !uploadedFileName
                      ? 'bg-gray-400 cursor-not-allowed opacity-60'
                      : 'bg-emerald-600 hover:bg-emerald-700 cursor-pointer'
                  }`}
                  title={!receiptUrl.trim() && !uploadedFileName ? 'Upload a bank receipt before confirming' : ''}
                >
                  {isSubmitting ? 'Recording...' : (!receiptUrl.trim() && !uploadedFileName) ? '⚠ Upload Receipt First' : 'Confirm Payment'}
                </Button>
              </div>
            </div>
          </form>
        )}

        {/* Footer */}
        <div className="pt-2 flex items-center justify-between border-t border-[var(--border-subtle)]">
          <span className="text-[11px] text-[var(--text-muted)] flex items-center gap-1">
            <Building2 className="w-3 h-3 text-[var(--f-saffron-text)] dark:text-[var(--f-saffron)]" />
            CIC Official Merchant Gateway
          </span>
          <Button variant="ghost" size="xs" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </div>
    </Modal>
  );
}
