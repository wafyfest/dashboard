'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  ShieldCheck,
  LogOut,
  ExternalLink,
  Upload,
  Trash2,
  EyeOff,
  Search,
  Loader2,
  Lock,
  Image as ImageIcon,
  Ban,
  Sparkles,
} from 'lucide-react';
import { getGameSupabase } from '@/lib/gameSupabase';
import { formatRelativeTime } from '@/lib/festMoodUtils';

type AdminTab = 'highlights' | 'stories' | 'students';

interface HighlightPost {
  id: string;
  image_url: string;
  caption?: string | null;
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
  created_at: string;
}

interface AdminStudentRow {
  cicno: string;
  student_name: string;
  college_name: string;
  aff_no: string;
  is_performer: boolean;
  is_banned: boolean;
}

const ALLOWED_ADMIN_EMAILS = new Set([
  'festmood@wafyfest.in',
  'festmode@gmail.com',
]);

/**
 * Compresses an image file in the browser to WebP (max 1080px, ~60-110 KB)
 * while preserving crisp visual quality.
 */
async function compressHighlightImage(file: File): Promise<{
  blob: Blob;
  previewUrl: string;
  originalKb: number;
  compressedKb: number;
}> {
  const originalKb = Math.round(file.size / 1024);
  const bitmap = await createImageBitmap(file);
  const maxDim = 1080;
  let { width, height } = bitmap;

  if (width > maxDim || height > maxDim) {
    if (width >= height) {
      height = Math.round((height * maxDim) / width);
      width = maxDim;
    } else {
      width = Math.round((width * maxDim) / height);
      height = maxDim;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported');
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const toBlob = (q: number) =>
    new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Compression failed'))),
        'image/webp',
        q
      );
    });

  // Iteratively tune quality so size stays compact (~<= 110 KB) with crisp quality
  let quality = 0.82;
  let blob = await toBlob(quality);
  while (blob.size > 115 * 1024 && quality > 0.45) {
    quality -= 0.08;
    blob = await toBlob(quality);
  }

  const previewUrl = URL.createObjectURL(blob);
  return {
    blob,
    previewUrl,
    originalKb,
    compressedKb: Math.round(blob.size / 1024),
  };
}

