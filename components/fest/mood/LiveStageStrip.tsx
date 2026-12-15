'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Bell, BellRing, Flame, Radio } from 'lucide-react';
import { LiveStageRow, LiveStageStatus } from '@/lib/festMoodUtils';
import { dispatchCheerBurst } from '@/components/CheerCanvasOverlay';

interface LiveStageStripProps {
  variant?: 'light' | 'sunlit';
  layout?: 'horizontal' | 'vertical';
  onCheerCollege?: (affNo: string) => void;
}

const WATCHED_KEY = 'wafy_watched_stages';

const STATUS_BADGE: Record<
  LiveStageStatus,
  { label: string; pill: string; radar: boolean }
> = {
  ON_STAGE: {
    label: 'LIVE ON STAGE',
    pill: 'bg-rose-50 border-rose-200 text-rose-700',
    radar: true,
  },
  CALLING_GREEN_ROOM: {
    label: 'GREEN ROOM CALL',
    pill: 'bg-amber-50 border-amber-200 text-amber-800',
    radar: false,
  },
  UPCOMING: {
    label: 'UP NEXT',
    pill: 'bg-slate-100 border-slate-200 text-slate-600',
    radar: false,
  },
  BREAK: {
    label: 'STAGE BREAK',
    pill: 'bg-emerald-50 border-emerald-200 text-emerald-700',
    radar: false,
  },
};

export function LiveStageStrip({
  variant = 'light',
  layout = 'horizontal',
  onCheerCollege,
}: LiveStageStripProps) {
  const [stages, setStages] = useState<LiveStageRow[]>([]);
  const [watchedIds, setWatchedIds] = useState<string[]>([]);
  const [cheeredStage, setCheeredStage] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(WATCHED_KEY);
      if (raw) setWatchedIds(JSON.parse(raw));
    } catch {
      // Ignore malformed storage
    }
  }, []);

  const loadStages = useCallback(async () => {
    try {
      const res = await fetch('/api/stages');
      if (!res.ok) return;
      const data = await res.json();
      setStages(data.stages || []);
    } catch {
      // Ignore transient network errors
    }
  }, []);

  useEffect(() => {
    loadStages();
    const id = setInterval(loadStages, 20000);
    return () => clearInterval(id);
  }, [loadStages]);

  const toggleWatch = (stageId: string) => {
    setWatchedIds((prev) => {
      const next = prev.includes(stageId)
        ? prev.filter((id) => id !== stageId)
        : [...prev, stageId];
      try {
        localStorage.setItem(WATCHED_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleQuickCheer = async (
    stage: LiveStageRow,
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    if (!stage.current_college_aff) return;
    setCheeredStage(stage.stage_id);
    dispatchCheerBurst(e.clientX, e.clientY, 'cheer');
    setTimeout(() => setCheeredStage(null), 500);
    onCheerCollege?.(stage.current_college_aff);

    try {
      await fetch('/api/fest-mood/cheers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          aff_no: stage.current_college_aff,
          college_name: `Campus AFF-${stage.current_college_aff}`,
          delta: 1,
        }),
      });
    } catch {
      // Ignore network errors
    }
  };

  if (stages.length === 0) return null;

  const isSunlit = variant === 'sunlit';
  const activeWatched = stages.filter(
    (s) =>
      watchedIds.includes(s.stage_id) &&
      (s.status === 'ON_STAGE' || s.status === 'CALLING_GREEN_ROOM')
  );

  return (
    <div className="space-y-2.5">
      {/* Watchlist Alert Banner */}
      {activeWatched.length > 0 && (
        <div
          className={`rounded-2xl px-4 py-2.5 border flex items-center gap-2 text-xs font-bold shadow-sm ${
            isSunlit
              ? 'bg-[#E62E2D] border-[#E62E2D] text-[#FFFDF5]'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <BellRing className="w-4 h-4 shrink-0 animate-bounce" />
          <span>
            Watchlist Alert:{' '}
            {activeWatched
              .map(
                (s) =>
                  `${s.stage_name} (${
                    s.status === 'ON_STAGE' ? 'LIVE NOW' : 'Green Room Call'
                  })`
              )
              .join(' • ')}
          </span>
        </div>
      )}

      {/* Stage Cards */}
      <div
        className={
          layout === 'vertical'
            ? 'flex flex-col gap-3'
            : 'flex items-stretch gap-3 overflow-x-auto pb-1 snap-x snap-mandatory'
        }
      >
        {stages.map((stage) => {
          const badge = STATUS_BADGE[stage.status] || STATUS_BADGE.UPCOMING;
          const isWatched = watchedIds.includes(stage.stage_id);
          const isAlert =
            isWatched &&
            (stage.status === 'ON_STAGE' || stage.status === 'CALLING_GREEN_ROOM');

          return (
            <div
              key={stage.stage_id}
              className={`rounded-2xl p-3.5 border flex flex-col justify-between gap-2.5 transition-all snap-start ${
                layout === 'vertical'
                  ? 'w-full'
                  : 'shrink-0 w-[275px] sm:w-[295px]'
              } ${isAlert ? 'ring-2 ring-rose-500' : ''} ${
                isSunlit
                  ? 'bg-[#FFF8E7]/85 backdrop-blur-md border-[#F59E0B]/30 text-[#2D1B06] shadow-sm'
                  : 'bg-white border-slate-200/80 text-slate-900 shadow-[0_8px_30px_rgb(0,0,0,0.04)]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-700 truncate">
                    <Radio className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    {stage.stage_name}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[9px] font-extrabold shrink-0 ${
                      isSunlit
                        ? 'bg-[#FFFDF5] border-[#F59E0B]/35 text-[#3D2409]'
                        : badge.pill
                    }`}
                  >
                    {badge.radar && (
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-75" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-600" />
                      </span>
                    )}
                    {badge.label}
                  </span>
                </div>

                <p className="text-xs sm:text-sm font-bold text-slate-900 leading-snug line-clamp-1">
                  {stage.current_event}
                </p>
                <div
                  className={`flex items-center justify-between text-[11px] mt-1 ${
                    isSunlit ? 'text-[#78440E]' : 'text-slate-500'
                  }`}
                >
                  <span>
                    {stage.current_college_aff
                      ? `Performing: AFF-${stage.current_college_aff}`
                      : 'Open Stage'}
                  </span>
                  {stage.next_event && (
                    <span className="truncate max-w-[130px]">
                      Next: {stage.next_event}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
                <button
                  type="button"
                  onClick={() => toggleWatch(stage.stage_id)}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-full text-[11px] font-bold border transition-all active:scale-95 cursor-pointer ${
                    isWatched
                      ? 'bg-amber-50 border-amber-300 text-amber-800'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Bell className="w-3 h-3" />
                  <span>{isWatched ? 'Watching' : 'Watch Stage'}</span>
                </button>

                {stage.current_college_aff && (
                  <button
                    type="button"
                    onClick={(e) => handleQuickCheer(stage, e)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-full text-[11px] font-extrabold text-white transition-transform active:scale-95 cursor-pointer shadow-xs ${
                      cheeredStage === stage.stage_id ? 'scale-105' : ''
                    }`}
                    style={{
                      background: 'linear-gradient(135deg, #059669 0%, #0D9488 100%)',
                    }}
                  >
                    <Flame className="w-3 h-3 text-amber-300" />
                    <span>Cheer AFF-{stage.current_college_aff}</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
