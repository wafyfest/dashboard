'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  ShieldCheck,
  LogOut,
  ExternalLink,
  Plus,
  Save,
  Check,
  X,
  Pin,
  EyeOff,
  Trash2,
  Star,
  Flame,
  RotateCcw,
  Search,
  BarChart3,
  Trophy,
  Loader2,
  Lock,
  Sparkles,
  Ban,
} from 'lucide-react';
import { getGameSupabase } from '@/lib/gameSupabase';
import { LiveStageRow, LiveStageStatus, formatRelativeTime } from '@/lib/festMoodUtils';

type AdminTab = 'stages' | 'moderation' | 'stories' | 'polls' | 'students';

interface CollegeOption {
  aff_no: string;
  college_name: string;
}

interface CheerRow {
  aff_no: string;
  college_name: string;
  cheer_count: number;
}

interface PendingShoutout {
  id: string;
  cicno: string;
  student_name: string;
  aff_no: string;
  college_name: string;
  content: string;
  target_aff_no?: string | null;
  created_at: string;
}

interface ApprovedBuzz {
  id: string;
  cicno: string;
  student_name: string;
  aff_no: string;
  college_name: string;
  content: string;
  likes_count: number;
  is_anonymous: boolean;
  is_pinned: boolean;
  target_aff_no?: string | null;
  created_at: string;
}

interface AdminStoryRow {
  id: string;
  cicno: string;
  student_name: string;
  college_name: string;
  aff_no: string;
  media_type: 'image' | 'text';
  image_url?: string | null;
  caption_or_text?: string | null;
  bg_gradient?: string | null;
  reactions_fire: number;
  reactions_clap: number;
  is_featured: boolean;
  created_at: string;
}

interface AdminPollRow {
  id: string;
  question: string;
  is_active: boolean;
  totalVotes: number;
  options: Array<{ id: string; label: string; votes: number }>;
}

interface AdminStudentRow {
  cicno: string;
  student_name: string;
  college_name: string;
  aff_no: string;
  is_performer: boolean;
  is_banned: boolean;
  streak_days: number;
  fan_points_contributed: number;
}

const ADMIN_EMAIL = 'festmode@gmail.com';

const STATUS_PILLS: Array<{ value: LiveStageStatus; label: string; activeCls: string }> = [
  { value: 'ON_STAGE', label: '🔴 ON_STAGE', activeCls: 'bg-rose-600 text-white border-rose-400' },
  {
    value: 'CALLING_GREEN_ROOM',
    label: '🟡 GREEN ROOM',
    activeCls: 'bg-amber-500 text-black border-amber-300',
  },
  { value: 'UPCOMING', label: '⚪ UPCOMING', activeCls: 'bg-slate-600 text-white border-slate-400' },
  { value: 'BREAK', label: '⏸️ BREAK', activeCls: 'bg-emerald-600 text-white border-emerald-400' },
];

