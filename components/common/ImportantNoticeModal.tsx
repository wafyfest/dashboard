'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { usePathname } from 'next/navigation';
import { useFest } from '@/lib/context/FestContext';
import { festService } from '@/lib/services/festService';
import { Announcement, NoticePriority } from '@/lib/types/fest';
import {
  AlertTriangle,
  AlertCircle,
  Info,
  CheckCircle2,
  X,
  ExternalLink,
  BellRing,
  ChevronRight,
  Building2,
  GraduationCap,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';

export function ImportantNoticeModal() {
  const { currentRole, currentCollegeAfflNo } = useFest();
  const [isMounted, setIsMounted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());

  const pathname = usePathname();

  // Determine current active portal role with route isolation
  // (Prevents manager alerts from leaking to students, visitors, or unauthenticated guests)
  const effectiveRole = useMemo(() => {
    if (pathname?.startsWith('/student')) return 'student';
    if (pathname?.startsWith('/college')) return 'college';
    if (pathname?.startsWith('/admin')) return 'admin';
    if (pathname?.startsWith('/stage-controller')) return 'stage_controller';
    if (pathname?.startsWith('/convenor')) return 'convenor';
    if (pathname?.startsWith('/supervisor')) return 'supervisor';
    if (pathname?.startsWith('/result-entry')) return 'result_entry';
    return currentRole;
  }, [pathname, currentRole]);

  // Active student identities (chest_no and cic_no) for student login / dashboard
  const [activeStudentIds, setActiveStudentIds] = useState<string[]>([]);

  const readStorageKey = useMemo(
    () => `wsf_read_notices_${effectiveRole}_${currentCollegeAfflNo || '0'}`,
    [effectiveRole, currentCollegeAfflNo]
  );

  useEffect(() => {
    setIsMounted(true);
    if (typeof window !== 'undefined') {
      const ids = new Set<string>();
      const storedChest = localStorage.getItem('student_chest_no');
      if (storedChest && storedChest.trim()) {
        ids.add(storedChest.trim().toUpperCase());
      }
      try {
        const studentSessionStr = localStorage.getItem('arts_fest_student_session');
        if (studentSessionStr) {
          const parsed = JSON.parse(studentSessionStr);
          if (parsed) {
            if (parsed.chest_no && String(parsed.chest_no).trim()) {
              ids.add(String(parsed.chest_no).trim().toUpperCase());
            }
            if (parsed.cic_no !== undefined && parsed.cic_no !== null && String(parsed.cic_no).trim()) {
              ids.add(String(parsed.cic_no).trim().toUpperCase());
            }
          }
        }
      } catch {}

      setActiveStudentIds(Array.from(ids));

      // Load persistent read IDs and any locally cached announcements (zero network call on login)
      try {
        const savedRead = localStorage.getItem(readStorageKey);
        if (savedRead) {
          const arr = JSON.parse(savedRead);
          if (Array.isArray(arr)) setReadIds(new Set(arr));
        }
      } catch {}

      const cached = festService.getAnnouncements();
      if (cached.length > 0) {
        const deduped = Array.from(new Map(cached.map((a) => [a.id, a])).values());
        setAnnouncements(deduped);
      }
    }
  }, [effectiveRole, readStorageKey]);

  // Fetch announcements ONLY when the user opens the Notifications panel or manually refreshes
  const loadNotices = useCallback(async (force = false) => {
    setLoading(true);
    try {
      const fresh = await festService.fetchAllAnnouncements(force);
      if (fresh) {
        const deduped = Array.from(
          new Map(fresh.filter((a) => a.is_active).map((a) => [a.id, a])).values()
        );
        setAnnouncements(deduped);
      }
    } catch {
      // Fall back to cached announcements
    } finally {
      setLoading(false);
    }
  }, []);

  // Listen only for explicit open trigger from Header Bell + admin broadcast updates
  useEffect(() => {
    let bc: BroadcastChannel | null = null;
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        bc = new BroadcastChannel('wsf_announcements_sync');
        bc.onmessage = () => {
          setAnnouncements(festService.getAnnouncements());
        };
      } catch {}
    }

    const handleCustomChange = () => {
      setAnnouncements(festService.getAnnouncements());
    };
    window.addEventListener('wsf_announcements_change', handleCustomChange);

    const handleOpenFromHeader = () => {
      setIsOpen(true);
      loadNotices(false);
    };
    window.addEventListener('wsf_open_notices', handleOpenFromHeader);

    return () => {
      bc?.close();
      window.removeEventListener('wsf_announcements_change', handleCustomChange);
      window.removeEventListener('wsf_open_notices', handleOpenFromHeader);
    };
  }, [loadNotices]);

  // All eligible active notices matching this user session
  const allEligibleNotices = useMemo(() => {
    const now = Date.now();

    return announcements.filter(notice => {
      if (!notice.is_active) return false;
      if (notice.expires_at && new Date(notice.expires_at).getTime() < now) return false;

      // 1. GLOBAL: Broadcast to everyone across all portals
      if (notice.target_type === 'global') return true;

      // 2. ROLE-BASED: Broadcast to all logins of a specific role
      if (notice.target_type === 'role') {
        if (notice.target_role === 'all') return true;
        // Admins can inspect notices across all roles in admin view
        if (effectiveRole === 'admin') return true;
        // Strict match against user's current effective role
        if (notice.target_role === effectiveRole) return true;
        return false;
      }

      // 3. SPECIFIC COLLEGE: Targeted only to one specific college affl_no
      if (notice.target_type === 'college') {
        // Only college managers of that college can view college-targeted notices
        if (
          effectiveRole === 'college' &&
          notice.target_college_affl_no &&
          Number(currentCollegeAfflNo) === Number(notice.target_college_affl_no)
        ) {
          return true;
        }
        if (effectiveRole === 'admin') return true;
        return false;
      }

      // 4. SPECIFIC STUDENT: Targeted by Chest No or CIC No (exact match prevents '101' matching '1011')
      if (notice.target_type === 'student') {
        if (effectiveRole === 'student' && notice.target_chest_no) {
          const target = notice.target_chest_no.trim().toUpperCase();
          if (target && activeStudentIds.includes(target)) {
            return true;
          }
        }
        if (effectiveRole === 'admin') return true;
        return false;
      }

      // 5. SPECIFIC STAGE: Targeted to Stage Controller
      if (notice.target_type === 'stage') {
        if (effectiveRole === 'stage_controller' || effectiveRole === 'admin') return true;
        return false;
      }

      return false;
    });
  }, [announcements, effectiveRole, currentCollegeAfflNo, activeStudentIds]);

  // Unread notices count for Header badge (never auto-pops up)
  const unreadNotices = useMemo(() => {
    return allEligibleNotices.filter((notice) => !readIds.has(notice.id));
  }, [allEligibleNotices, readIds]);

  // Broadcast unread notices count to Header icon
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('wsf_notices_count', { detail: { count: unreadNotices.length } })
      );
    }
  }, [unreadNotices.length]);

  const markAsRead = (noticeId: string) => {
    if (readIds.has(noticeId)) return;
    setReadIds((prev) => {
      const next = new Set(prev);
      next.add(noticeId);
      try {
        localStorage.setItem(readStorageKey, JSON.stringify(Array.from(next)));
      } catch {}
      return next;
    });
  };

  const activeNotice = unreadNotices[0] || allEligibleNotices[0] || null;

  if (!isMounted || !isOpen) return null;

  if (!activeNotice) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/50 backdrop-blur-xs"
        onClick={() => setIsOpen(false)}
      >
        <div
          className="relative w-full max-w-md bg-[var(--bg-elevated)] text-[var(--text-primary)] rounded-xl shadow-elevated border border-[var(--border-subtle)] p-6 text-center space-y-3"
          onClick={(e) => e.stopPropagation()}
        >
          <BellRing className="w-8 h-8 text-[var(--text-muted)] mx-auto" />
          <h3 className="text-sm font-bold">No Active Announcements</h3>
          <p className="text-xs text-[var(--text-secondary)]">
            {loading ? 'Checking for updates...' : 'You are all caught up!'}
          </p>
          <div className="flex justify-center gap-2 pt-2">
            <Button size="sm" variant="outline" onClick={() => loadNotices(true)} className="text-xs h-8">
              <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Button size="sm" onClick={() => setIsOpen(false)} className="text-xs h-8">
              Close
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Refined Minimalist Priority Tokens
  const config = {
    urgent: {
      badgeClass: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20',
      badgeLabel: 'CRITICAL BULLETIN',
      icon: <AlertCircle className="w-5 h-5 text-rose-500 shrink-0" />,
      btnVariant: 'destructive' as const
    },
    warning: {
      badgeClass: 'bg-yellow-500/10 text-yellow-800 dark:text-yellow-300 border border-yellow-500/20',
      badgeLabel: 'IMPORTANT NOTICE',
      icon: <AlertTriangle className="w-5 h-5 text-yellow-500 shrink-0" />,
      btnVariant: 'primary' as const
    },
    info: {
      badgeClass: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-500/20',
      badgeLabel: 'ANNOUNCEMENT',
      icon: <Info className="w-5 h-5 text-indigo-500 shrink-0" />,
      btnVariant: 'primary' as const
    },
    success: {
      badgeClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20',
      badgeLabel: 'OFFICIAL UPDATE',
      icon: <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />,
      btnVariant: 'success' as const
    }
  }[(activeNotice.priority as 'urgent' | 'warning' | 'info' | 'success')] || {
    badgeClass: 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border border-slate-500/20',
    badgeLabel: 'ANNOUNCEMENT',
    icon: <Info className="w-5 h-5 text-slate-500 shrink-0" />,
    btnVariant: 'primary' as const
  };

  // Targeting Meta Badge Label
  const getTargetBadge = () => {
    if (activeNotice.target_type === 'college') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-[var(--bg-subtle)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
          <Building2 className="w-3 h-3 text-[var(--text-muted)]" />
          College #{activeNotice.target_college_affl_no}
        </span>
      );
    }
    if (activeNotice.target_type === 'student') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-[var(--bg-subtle)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
          <GraduationCap className="w-3 h-3 text-[var(--text-muted)]" />
          Scholar: {activeNotice.target_chest_no}
        </span>
      );
    }
    if (activeNotice.target_type === 'stage') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-[var(--bg-subtle)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
          Stage #{activeNotice.target_stage_id || 'All'}
        </span>
      );
    }
    if (activeNotice.target_type === 'role') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-[var(--bg-subtle)] text-[var(--text-secondary)] border border-[var(--border-subtle)] uppercase">
          {activeNotice.target_role}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-[var(--bg-subtle)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
        All Logins
      </span>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div
        className="relative w-full max-w-lg bg-[var(--bg-elevated)] text-[var(--text-primary)] rounded-xl shadow-elevated border border-[var(--border-subtle)] overflow-hidden z-10 animate-in zoom-in-95 duration-150"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 p-1 rounded-md bg-[var(--bg-subtle)]">
              {config.icon}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wider ${config.badgeClass}`}>
                  {config.badgeLabel}
                </span>
                {getTargetBadge()}
                {unreadNotices.length > 1 && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-medium text-[var(--text-muted)] bg-[var(--bg-subtle)]">
                    {unreadNotices.length} unread
                  </span>
                )}
              </div>
              <h3 className="text-sm sm:text-base font-semibold text-[var(--text-primary)] leading-snug">
                {activeNotice.title}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => loadNotices(true)}
              className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] rounded-lg transition-colors cursor-pointer"
              title="Refresh announcements"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] rounded-lg transition-colors cursor-pointer"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Message Body */}
        <div className="p-5 sm:p-6 text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-line max-h-72 overflow-y-auto">
          {activeNotice.message}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-[var(--bg-subtle)]/50 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <BellRing className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            <span>Official Arts Fest Bulletin</span>
          </div>

          <div className="flex items-center justify-end gap-2 shrink-0">
            {activeNotice.action_url && (
              <a
                href={activeNotice.action_url}
                onClick={() => {
                  markAsRead(activeNotice.id);
                  setIsOpen(false);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)] hover:underline px-2 py-1"
              >
                {activeNotice.action_label || 'View Details'}
                <ExternalLink className="w-3 h-3 text-[var(--text-muted)]" />
              </a>
            )}

            <Button
              size="sm"
              variant={config.btnVariant}
              onClick={() => {
                markAsRead(activeNotice.id);
                if (unreadNotices.length <= 1) {
                  setIsOpen(false);
                }
              }}
              className="text-xs h-8 px-4"
            >
              {unreadNotices.length > 1 ? (
                <>
                  Mark Read &amp; Next ({unreadNotices.length - 1} more)
                  <ChevronRight className="w-3.5 h-3.5 ml-1" />
                </>
              ) : readIds.has(activeNotice.id) ? (
                'Close'
              ) : (
                'Mark as Read'
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
