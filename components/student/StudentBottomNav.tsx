'use client';

import React from 'react';
import {
  LayoutDashboard,
  Calendar,
  Trophy,
  UserCircle,
} from 'lucide-react';
import type { StudentTab } from '@/components/roles/StudentView';

interface StudentBottomNavProps {
  activeTab: StudentTab;
  onSelectTab: (tab: StudentTab) => void;
  scheduleCount?: number;
  liveScheduleCount?: number;
  winCount?: number;
}

export function StudentBottomNav({
  activeTab,
  onSelectTab,
}: StudentBottomNavProps) {
  const isResultsActive = activeTab === 'my_results' || activeTab === 'results';

  const items: Array<{
    id: StudentTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    isActive: boolean;
  }> = [
    {
      id: 'dashboard',
      label: 'Overview',
      icon: LayoutDashboard,
      isActive: activeTab === 'dashboard',
    },
    {
      id: 'schedule',
      label: 'Schedule',
      icon: Calendar,
      isActive: activeTab === 'schedule',
    },
    {
      id: 'results',
      label: 'Results',
      icon: Trophy,
      isActive: isResultsActive,
    },
    {
      id: 'pass',
      label: 'Profile',
      icon: UserCircle,
      isActive: activeTab === 'pass',
    },
  ];

  return (
    <nav
      aria-label="Mobile Student Navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--sp-border)] bg-[var(--sp-surface)]/95 backdrop-blur-xl shadow-[0_-8px_30px_rgba(45,27,6,0.08)] dark:shadow-[0_-8px_30px_rgba(0,0,0,0.5)]"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="grid grid-cols-4 items-center max-w-lg mx-auto px-2 py-1.5">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = item.isActive;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-[18px] px-1 py-1.5 transition-all cursor-pointer active:scale-95 focus-visible:ring-2 focus-visible:ring-[var(--sp-emerald)] focus-visible:outline-none ${
                isActive
                  ? 'text-[var(--sp-emerald-text)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--sp-ink)]'
              }`}
            >
              <span
                className={`relative inline-flex items-center justify-center w-10 h-7 rounded-full transition-colors ${
                  isActive
                    ? 'bg-[var(--sp-gold-soft)] text-[var(--sp-emerald-text)]'
                    : 'bg-transparent'
                }`}
              >
                <Icon className={item.id === 'pass' ? 'w-5 h-5 shrink-0' : 'w-4 h-4 shrink-0'} />
              </span>
              <span
                className={`text-[10px] font-heading leading-none truncate max-w-full ${
                  isActive ? 'font-bold text-[var(--sp-emerald-text)]' : 'font-medium'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
