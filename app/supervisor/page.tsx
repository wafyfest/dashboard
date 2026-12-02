'use client';

import React, { useState, useEffect } from 'react';
import { FileText, Calendar, UserCheck } from 'lucide-react';
import { DashboardLayout, NavItem } from '@/components/layout/DashboardLayout';
import { SupervisorView, SupervisorTab } from '@/components/roles/SupervisorView';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';

export default function SupervisorPage() {
  const [activeTab, setActiveTab] = useState<SupervisorTab>('presence');
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const navItems: NavItem[] = [
    { id: 'presence', label: 'Confirm Presence', icon: UserCheck },
    { id: 'topics', label: 'Active Topics', icon: FileText },
    { id: 'schedule', label: 'Full Schedule', icon: Calendar },
  ];

  if (!isMounted) {
    return (
      <DashboardLayout
        portalTitle="Supervisor Portal"
        roleBadge="Supervisor"
        navItems={navItems}
        activeItemId={activeTab}
        onSelectNavItem={(id) => setActiveTab(id as SupervisorTab)}
      >
        <div className="max-w-7xl mx-auto space-y-4">
          <div className="h-28 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] border-t-2 border-t-[var(--f-saffron)]/70 [box-shadow:var(--shadow-card),var(--glass-highlight)] animate-pulse" />
          <div className="h-64 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] border-t-2 border-t-[var(--f-saffron)]/70 [box-shadow:var(--shadow-card),var(--glass-highlight)] animate-pulse" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <ProtectedRoute allowedRoles={['supervisor', 'admin']}>
      <DashboardLayout
        portalTitle="Supervisor Portal"
        roleBadge="Supervisor"
        navItems={navItems}
        activeItemId={activeTab}
        onSelectNavItem={(id) => setActiveTab(id as SupervisorTab)}
      >
        <div className="max-w-7xl mx-auto">
          <SupervisorView activeTab={activeTab} onTabChange={setActiveTab} />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
