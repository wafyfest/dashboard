'use client';

import React, { useState, useEffect } from 'react';
import { FileText, Calendar, UserCheck } from 'lucide-react';
import { DashboardLayout, NavItem } from '@/components/layout/DashboardLayout';
import { DashboardSkeleton } from '@/components/ui/DashboardSkeleton';
import { SupervisorView, SupervisorTab } from '@/components/roles/SupervisorView';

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
        <DashboardSkeleton statCards={0} />
      </DashboardLayout>
    );
  }

  return (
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
  );
}
