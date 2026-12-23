'use client';

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import {
  CheckCircle2,
  Clock,
  Loader2,
  Search,
  Send,
  Layers,
  RefreshCw,
} from 'lucide-react';
import { createClient } from '@/lib/client';

interface StageProgramme {
  item_id: number;
  event_name: string;
  event_code: string;
  category: string;
  starting: string;
}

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

const STAGES = [1, 2, 3, 4, 5, 6];

export default function ResultHandoverPage() {
  const [selectedStage, setSelectedStage] = useState<number>(1);
  const [stageNames, setStageNames] = useState<Record<number, string>>({
    1: 'Stage 1',
    2: 'Stage 2',
    3: 'Stage 3',
    4: 'Stage 4',
    5: 'Stage 5',
    6: 'Stage 6',
  });
  const [programmesByStage, setProgrammesByStage] = useState<
    Record<number, StageProgramme[]>
  >({ 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] });
  const [handovers, setHandovers] = useState<HandoverRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [submittingItemId, setSubmittingItemId] = useState<number | null>(null);
  const [search, setSearch] = useState('');

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch('/api/result-handover', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data.stageNames) setStageNames(data.stageNames);
        if (data.programmesByStage) setProgrammesByStage(data.programmesByStage);
        if (data.handovers) setHandovers(data.handovers);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);

    // Realtime updates + 4s polling fallback so status turns green immediately when picked up
    let supabaseClient: ReturnType<typeof createClient> | null = null;
    let channel: ReturnType<ReturnType<typeof createClient>['channel']> | null = null;
    try {
      supabaseClient = createClient();
      channel = supabaseClient
        .channel('result-handovers-stage')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'result_handovers' },
          () => loadData(true)
        )
        .subscribe();
    } catch {
      // Polling fallback remains active
    }

    // Realtime handles instant updates; 30s visibility-gated fallback avoids constant polling
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        loadData(true);
      }
    }, 30_000);
    return () => {
      clearInterval(timer);
      if (supabaseClient && channel) {
        supabaseClient.removeChannel(channel);
      }
    };
  }, [loadData]);

  const stageProgrammes = useMemo(() => {
    const list = programmesByStage[selectedStage] || [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) =>
        p.event_name.toLowerCase().includes(q) ||
        p.event_code.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [programmesByStage, selectedStage, search]);

  const handoverMapForStage = useMemo(() => {
    const map = new Map<number, HandoverRow>();
    for (const h of handovers) {
      if (h.stage_number === selectedStage) {
        map.set(h.item_id, h);
      }
    }
    return map;
  }, [handovers, selectedStage]);

  // Top status cards strictly for the selected stage only
  const topStageHandovers = useMemo(() => {
    return handovers.filter((h) => h.stage_number === selectedStage);
  }, [handovers, selectedStage]);

  const handleRequestHandover = async (prog: StageProgramme) => {
    setSubmittingItemId(prog.item_id);
    try {
      const res = await fetch('/api/result-handover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stage_number: selectedStage,
          stage_name: stageNames[selectedStage] || `Stage ${selectedStage}`,
          item_id: prog.item_id,
          event_name: prog.event_name,
          event_code: prog.event_code,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.handover) {
          setHandovers((prev) => {
            const filtered = prev.filter((h) => h.id !== data.handover.id);
            return [data.handover, ...filtered];
          });
        }
      }
    } finally {
      setSubmittingItemId(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-body pb-16">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-3xl mx-auto px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shadow-xs">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display font-bold text-lg leading-none">
                Stage Result Handover
              </h1>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Select Stage &amp; Programme to request result pick-up
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => loadData(false)}
            className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-5 space-y-5">
        {/* TOP LIVE STATUS BANNER */}
        <section className="rounded-3xl bg-white border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Current Handover Status ({stageNames[selectedStage] || `Stage ${selectedStage}`})
            </h2>
          </div>

          {topStageHandovers.length === 0 ? (
            <p className="text-xs text-slate-400 py-2">
              No result handover requested yet. Select a programme below.
            </p>
          ) : (
            <div className="space-y-2">
              {topStageHandovers.map((h) => {
                const isPicked = h.status === 'PICKED_UP';
                return (
                  <div
                    key={h.id}
                    className={`rounded-2xl border p-3.5 flex flex-wrap items-center justify-between gap-3 ${
                      isPicked
                        ? 'bg-emerald-50 border-emerald-300'
                        : 'bg-rose-50 border-rose-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                        {h.stage_name}
                      </p>
                      <p className="font-bold text-sm text-slate-900 truncate">
                        {h.event_name}
                      </p>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold text-white shadow-xs ${
                        isPicked ? 'bg-emerald-600' : 'bg-rose-600'
                      }`}
                    >
                      {isPicked ? (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Result Picked Up</span>
                        </>
                      ) : (
                        <>
                          <Clock className="w-4 h-4" />
                          <span>Requested to Take In</span>
                        </>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* STEP 1: SELECT STAGE (1 - 6) */}
        <section className="rounded-3xl bg-white border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
          <h2 className="font-display font-bold text-sm text-slate-900">
            1. Select Stage
          </h2>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {STAGES.map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => setSelectedStage(num)}
                className={`py-2.5 px-2 rounded-2xl text-xs font-extrabold border transition-all cursor-pointer ${
                  selectedStage === num
                    ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                Stage {num}
              </button>
            ))}
          </div>
        </section>

        {/* STEP 2: PROGRAMME LIST FOR SELECTED STAGE */}
        <section className="rounded-3xl bg-white border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="font-display font-bold text-sm text-slate-900">
              2. Select Programme ({stageNames[selectedStage] || `Stage ${selectedStage}`})
            </h2>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search programme..."
                className="w-full pl-8 pr-3 py-1.5 rounded-full bg-slate-50 border border-slate-200 text-xs"
              />
            </div>
          </div>

          {loading ? (
            <div className="py-10 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-rose-600" />
            </div>
          ) : stageProgrammes.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-6 text-center text-xs text-slate-500">
              No programmes scheduled for Stage {selectedStage}.
            </div>
          ) : (
            <div className="space-y-2">
              {stageProgrammes.map((prog) => {
                const existing = handoverMapForStage.get(prog.item_id);
                const isPicked = existing?.status === 'PICKED_UP';
                const isRequested = existing?.status === 'REQUESTED';

                return (
                  <div
                    key={prog.item_id}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-slate-900 truncate">
                        {prog.event_name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {prog.event_code ? `${prog.event_code} • ` : ''}
                        {prog.category || 'Stage Programme'}
                      </p>
                    </div>

                    {isPicked ? (
                      <span className="shrink-0 inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Result Picked Up</span>
                      </span>
                    ) : isRequested ? (
                      <span className="shrink-0 inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-extrabold">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Requested to Take In</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={submittingItemId === prog.item_id}
                        onClick={() => handleRequestHandover(prog)}
                        className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer transition-all active:scale-95"
                      >
                        {submittingItemId === prog.item_id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        <span>Request Take In</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
