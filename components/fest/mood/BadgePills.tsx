'use client';

import React from 'react';
import { BADGE_META, StudentBadgeId } from '@/lib/festMoodUtils';

interface BadgePillsProps {
  badges?: StudentBadgeId[];
  compact?: boolean;
}

export function BadgePills({ badges, compact = false }: BadgePillsProps) {
  if (!badges || badges.length === 0) return null;

  return (
    <div className="inline-flex flex-wrap items-center gap-1">
      {badges.map((id) => {
        const meta = BADGE_META[id];
        if (!meta) return null;
        return (
          <span
            key={id}
            title={meta.label}
            className={`inline-flex items-center gap-0.5 rounded-full border font-bold leading-none ${
              compact ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-0.5 text-[10px]'
            } ${meta.pillClass}`}
          >
            <span>{meta.emoji}</span>
            <span>{meta.label}</span>
          </span>
        );
      })}
    </div>
  );
}
