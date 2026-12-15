'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Flame, Zap, EyeOff, Star, Sparkles } from 'lucide-react';
import {
  CampusBuzzItem,
  CollegeStoryItem,
  StageCheerItem,
  formatRelativeTime,
  getAffNoGradient,
} from '@/lib/festMoodUtils';
import { StudentAvatar } from '@/components/fest/mood/StudentAvatar';
import { BadgePills } from '@/components/fest/mood/BadgePills';
import { GeometricAlabasterBackdrop } from '@/components/fest/mood/FestiveVectorAccents';

export default function FestMoodLedScreenPage() {
  const [cheers, setCheers] = useState<StageCheerItem[]>([]);
  const [stories, setStories] = useState<CollegeStoryItem[]>([]);
  const [buzzTicker, setBuzzTicker] = useState<CampusBuzzItem[]>([]);
  const [storyIdx, setStoryIdx] = useState(0);
  const [showModControls, setShowModControls] = useState(false);

  const fetchScreenData = useCallback(async () => {
    try {
      const res = await fetch('/api/fest-mood/screen-data');
      if (!res.ok) return;
      const data = await res.json();
      setCheers(data.cheers || []);
      setStories(data.spotlightStories || []);
      setBuzzTicker(data.buzzTicker || []);
    } catch {
      // Keep existing screen data on transient network blip
    }
  }, []);

  useEffect(() => {
    fetchScreenData();
    const id = setInterval(fetchScreenData, 15000);
    return () => clearInterval(id);
  }, [fetchScreenData]);

  useEffect(() => {
    if (stories.length <= 1) return;
    const id = setInterval(() => {
      setStoryIdx((prev) => (prev + 1) % stories.length);
    }, 8000);
    return () => clearInterval(id);
  }, [stories.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'h' || e.key === 'H') {
        setShowModControls((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleQuickHide = async (type: 'story' | 'buzz', id: string) => {
    if (type === 'story') {
      setStories((prev) => prev.filter((s) => s.id !== id));
    } else {
      setBuzzTicker((prev) => prev.filter((b) => b.id !== id));
    }
    try {
      await fetch('/api/fest-mood/moderate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, id }),
      });
    } catch {
      // Ignored if unauthenticated on projector
    }
  };

  const activeStory = stories[storyIdx % Math.max(1, stories.length)] || null;
  const topCheerCount = Math.max(1, cheers[0]?.cheer_count || 1);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#F8FAFC] text-slate-900 font-body flex flex-col justify-between p-4 lg:p-6 select-none">
      <GeometricAlabasterBackdrop />

      {/* Top Broadcast Header */}
      <header className="relative z-10 flex items-center justify-between gap-4 pb-3 border-b border-slate-200 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center shadow-md">
            <Zap className="w-6 h-6 text-amber-300 fill-amber-300" />
          </div>
          <div>
            <h1 className="font-display font-extrabold text-2xl lg:text-3xl tracking-tight leading-none text-slate-900">
              WAFY ARTS FEST 2026 <span className="text-emerald-600">• FEST MOOD LIVE</span>
            </h1>
            <p className="font-malayalam text-xs text-slate-600 mt-1 font-medium">
              ഇസ്ലാം: ലളിതം സുന്ദരം — Auditorium Stage Broadcast
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {showModControls && (
            <span className="px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-[11px] font-bold text-rose-700">
              Moderation Mode (H to hide)
            </span>
          )}
          <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-extrabold text-emerald-700">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-600" />
            </span>
            LIVE SYNC • 15s
          </span>
        </div>
      </header>

      {/* Main 3-Panel 16:9 Broadcast Grid */}
      <main className="relative z-10 flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-5 py-4">
        {/* LEFT PANEL: Live College Cheer Battle (Top 6) */}
        <section className="lg:col-span-4 rounded-3xl bg-white border border-slate-200 p-5 flex flex-col justify-between min-h-0 shadow-[0_8px_30px_rgb(0,0,0,0.05)]">
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-amber-700">
                <Flame className="w-4 h-4 text-orange-500" />
                Live College Cheer Battle
              </span>
              <span className="text-xs font-semibold text-slate-400">Top 6</span>
            </div>

            <div className="space-y-3.5">
              {cheers.map((c, i) => {
                const pct = Math.max(8, Math.round((c.cheer_count / topCheerCount) * 100));
                return (
                  <div key={c.aff_no} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-700 text-xs font-extrabold flex items-center justify-center shrink-0">
                          {i + 1}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-xs font-extrabold shrink-0">
                          AFF-{c.aff_no}
                        </span>
                        <span className="font-bold text-slate-900 truncate">
                          {c.college_name}
                        </span>
                      </div>
                      <span className="font-extrabold text-amber-600 tabular-nums shrink-0">
                        {c.cheer_count.toLocaleString()} 🔥
                      </span>
                    </div>
                    <div className="h-3 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-[width] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
                        style={{
                          width: `${pct}%`,
                          background: getAffNoGradient(c.aff_no),
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="text-xs text-slate-500 pt-3 border-t border-slate-100">
            Tap <strong className="text-emerald-700">🔥 Cheer</strong> in Fest Mood to boost your campus rank!
          </p>
        </section>

        {/* CENTER PANEL: Spotlight Story Carousel (Auto-advances every 8s) */}
        <section className="lg:col-span-4 rounded-3xl bg-white border border-amber-200 p-4 flex flex-col min-h-0 relative overflow-hidden shadow-[0_8px_30px_rgb(0,0,0,0.05)]">
          <div className="flex items-center justify-between mb-3 shrink-0">
            <span className="inline-flex items-center gap-1.5 text-sm font-extrabold uppercase tracking-wider text-amber-700">
              <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
              Spotlight Stories
            </span>
            <div className="flex items-center gap-2">
              {showModControls && activeStory && (
                <button
                  type="button"
                  onClick={() => handleQuickHide('story', activeStory.id)}
                  className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <EyeOff className="w-3 h-3" />
                  Hide
                </button>
              )}
              <span className="text-xs font-semibold text-slate-400 tabular-nums">
                {stories.length > 0 ? `${(storyIdx % stories.length) + 1}/${stories.length}` : '0/0'}
              </span>
            </div>
          </div>

          {activeStory ? (
            <div className="relative flex-1 min-h-0 rounded-2xl overflow-hidden bg-slate-900 flex flex-col border border-slate-200">
              <div className="relative flex-1 min-h-0 flex items-center justify-center overflow-hidden">
                {activeStory.media_type === 'image' && activeStory.image_url ? (
                  <img
                    src={activeStory.image_url}
                    alt={activeStory.caption_or_text || 'Spotlight Story'}
                    className="w-full h-full max-w-full max-h-full object-contain"
                  />
                ) : (
                  <div
                    className="w-full h-full flex items-center justify-center p-8 text-center"
                    style={{
                      background:
                        activeStory.bg_gradient ||
                        'linear-gradient(135deg, #FF512F 0%, #F09819 100%)',
                    }}
                  >
                    <p className="font-display font-bold text-2xl lg:text-3xl text-white leading-snug">
                      {activeStory.caption_or_text}
                    </p>
                  </div>
                )}
              </div>

              <div className="p-3.5 bg-white border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <StudentAvatar
                    cicno={activeStory.cicno}
                    studentName={activeStory.student_name}
                    affNo={activeStory.aff_no}
                    driveFileId={activeStory.drive_file_id}
                    sizeClass="w-10 h-10 text-xs"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold text-slate-900 truncate">
                        {activeStory.student_name}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-[10px] font-extrabold text-amber-800">
                        AFF-{activeStory.aff_no}
                      </span>
                    </div>
                    <BadgePills badges={activeStory.badges} compact />
                  </div>
                </div>
                <div className="flex items-center gap-2 text-sm font-extrabold shrink-0">
                  <span className="text-amber-600">🔥 {activeStory.reactions_fire}</span>
                  <span className="text-emerald-600">👏 {activeStory.reactions_clap}</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center text-sm text-slate-400">
              Waiting for campus stories...
            </div>
          )}
        </section>

        {/* RIGHT PANEL: Live Campus Buzz Ticker */}
        <section className="lg:col-span-4 rounded-3xl bg-white border border-slate-200 p-5 flex flex-col min-h-0 shadow-[0_8px_30px_rgb(0,0,0,0.05)]">
          <div className="flex items-center justify-between mb-4 shrink-0">
            <span className="inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-emerald-700">
              <Sparkles className="w-4 h-4 text-emerald-600" />
              Live Campus Buzz
            </span>
            <span className="text-xs font-semibold text-slate-400">{buzzTicker.length} shoutouts</span>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1">
            {buzzTicker.map((post) => (
              <div
                key={post.id}
                className={`rounded-2xl border p-3.5 space-y-2 ${
                  post.is_anonymous
                    ? 'bg-indigo-50/70 border-indigo-200'
                    : 'bg-slate-50/80 border-slate-200/80'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {post.is_anonymous ? (
                      <div className="w-9 h-9 rounded-full bg-indigo-100 border border-indigo-200 flex items-center justify-center text-base shrink-0">
                        🎭
                      </div>
                    ) : (
                      <StudentAvatar
                        cicno={post.cicno}
                        studentName={post.student_name}
                        affNo={post.aff_no}
                        driveFileId={post.drive_file_id}
                        sizeClass="w-9 h-9 text-xs"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {post.is_anonymous ? '🎭 Anonymous Wafy Student' : post.student_name}
                        </span>
                        {!post.is_anonymous && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-[10px] font-extrabold text-amber-800">
                            AFF-{post.aff_no}
                          </span>
                        )}
                        {!post.is_anonymous && <BadgePills badges={post.badges} compact />}
                      </div>
                      <p className="text-[10px] text-slate-500">
                        {formatRelativeTime(post.created_at)} • ❤️ {post.likes_count}
                      </p>
                    </div>
                  </div>
                  {showModControls && (
                    <button
                      type="button"
                      onClick={() => handleQuickHide('buzz', post.id)}
                      className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <EyeOff className="w-3 h-3" />
                      Hide
                    </button>
                  )}
                </div>
                <p className="text-sm text-slate-800 leading-snug">
                  {post.content}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Bottom Call-to-Action Banner */}
      <footer className="relative z-10 shrink-0 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 px-6 py-3 flex items-center justify-center text-center shadow-md">
        <p className="text-sm lg:text-lg font-bold text-white tracking-wide">
          Scan or visit the Fest Website → Tap{' '}
          <span className="text-amber-300">⚡ Fest Mood</span> to put your college on the big screen!
        </p>
      </footer>
    </div>
  );
}
