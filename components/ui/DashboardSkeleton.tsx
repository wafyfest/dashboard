import React from 'react';

interface DashboardSkeletonProps {
  statCards?: number;
  bannerHeight?: 'h-28' | 'h-32';
}

/**
 * Shared pre-mount skeleton for portal dashboards.
 */
export function DashboardSkeleton({
  statCards = 4,
  bannerHeight = 'h-28',
}: DashboardSkeletonProps) {
  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <div
        className={`${bannerHeight} rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] border-t-2 border-t-[var(--f-saffron)]/70 [box-shadow:var(--shadow-card),var(--glass-highlight)] animate-pulse`}
      />
      {statCards > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: statCards }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] border-t-2 border-t-[var(--f-saffron)]/70 [box-shadow:var(--shadow-card),var(--glass-highlight)] animate-pulse"
            />
          ))}
        </div>
      )}
      <div className="h-64 rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] border-t-2 border-t-[var(--f-saffron)]/70 [box-shadow:var(--shadow-card),var(--glass-highlight)] animate-pulse" />
    </div>
  );
}
