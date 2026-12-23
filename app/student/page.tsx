'use client';

import React, { Suspense, useState, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import {
  Calendar,
  Award,
  Trophy,
  LayoutDashboard,
  Ticket,
} from 'lucide-react';
import { DashboardLayout, NavItem } from '@/components/layout/DashboardLayout';
import { DashboardSkeleton } from '@/components/ui/DashboardSkeleton';
import { StudentView, StudentTab } from '@/components/roles/StudentView';
import { StudentPwaInstallPrompt } from '@/components/student/StudentPwaInstallPrompt';

const VALID_TABS: StudentTab[] = ['dashboard', 'schedule', 'my_results', 'results', 'pass'];

function isValidStudentTab(value: string | null): value is StudentTab {
  return value !== null && (VALID_TABS as string[]).includes(value);
}

const navItems: NavItem[] = [
  { id: 'dashboard', label: 'Overview & Highlights', icon: LayoutDashboard },
  { id: 'schedule', label: 'My Schedule', icon: Calendar },
  { id: 'my_results', label: 'My Results & Poster', icon: Award },
  { id: 'results', label: 'College & Event Results', icon: Trophy },
  { id: 'pass', label: 'Profile & Account', icon: Ticket },
];

function StudentPageInner() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlTab = searchParams.get('tab');

  const [activeTab, setActiveTab] = useState<StudentTab>(() =>
    isValidStudentTab(urlTab) ? urlTab : 'dashboard'
  );
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    setActiveTab(isValidStudentTab(urlTab) ? urlTab : 'dashboard');
  }, [urlTab]);

  const handleTabChange = useCallback(
    (nextTab: StudentTab) => {
      setActiveTab(nextTab);
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        if (nextTab === 'dashboard') {
          params.delete('tab');
        } else {
          params.set('tab', nextTab);
        }
        const query = params.toString();
        const nextUrl = query ? `${pathname}?${query}` : pathname;
        window.history.replaceState(null, '', nextUrl);
      }
    },
    [pathname]
  );

  if (!isMounted) {
    return (
      <DashboardLayout
        portalTitle="Student Portal"
        roleBadge=""
        navItems={navItems}
        activeItemId={activeTab}
        onSelectNavItem={(id) => handleTabChange(id as StudentTab)}
        hideMobileDrawer
      >
        <DashboardSkeleton statCards={4} />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout
      portalTitle="Student Portal"
      roleBadge=""
      navItems={navItems}
      activeItemId={activeTab}
      onSelectNavItem={(id) => handleTabChange(id as StudentTab)}
      hideMobileDrawer
    >
      <div className="max-w-7xl mx-auto space-y-4 pb-24 md:pb-6">
        <StudentView activeTab={activeTab} onTabChange={handleTabChange} />
      </div>
      <StudentPwaInstallPrompt />
    </DashboardLayout>
  );
}

export default function StudentPage() {
  return (
    <Suspense
      fallback={
        <DashboardLayout
          portalTitle="Student Portal"
          roleBadge=""
          navItems={navItems}
          activeItemId="dashboard"
          onSelectNavItem={() => {}}
          hideMobileDrawer
        >
          <DashboardSkeleton statCards={4} />
        </DashboardLayout>
      }
    >
      <StudentPageInner />
    </Suspense>
  );
}
