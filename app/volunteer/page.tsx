'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { HeartHandshake, LogOut, Loader2, Home } from 'lucide-react';
import { useFest } from '@/lib/context/FestContext';
import { festService } from '@/lib/services/festService';
import type { College, Student } from '@/lib/types/fest';
import { ManageVolunteersTab } from '@/components/admin/tabs/ManageVolunteersTab';
import { Button } from '@/components/ui/button';

export default function VolunteerPortalPage() {
  const router = useRouter();
  const { isAuthenticated, currentRole, signOut } = useFest();

  const [colleges, setColleges] = useState<College[]>(() => festService.getColleges());
  const [students, setStudents] = useState<Student[]>(() => festService.getStudents());
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(true);

  const loadBaseData = useCallback(async () => {
    try {
      let cols = festService.getColleges();
      let stus = festService.getStudents();
      if (cols.length === 0 || stus.length === 0) {
        await festService.syncWithSupabase();
        cols = festService.getColleges();
        stus = festService.getStudents();
      }
      setColleges(cols);
      setStudents(stus);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBaseData();
  }, [loadBaseData]);

  useEffect(() => {
    if (!loading && isAuthenticated && currentRole !== 'volunteer' && currentRole !== 'admin') {
      router.replace('/login');
    }
  }, [loading, isAuthenticated, currentRole, router]);

  const handleSignOut = async () => {
    await signOut();
    router.push('/login');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
              <HeartHandshake className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                Wafy Arts Fest 2026 • Volunteer Portal
              </h1>
              <p className="text-xs text-slate-500">
                {currentRole === 'admin' ? 'Admin Access' : 'volunteer@wafyfest.in'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link href="/">
              <Button variant="outline" size="sm">
                <Home className="w-4 h-4 sm:mr-1.5" />
                <span className="hidden sm:inline">Fest Home</span>
              </Button>
            </Link>
            <Button
              variant="outline"
              size="sm"
              onClick={handleSignOut}
              className="text-rose-600 border-rose-200 hover:bg-rose-50"
            >
              <LogOut className="w-4 h-4 sm:mr-1.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        {loading && colleges.length === 0 ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-500 text-sm">
            <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
            <span>Loading volunteer portal...</span>
          </div>
        ) : (
          <ManageVolunteersTab
            colleges={colleges}
            students={students}
            refreshKey={refreshKey}
            onRefresh={() => setRefreshKey((k) => k + 1)}
          />
        )}
      </main>
    </div>
  );
}
