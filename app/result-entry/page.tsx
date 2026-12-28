'use client';

import React, { useState, useEffect } from 'react';
import {
  Radio,
  ClipboardPen,
  Globe,
  FileCheck2,
  Trophy,
  Users,
  TrendingUp,
  Building2,
  GraduationCap
} from 'lucide-react';
import { DashboardLayout, NavItem } from '@/components/layout/DashboardLayout';
import { DashboardSkeleton } from '@/components/ui/DashboardSkeleton';
import { ResultEntryView, ResultEntryTab } from '@/components/roles/ResultEntryView';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';

export default function ResultEntryPage() {
  const [activeTab, setActiveTab] = useState<ResultEntryTab>('score-entry');
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // 5 Consoles including Point Table
  const navItems: NavItem[] = [
    { id: 'event-status', label: 'Event Status', icon: Radio },
    { id: 'score-entry', label: 'Score Entry', icon: ClipboardPen },
    { id: 'result-publishing', label: 'Result Publishing', icon: Globe },
    { id: 'result-verification', label: 'Result Verification', icon: FileCheck2 },
    { id: 'result-analyse', label: 'Result Analyse', icon: TrendingUp },
    { id: 'student-points', label: 'Student Points', icon: Users },
    { id: 'college-results', label: 'College Results', icon: Building2 },
    { id: 'class-results', label: 'Class Results', icon: GraduationCap },
    { id: 'point-table', label: 'Points Table', icon: Trophy }
  ];

  if (!isMounted) {
    return (
      <DashboardLayout
        portalTitle="Result Entry Console"
        roleBadge="Result Entry"
        navItems={navItems}
        activeItemId={activeTab}
        onSelectNavItem={(id) => setActiveTab(id as ResultEntryTab)}
      >
        <DashboardSkeleton statCards={4} />
      </DashboardLayout>
    );
  }

  return (
    <ProtectedRoute allowedRoles={['result_entry', 'admin']}>
      <DashboardLayout
        portalTitle="Result Entry Console"
        roleBadge="Result Entry"
        navItems={navItems}
        activeItemId={activeTab}
        onSelectNavItem={(id) => setActiveTab(id as ResultEntryTab)}
      >
        <div className="max-w-7xl mx-auto">
          <ResultEntryView
            activeTab={activeTab}
            onTabChange={(tab) => setActiveTab(tab)}
          />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
