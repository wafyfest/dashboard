'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { Trophy, Crown, Search, Sparkles, Loader2 } from 'lucide-react';
import { FanCupEntry, getAffNoGradient } from '@/lib/festMoodUtils';

interface FanCupLeaderboardProps {
  studentCicno?: string | null;
  studentAffNo?: string | null;
  variant?: 'light' | 'sunlit';
  limit?: number;
}

export function FanCupLeaderboard({
  studentCicno,
  studentAffNo,
  variant = 'light',
  limit,
}: FanCupLeaderboardProps) {
  const [entries, setEntries] = useState<FanCupEntry[]>([]);
  const [personalPoints, setPersonalPoints] = useState(0);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const params = new URLSearchParams();
        if (studentCicno) params.set('cicno', studentCicno);
        const res = await fetch(`/api/fan-cup?${params.toString()}`);
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) {
          setEntries(data.entries || []);
          setPersonalPoints(Number(data.personalPoints || 0));
        }
      } catch {
        // Ignore transient network errors
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [studentCicno]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = q
      ? entries.filter(
          (e) =>
            e.aff_no.toLowerCase().includes(q) ||
            e.college_name.toLowerCase().includes(q)
        )
      : entries;
    return limit ? base.slice(0, limit) : base;
  }, [entries, query, limit]);

  const top3 = entries.slice(0, 3);
  const maxPoints = Math.max(1, entries[0]?.fan_points || 1);
  const isSunlit = variant === 'sunlit';

  if (loading) {
    return (
      <div className="py-10 flex flex-col items-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
        <span>Loading 2026 Digital Fan Cup...</span>
      </div>
    );
  }

  return (
    <div
      className={`rounded-3xl p-5 border space-y-4 ${
        isSunlit
          ? 'bg-[#FFF8E7]/85 backdrop-blur-md border-[#F59E0B]/35 text-[#2D1B06] shadow-[0_16px_45px_rgba(146,64,14,0.10)]'
          : 'bg-white border-slate-200/80 text-slate-900 shadow-[0_8px_30px_rgb(0,0,0,0.04)]'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-amber-600">
            <Trophy className="w-3.5 h-3.5" />
            <span>Unofficial Fan Trophy</span>
          </div>
          <h3 className="font-display font-bold text-xl sm:text-2xl text-slate-900 mt-0.5">
            2026 College Fan Cup
          </h3>
          <p className={`text-[11px] mt-0.5 ${isSunlit ? 'text-[#78440E]' : 'text-slate-500'}`}>
            Cheers (1/10) • Stories (15) • Buzz (10) • Polls (5)
          </p>
        </div>

        <div className="relative w-full sm:w-48">
          <Search
            className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${
              isSunlit ? 'text-[#9A5B13]' : 'text-slate-400'
            }`}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search AFF or college..."
            className={`w-full pl-8 pr-3 py-1.5 rounded-full text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
              isSunlit
                ? 'bg-[#FFFDF5] border border-[#F59E0B]/35 text-[#2D1B06] placeholder:text-[#9A5B13]/60'
                : 'bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400'
            }`}
          />
        </div>
      </div>

      {/* Personal Student Banner */}
      {studentAffNo && (
        <div
          className={`rounded-2xl px-3.5 py-2.5 border flex items-center gap-2 text-xs font-semibold ${
            isSunlit
              ? 'bg-[#FFB800]/20 border-[#F59E0B]/40 text-[#3D2409]'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            Your actions added <strong>+{personalPoints} pts</strong> to{' '}
            <strong>AFF-{studentAffNo}</strong>!
          </span>
        </div>
      )}

      {/* Top 3 Podium */}
      {top3.length > 0 && (
        <div className="grid grid-cols-3 gap-2 items-end pt-1">
          {[top3[1], top3[0], top3[2]].map((entry, slotIdx) => {
            if (!entry) return <div key={slotIdx} />;
            const isFirst = entry.rank === 1;
            const crownColor =
              entry.rank === 1
                ? 'text-amber-500'
                : entry.rank === 2
                ? 'text-slate-400'
                : 'text-orange-500';

            return (
              <div
                key={entry.aff_no}
                className={`rounded-2xl p-2.5 sm:p-3 text-center border transition-transform ${
                  isFirst ? 'pb-4 -mt-1.5 bg-gradient-to-b from-amber-50/90 to-white border-amber-300 shadow-sm' : 'bg-slate-50/70 border-slate-200/80'
                }`}
              >
                <div className="flex justify-center mb-1">
                  <Crown className={`w-4 h-4 ${crownColor}`} />
                </div>
                <div
                  className="w-10 h-10 mx-auto rounded-full flex flex-col items-center justify-center text-white font-extrabold text-[11px] shadow-xs ring-2 ring-white"
                  style={{ background: getAffNoGradient(entry.aff_no) }}
                >
                  <span className="text-[7px] opacity-85 leading-none">AFF</span>
                  <span>{entry.aff_no}</span>
                </div>
                <p className="text-[11px] font-bold text-slate-900 mt-1.5 line-clamp-1">
                  {entry.college_name}
                </p>
                <p className="text-xs sm:text-sm font-extrabold text-amber-600 tabular-nums">
                  {entry.fan_points.toLocaleString()}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Searchable Ranking List */}
      <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
        {filtered.map((entry) => {
          const isMyCollege =
            Boolean(studentAffNo) && entry.aff_no === String(studentAffNo);
          const pct = Math.max(6, Math.round((entry.fan_points / maxPoints) * 100));

          return (
            <div
              key={entry.aff_no}
              className={`rounded-2xl p-3 border transition-colors ${
                isMyCollege
                  ? 'bg-emerald-50/80 border-emerald-300'
                  : 'bg-slate-50/60 border-slate-200/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-5 text-center font-extrabold text-slate-500">
                    #{entry.rank}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-extrabold text-[10px] shrink-0">
                    AFF-{entry.aff_no}
                  </span>
                  <span className="font-bold text-slate-900 truncate">
                    {entry.college_name}
                  </span>
                  {isMyCollege && (
                    <span className="px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-bold shrink-0">
                      YOU
                    </span>
                  )}
                </div>
                <span className="font-extrabold tabular-nums text-amber-600 shrink-0">
                  {entry.fan_points.toLocaleString()} pts
                </span>
              </div>
              <div className="h-1.5 rounded-full overflow-hidden bg-slate-200/80">
                <div
                  className="h-full rounded-full transition-[width] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    width: `${pct}%`,
                    background: 'linear-gradient(90deg, #059669 0%, #F59E0B 100%)',
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
