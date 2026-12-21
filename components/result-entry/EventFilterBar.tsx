'use client';

import React from 'react';
import { Search, Filter, Radio, Users, Layers, RotateCcw } from 'lucide-react';
import {
  Item,
  getEffectiveStageMode,
  isScreeningEvent,
  isSubmissionEvent,
  normalizeCategoryKey,
} from '@/lib/types/fest';

export interface EventFilterState {
  search: string;
  phase: string;
  category: string;
  mode: string;
  type: string;
  status: string;
}

export const DEFAULT_EVENT_FILTERS: EventFilterState = {
  search: '',
  phase: 'all',
  category: 'all',
  mode: 'all',
  type: 'all',
  status: 'all',
};

export function matchesEventFilters(
  item: Item | undefined,
  filters: EventFilterState,
  opts?: { isScored?: boolean; isPublished?: boolean }
): boolean {
  if (!item) return false;

  if (filters.search.trim()) {
    const q = filters.search.trim().toLowerCase();
    const code = (item.item_code || item.code || '').toLowerCase();
    const eng = (item.name_eng || item.name || '').toLowerCase();
    const mal = (item.name_mal || '').toLowerCase();
    if (!code.includes(q) && !eng.includes(q) && !mal.includes(q)) {
      return false;
    }
  }

  if (filters.phase !== 'all') {
    const itemPhase = item.phase || item.category || 'General';
    if (normalizeCategoryKey(itemPhase) !== normalizeCategoryKey(filters.phase)) {
      return false;
    }
  }

  if (filters.category !== 'all') {
    if ((item.category || '').trim().toUpperCase() !== filters.category) {
      return false;
    }
  }

  if (filters.mode !== 'all') {
    if (filters.mode === 'screening' && !isScreeningEvent(item)) return false;
    if (filters.mode === 'submission' && !isSubmissionEvent(item)) return false;
    if (filters.mode === 'onstage' && getEffectiveStageMode(item) !== 'onstage') return false;
    if (filters.mode === 'offstage' && getEffectiveStageMode(item) !== 'offstage') return false;
  }

  if (filters.type !== 'all') {
    const isGroup = item.point_type === 'group' || item.item_type === 'Group';
    if (filters.type === 'group' && !isGroup) return false;
    if (filters.type === 'single' && isGroup) return false;
  }

  if (filters.status !== 'all' && opts) {
    if (filters.status === 'pending' && opts.isScored) return false;
    if (filters.status === 'scored' && (!opts.isScored || opts.isPublished)) return false;
    if (filters.status === 'published' && !opts.isPublished) return false;
  }

  return true;
}

interface EventFilterBarProps {
  filters: EventFilterState;
  onChange: (next: EventFilterState) => void;
  phases: string[];
  showStatusFilter?: boolean;
}

export function EventFilterBar({
  filters,
  onChange,
  phases,
  showStatusFilter = true,
}: EventFilterBarProps) {
  const hasActive =
    Boolean(filters.search.trim()) ||
    filters.phase !== 'all' ||
    filters.category !== 'all' ||
    filters.mode !== 'all' ||
    filters.type !== 'all' ||
    (showStatusFilter && filters.status !== 'all');

  return (
    <div className="px-6 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/30 space-y-2">
      <div
        className={`grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 ${
          showStatusFilter ? 'lg:grid-cols-6' : 'lg:grid-cols-5'
        } gap-2.5`}
      >
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
          <input
            type="text"
            value={filters.search}
            onChange={e => onChange({ ...filters, search: e.target.value })}
            placeholder="Search code or title…"
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none placeholder:text-[var(--text-muted)]"
          />
        </div>

        <div className="relative">
          <Filter className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
          <select
            value={filters.phase}
            onChange={e => onChange({ ...filters, phase: e.target.value })}
            aria-label="Filter by Phase"
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none cursor-pointer"
          >
            <option value="all">All Phases</option>
            {phases.map(p => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        <div className="relative">
          <Filter className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
          <select
            value={filters.category}
            onChange={e => onChange({ ...filters, category: e.target.value })}
            aria-label="Filter by Category"
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none cursor-pointer"
          >
            <option value="all">All Categories</option>
            <option value="A">Category A</option>
            <option value="B">Category B</option>
            <option value="C">Category C</option>
            <option value="D">Category D</option>
          </select>
        </div>

        <div className="relative">
          <Radio className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
          <select
            value={filters.mode}
            onChange={e => onChange({ ...filters, mode: e.target.value })}
            aria-label="Filter by Stage Mode"
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none cursor-pointer"
          >
            <option value="all">All Event Modes</option>
            <option value="onstage">On-Stage (Live)</option>
            <option value="offstage">Off-Stage (Direct)</option>
            <option value="screening">Pre-Fest Screening</option>
            <option value="submission">Digital Submission</option>
          </select>
        </div>

        <div className="relative">
          <Users className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
          <select
            value={filters.type}
            onChange={e => onChange({ ...filters, type: e.target.value })}
            aria-label="Filter by Participation Type"
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none cursor-pointer"
          >
            <option value="all">All Types</option>
            <option value="single">Single / Individual</option>
            <option value="group">Group Events</option>
          </select>
        </div>

        {showStatusFilter && (
          <div className="relative">
            <Layers className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
            <select
              value={filters.status}
              onChange={e => onChange({ ...filters, status: e.target.value })}
              aria-label="Filter by Scoring Status"
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:outline-none cursor-pointer"
            >
              <option value="all">All Status</option>
              <option value="pending">Pending Scoring</option>
              <option value="scored">Draft</option>
              <option value="published">Published</option>
            </select>
          </div>
        )}
      </div>

      {hasActive && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => onChange(DEFAULT_EVENT_FILTERS)}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--f-saffron-text)] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Tab Filters</span>
          </button>
        </div>
      )}
    </div>
  );
}