export default function FestMoodAdminPage() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [adminEmail, setAdminEmail] = useState<string>('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [tab, setTab] = useState<AdminTab>('highlights');
  const [toast, setToast] = useState<string | null>(null);

  // Highlights state
  const [highlights, setHighlights] = useState<HighlightPost[]>([]);
  const [selectedFile, setSelectedFile] = useState<{
    blob: Blob;
    previewUrl: string;
    originalKb: number;
    compressedKb: number;
  } | null>(null);
  const [caption, setCaption] = useState('');
  const [compressing, setCompressing] = useState(false);
  const [uploadingHighlight, setUploadingHighlight] = useState(false);

  // Stories & settings state
  const [activeStories, setActiveStories] = useState<AdminStoryRow[]>([]);
  const [expiredCount, setExpiredCount] = useState(0);
  const [cleaningStorage, setCleaningStorage] = useState(false);
  const [maxDailyStories, setMaxDailyStories] = useState('5');
  const [festMoodEnabled, setFestMoodEnabled] = useState('true');

  // Students state
  const [studentQuery, setStudentQuery] = useState('');
  const [students, setStudents] = useState<AdminStudentRow[]>([]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }, []);

  const authFetch = useCallback(
    async (url: string, init?: RequestInit) => {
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

  const loadHighlights = useCallback(async () => {
    const res = await fetch('/api/fest-mood/highlights');
    if (res.ok) {
      const data = await res.json();
      setHighlights(data.highlights || []);
    }
  }, []);

  const loadAdminData = useCallback(async () => {
    if (!accessToken) return;
    await Promise.all([
      loadHighlights(),
      authFetch('/api/fest-mood/admin/stories').then(async (r) => {
        if (r.ok) {
          const d = await r.json();
          setActiveStories(d.activeStories || []);
          setExpiredCount(d.expiredCount || 0);
        }
      }),
      authFetch('/api/fest-mood/admin/settings').then(async (r) => {
        if (r.ok) {
          const d = await r.json();
          const s = d.settings || {};
          if (s.max_daily_stories) setMaxDailyStories(s.max_daily_stories);
          if (s.fest_mood_enabled) setFestMoodEnabled(s.fest_mood_enabled);
        }
      }),
    ]);
  }, [accessToken, authFetch, loadHighlights]);

  useEffect(() => {
    const supabase = getGameSupabase();
    if (!supabase) {
      setCheckingAuth(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      const session = data.session;
      const userEmail = session?.user?.email?.toLowerCase() || '';
      if (session?.access_token && ALLOWED_ADMIN_EMAILS.has(userEmail)) {
        setAccessToken(session.access_token);
        setAdminEmail(userEmail);
      }
      setCheckingAuth(false);
    });
  }, []);

  useEffect(() => {
    if (accessToken) {
      loadAdminData();
    }
  }, [accessToken, loadAdminData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    const supabase = getGameSupabase();
    if (!supabase) {
      setLoginError('Secondary Supabase is not configured.');
      return;
    }

    setLoggingIn(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error || !data.session) {
        setLoginError(error?.message || 'Invalid login credentials.');
        return;
      }
      const userEmail = data.user?.email?.toLowerCase() || '';
      if (!ALLOWED_ADMIN_EMAILS.has(userEmail)) {
        await supabase.auth.signOut();
        setLoginError('This account is not authorized for Fest Mood Admin.');
        return;
      }
      setAccessToken(data.session.access_token);
      setAdminEmail(userEmail);
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    const supabase = getGameSupabase();
    if (supabase) await supabase.auth.signOut();
    setAccessToken(null);
    setAdminEmail('');
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressing(true);
    try {
      if (selectedFile?.previewUrl) {
        URL.revokeObjectURL(selectedFile.previewUrl);
      }
      const compressed = await compressHighlightImage(file);
      setSelectedFile(compressed);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to compress image');
    } finally {
      setCompressing(false);
    }
  };

  const handleUploadHighlight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;

    setUploadingHighlight(true);
    try {
      const fd = new FormData();
      fd.append('file', selectedFile.blob, 'highlight.webp');
      fd.append('caption', caption.trim());

      const res = await fetch('/api/fest-mood/admin/highlights', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        body: fd,
      });

      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Upload failed');
        return;
      }

      URL.revokeObjectURL(selectedFile.previewUrl);
      setSelectedFile(null);
      setCaption('');
      showToast('Highlight published!');
      await loadHighlights();
    } finally {
      setUploadingHighlight(false);
    }
  };

  const handleDeleteHighlight = async (id: string) => {
    const res = await authFetch('/api/fest-mood/admin/highlights', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      setHighlights((prev) => prev.filter((h) => h.id !== id));
      showToast('Highlight deleted');
    }
  };

  const handleHideStory = async (storyId: string) => {
    const res = await authFetch('/api/fest-mood/admin/stories', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: storyId, action: 'hide' }),
    });
    if (res.ok) {
      setActiveStories((prev) => prev.filter((s) => s.id !== storyId));
      showToast('Story hidden');
    }
  };

  const handleCleanupStories = async () => {
    setCleaningStorage(true);
    try {
      const res = await authFetch('/api/stories/cleanup', { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        showToast(`Cleaned ${data.deletedCount ?? 0} expired stories`);
        setExpiredCount(0);
      }
    } finally {
      setCleaningStorage(false);
    }
  };

  const handleSaveSettings = async (key: string, value: string) => {
    const res = await authFetch('/api/fest-mood/admin/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key, value }),
    });
    if (res.ok) {
      showToast(`Saved ${key}`);
    }
  };

  const handleSearchStudents = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch(
      `/api/fest-mood/admin/students?q=${encodeURIComponent(studentQuery.trim())}`
    );
    if (res.ok) {
      const data = await res.json();
      setStudents(data.students || []);
    }
  };

  const handleToggleBan = async (st: AdminStudentRow) => {
    const res = await authFetch('/api/fest-mood/admin/students', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cicno: st.cicno, is_banned: !st.is_banned }),
    });
    if (res.ok) {
      setStudents((prev) =>
        prev.map((item) =>
          item.cicno === st.cicno ? { ...item, is_banned: !st.is_banned } : item
        )
      );
      showToast(st.is_banned ? 'Student unbanned' : 'Student muted');
    }
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-emerald-400" />
      </div>
    );
  }

  if (!accessToken) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm rounded-3xl bg-slate-900 border border-slate-800 p-6 space-y-4 shadow-2xl"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-600 flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-lg">Fest Mood Admin</h1>
              <p className="text-xs text-slate-400">
                Sign in with festmood@wafyfest.in
              </p>
            </div>
          </div>

          {loginError && (
            <div className="rounded-xl bg-rose-950/70 border border-rose-700/60 px-3 py-2 text-xs text-rose-200">
              {loginError}
            </div>
          )}

          <div className="space-y-3">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="festmood@wafyfest.in"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <button
            type="submit"
            disabled={loggingIn}
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold text-sm text-white cursor-pointer flex items-center justify-center gap-2"
          >
            {loggingIn && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Sign In</span>
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white pb-16">
      {toast && (
        <div className="fixed top-4 right-4 z-50 rounded-2xl bg-emerald-600 text-white px-4 py-2.5 text-xs font-bold shadow-lg">
          {toast}
        </div>
      )}

      <header className="sticky top-0 z-30 bg-slate-900/90 backdrop-blur-md border-b border-slate-800">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-base leading-none">Fest Mood Admin</h1>
              <p className="text-[11px] text-slate-400 mt-0.5">{adminEmail}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href="/fest-mood"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-800 hover:bg-slate-700 text-xs font-bold"
            >
              <span>Open Fest Mood</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-950/70 hover:bg-rose-900 text-rose-200 text-xs font-bold cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 pt-5 space-y-6">
        {/* Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'highlights', label: '📸 Fest Highlights' },
            { id: 'stories', label: `🎬 Stories (${activeStories.length})` },
            { id: 'students', label: '🎓 Students' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as AdminTab)}
              className={`px-4 py-2 rounded-full text-xs font-bold border cursor-pointer ${
                tab === t.id
                  ? 'bg-emerald-600 text-white border-emerald-500'
                  : 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab 1: Fest Highlights Uploader */}
        {tab === 'highlights' && (
          <div className="space-y-6">
            <form
              onSubmit={handleUploadHighlight}
              className="rounded-3xl bg-slate-900 border border-slate-800 p-5 space-y-4"
            >
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400" />
                <h2 className="font-bold text-sm">
                  Upload Fest Highlight Photo (Auto-Compressed WebP)
                </h2>
              </div>

              <label className="block rounded-2xl border-2 border-dashed border-slate-700 hover:border-emerald-500 p-6 text-center cursor-pointer transition-colors">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFilePick}
                  className="hidden"
                />
                {compressing ? (
                  <div className="flex items-center justify-center gap-2 text-xs text-slate-300">
                    <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                    <span>Compressing image for fast mobile loading...</span>
                  </div>
                ) : selectedFile ? (
                  <div className="space-y-2">
                    <img
                      src={selectedFile.previewUrl}
                      alt="Compressed preview"
                      className="max-h-64 mx-auto rounded-xl object-contain"
                    />
                    <p className="text-xs text-emerald-400 font-bold">
                      Compressed: {selectedFile.originalKb} KB → {selectedFile.compressedKb} KB
                      (WebP)
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1 text-slate-400">
                    <Upload className="w-6 h-6 mx-auto text-emerald-400" />
                    <p className="text-xs font-semibold text-white">
                      Tap to select highlight photo
                    </p>
                    <p className="text-[11px]">
                      Automatically compressed to ~60–110 KB WebP without losing clarity
                    </p>
                  </div>
                )}
              </label>

              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                maxLength={300}
                placeholder="Optional caption (e.g., Stage 1 Duffmutt Finals!)"
                className="w-full px-4 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white"
              />

              <button
                type="submit"
                disabled={!selectedFile || uploadingHighlight}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {uploadingHighlight ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ImageIcon className="w-4 h-4" />
                )}
                <span>{uploadingHighlight ? 'Publishing...' : 'Publish Highlight'}</span>
              </button>
            </form>

            {/* Published Highlights Grid */}
            <div className="space-y-3">
              <h3 className="font-bold text-sm text-slate-300">
                Published Highlights ({highlights.length})
              </h3>
              {highlights.length === 0 ? (
                <div className="rounded-2xl bg-slate-900 border border-slate-800 p-8 text-center text-xs text-slate-400">
                  No highlights uploaded yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {highlights.map((h) => (
                    <div
                      key={h.id}
                      className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden flex flex-col"
                    >
                      <img
                        src={h.image_url}
                        alt={h.caption || 'Fest highlight'}
                        className="w-full aspect-square object-cover"
                      />
                      <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                        <div>
                          <p className="text-xs text-slate-200 line-clamp-2">
                            {h.caption || 'Fest Highlight'}
                          </p>
                          <p className="text-[10px] text-slate-500 mt-1">
                            {formatRelativeTime(h.created_at)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteHighlight(h.id)}
                          className="w-full py-1.5 rounded-xl bg-rose-950/70 hover:bg-rose-900 text-rose-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Stories Manager & Cleanup */}
        {tab === 'stories' && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-300 space-y-1">
                <p>
                  Active stories: <strong>{activeStories.length}</strong> • Expired:{' '}
                  <strong>{expiredCount}</strong>
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span>Daily story limit:</span>
                  {['3', '5', '8'].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => {
                        setMaxDailyStories(n);
                        handleSaveSettings('max_daily_stories', n);
                      }}
                      className={`px-2.5 py-0.5 rounded-lg text-xs font-bold cursor-pointer ${
                        maxDailyStories === n ? 'bg-emerald-600 text-white' : 'bg-slate-800'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      const next = festMoodEnabled === 'true' ? 'false' : 'true';
                      setFestMoodEnabled(next);
                      handleSaveSettings('fest_mood_enabled', next);
                    }}
                    className={`ml-2 px-3 py-0.5 rounded-lg text-xs font-bold cursor-pointer ${
                      festMoodEnabled === 'true'
                        ? 'bg-emerald-700 text-white'
                        : 'bg-rose-700 text-white'
                    }`}
                  >
                    Fest Mood: {festMoodEnabled === 'true' ? 'ON' : 'PAUSED'}
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={cleaningStorage}
                onClick={handleCleanupStories}
                className="px-4 py-2 rounded-xl bg-amber-500 text-black text-xs font-extrabold cursor-pointer"
              >
                {cleaningStorage ? 'Cleaning...' : 'Clean Expired Stories'}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {activeStories.map((s) => (
                <div
                  key={s.id}
                  className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden"
                >
                  {s.media_type === 'image' && s.image_url ? (
                    <img
                      src={s.image_url}
                      alt={s.student_name}
                      className="w-full h-44 object-cover"
                    />
                  ) : (
                    <div
                      className={`w-full h-44 p-3 flex items-center justify-center text-center text-xs font-bold ${
                        s.bg_gradient || 'bg-indigo-700'
                      }`}
                    >
                      {s.caption_or_text}
                    </div>
                  )}
                  <div className="p-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold truncate">{s.student_name}</p>
                      <p className="text-[10px] text-slate-400">AFF-{s.aff_no}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleHideStory(s.id)}
                      className="p-1.5 rounded-lg bg-rose-950 text-rose-300 cursor-pointer"
                      title="Hide story"
                    >
                      <EyeOff className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab 3: Students */}
        {tab === 'students' && (
          <div className="space-y-4">
            <form onSubmit={handleSearchStudents} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={studentQuery}
                  onChange={(e) => setStudentQuery(e.target.value)}
                  placeholder="Search student by CIC No or name..."
                  className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-emerald-600 text-xs font-bold cursor-pointer"
              >
                Search
              </button>
            </form>

            <div className="space-y-2">
              {students.map((st) => (
                <div
                  key={st.cicno}
                  className="rounded-2xl bg-slate-900 border border-slate-800 px-4 py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-white">
                      {st.student_name} ({st.cicno})
                    </p>
                    <p className="text-slate-400">
                      AFF-{st.aff_no} • {st.college_name}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleBan(st)}
                    className={`px-3 py-1.5 rounded-xl font-bold inline-flex items-center gap-1 cursor-pointer ${
                      st.is_banned
                        ? 'bg-emerald-700 text-white'
                        : 'bg-rose-950 text-rose-200'
                    }`}
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span>{st.is_banned ? 'Unban' : 'Mute'}</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
