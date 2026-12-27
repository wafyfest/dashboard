'use client';

import React, { useEffect, useState } from 'react';
import { Sparkles, Star } from 'lucide-react';
import type { PublicNotableStar } from '@/lib/utils/notableStars';

export function PublicNotableStarsSection({ className = '' }: { className?: string }) {
  const [stars, setStars] = useState<PublicNotableStar[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/notable-stars?scope=festival')
      .then(r => (r.ok ? r.json() : { notableStars: [] }))
      .then(data => {
        if (!cancelled && Array.isArray(data?.notableStars)) {
          setStars(data.notableStars);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (stars.length === 0) return null;

  return (
    <section
      className={`rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden shadow-sm ${className}`}
    >
      <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-heading font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Star className="w-4 h-4 text-amber-500" />
            <span>Notable Stars</span>
          </h3>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Highlighted festival performers
          </p>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30">
          <Sparkles className="w-3 h-3" />
          {stars.length}
        </span>
      </div>

      <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {stars.map(star => (
          <div
            key={star.id}
            className="p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <div className="font-heading font-bold text-xs text-[var(--text-primary)] truncate">
                {star.student_name}
              </div>
              <div className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                {star.chest_no ? `#${star.chest_no} • ` : ''}
                {star.college_name || (star.college_affl_no ? `College #${star.college_affl_no}` : '')}
              </div>
            </div>
            <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 shrink-0">
              {star.title || star.category}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
