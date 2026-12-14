'use client';

import React, { useState, useMemo, useEffect } from 'react';
import confetti from 'canvas-confetti';
import {
  Sparkles,
  Search,
  Medal,
  Award,
  Trophy,
  Download,
  AlertCircle,
  X,
} from 'lucide-react';
import { Student, formatStudentCategory } from '@/lib/types/fest';
import { getCanonicalChestNo } from '@/lib/utils/studentIdentity';

interface StudentMyResultsTabProps {
  targetStu: Student | null;
  guestStudent: Student | null;
  guestSearchQuery: string;
  setGuestSearchQuery: (q: string) => void;
  setGuestStudent: (stu: Student | null) => void;
  handleGuestLookup: (e: React.FormEvent) => void;
  guestLookupError?: string | null;
  myResults: any[];
  students?: Student[];
  openPosterForResult: (res: any) => void;
}

type MedalFilter = 'all' | '1' | '2' | '3';

export function StudentMyResultsTab({
  targetStu,
  guestStudent,
  guestSearchQuery,
  setGuestSearchQuery,
  setGuestStudent,
  handleGuestLookup,
  guestLookupError,
  myResults,
  students = [],
  openPosterForResult,
}: StudentMyResultsTabProps) {
  const [medalFilter, setMedalFilter] = useState<MedalFilter>('all');

  const goldCount = myResults.filter(r => Number(r.rank) === 1).length;
  const silverCount = myResults.filter(r => Number(r.rank) === 2).length;
  const bronzeCount = myResults.filter(r => Number(r.rank) === 3).length;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const hasWins = goldCount + silverCount + bronzeCount > 0;
    const celebratedKey = `wsf_celebrated_${targetStu?.id || targetStu?.cic_no || 'guest'}`;
    if (hasWins && targetStu && !sessionStorage.getItem(celebratedKey)) {
      sessionStorage.setItem(celebratedKey, '1');
      confetti({
        particleCount: 45,
        spread: 60,
        origin: { y: 0.7 },
        colors: ['#FFB800', '#FFD23F', '#E62E2D', '#2D1B06'],
      });
    }
  }, [goldCount, silverCount, bronzeCount, targetStu]);

  const suggestions = useMemo(() => {
    const q = guestSearchQuery.trim().toLowerCase();
    if (q.length < 2 || students.length === 0) return [];
    return students
      .filter(s => {
        const name = String(s.full_name || s.name || '').toLowerCase();
        const chest = String(s.chest_no || '').toLowerCase();
        const cic = String(s.cic_no || s.admission_no || '').toLowerCase();
        return name.includes(q) || chest.includes(q) || cic.includes(q);
      })
      .slice(0, 5);
  }, [guestSearchQuery, students]);

  const filteredResults = useMemo(() => {
    if (medalFilter === 'all') return myResults;
    return myResults.filter(r => String(r.rank) === medalFilter);
  }, [myResults, medalFilter]);

  return (
    <div className="space-y-6">
      {/* Header & Podium Tally */}
      <div className="rounded-3xl bg-[var(--sp-surface)] border border-[var(--sp-border)] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--sp-gold-soft)] text-[var(--sp-gold-text)] text-[11px] font-heading font-bold uppercase tracking-wider">
            <Sparkles className="w-3 h-3" />
            <span>Winner Celebration Posters</span>
          </div>
          <h2 className="text-lg sm:text-xl font-heading font-extrabold tracking-tight text-[var(--sp-ink)]">
            My Fest Results &amp; Posters
          </h2>
          <p className="text-xs text-[var(--text-muted)] max-w-xl font-sans leading-relaxed">
            Download high-resolution achievement posters for published podium results (1st, 2nd, and 3rd prize) to share on WhatsApp and Instagram.
          </p>
        </div>

        <div className="inline-grid grid-cols-3 rounded-2xl bg-[var(--sp-subtle)] border border-[var(--sp-border)] divide-x divide-[var(--sp-border)] shrink-0 self-start md:self-center">
          <div className="px-4 py-2.5 text-center min-w-[68px]">
            <div className="text-[10px] text-[var(--text-muted)] font-heading font-semibold uppercase tracking-wider">1st</div>
            <div className="text-base font-mono font-extrabold tabular-nums text-[var(--sp-gold-text)]">{goldCount}</div>
          </div>
          <div className="px-4 py-2.5 text-center min-w-[68px]">
            <div className="text-[10px] text-[var(--text-muted)] font-heading font-semibold uppercase tracking-wider">2nd</div>
            <div className="text-base font-mono font-extrabold tabular-nums text-[var(--sp-ink)]">{silverCount}</div>
          </div>
          <div className="px-4 py-2.5 text-center min-w-[68px]">
            <div className="text-[10px] text-[var(--text-muted)] font-heading font-semibold uppercase tracking-wider">3rd</div>
            <div className="text-base font-mono font-extrabold tabular-nums text-orange-600 dark:text-orange-400">{bronzeCount}</div>
          </div>
        </div>
      </div>

      {/* Participant Lookup Bar with Instant Autocomplete */}
      <div className="rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-4 space-y-3 shadow-sm">
        <form onSubmit={handleGuestLookup} className="flex flex-col sm:flex-row items-center gap-2.5">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
            <input
              type="text"
              placeholder="Lookup by Chest No, CIC No or Student Name..."
              value={guestSearchQuery}
              onChange={e => setGuestSearchQuery(e.target.value)}
              aria-label="Student lookup search"
              className="w-full pl-10 pr-4 py-2.5 text-xs bg-[var(--sp-subtle)]/70 border border-[var(--sp-border)] rounded-xl text-[var(--sp-ink)] placeholder:text-[var(--text-muted)] focus-visible:ring-2 focus-visible:ring-[var(--sp-emerald)] focus-visible:outline-none font-sans"
            />
          </div>
          <button
            type="submit"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--sp-emerald)] hover:bg-[var(--sp-emerald-hover)] text-white text-xs font-heading font-bold shrink-0 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--sp-emerald)] focus-visible:outline-none"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Find Student</span>
          </button>
        </form>

        {/* Instant Autocomplete Suggestions */}
        {suggestions.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[10px] font-heading font-semibold text-[var(--text-muted)] mr-1">
              Quick Select:
            </span>
            {suggestions.map((stu) => (
              <button
                key={stu.id || stu.cic_no}
                type="button"
                onClick={() => {
                  setGuestStudent(stu);
                  setGuestSearchQuery('');
                }}
                className="px-2.5 py-1 rounded-full bg-[var(--sp-subtle)] hover:bg-[var(--sp-gold-soft)] border border-[var(--sp-border)] text-[11px] font-heading font-semibold text-[var(--sp-ink)] transition-colors cursor-pointer"
              >
                #{getCanonicalChestNo(stu)} {stu.full_name || stu.name}
              </button>
            ))}
          </div>
        )}

        {guestLookupError && (
          <div className="flex items-center gap-2 text-xs text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{guestLookupError}</span>
          </div>
        )}

        {targetStu && (
          <div className="pt-3 border-t border-[var(--sp-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[var(--text-muted)] font-sans">Active Profile:</span>
              <span className="font-heading font-bold text-[var(--sp-ink)]">
                {targetStu.full_name || targetStu.name}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-[var(--sp-gold-soft)] text-[var(--sp-gold-text)] font-mono text-[11px] font-bold">
                Chest #{getCanonicalChestNo(targetStu)}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-[var(--sp-subtle)] text-[var(--text-secondary)] font-heading text-[11px] font-semibold">
                {formatStudentCategory(targetStu.phase || targetStu.category || 'General')}
              </span>
            </div>
            {guestStudent && (
              <button
                type="button"
                onClick={() => {
                  setGuestStudent(null);
                  setGuestSearchQuery('');
                }}
                className="inline-flex items-center gap-1 text-[11px] font-heading font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--sp-emerald)] rounded"
              >
                <X className="w-3 h-3" />
                Clear Filter
              </button>
            )}
          </div>
        )}
      </div>

      {/* Published Honors Grid */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-heading font-bold text-[var(--sp-ink)] flex items-center gap-2">
            <Medal className="w-4 h-4 text-[var(--sp-emerald)]" />
            <span>Published Honors &amp; Prizes</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--sp-subtle)] text-[var(--text-secondary)] font-mono tabular-nums">
              {filteredResults.length}
            </span>
          </h3>

          {myResults.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: '1', label: '1st' },
                  { id: '2', label: '2nd' },
                  { id: '3', label: '3rd' },
                ] as const
              ).map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setMedalFilter(f.id)}
                  className={`px-3 py-1 rounded-full text-[11px] font-heading font-bold transition-colors cursor-pointer ${
                    medalFilter === f.id
                      ? 'bg-[var(--sp-emerald)] text-white'
                      : 'bg-[var(--sp-surface)] border border-[var(--sp-border)] text-[var(--text-secondary)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {filteredResults.length === 0 ? (
          <div className="border border-[var(--sp-border)] bg-[var(--sp-surface)] rounded-3xl p-10 text-center space-y-3 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-[var(--sp-emerald-soft)] text-[var(--sp-emerald-text)] mx-auto flex items-center justify-center">
              <Award className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-heading font-bold text-[var(--sp-ink)]">
                No Published Results Yet for {targetStu?.full_name || targetStu?.name || 'this participant'}
              </h4>
              <p className="text-xs font-sans text-[var(--text-muted)] max-w-md mx-auto leading-relaxed">
                Evaluation results appear live once judge score sheets are published. Celebration posters can be generated here for published winners (1st, 2nd, or 3rd place).
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredResults.map(res => {
              const isFirst = res.rank === 1;
              const isSecond = res.rank === 2;
              const isThird = res.rank === 3;
              const topBar = isFirst
                ? 'bg-amber-400'
                : isSecond
                ? 'bg-slate-400'
                : isThird
                ? 'bg-orange-500'
                : 'bg-[var(--sp-emerald)]';

              return (
                <div
                  key={res.id}
                  className="border border-[var(--sp-border)] bg-[var(--sp-surface)] rounded-2xl flex flex-col justify-between overflow-hidden shadow-sm"
                >
                  <div className={`h-1 w-full ${topBar}`} />
                  <div className="p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-heading font-extrabold inline-flex items-center gap-1.5 ${
                          isFirst
                            ? 'bg-[var(--sp-gold-soft)] text-[var(--sp-gold-text)]'
                            : isSecond
                            ? 'bg-neutral-500/15 text-[var(--sp-ink)]'
                            : isThird
                            ? 'bg-orange-500/15 text-orange-700 dark:text-orange-300'
                            : 'bg-[var(--sp-subtle)] text-[var(--text-secondary)] font-semibold'
                        }`}
                      >
                        <Trophy className="w-3.5 h-3.5" />
                        <span>{res.prize || (res.rank ? `Rank #${res.rank}` : 'Merit')}</span>
                      </span>
                      {res.points != null && (
                        <span className="text-xs font-mono font-bold tabular-nums text-[var(--sp-emerald-text)] bg-[var(--sp-emerald-soft)] px-2 py-0.5 rounded-md">
                          +{res.points} Pts
                        </span>
                      )}
                    </div>

                    <div>
                      <div className="text-[11px] text-[var(--text-muted)] font-mono">
                        {res.item?.item_code || `ITEM #${res.item?.item_id || ''}`}
                      </div>
                      <h4 className="text-sm font-heading font-bold text-[var(--sp-ink)] mt-0.5">
                        {res.item?.name_eng || res.item?.name || 'Competition Event'}
                      </h4>
                      {res.item?.name_eng && res.item?.name && res.item.name !== res.item.name_eng && (
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5 font-sans font-medium">
                          {res.item.name}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <span className="text-[11px] px-2 py-0.5 rounded-md bg-[var(--sp-subtle)] text-[var(--text-secondary)] font-heading font-semibold">
                        {formatStudentCategory(res.item?.phase || res.item?.category || 'General')}
                      </span>
                      {res.grade && (
                        <span className="text-[11px] px-2 py-0.5 rounded-md bg-[var(--sp-gold-soft)] text-[var(--sp-gold-text)] font-mono font-bold">
                          Grade {res.grade}
                        </span>
                      )}
                    </div>
                  </div>

                  {res.published && Number(res.rank) >= 1 && Number(res.rank) <= 3 && (
                    <div className="p-3 bg-[var(--sp-subtle)]/70 border-t border-[var(--sp-border)]">
                      <button
                        type="button"
                        onClick={() => openPosterForResult(res)}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[var(--sp-emerald)] hover:bg-[var(--sp-emerald-hover)] text-white font-heading font-bold text-xs transition-colors cursor-pointer active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-[var(--sp-emerald)] focus-visible:outline-none"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Generate &amp; Download Poster</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