export default function FestMoodAdminPage() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [tab, setTab] = useState<AdminTab>('stages');
  const [toast, setToast] = useState<string | null>(null);

  // Tab 1: Stages & Cheers
  const [stages, setStages] = useState<LiveStageRow[]>([]);
  const [colleges, setColleges] = useState<CollegeOption[]>([]);
  const [cheers, setCheers] = useState<CheerRow[]>([]);
  const [savingStageId, setSavingStageId] = useState<string | null>(null);

  // Tab 2: Moderation
  const [pending, setPending] = useState<PendingShoutout[]>([]);
  const [approvedBuzz, setApprovedBuzz] = useState<ApprovedBuzz[]>([]);
  const [buzzSearch, setBuzzSearch] = useState('');

  // Tab 3: Stories & Settings
  const [activeStories, setActiveStories] = useState<AdminStoryRow[]>([]);
  const [expiredCount, setExpiredCount] = useState(0);
  const [cleaningStorage, setCleaningStorage] = useState(false);
  const [maxDailyStories, setMaxDailyStories] = useState('5');
  const [festMoodEnabled, setFestMoodEnabled] = useState('true');

  // Tab 4: Polls & Prompt
  const [polls, setPolls] = useState<AdminPollRow[]>([]);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '', '']);
  const [pinnedPrompt, setPinnedPrompt] = useState('');

  // Tab 5: Students
  const [students, setStudents] = useState<AdminStudentRow[]>([]);
  const [studentQuery, setStudentQuery] = useState('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }, []);

  const authFetch = useCallback(
    async (url: string, init?: RequestInit) => {
      if (!accessToken) throw new Error('Not authenticated');
      return fetch(url, {
        ...init,
        headers: {
          ...(init?.headers || {}),
          Authorization: `Bearer ${accessToken}`,
        },
      });
    },
    [accessToken]
  );

  // Check active Secondary Supabase session on mount
  useEffect(() => {
    const client = getGameSupabase();
    if (!client) {
      setCheckingAuth(false);
      return;
    }

    client.auth.getSession().then(({ data }) => {
      const sess = data.session;
      if (sess && (sess.user?.email || '').toLowerCase() === ADMIN_EMAIL) {
        setAccessToken(sess.access_token);
      }
      setCheckingAuth(false);
    });

    const { data: listener } = client.auth.onAuthStateChange((_event, sess) => {
      if (sess && (sess.user?.email || '').toLowerCase() === ADMIN_EMAIL) {
        setAccessToken(sess.access_token);
      } else {
        setAccessToken(null);
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  const loadAllAdminData = useCallback(async () => {
    if (!accessToken) return;
    try {
      const [stRes, chRes, modRes, stoRes, setRes, polRes, stuRes] = await Promise.all([
        authFetch('/api/fest-mood/admin/stages'),
        authFetch('/api/fest-mood/admin/cheers'),
        authFetch('/api/fest-mood/admin/shoutouts'),
        authFetch('/api/fest-mood/admin/stories'),
        authFetch('/api/fest-mood/admin/settings'),
        authFetch('/api/fest-mood/admin/polls'),
        authFetch('/api/fest-mood/admin/students'),
      ]);

      if (stRes.ok) {
        const d = await stRes.json();
        setStages(d.stages || []);
        setColleges(d.colleges || []);
      }
      if (chRes.ok) {
        const d = await chRes.json();
        setCheers(d.cheers || []);
      }
      if (modRes.ok) {
        const d = await modRes.json();
        setPending(d.pending || []);
        setApprovedBuzz(d.approved || []);
      }
      if (stoRes.ok) {
        const d = await stoRes.json();
        setActiveStories(d.activeStories || []);
        setExpiredCount(d.expiredCount ?? 0);
      }
      if (setRes.ok) {
        const d = await setRes.json();
        setMaxDailyStories(d.settings?.max_daily_stories || '5');
        setPinnedPrompt(d.settings?.pinned_prompt || '');
        setFestMoodEnabled(d.settings?.fest_mood_enabled || 'true');
      }
      if (polRes.ok) {
        const d = await polRes.json();
        setPolls(d.polls || []);
      }
      if (stuRes.ok) {
        const d = await stuRes.json();
        setStudents(d.students || []);
      }
    } catch {
      showToast('Failed to load some admin data.');
    }
  }, [accessToken, authFetch, showToast]);

  useEffect(() => {
    if (accessToken) {
      loadAllAdminData();
    }
  }, [accessToken, loadAllAdminData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    const client = getGameSupabase();
    if (!client) {
      setLoginError('Secondary Supabase env vars are not configured.');
      return;
    }

    setLoggingIn(true);
    try {
      const { data, error } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        setLoginError(error.message);
      } else if ((data.user?.email || '').toLowerCase() !== ADMIN_EMAIL) {
        await client.auth.signOut();
        setLoginError('Access denied: not an authorized Fest Mood admin.');
      } else if (data.session) {
        setAccessToken(data.session.access_token);
        setPassword('');
      }
    } catch {
      setLoginError('Login request failed.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    const client = getGameSupabase();
    if (client) await client.auth.signOut();
    setAccessToken(null);
  };

  // ─── Tab 1 Handlers ────────────────────────────────────────────────────────
  const handleAddStage = () => {
    const nextNum = stages.length + 1;
    setStages((prev) => [
      ...prev,
      {
        stage_id: `stage-${nextNum}`,
        stage_name: `Stage ${nextNum}`,
        current_event: 'Opening Ceremony',
        current_college_aff: '',
        status: 'UPCOMING',
        next_event: '',
        updated_at: new Date().toISOString(),
      },
    ]);
  };

  const updateStageField = (id: string, field: keyof LiveStageRow, value: string) => {
    setStages((prev) =>
      prev.map((s) => (s.stage_id === id ? { ...s, [field]: value } : s))
    );
  };

  const handleSaveStage = async (stage: LiveStageRow) => {
    setSavingStageId(stage.stage_id);
    try {
      const res = await authFetch('/api/fest-mood/admin/stages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(stage),
      });
      if (res.ok) {
        showToast(`${stage.stage_name} updated & broadcast live!`);
      } else {
        showToast('Error saving stage.');
      }
    } finally {
      setSavingStageId(null);
    }
  };

  const handleAdjustCheer = async (
    row: CheerRow,
    action: 'bonus' | 'reset',
    delta = 50
  ) => {
    setCheers((prev) =>
      prev.map((c) =>
        c.aff_no === row.aff_no
          ? { ...c, cheer_count: action === 'reset' ? 0 : c.cheer_count + delta }
          : c
      )
    );
    const res = await authFetch('/api/fest-mood/admin/cheers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        aff_no: row.aff_no,
        college_name: row.college_name,
        action,
        delta,
      }),
    });
    if (res.ok) {
      showToast(
        action === 'reset'
          ? `Reset cheers for AFF-${row.aff_no}`
          : `Added +${delta} cheers to AFF-${row.aff_no}!`
      );
    }
  };

  // ─── Tab 2 Handlers ────────────────────────────────────────────────────────
  const handleModerateBuzz = async (
    id: string,
    action: 'approve' | 'reject' | 'hide' | 'pin' | 'unpin'
  ) => {
    if (action === 'approve' || action === 'reject') {
      setPending((prev) => prev.filter((p) => p.id !== id));
    }
    if (action === 'hide') {
      setApprovedBuzz((prev) => prev.filter((b) => b.id !== id));
    }
    if (action === 'pin' || action === 'unpin') {
      setApprovedBuzz((prev) =>
        prev.map((b) => (b.id === id ? { ...b, is_pinned: action === 'pin' } : b))
      );
    }

    const res = await authFetch('/api/fest-mood/admin/shoutouts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, action }),
    });
    if (res.ok) {
      showToast(
        action === 'approve'
          ? 'Shoutout approved!'
          : action === 'pin'
          ? 'Pinned to top!'
          : action === 'unpin'
          ? 'Unpinned post.'
          : 'Post removed.'
      );
      if (action === 'approve') {
        const modRes = await authFetch(
          `/api/fest-mood/admin/shoutouts?q=${encodeURIComponent(buzzSearch)}`
        );
        if (modRes.ok) {
          const d = await modRes.json();
          setApprovedBuzz(d.approved || []);
        }
      }
    }
  };

  const handleSearchBuzz = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch(
      `/api/fest-mood/admin/shoutouts?q=${encodeURIComponent(buzzSearch)}`
    );
    if (res.ok) {
      const d = await res.json();
      setApprovedBuzz(d.approved || []);
    }
  };

  // ─── Tab 3 Handlers ────────────────────────────────────────────────────────
  const handleStoryAction = async (
    id: string,
    action: 'hide' | 'feature' | 'unfeature'
  ) => {
    if (action === 'hide') {
      setActiveStories((prev) => prev.filter((s) => s.id !== id));
    } else {
      setActiveStories((prev) =>
        prev.map((s) =>
          s.id === id ? { ...s, is_featured: action === 'feature' } : s
        )
      );
    }
    const res = await authFetch('/api/fest-mood/admin/stories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, action }),
    });
    if (res.ok) {
      showToast(
        action === 'hide'
          ? 'Story hidden.'
          : action === 'feature'
          ? 'Featured on Stage Screen!'
          : 'Removed from Stage Featured.'
      );
    }
  };

  const handleCleanupStorage = async () => {
    setCleaningStorage(true);
    try {
      const res = await authFetch('/api/stories/cleanup', { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setExpiredCount(0);
        showToast(
          `${data.deletedStories ?? 0} expired stories & ${data.deletedStorageFiles ?? 0} files cleaned!`
        );
      } else {
        showToast(data.error || 'Cleanup failed.');
      }
    } finally {
      setCleaningStorage(false);
    }
  };

  const handleUpdateSetting = async (key: string, value: string, label: string) => {
    const res = await authFetch('/api/fest-mood/admin/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key, value }),
    });
    if (res.ok) {
      showToast(`${label} updated!`);
    }
  };

  // ─── Tab 4 Handlers ────────────────────────────────────────────────────────
  const handleCreatePoll = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/fest-mood/admin/polls', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create',
        question: pollQuestion,
        options: pollOptions,
      }),
    });
    if (res.ok) {
      showToast('Live poll launched!');
      setPollQuestion('');
      setPollOptions(['', '', '']);
      const polRes = await authFetch('/api/fest-mood/admin/polls');
      if (polRes.ok) {
        const d = await polRes.json();
        setPolls(d.polls || []);
      }
    }
  };

  const handleTogglePoll = async (poll: AdminPollRow) => {
    setPolls((prev) =>
      prev.map((p) => (p.id === poll.id ? { ...p, is_active: !poll.is_active } : p))
    );
    const res = await authFetch('/api/fest-mood/admin/polls', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'toggle',
        id: poll.id,
        is_active: !poll.is_active,
      }),
    });
    if (res.ok) {
      showToast(!poll.is_active ? 'Poll reopened!' : 'Poll closed.');
    }
  };

  // ─── Tab 5 Handlers ────────────────────────────────────────────────────────
  const handleSearchStudents = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch(
      `/api/fest-mood/admin/students?q=${encodeURIComponent(studentQuery)}`
    );
    if (res.ok) {
      const d = await res.json();
      setStudents(d.students || []);
    }
  };

  const handleStudentAction = async (
    student: AdminStudentRow,
    action: 'toggle_performer' | 'toggle_ban' | 'bonus_points'
  ) => {
    const value =
      action === 'toggle_performer'
        ? !student.is_performer
        : action === 'toggle_ban'
        ? !student.is_banned
        : undefined;

    setStudents((prev) =>
      prev.map((s) => {
        if (s.cicno !== student.cicno) return s;
        if (action === 'toggle_performer') return { ...s, is_performer: !s.is_performer };
        if (action === 'toggle_ban') return { ...s, is_banned: !s.is_banned };
        return { ...s, fan_points_contributed: s.fan_points_contributed + 25 };
      })
    );

    const res = await authFetch('/api/fest-mood/admin/students', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cicno: student.cicno,
        action,
        value,
        points: 25,
      }),
    });
    if (res.ok) {
      showToast(
        action === 'toggle_performer'
          ? `Performer badge updated for ${student.cicno}`
          : action === 'toggle_ban'
          ? `${student.cicno} ${value ? 'muted' : 'unmuted'}`
          : `+25 Fan Points awarded to ${student.cicno}!`
      );
    }
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-[#070B14] text-white flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-amber-400" />
      </div>
    );
  }

  // ─── Login Gate ────────────────────────────────────────────────────────────
  if (!accessToken) {
    return (
      <div className="min-h-screen bg-[#070B14] text-white font-body flex items-center justify-center p-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-md rounded-3xl bg-white/[0.04] border border-white/15 p-7 space-y-5 shadow-2xl"
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-amber-500 to-rose-500 flex items-center justify-center">
              <Lock className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="font-display font-bold text-2xl">Fest Mood Admin</h1>
              <p className="text-xs text-neutral-400">Secondary Supabase Control Center</p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-neutral-300 mb-1">
                Admin Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="admin@example.com"
                className="w-full px-4 py-2.5 rounded-xl bg-neutral-900 border border-white/15 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-300 mb-1">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="••••••••"
                className="w-full px-4 py-2.5 rounded-xl bg-neutral-900 border border-white/15 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>

          {loginError && <p className="text-xs text-rose-400">{loginError}</p>}

          <button
            type="submit"
            disabled={loggingIn}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 font-bold text-xs uppercase tracking-wider text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {loggingIn && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Sign In to Control Center</span>
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#070B14] text-white font-body pb-16">
      {/* Top Navigation & Quick Links */}
      <header className="sticky top-0 z-30 bg-[#070B14]/90 backdrop-blur-xl border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-amber-400" />
            <span className="font-display font-bold text-xl">Fest Mood Admin</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const nextVal = festMoodEnabled === 'true' ? 'false' : 'true';
                setFestMoodEnabled(nextVal);
                handleUpdateSetting(
                  'fest_mood_enabled',
                  nextVal,
                  nextVal === 'true' ? 'Fest Mood Enabled' : 'Fest Mood Paused'
                );
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] font-bold cursor-pointer ${
                festMoodEnabled === 'true'
                  ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                  : 'bg-rose-600/30 border-rose-400 text-rose-200'
              }`}
            >
              <span>{festMoodEnabled === 'true' ? '⚡ Live' : '⏸️ Paused'}</span>
            </button>
            <a
              href="/fest-mood/screen"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-[11px] font-bold text-amber-300 hover:bg-amber-500/25"
            >
              <span>LED Screen</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 border border-white/15 text-[11px] font-bold text-white hover:bg-white/15"
            >
              <span>Public Site</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-500/20 border border-rose-400/35 text-[11px] font-bold text-rose-200 hover:bg-rose-500/30 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* Instant Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-2xl bg-emerald-600 text-white px-4 py-2.5 text-xs font-bold shadow-2xl border border-emerald-300/40">
          {toast}
        </div>
      )}

      <main className="max-w-6xl mx-auto px-4 pt-5 space-y-6">
        {/* 5-Tab Bar */}
        <nav className="flex items-center gap-2 overflow-x-auto pb-1">
          {[
            { id: 'stages', label: '🎭 Live Stage & Cheers' },
            {
              id: 'moderation',
              label: '🛡️ Moderation & Whispers',
              badge: pending.length,
            },
            { id: 'stories', label: '📸 Stories & Cleanup' },
            { id: 'polls', label: '📊 Polls & Prompts' },
            { id: 'students', label: '🏆 Students & Fan Cup' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as AdminTab)}
              className={`shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-extrabold border transition-colors cursor-pointer ${
                tab === t.id
                  ? 'bg-gradient-to-r from-amber-500 to-rose-500 text-white border-transparent'
                  : 'bg-white/[0.04] border-white/10 text-neutral-300 hover:bg-white/10'
              }`}
            >
              <span>{t.label}</span>
              {typeof t.badge === 'number' && t.badge > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] leading-none">
                  {t.badge}
                </span>
              )}
            </button>
          ))}
        </nav>

        {/* ─── TAB 1: LIVE STAGE & CHEER CONTROL ─────────────────────────── */}
        {tab === 'stages' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-2xl">Live Stage Status Manager</h2>
              <button
                type="button"
                onClick={handleAddStage}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-amber-400" />
                <span>Add New Stage</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {stages.map((st) => (
                <div
                  key={st.stage_id}
                  className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={st.stage_name}
                      onChange={(e) =>
                        updateStageField(st.stage_id, 'stage_name', e.target.value)
                      }
                      className="font-bold text-sm bg-transparent border-b border-white/15 focus:outline-none focus:border-amber-400 text-amber-300 w-full"
                    />
                    <span className="text-[10px] text-neutral-500 shrink-0">{st.stage_id}</span>
                  </div>

                  {/* Quick Status Pill Buttons */}
                  <div className="grid grid-cols-2 gap-1.5">
                    {STATUS_PILLS.map((pill) => (
                      <button
                        key={pill.value}
                        type="button"
                        onClick={() => updateStageField(st.stage_id, 'status', pill.value)}
                        className={`py-1.5 px-2 rounded-lg border text-[10px] font-extrabold transition-all cursor-pointer ${
                          st.status === pill.value
                            ? pill.activeCls
                            : 'bg-white/5 border-white/10 text-neutral-400'
                        }`}
                      >
                        {pill.label}
                      </button>
                    ))}
                  </div>

                  <input
                    type="text"
                    value={st.current_event}
                    onChange={(e) =>
                      updateStageField(st.stage_id, 'current_event', e.target.value)
                    }
                    placeholder="Current Event"
                    className="w-full px-3 py-2 rounded-xl bg-neutral-900 border border-white/15 text-xs text-white"
                  />

                  <select
                    value={st.current_college_aff || ''}
                    onChange={(e) =>
                      updateStageField(st.stage_id, 'current_college_aff', e.target.value)
                    }
                    className="w-full px-3 py-2 rounded-xl bg-neutral-900 border border-white/15 text-xs text-white"
                  >
                    <option value="">— Performing College (Optional) —</option>
                    {colleges.map((c) => (
                      <option key={c.aff_no} value={c.aff_no}>
                        AFF-{c.aff_no} • {c.college_name}
                      </option>
                    ))}
                  </select>

                  <input
                    type="text"
                    value={st.next_event || ''}
                    onChange={(e) =>
                      updateStageField(st.stage_id, 'next_event', e.target.value)
                    }
                    placeholder="Next Event"
                    className="w-full px-3 py-2 rounded-xl bg-neutral-900 border border-white/15 text-xs text-white"
                  />

                  <button
                    type="button"
                    disabled={savingStageId === st.stage_id}
                    onClick={() => handleSaveStage(st)}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 text-xs font-extrabold text-white flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {savingStageId === st.stage_id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    <span>Save &amp; Broadcast Live</span>
                  </button>
                </div>
              ))}
            </div>

            {/* Stage Cheers Adjuster */}
            <div className="rounded-3xl bg-white/[0.04] border border-white/10 p-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-extrabold text-amber-400">
                <Flame className="w-4 h-4" />
                <span>Stage Cheers Adjuster</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {cheers.map((c) => (
                  <div
                    key={c.aff_no}
                    className="rounded-2xl bg-neutral-900/80 border border-white/10 p-3.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">
                        AFF-{c.aff_no} • {c.college_name}
                      </p>
                      <p className="text-sm font-extrabold text-amber-400 tabular-nums">
                        {c.cheer_count.toLocaleString()} 🔥
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleAdjustCheer(c, 'bonus', 50)}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 text-[11px] font-bold text-amber-300 cursor-pointer"
                      >
                        +50
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAdjustCheer(c, 'reset')}
                        title="Reset cheers"
                        className="p-1.5 rounded-lg bg-white/10 hover:bg-rose-500/30 text-neutral-300 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ─── TAB 2: CONTENT MODERATION & ANONYMOUS SHOUTOUTS ───────────── */}
        {tab === 'moderation' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Pending Anonymous Shoutouts Queue */}
            <div className="lg:col-span-5 space-y-3">
              <h2 className="font-display font-bold text-2xl">
                Pending Anonymous Queue ({pending.length})
              </h2>
              {pending.length === 0 ? (
                <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-6 text-center text-xs text-neutral-400">
                  No pending anonymous shoutouts.
                </div>
              ) : (
                pending.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-gradient-to-br from-indigo-950/80 to-neutral-900 border border-purple-400/30 p-4 space-y-3"
                  >
                    <div className="text-[11px] text-purple-200 flex flex-wrap items-center justify-between gap-1">
                      <span>
                        Sender: <strong>{item.student_name}</strong> ({item.cicno}) •{' '}
                        <strong>AFF-{item.aff_no}</strong>
                      </span>
                      {item.target_aff_no && (
                        <span className="px-2 py-0.5 rounded-full bg-purple-500/30 text-[10px]">
                          → AFF-{item.target_aff_no}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-white">{item.content}</p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleModerateBuzz(item.id, 'approve')}
                        className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleModerateBuzz(item.id, 'reject')}
                        className="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Live Campus Buzz Feed Moderator */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display font-bold text-2xl">Live Campus Buzz</h2>
                <form onSubmit={handleSearchBuzz} className="flex gap-2">
                  <input
                    type="text"
                    value={buzzSearch}
                    onChange={(e) => setBuzzSearch(e.target.value)}
                    placeholder="Filter cicno, aff_no..."
                    className="px-3 py-1.5 rounded-xl bg-neutral-900 border border-white/15 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>

              <div className="space-y-2.5 max-h-[65vh] overflow-y-auto pr-1">
                {approvedBuzz.map((b) => (
                  <div
                    key={b.id}
                    className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="font-bold text-white">
                          {b.is_anonymous ? `🎭 Anon (${b.cicno})` : b.student_name}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                          AFF-{b.aff_no}
                        </span>
                        {b.is_pinned && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                            📌 Pinned
                          </span>
                        )}
                        <span className="text-[10px] text-neutral-400">
                          {formatRelativeTime(b.created_at)}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-neutral-200">{b.content}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          handleModerateBuzz(b.id, b.is_pinned ? 'unpin' : 'pin')
                        }
                        title={b.is_pinned ? 'Unpin' : 'Pin to Top'}
                        className={`p-2 rounded-lg border text-xs cursor-pointer ${
                          b.is_pinned
                            ? 'bg-amber-500/25 border-amber-400 text-amber-300'
                            : 'bg-white/5 border-white/10 text-neutral-300 hover:bg-white/15'
                        }`}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleModerateBuzz(b.id, 'hide')}
                        title="Hide / Delete"
                        className="p-2 rounded-lg bg-rose-500/20 border border-rose-400/30 text-rose-300 hover:bg-rose-500/35 cursor-pointer"
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ─── TAB 3: STORIES MANAGER & STORAGE CLEANUP ──────────────────── */}
        {tab === 'stories' && (
          <div className="space-y-6">
            {/* Storage Health & Dynamic Limit Bar */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-3xl bg-white/[0.04] border border-white/10 p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-amber-400">
                    Storage Health
                  </p>
                  <p className="text-sm text-neutral-200 mt-1">
                    <strong>{activeStories.length}</strong> Active Stories •{' '}
                    <strong className="text-rose-400">{expiredCount}</strong> Expired Pending Cleanup
                  </p>
                </div>
                <button
                  type="button"
                  disabled={cleaningStorage}
                  onClick={handleCleanupStorage}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-amber-600 text-xs font-extrabold text-white cursor-pointer disabled:opacity-50"
                >
                  {cleaningStorage ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                  <span>🧹 Clean Up Expired Stories &amp; Free Storage</span>
                </button>
              </div>

              <div className="rounded-3xl bg-white/[0.04] border border-white/10 p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                    Dynamic Daily Story Limit
                  </p>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    Max stories per student (cicno) per rolling 24h
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {['3', '5', '8'].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => {
                        setMaxDailyStories(val);
                        handleUpdateSetting('max_daily_stories', val, 'Daily story limit');
                      }}
                      className={`px-4 py-2 rounded-xl text-xs font-extrabold border cursor-pointer ${
                        maxDailyStories === val
                          ? 'bg-emerald-500 text-black border-emerald-300'
                          : 'bg-white/5 border-white/10 text-neutral-300 hover:bg-white/10'
                      }`}
                    >
                      {val} / day
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Active Stories Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {activeStories.map((st) => (
                <div
                  key={st.id}
                  className="rounded-2xl bg-white/[0.04] border border-white/10 overflow-hidden flex flex-col justify-between"
                >
                  <div className="h-44 bg-black flex items-center justify-center overflow-hidden">
                    {st.media_type === 'image' && st.image_url ? (
                      <img
                        src={st.image_url}
                        alt={st.caption_or_text || 'Story'}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <div
                        className="w-full h-full p-4 flex items-center justify-center text-center text-xs font-bold text-white"
                        style={{
                          background:
                            st.bg_gradient || 'linear-gradient(135deg, #FF512F, #F09819)',
                        }}
                      >
                        {st.caption_or_text}
                      </div>
                    )}
                  </div>
                  <div className="p-3 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-white truncate">
                        {st.student_name} ({st.cicno})
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">
                        AFF-{st.aff_no}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-neutral-400">
                      <span>
                        🔥 {st.reactions_fire} • 👏 {st.reactions_clap}
                      </span>
                      <span>{formatRelativeTime(st.created_at)}</span>
                    </div>
                    <div className="flex gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          handleStoryAction(st.id, st.is_featured ? 'unfeature' : 'feature')
                        }
                        className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 border cursor-pointer ${
                          st.is_featured
                            ? 'bg-amber-500/25 border-amber-400 text-amber-300'
                            : 'bg-white/5 border-white/10 text-neutral-300'
                        }`}
                      >
                        <Star className="w-3 h-3" />
                        <span>{st.is_featured ? 'Featured' : 'Feature'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStoryAction(st.id, 'hide')}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 border border-rose-400/30 text-[10px] font-bold text-rose-300 cursor-pointer"
                      >
                        Hide
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ─── TAB 4: POLLS, MATCH PREDICTIONS & DAILY PROMPTS ───────────── */}
        {tab === 'polls' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 space-y-5">
              {/* Pinned Prompt Pinner */}
              <div className="rounded-3xl bg-white/[0.04] border border-white/10 p-5 space-y-3">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-400">
                  <Sparkles className="w-4 h-4" />
                  <span>Daily Hype Prompt / Bait Chain</span>
                </div>
                <input
                  type="text"
                  value={pinnedPrompt}
                  onChange={(e) => setPinnedPrompt(e.target.value)}
                  placeholder="Prompt / Verse of the Day..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-900 border border-white/15 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() =>
                    handleUpdateSetting('pinned_prompt', pinnedPrompt, 'Daily Prompt')
                  }
                  className="w-full py-2.5 rounded-xl bg-amber-500 text-black font-extrabold text-xs cursor-pointer"
                >
                  Update Pinned Prompt
                </button>
              </div>

              {/* Create Poll Form */}
              <form
                onSubmit={handleCreatePoll}
                className="rounded-3xl bg-white/[0.04] border border-white/10 p-5 space-y-3"
              >
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-rose-400">
                  <BarChart3 className="w-4 h-4" />
                  <span>Launch New Live Poll</span>
                </div>
                <input
                  type="text"
                  value={pollQuestion}
                  onChange={(e) => setPollQuestion(e.target.value)}
                  required
                  placeholder="Poll question..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-900 border border-white/15 text-xs text-white"
                />
                {pollOptions.map((opt, idx) => (
                  <input
                    key={idx}
                    type="text"
                    value={opt}
                    onChange={(e) => {
                      const next = [...pollOptions];
                      next[idx] = e.target.value;
                      setPollOptions(next);
                    }}
                    placeholder={`Option ${idx + 1}${idx >= 2 ? ' (optional)' : ''}`}
                    required={idx < 2}
                    className="w-full px-3.5 py-2 rounded-xl bg-neutral-900 border border-white/15 text-xs text-white"
                  />
                ))}
                {pollOptions.length < 4 && (
                  <button
                    type="button"
                    onClick={() => setPollOptions((p) => [...p, ''])}
                    className="text-xs font-bold text-amber-400 hover:underline cursor-pointer"
                  >
                    + Add 4th option
                  </button>
                )}
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 text-xs font-extrabold text-white cursor-pointer"
                >
                  Launch Poll Live
                </button>
              </form>
            </div>

            {/* Active & Past Polls */}
            <div className="lg:col-span-7 space-y-3">
              <h2 className="font-display font-bold text-2xl">Live &amp; Past Polls</h2>
              {polls.map((poll) => (
                <div
                  key={poll.id}
                  className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-sm text-white">{poll.question}</h3>
                      <p className="text-[11px] text-neutral-400">
                        {poll.totalVotes} total votes
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleTogglePoll(poll)}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                        poll.is_active
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                          : 'bg-white/10 text-neutral-400'
                      }`}
                    >
                      {poll.is_active ? 'Active (Click to Close)' : 'Closed (Reopen)'}
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {poll.options.map((o) => {
                      const pct =
                        poll.totalVotes > 0
                          ? Math.round((o.votes / poll.totalVotes) * 100)
                          : 0;
                      return (
                        <div key={o.id} className="text-xs space-y-1">
                          <div className="flex justify-between">
                            <span>{o.label}</span>
                            <span className="text-amber-300 font-bold">
                              {o.votes} ({pct}%)
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="h-full bg-amber-400 rounded-full"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ─── TAB 5: STUDENT & FAN CUP CONTROLS ─────────────────────────── */}
        {tab === 'students' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-400" />
                <h2 className="font-display font-bold text-2xl">
                  Student Badges, Bans &amp; Fan Points
                </h2>
              </div>
              <form onSubmit={handleSearchStudents} className="flex gap-2">
                <input
                  type="text"
                  value={studentQuery}
                  onChange={(e) => setStudentQuery(e.target.value)}
                  placeholder="Search cicno or name..."
                  className="px-4 py-2 rounded-xl bg-neutral-900 border border-white/15 text-xs text-white"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-500 text-black text-xs font-extrabold cursor-pointer"
                >
                  Search
                </button>
              </form>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {students.map((st) => (
                <div
                  key={st.cicno}
                  className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-white">
                          {st.student_name}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-bold">
                          {st.cicno}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                          AFF-{st.aff_no}
                        </span>
                      </div>
                      <p className="text-[11px] text-neutral-400 mt-0.5">
                        {st.college_name} • {st.fan_points_contributed} Fan Pts •{' '}
                        {st.streak_days}d Streak
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleStudentAction(st, 'toggle_performer')}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
                        st.is_performer
                          ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                          : 'bg-white/5 border-white/10 text-neutral-300'
                      }`}
                    >
                      🎤 {st.is_performer ? 'Performer ON' : 'Mark Performer'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleStudentAction(st, 'bonus_points')}
                      className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/35 text-[11px] font-bold text-amber-300 cursor-pointer"
                    >
                      +25 Fan Pts
                    </button>

                    <button
                      type="button"
                      onClick={() => handleStudentAction(st, 'toggle_ban')}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border inline-flex items-center gap-1 cursor-pointer ${
                        st.is_banned
                          ? 'bg-rose-600 border-rose-400 text-white'
                          : 'bg-white/5 border-white/10 text-neutral-300 hover:bg-rose-500/20'
                      }`}
                    >
                      <Ban className="w-3 h-3" />
                      <span>{st.is_banned ? 'Banned (Unmute)' : 'Mute / Ban'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
