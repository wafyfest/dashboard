'use client';

import React, { useState, useMemo } from 'react';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Trophy, Search, Medal } from 'lucide-react';

interface StudentAllResultsTabProps {
  results: any[];
  leaderboard: Array<{
    college: any;
    points: number;
    gold: number;
    silver: number;
    bronze: number;
  }>;
}

export function StudentAllResultsTab({
  results,
  leaderboard,
}: StudentAllResultsTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const publishedResults = useMemo(() => {
    const base = results.filter(r => r.published);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(r => {
      const eventName = String(r.item?.name_eng || r.item?.name || '').toLowerCase();
      const c1 = String(r.first_reg?.college?.name || r.first_reg?.college?.short_name || r.first_reg?.college?.code || '').toLowerCase();
      const c2 = String(r.second_reg?.college?.name || r.second_reg?.college?.short_name || r.second_reg?.college?.code || '').toLowerCase();
      const c3 = String(r.third_reg?.college?.name || r.third_reg?.college?.short_name || r.third_reg?.college?.code || '').toLowerCase();
      return eventName.includes(q) || c1.includes(q) || c2.includes(q) || c3.includes(q);
    });
  }, [results, searchQuery]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left 8 cols: Published Results Ledger */}
      <section className="lg:col-span-8 rounded-3xl border border-[var(--sp-border)] bg-[var(--sp-surface)] overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-[var(--sp-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-heading font-bold text-[var(--sp-ink)] flex items-center gap-2">
              <Medal className="w-4 h-4 text-[var(--sp-emerald)]" />
              <span>Published Event Results</span>
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5 font-sans">
              Officially finalized competition rankings &amp; grade points
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Filter by event or college..."
              aria-label="Filter published results"
              className="w-full pl-8 pr-3 py-2 text-xs bg-[var(--sp-subtle)] border border-[var(--sp-border)] rounded-xl text-[var(--sp-ink)] placeholder:text-[var(--text-muted)] focus-visible:ring-2 focus-visible:ring-[var(--sp-emerald)] focus-visible:outline-none font-sans"
            />
          </div>
        </div>

        {/* Mobile Stacked Podium Cards (zero horizontal scroll) */}
        <div className="md:hidden divide-y divide-[var(--sp-border)]">
          {publishedResults.length === 0 ? (
            <div className="py-8 px-4 text-center text-[var(--text-muted)] text-xs font-sans">
              Results will appear here as soon as they are officially ratified.
            </div>
          ) : (
            publishedResults.map(res => (
              <div key={res.id} className="p-4 space-y-2.5">
                <div className="font-heading font-bold text-sm text-[var(--sp-ink)]">
                  {res.item?.name}
                </div>
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[var(--sp-gold-text)] font-heading font-bold shrink-0">
                      <span className="w-2 h-2 rounded-full bg-amber-400" />
                      1st: {res.first_reg?.college?.code || res.first_reg?.college?.short_name || '—'}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)] font-sans text-right">
                      {res.first_reg?.participants?.map((p: any) => p.name || p.full_name).join(', ') || '—'}
                    </span>
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[var(--sp-ink)] font-heading font-semibold shrink-0">
                      <span className="w-2 h-2 rounded-full bg-slate-400" />
                      2nd: {res.second_reg?.college?.code || res.second_reg?.college?.short_name || '—'}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)] font-sans text-right">
                      {res.second_reg?.participants?.map((p: any) => p.name || p.full_name).join(', ') || '—'}
                    </span>
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-orange-700 dark:text-orange-400 font-heading font-semibold shrink-0">
                      <span className="w-2 h-2 rounded-full bg-orange-500" />
                      3rd: {res.third_reg?.college?.code || res.third_reg?.college?.short_name || '—'}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)] font-sans text-right">
                      {res.third_reg?.participants?.map((p: any) => p.name || p.full_name).join(', ') || '—'}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="font-heading font-semibold">Event</TableHead>
                <TableHead className="font-heading font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                    1st Place
                  </span>
                </TableHead>
                <TableHead className="font-heading font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-slate-400" />
                    2nd Place
                  </span>
                </TableHead>
                <TableHead className="font-heading font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-orange-500" />
                    3rd Place
                  </span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {publishedResults.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center py-8 text-[var(--text-muted)] text-xs font-sans">
                    Results will appear here as soon as they are officially ratified.
                  </TableCell>
                </TableRow>
              ) : (
                publishedResults.map(res => (
                  <TableRow key={res.id}>
                    <TableCell className="font-heading font-semibold text-[var(--sp-ink)]">
                      {res.item?.name}
                    </TableCell>
                    <TableCell>
                      <div className="font-heading font-bold text-[var(--sp-gold-text)]">
                        {res.first_reg?.college?.code || res.first_reg?.college?.short_name || '—'}
                      </div>
                      <span className="text-[11px] text-[var(--text-muted)] font-sans">
                        {res.first_reg?.participants?.map((p: any) => p.name || p.full_name).join(', ')}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="font-heading font-bold text-[var(--sp-ink)]">
                        {res.second_reg?.college?.code || res.second_reg?.college?.short_name || '—'}
                      </div>
                      <span className="text-[11px] text-[var(--text-muted)] font-sans">
                        {res.second_reg?.participants?.map((p: any) => p.name || p.full_name).join(', ') || ''}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="font-heading font-bold text-orange-700 dark:text-orange-400">
                        {res.third_reg?.college?.code || res.third_reg?.college?.short_name || '—'}
                      </div>
                      <span className="text-[11px] text-[var(--text-muted)] font-sans">
                        {res.third_reg?.participants?.map((p: any) => p.name || p.full_name).join(', ') || ''}
                      </span>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </section>

      {/* Right 4 cols: College Championship Trophy */}
      <section className="lg:col-span-4 rounded-3xl border border-[var(--sp-border)] bg-[var(--sp-surface)] overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-[var(--sp-border)]">
          <h3 className="text-sm font-heading font-bold text-[var(--sp-ink)] flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[var(--sp-gold)]" />
            <span>College Championship Trophy</span>
          </h3>
          <p className="text-xs text-[var(--text-muted)] mt-0.5 font-sans">
            Aggregate leaderboard points table
          </p>
        </div>

        <div className="divide-y divide-[var(--sp-border)]">
          {leaderboard.map((entry, idx) => (
            <div key={entry.college.id || idx} className="px-5 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-6 h-6 rounded-lg flex items-center justify-center font-bold text-xs font-mono shrink-0 ${
                    idx === 0
                      ? 'bg-[var(--sp-gold-soft)] text-[var(--sp-gold-text)] border border-[var(--sp-gold)]/35'
                      : idx === 1
                      ? 'bg-neutral-500/15 text-[var(--sp-ink)] border border-neutral-500/25'
                      : idx === 2
                      ? 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border border-orange-500/25'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {idx + 1}
                </span>
                <div className="min-w-0">
                  <div className="font-heading font-bold text-xs text-[var(--sp-ink)] truncate">
                    {entry.college.code || entry.college.short_name}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)] truncate max-w-[150px] font-sans">
                    {entry.college.name}
                  </div>
                </div>
              </div>
              <div className="font-black font-mono tabular-nums text-[var(--sp-ink)] text-sm shrink-0">
                {entry.points}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
