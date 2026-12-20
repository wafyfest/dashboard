'use client';

import React, { useEffect, useState } from 'react';
import { Download, Check, QrCode, Building2, Hash, Loader2 } from 'lucide-react';
import { downloadStudentQrCard, generateStudentQrDataUrl } from '@/lib/utils/studentQr';

interface StudentQrPassCardProps {
  cicNo: string;
  name: string;
  collegeName: string;
  chestNo?: string;
  festName?: string;
}

export function StudentQrPassCard({
  cicNo,
  name,
  collegeName,
  chestNo,
  festName,
}: StudentQrPassCardProps) {
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setError(null);
    generateStudentQrDataUrl(cicNo, 320)
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch((err) => {
        console.error('QR generation failed:', err);
        if (active) setError('Unable to generate QR code.');
      });
    return () => {
      active = false;
    };
  }, [cicNo]);

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    setError(null);
    try {
      await downloadStudentQrCard({
        cicNo,
        name,
        collegeName,
        chestNo,
        festName,
      });
      setDownloaded(true);
      setTimeout(() => setDownloaded(false), 2200);
    } catch (err) {
      console.error('QR download failed:', err);
      setError('Failed to download QR pass. Please try again.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <section
      aria-label="Participant QR Pass"
      className="rounded-3xl bg-[var(--sp-surface)] border border-[var(--sp-border)] p-5 sm:p-6 shadow-sm space-y-4"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-xl bg-[var(--sp-emerald-soft)] text-[var(--sp-emerald-text)] flex items-center justify-center shrink-0">
            <QrCode className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-heading font-extrabold text-[var(--sp-ink)] leading-tight">
              Participant QR Pass
            </h3>
            <p className="text-[11px] text-[var(--text-muted)]">
              CIC No. encoded inside QR for stage verification
            </p>
          </div>
        </div>
        <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[var(--sp-gold-soft)] text-[var(--sp-gold-text)] text-[10px] font-heading font-bold uppercase tracking-wider shrink-0">
          CIC QR
        </span>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-5 rounded-2xl bg-[var(--sp-subtle)]/45 border border-[var(--sp-border)] p-4 sm:p-5">
        {/* Crisp white QR frame for reliable scanning */}
        <div className="w-40 h-40 sm:w-44 sm:h-44 rounded-2xl bg-white p-2.5 border border-black/10 shadow-xs flex items-center justify-center shrink-0">
          {qrUrl ? (
            <img
              src={qrUrl}
              alt={`QR code for CIC ${cicNo}`}
              className="w-full h-full object-contain"
            />
          ) : error ? (
            <span className="text-[11px] text-center text-rose-600 font-sans px-2">
              {error}
            </span>
          ) : (
            <Loader2 className="w-6 h-6 animate-spin text-neutral-400" />
          )}
        </div>

        {/* Participant details included in the downloadable QR card */}
        <div className="flex-1 min-w-0 w-full text-center sm:text-left space-y-3">
          <div className="space-y-1">
            <div className="text-[10px] uppercase tracking-wider font-heading font-bold text-[var(--text-muted)]">
              Participant Name
            </div>
            <div className="text-base sm:text-lg font-heading font-black text-[var(--sp-ink)] leading-snug break-words">
              {name}
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-[10px] uppercase tracking-wider font-heading font-bold text-[var(--text-muted)] flex items-center justify-center sm:justify-start gap-1">
              <Building2 className="w-3 h-3" />
              <span>College</span>
            </div>
            <div className="text-xs sm:text-sm font-sans font-semibold text-[var(--sp-ink)]/90 leading-snug break-words">
              {collegeName}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-0.5">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--sp-surface)] border border-[var(--sp-border)] text-xs font-mono font-bold text-[var(--sp-ink)]">
              <Hash className="w-3 h-3 text-[var(--sp-emerald)]" />
              <span>CIC {cicNo}</span>
            </span>
            {chestNo && chestNo !== '—' && (
              <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[var(--sp-surface)] border border-[var(--sp-border)] text-xs font-mono font-bold text-[var(--sp-emerald-text)]">
                Chest #{chestNo}
              </span>
            )}
          </div>

          <div className="pt-1">
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading || !qrUrl}
              className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--sp-emerald)] hover:bg-[var(--sp-emerald-hover)] disabled:opacity-60 text-white text-xs font-heading font-extrabold shadow-sm transition-all cursor-pointer active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-[var(--sp-emerald)] focus-visible:outline-none"
            >
              {downloading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Preparing QR Card…</span>
                </>
              ) : downloaded ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>QR Pass Downloaded</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>Download QR Pass</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <p className="text-xs text-[var(--sp-crimson)] font-sans">{error}</p>
      )}
    </section>
  );
}
