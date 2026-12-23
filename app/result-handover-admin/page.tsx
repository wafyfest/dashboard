'use client';

import React, { useEffect, useState, useRef, useMemo, useCallback } from 'react';
import { jsPDF } from 'jspdf';
import {
  Bell,
  BellRing,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { createClient } from '@/lib/client';

interface HandoverRow {
  id: string;
  stage_number: number;
  stage_name: string;
  item_id: number;
  event_name: string;
  event_code: string;
  status: 'REQUESTED' | 'PICKED_UP';
  requested_at: string;
  picked_up_at: string | null;
}

function playNotificationChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174, ctx.currentTime + 0.15);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {
    // Ignore audio errors
  }
}

export default function ResultHandoverAdminPage() {
  const [handovers, setHandovers] = useState<HandoverRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [pickingId, setPickingId] = useState<string | null>(null);
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>('default');
  const [liveAlert, setLiveAlert] = useState<string | null>(null);

  const knownRequestedIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const swRegRef = useRef<ServiceWorkerRegistration | null>(null);

  const showBrowserNotification = useCallback(async (title: string, body: string, tag: string) => {
    if (
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      Notification.permission !== 'granted'
    ) {
      return;
    }

    const opts: NotificationOptions & { vibrate?: number[] } = {
      body,
      icon: '/images/fest-logo.png',
      badge: '/images/fest-logo.png',
      tag,
      requireInteraction: true,
      vibrate: [200, 100, 200],
    };

    try {
      // ServiceWorkerRegistration.showNotification works reliably on Android Chrome & Desktop
      const reg =
        swRegRef.current ||
        (typeof navigator !== 'undefined' && 'serviceWorker' in navigator
          ? await navigator.serviceWorker.getRegistration('/sw-handover.js')
          : undefined);
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, opts);
        return;
      }
    } catch {
      // Fall back to window.Notification
    }

    try {
      new Notification(title, opts);
    } catch {
      // Ignore if browser blocks direct constructor
    }
  }, []);

  const triggerAlertForRow = useCallback(
    (row: HandoverRow) => {
      const msg = `${row.stage_name}: "${row.event_name}" result is ready to take in!`;
      setLiveAlert(msg);
      playNotificationChime();
      setTimeout(() => setLiveAlert(null), 7000);
      showBrowserNotification('Result Ready to Take In!', msg, `handover-${row.id}`);
    },
    [showBrowserNotification]
  );

  const loadHandovers = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await fetch('/api/result-handover', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        const rows: HandoverRow[] = data.handovers || [];
        setHandovers(rows);

        if (!initializedRef.current) {
          initializedRef.current = true;
          for (const r of rows) {
            if (r.status === 'REQUESTED') {
              knownRequestedIdsRef.current.add(r.id);
            }
          }
        } else {
          for (const r of rows) {
            if (r.status === 'REQUESTED' && !knownRequestedIdsRef.current.has(r.id)) {
              knownRequestedIdsRef.current.add(r.id);
              triggerAlertForRow(r);
            }
          }
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [triggerAlertForRow]
  );

  // Register Service Worker & request notification permission on entry
  useEffect(() => {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw-handover.js')
        .then((reg) => {
          swRegRef.current = reg;
        })
        .catch(() => {});
    }

    if (typeof window !== 'undefined' && 'Notification' in window) {
      setNotifPerm(Notification.permission);
      if (Notification.permission === 'default') {
        Notification.requestPermission().then((p) => setNotifPerm(p));
      }
    } else {
      setNotifPerm('unsupported');
    }

    loadHandovers(false);

    let supabaseClient: ReturnType<typeof createClient> | null = null;
    let channel: ReturnType<ReturnType<typeof createClient>['channel']> | null = null;
    try {
      supabaseClient = createClient();
      channel = supabaseClient
        .channel('result-handovers-admin')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'result_handovers' },
          () => loadHandovers(true)
        )
        .subscribe();
    } catch {
      // Polling fallback remains active
    }

    // Realtime handles instant updates; 30s visibility-gated fallback avoids constant polling
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        loadHandovers(true);
      }
    }, 30_000);
    return () => {
      clearInterval(timer);
      if (supabaseClient && channel) {
        supabaseClient.removeChannel(channel);
      }
    };
  }, [loadHandovers]);

  const handleRequestPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const p = await Notification.requestPermission();
    setNotifPerm(p);
    if (p === 'granted') {
      playNotificationChime();
      await showBrowserNotification(
        'Handover Alerts Enabled',
        'You will now receive alerts whenever a stage requests result take-in.',
        'handover-test'
      );
    }
  };

  const handleMarkPickedUp = async (row: HandoverRow) => {
    setPickingId(row.id);
    try {
      const res = await fetch('/api/result-handover', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: row.id }),
      });
      if (res.ok) {
        const data = await res.json();
        setHandovers((prev) =>
          prev.map((h) => (h.id === row.id ? data.handover : h))
        );
      }
    } finally {
      setPickingId(null);
    }
  };

  // Ordered by stage_number ASC, then event_name ASC
  const orderedHandovers = useMemo(() => {
    return [...handovers].sort((a, b) => {
      if (a.stage_number !== b.stage_number) {
        return a.stage_number - b.stage_number;
      }
      return a.event_name.localeCompare(b.event_name);
    });
  }, [handovers]);

  const pendingCount = useMemo(
    () => handovers.filter((h) => h.status === 'REQUESTED').length,
    [handovers]
  );

  const handleExportPdf = () => {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    let y = 48;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('Wafy State Arts Fest 2026 — Result Handover Report', 40, y);
    y += 18;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(
      `Generated: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} • Ordered by Stage`,
      40,
      y
    );
    y += 22;

    // Table header
    doc.setFillColor(15, 23, 42);
    doc.rect(40, y, pageW - 80, 22, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('#', 48, y + 14);
    doc.text('Stage Name', 72, y + 14);
    doc.text('Event Name', 200, y + 14);
    doc.text('Status', 440, y + 14);
    y += 26;

    doc.setTextColor(15, 23, 42);
    orderedHandovers.forEach((row, idx) => {
      if (y > pageH - 48) {
        doc.addPage();
        y = 48;
      }

      if (idx % 2 === 0) {
        doc.setFillColor(248, 250, 252);
        doc.rect(40, y - 11, pageW - 80, 20, 'F');
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(String(idx + 1), 48, y + 2);
      doc.text(row.stage_name.slice(0, 24), 72, y + 2);
      doc.text(row.event_name.slice(0, 44), 200, y + 2);

      const isPicked = row.status === 'PICKED_UP';
      doc.setFont('helvetica', 'bold');
      if (isPicked) {
        doc.setTextColor(5, 150, 105);
        doc.text('Result Picked Up', 440, y + 2);
      } else {
        doc.setTextColor(220, 38, 38);
        doc.text('Requested to Take In', 440, y + 2);
      }
      doc.setTextColor(15, 23, 42);
      y += 20;
    });

    doc.save(`result-handover-report-${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-body pb-16">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display font-bold text-lg leading-none">
                Result Handover Admin
              </h1>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {pendingCount} pending pickup{pendingCount === 1 ? '' : 's'} across stages
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {notifPerm === 'granted' && (
              <button
                type="button"
                onClick={() =>
                  showBrowserNotification(
                    'Test Handover Alert',
                    'Browser notifications are working! You will be alerted for new stage requests.',
                    'handover-manual-test'
                  )
                }
                className="inline-flex items-center gap-1 px-3 py-2 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>Test Alert</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={orderedHandovers.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export PDF</span>
            </button>
            <button
              type="button"
              onClick={() => loadHandovers(false)}
              className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
              title="Refresh"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 pt-5 space-y-4">
        {/* Notification Permission Banner */}
        {notifPerm !== 'granted' && notifPerm !== 'unsupported' && (
          <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-amber-950">
              <Bell className="w-5 h-5 text-amber-600 shrink-0" />
              <div>
                <p className="font-extrabold">Allow Browser Notifications</p>
                <p className="text-amber-800">
                  Enable notifications so you are alerted instantly when any stage requests a result take-in.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRequestPermission}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold cursor-pointer"
            >
              Allow Notifications
            </button>
          </div>
        )}

        {/* Live New Request Alert */}
        {liveAlert && (
          <div className="rounded-2xl bg-rose-600 text-white p-4 flex items-center gap-3 shadow-lg animate-pulse">
            <BellRing className="w-5 h-5 shrink-0" />
            <p className="text-xs sm:text-sm font-extrabold">{liveAlert}</p>
          </div>
        )}

        {/* Handover Requests Ordered by Stage */}
        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="w-7 h-7 animate-spin text-emerald-600" />
          </div>
        ) : orderedHandovers.length === 0 ? (
          <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center text-xs text-slate-500">
            No stage result handover requests yet.
          </div>
        ) : (
          <div className="space-y-2.5">
            {orderedHandovers.map((row) => {
              const isPicked = row.status === 'PICKED_UP';
              return (
                <div
                  key={row.id}
                  className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 bg-white shadow-xs ${
                    isPicked ? 'border-emerald-200' : 'border-rose-300'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-lg bg-slate-900 text-white text-[10px] font-extrabold">
                        {row.stage_name}
                      </span>
                      {row.event_code && (
                        <span className="text-[11px] font-bold text-slate-400">
                          {row.event_code}
                        </span>
                      )}
                    </div>
                    <p className="font-bold text-sm sm:text-base text-slate-900 mt-1">
                      {row.event_name}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Requested:{' '}
                      {new Date(row.requested_at).toLocaleTimeString('en-IN', {
                        timeZone: 'Asia/Kolkata',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                      {row.picked_up_at &&
                        ` • Picked up: ${new Date(row.picked_up_at).toLocaleTimeString(
                          'en-IN',
                          {
                            timeZone: 'Asia/Kolkata',
                            hour: '2-digit',
                            minute: '2-digit',
                          }
                        )}`}
                    </p>
                  </div>

                  {isPicked ? (
                    <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Result Picked Up</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={pickingId === row.id}
                      onClick={() => handleMarkPickedUp(row)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-emerald-600 text-white text-xs font-extrabold cursor-pointer transition-colors shadow-xs"
                    >
                      {pickingId === row.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Clock className="w-4 h-4" />
                      )}
                      <span>Mark Picked Up</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
