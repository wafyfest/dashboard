'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Plus,
  Flame,
  Heart,
  Send,
  Zap,
  BarChart3,
  Loader2,
  CheckCircle2,
  Share2,
  Star,
  Trophy,
  Radio,
} from 'lucide-react';
import {
  CampusBuzzItem,
  CollegeStoryGroup,
  CollegeStoryItem,
  FestPollItem,
  MAX_DAILY_STORIES,
  StageCheerItem,
  StudentCacheRow,
  formatRelativeTime,
  getAffNoGradient,
} from '@/lib/festMoodUtils';
import { StudentAvatar } from './StudentAvatar';
import { StoryViewerModal } from './StoryViewerModal';
import { AddStoryModal } from './AddStoryModal';
import { BadgePills } from './BadgePills';
import { LiveStageStrip } from './LiveStageStrip';
import {
  FestiveHeaderVectorArt,
  GeometricAlabasterBackdrop,
} from './FestiveVectorAccents';
import { FanCupLeaderboard } from '@/components/FanCupLeaderboard';
import { ShareCardModal, ShareCardPayload } from '@/components/ShareCardModal';
import {
  CheerCanvasOverlay,
  dispatchCheerBurst,
} from '@/components/CheerCanvasOverlay';

interface FestMoodHubProps {
  active: boolean;
  onExitFestMood: () => void;
}

const STORAGE_KEY = 'wafy_fest_mood_student';

export function FestMoodHub({ active, onExitFestMood }: FestMoodHubProps) {
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [loading, setLoading] = useState(false);

  const [storyGroups, setStoryGroups] = useState<CollegeStoryGroup[]>([]);
  const [topStory, setTopStory] = useState<CollegeStoryItem | null>(null);
  const [buzzList, setBuzzList] = useState<CampusBuzzItem[]>([]);
  const [polls, setPolls] = useState<FestPollItem[]>([]);
  const [cheers, setCheers] = useState<StageCheerItem[]>([]);
  const [pinnedPrompt, setPinnedPrompt] = useState<string>('');
  const [votedPolls, setVotedPolls] = useState<Record<string, string>>({});

  const [mobileTab, setMobileTab] = useState<'feed' | 'fan-cup' | 'stages'>('feed');
  const [filter, setFilter] = useState<'all' | 'my-college' | 'top'>('all');
  const [festMoodEnabled, setFestMoodEnabled] = useState(true);
  const [hasMoreBuzz, setHasMoreBuzz] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [networkToast, setNetworkToast] = useState<string | null>(null);
  const [verifiedStudent, setVerifiedStudent] = useState<StudentCacheRow | null>(null);
  const [remainingQuota, setRemainingQuota] = useState(MAX_DAILY_STORIES);

  // Modals
  const [viewerGroupIndex, setViewerGroupIndex] = useState<number | null>(null);
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [addStoryOpen, setAddStoryOpen] = useState(false);
  const [sharePayload, setSharePayload] = useState<ShareCardPayload | null>(null);

  // Buzz composer
  const [buzzText, setBuzzText] = useState('');
  const [cicQuickInput, setCicQuickInput] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [targetAffNo, setTargetAffNo] = useState('');
  const [postingBuzz, setPostingBuzz] = useState(false);
  const [buzzError, setBuzzError] = useState<string | null>(null);
  const [buzzNotice, setBuzzNotice] = useState<string | null>(null);

  const pendingCheersRef = useRef<Record<string, { college_name: string; delta: number }>>({});

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StudentCacheRow;
        if (parsed?.cicno) setVerifiedStudent(parsed);
      }
    } catch {
      // Ignore malformed storage
    }
  }, []);

  const notifyOffline = useCallback((msg: string) => {
    setNetworkToast(msg);
    setTimeout(() => setNetworkToast(null), 3000);
  }, []);

  const fetchStories = useCallback(async () => {
    try {
      const res = await fetch('/api/stories');
      if (res.ok) {
        const data = await res.json();
        setStoryGroups(data.groups || []);
        setTopStory(data.topStory || null);
        if (typeof data.festMoodEnabled === 'boolean') {
          setFestMoodEnabled(data.festMoodEnabled);
        }
      }
    } catch {
      notifyOffline('Weak campus Wi-Fi — stories will refresh soon.');
    }
  }, [notifyOffline]);

  const fetchFeed = useCallback(
    async (activeFilter: 'all' | 'my-college' | 'top', beforeCursor?: string) => {
      try {
        const params = new URLSearchParams({ filter: activeFilter });
        if (activeFilter === 'my-college' && verifiedStudent?.aff_no) {
          params.set('affNo', verifiedStudent.aff_no);
        }
        if (beforeCursor) {
          params.set('before', beforeCursor);
        }
        const res = await fetch(`/api/fest-mood/feed?${params.toString()}`);
        if (res.ok) {
          const data = await res.json();
          if (typeof data.festMoodEnabled === 'boolean') {
            setFestMoodEnabled(data.festMoodEnabled);
          }
          if (beforeCursor) {
            setBuzzList((prev) => [...prev, ...(data.buzz || [])]);
          } else {
            setBuzzList(data.buzz || []);
            setPolls(data.polls || []);
            setCheers(data.cheers || []);
          }
          setHasMoreBuzz(Boolean(data.hasMore));
          setNextCursor(data.nextCursor ?? null);
          if (data.pinnedPrompt) setPinnedPrompt(data.pinnedPrompt);
        }
      } catch {
        notifyOffline('Weak campus Wi-Fi — retrying silently...');
      }
    },
    [verifiedStudent?.aff_no, notifyOffline]
  );

  useEffect(() => {
    if (!active) return;
    if (!hasLoadedOnce) {
      setHasLoadedOnce(true);
      setLoading(true);
      Promise.all([fetchStories(), fetchFeed(filter)]).finally(() =>
        setLoading(false)
      );
    } else {
      fetchFeed(filter);
    }
  }, [active, filter, hasLoadedOnce, fetchStories, fetchFeed]);

  const flushCheers = useCallback(async () => {
    const entries = Object.entries(pendingCheersRef.current);
    if (entries.length === 0) return;
    pendingCheersRef.current = {};

    await Promise.all(
      entries.map(([aff_no, payload]) =>
        fetch('/api/fest-mood/cheers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            aff_no,
            college_name: payload.college_name,
            delta: payload.delta,
          }),
        }).catch(() => null)
      )
    );
  }, []);

  useEffect(() => {
    if (!active) return;
    const id = setInterval(flushCheers, 5000);
    return () => {
      clearInterval(id);
      flushCheers();
    };
  }, [active, flushCheers]);

  const handleTapCheer = (
    item: StageCheerItem,
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    dispatchCheerBurst(e.clientX, e.clientY, 'cheer');
    setCheers((prev) =>
      prev.map((c) =>
        c.aff_no === item.aff_no ? { ...c, cheer_count: c.cheer_count + 1 } : c
      )
    );
    const existing = pendingCheersRef.current[item.aff_no];
    pendingCheersRef.current[item.aff_no] = {
      college_name: item.college_name,
      delta: (existing?.delta ?? 0) + 1,
    };
  };

  const handleStudentVerified = (student: StudentCacheRow, remaining: number) => {
    setVerifiedStudent(student);
    setRemainingQuota(remaining);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(student));
    } catch {
      // Ignore quota errors
    }
  };

  const handleStoryCreated = (story: CollegeStoryItem, remaining: number) => {
    setRemainingQuota(remaining);
    setStoryGroups((prev) => {
      const idx = prev.findIndex((g) => g.aff_no === story.aff_no);
      if (idx >= 0) {
        const updated = [...prev];
        const target = { ...updated[idx] };
        target.hasActiveStories = true;
        target.latestStoryAt = story.created_at;
        target.stories = [...target.stories, story];
        updated.splice(idx, 1);
        return [target, ...updated];
      }
      return [
        {
          aff_no: story.aff_no,
          college_name: story.college_name,
          hasActiveStories: true,
          latestStoryAt: story.created_at,
          stories: [story],
        },
        ...prev,
      ];
    });
  };

  const handlePostBuzz = async (e: React.FormEvent) => {
    e.preventDefault();
    setBuzzError(null);
    setBuzzNotice(null);
    const content = buzzText.trim();
    if (!content) return;

    let studentToUse = verifiedStudent;
    if (!studentToUse) {
      const cic = cicQuickInput.trim();
      if (!cic) {
        setBuzzError('Enter your CIC No. to post a Campus Buzz.');
        return;
      }
      setPostingBuzz(true);
      try {
        const vRes = await fetch('/api/fest-mood/verify-student', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cicno: cic }),
        });
        const vData = await vRes.json();
        if (!vRes.ok) {
          setBuzzError(vData.error || 'Invalid CIC No.');
          setPostingBuzz(false);
          return;
        }
        studentToUse = vData.student;
        handleStudentVerified(vData.student, vData.dailyStoriesRemaining);
      } catch {
        setBuzzError('Network error verifying CIC No.');
        setPostingBuzz(false);
        return;
      }
    }

    setPostingBuzz(true);
    try {
      const res = await fetch('/api/fest-mood/buzz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cicno: studentToUse?.cicno,
          content,
          is_anonymous: isAnonymous,
          target_aff_no: targetAffNo.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBuzzError(data.error || 'Could not post buzz.');
      } else {
        dispatchCheerBurst(undefined, undefined, 'story');
        if (data.pendingApproval) {
          setBuzzNotice('🎭 Anonymous shoutout sent to moderators for quick review!');
        } else if (data.buzz) {
          setBuzzList((prev) => [data.buzz, ...prev]);
        }
        setBuzzText('');
        setTargetAffNo('');
      }
    } catch {
      setBuzzError('Network error posting buzz.');
    } finally {
      setPostingBuzz(false);
    }
  };

  const handleLikeBuzz = async (
    buzzId: string,
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    dispatchCheerBurst(e.clientX, e.clientY, 'cheer');
    setBuzzList((prev) =>
      prev.map((b) =>
        b.id === buzzId ? { ...b, likes_count: b.likes_count + 1 } : b
      )
    );
    try {
      await fetch('/api/fest-mood/buzz', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ buzzId }),
      });
    } catch {
      // Optimistic like preserved
    }
  };

  const handleVotePoll = async (
    pollId: string,
    optionId: string,
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    if (votedPolls[pollId]) return;
    if (!verifiedStudent) {
      setAddStoryOpen(true);
      return;
    }

    dispatchCheerBurst(e.clientX, e.clientY, 'poll');
    setVotedPolls((prev) => ({ ...prev, [pollId]: optionId }));
    setPolls((prev) =>
      prev.map((p) => {
        if (p.id !== pollId) return p;
        return {
          ...p,
          totalVotes: p.totalVotes + 1,
          options: p.options.map((o) =>
            o.id === optionId ? { ...o, votes: o.votes + 1 } : o
          ),
        };
      })
    );

    try {
      await fetch('/api/fest-mood/polls/vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          poll_id: pollId,
          option_id: optionId,
          cicno: verifiedStudent.cicno,
        }),
      });
    } catch {
      // Ignore network errors
    }
  };

  const activeStoryGroups = storyGroups.filter((g) => g.stories.length > 0);

  return (
    <div className="relative min-h-screen bg-[#FAFAFA] text-[#0F172A] font-body pb-28 lg:pb-16">
      <GeometricAlabasterBackdrop />
      <CheerCanvasOverlay />

      {/* Pinned Top Light Header */}
      <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-xl border-b border-slate-200/80 shadow-[0_4px_20px_rgb(0,0,0,0.03)]">
        <FestiveHeaderVectorArt />
        <div className="relative z-10 max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onExitFestMood}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs font-bold text-slate-800 transition-all active:scale-95 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Official Site</span>
          </button>

          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-full bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center shadow-xs">
              <Zap className="w-4 h-4 text-amber-300 fill-amber-300" />
            </span>
            <span className="font-display font-extrabold text-xl tracking-tight text-slate-900">
              FEST <span className="text-emerald-600">MOOD</span>
            </span>
          </div>

          {verifiedStudent ? (
            <button
              type="button"
              onClick={() => {
                localStorage.removeItem(STORAGE_KEY);
                setVerifiedStudent(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800 cursor-pointer active:scale-95 transition-transform"
              title="Click to switch CIC No."
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>{verifiedStudent.cicno}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setAddStoryOpen(true)}
              className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 text-[11px] font-bold text-white shadow-xs cursor-pointer active:scale-95 transition-transform"
            >
              Verify CIC
            </button>
          )}
        </div>
      </header>

      <main className="relative z-10 max-w-7xl mx-auto px-4 pt-5">
        {!festMoodEnabled ? (
          <div className="my-16 max-w-lg mx-auto rounded-3xl bg-white border border-slate-200 p-8 text-center space-y-4 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
            <Zap className="w-10 h-10 text-amber-500 mx-auto" />
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-slate-900">
              Fest Mood is taking a quick break
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Our tech team has paused Fest Mood momentarily—check back soon or return to the official site!
            </p>
            <button
              type="button"
              onClick={onExitFestMood}
              className="px-5 py-2.5 rounded-full bg-emerald-600 text-white text-xs font-extrabold cursor-pointer active:scale-95 transition-transform"
            >
              ← Back to Official Site
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT SIDEBAR (Desktop): Live Stage Tracker + Quick Stats */}
            <aside className="hidden lg:block lg:col-span-3 space-y-4 sticky top-20">
              <div className="rounded-3xl bg-white border border-slate-200/80 p-4 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                    <Radio className="w-3.5 h-3.5 text-rose-500" />
                    Live Stage Tracker
                  </span>
                  <span className="text-[11px] text-slate-400">Auto-sync</span>
                </div>
                <LiveStageStrip variant="light" layout="vertical" />
              </div>

              <div className="rounded-3xl bg-white border border-slate-200/80 p-4 shadow-[0_8px_30px_rgb(0,0,0,0.04)] grid grid-cols-2 gap-3 text-center">
                <div className="rounded-2xl bg-emerald-50/80 p-3">
                  <p className="text-lg font-extrabold text-emerald-700 tabular-nums">
                    {activeStoryGroups.length}
                  </p>
                  <p className="text-[11px] font-semibold text-slate-600">Active Campuses</p>
                </div>
                <div className="rounded-2xl bg-amber-50/80 p-3">
                  <p className="text-lg font-extrabold text-amber-700 tabular-nums">
                    {buzzList.length}
                  </p>
                  <p className="text-[11px] font-semibold text-slate-600">Live Shoutouts</p>
                </div>
              </div>
            </aside>

            {/* CENTER COLUMN: Story Tray + Cheer Strip + Campus Buzz Feed */}
            <div className="lg:col-span-6 w-full max-w-xl mx-auto space-y-5">
              {/* Horizontal College Story Tray */}
              <section
                aria-label="College Stories"
                className="rounded-3xl bg-white border border-slate-200/80 p-4 shadow-[0_8px_30px_rgb(0,0,0,0.04)]"
              >
                <div className="flex items-center gap-4 overflow-x-auto pb-1 snap-x snap-mandatory">
                  {/* + Add Story Bubble */}
                  <button
                    type="button"
                    onClick={() => setAddStoryOpen(true)}
                    className="flex flex-col items-center gap-1.5 shrink-0 snap-start group cursor-pointer active:scale-95 transition-transform"
                  >
                    <div className="w-16 h-16 rounded-full p-[2.5px] bg-gradient-to-tr from-emerald-500 to-teal-400">
                      <div className="w-full h-full rounded-full bg-white ring-2 ring-white flex items-center justify-center group-hover:bg-emerald-50 transition-colors">
                        <Plus className="w-6 h-6 text-emerald-600" />
                      </div>
                    </div>
                    <span className="text-[11px] font-bold text-slate-700">
                      Add Story
                    </span>
                  </button>

                  {/* ⭐ Top Story Spotlight Ring */}
                  {topStory && (
                    <button
                      type="button"
                      onClick={() => setSpotlightOpen(true)}
                      className="flex flex-col items-center gap-1.5 shrink-0 snap-start group cursor-pointer hover:scale-105 active:scale-95 transition-transform"
                    >
                      <div className="relative w-16 h-16 rounded-full p-[3px] bg-gradient-to-tr from-amber-400 via-orange-500 to-yellow-400 shadow-md">
                        <div className="w-full h-full rounded-full ring-2 ring-white overflow-hidden">
                          <div
                            className="w-full h-full rounded-full flex flex-col items-center justify-center text-white font-extrabold"
                            style={{
                              background:
                                'linear-gradient(135deg, #D97706 0%, #F59E0B 100%)',
                            }}
                          >
                            <Star className="w-4 h-4 fill-white text-white mb-0.5" />
                            <span className="text-[9px] leading-none">
                              AFF-{topStory.aff_no}
                            </span>
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] font-bold text-amber-700">
                        ⭐ Top Story
                      </span>
                    </button>
                  )}

                  {/* College aff_no Story Rings */}
                  {storyGroups.map((group) => {
                    const activeIdx = activeStoryGroups.findIndex(
                      (ag) => ag.aff_no === group.aff_no
                    );
                    const streakDays = group.storyStreakDays ?? 0;
                    return (
                      <button
                        key={group.aff_no}
                        type="button"
                        disabled={!group.hasActiveStories}
                        onClick={() => {
                          if (activeIdx >= 0) setViewerGroupIndex(activeIdx);
                        }}
                        className={`relative flex flex-col items-center gap-1.5 shrink-0 snap-start transition-transform ${
                          group.hasActiveStories
                            ? 'cursor-pointer hover:scale-105 active:scale-95'
                            : 'opacity-50 cursor-default'
                        }`}
                      >
                        <div
                          className={`relative w-16 h-16 rounded-full p-[3px] ${
                            group.hasActiveStories
                              ? 'bg-gradient-to-tr from-amber-500 via-rose-500 to-emerald-500 shadow-sm'
                              : 'bg-slate-200'
                          }`}
                        >
                          <div className="w-full h-full rounded-full ring-2 ring-white overflow-hidden">
                            <div
                              className="w-full h-full rounded-full flex flex-col items-center justify-center text-white font-extrabold tracking-tight"
                              style={{
                                background: group.hasActiveStories
                                  ? getAffNoGradient(group.aff_no)
                                  : '#94A3B8',
                              }}
                            >
                              <span className="text-[8px] uppercase opacity-90 leading-none">
                                AFF
                              </span>
                              <span className="text-sm leading-tight">{group.aff_no}</span>
                            </div>
                          </div>
                          {group.hasActiveStories && streakDays >= 2 && (
                            <span className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-full bg-white border border-amber-300 text-[9px] font-extrabold text-amber-700 leading-none shadow-xs">
                              🔥 {streakDays}d
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-semibold text-slate-700 max-w-[68px] truncate">
                          {group.college_name.split(' ')[0]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Mobile View Switcher Views */}
              {mobileTab === 'stages' && (
                <div className="lg:hidden">
                  <LiveStageStrip variant="light" layout="vertical" />
                </div>
              )}

              {mobileTab === 'fan-cup' && (
                <div className="lg:hidden">
                  <FanCupLeaderboard
                    studentCicno={verifiedStudent?.cicno}
                    studentAffNo={verifiedStudent?.aff_no}
                    variant="light"
                  />
                </div>
              )}

              {mobileTab === 'feed' && (
                <>
                  {/* Mobile Live Stage Strip */}
                  <div className="lg:hidden">
                    <LiveStageStrip variant="light" />
                  </div>

                  {/* Live Stage Cheer Strip (Batched every 5s) */}
                  <section
                    aria-label="Live Stage Cheers"
                    className="rounded-3xl bg-white border border-slate-200/80 p-4 shadow-[0_8px_30px_rgb(0,0,0,0.04)]"
                  >
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-700">
                        <Flame className="w-3.5 h-3.5 text-orange-500" />
                        Live Stage Cheer Strip
                      </span>
                      <span className="text-[10px] text-slate-400">
                        Tap rapidly — synced every 5s
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                      {cheers.map((c) => (
                        <button
                          key={c.aff_no}
                          type="button"
                          onClick={(e) => handleTapCheer(c, e)}
                          className="shrink-0 min-h-[44px] flex items-center gap-2.5 px-3.5 py-2 rounded-2xl bg-slate-50 hover:bg-amber-50 border border-slate-200 hover:border-amber-300 active:scale-95 transition-all cursor-pointer"
                        >
                          <div className="text-left">
                            <div className="text-[11px] font-extrabold text-slate-900">
                              AFF-{c.aff_no}
                            </div>
                            <div className="text-[10px] text-slate-500 tabular-nums">
                              {c.cheer_count.toLocaleString()} cheers
                            </div>
                          </div>
                          <span className="px-2.5 py-1 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 text-[11px] font-bold text-white shadow-xs">
                            🔥 Cheer
                          </span>
                        </button>
                      ))}
                    </div>
                  </section>

                  {/* Daily Hype Prompt */}
                  {pinnedPrompt && (
                    <div className="rounded-2xl bg-gradient-to-r from-emerald-50 via-teal-50 to-amber-50 border border-emerald-200 px-4 py-3 flex items-center gap-2.5 text-xs shadow-xs">
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-600 text-white font-extrabold text-[10px] shrink-0">
                        PROMPT
                      </span>
                      <span className="font-semibold text-slate-800">{pinnedPrompt}</span>
                    </div>
                  )}

                  {/* Quick Campus Buzz Composer */}
                  <form
                    onSubmit={handlePostBuzz}
                    className="rounded-3xl bg-white border border-slate-200/80 p-4 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-3"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-bold text-slate-900">Drop a Campus Buzz</span>
                      <span className="tabular-nums">{buzzText.length}/180</span>
                    </div>
                    {!verifiedStudent && (
                      <input
                        type="text"
                        value={cicQuickInput}
                        onChange={(e) => setCicQuickInput(e.target.value)}
                        placeholder="Your CIC No. (e.g. WF2401)"
                        className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    )}
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={buzzText}
                        onChange={(e) => setBuzzText(e.target.value)}
                        maxLength={180}
                        placeholder="Share stage hype, shoutouts, or festival vibes..."
                        className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      <button
                        type="submit"
                        disabled={postingBuzz}
                        className="px-4 py-2.5 min-h-[44px] rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 active:scale-95 transition-transform shadow-xs"
                      >
                        {postingBuzz ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        <span>Post</span>
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-indigo-700 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={isAnonymous}
                          onChange={(e) => setIsAnonymous(e.target.checked)}
                          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>🎭 Post Anonymously</span>
                      </label>

                      {isAnonymous && (
                        <input
                          type="text"
                          value={targetAffNo}
                          onChange={(e) => setTargetAffNo(e.target.value)}
                          placeholder="Target AFF-No (optional)"
                          maxLength={12}
                          className="px-3 py-1.5 rounded-xl bg-indigo-50/70 border border-indigo-200 text-[11px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        />
                      )}
                    </div>
                    {isAnonymous && (
                      <p className="text-[11px] text-indigo-600">
                        Your name &amp; cicno stay hidden publicly, reviewed by moderators before appearing.
                      </p>
                    )}
                    {buzzNotice && (
                      <p className="text-xs text-emerald-700 font-semibold">{buzzNotice}</p>
                    )}
                    {buzzError && <p className="text-xs text-rose-600 font-medium">{buzzError}</p>}
                  </form>

                  {/* Filter Pills */}
                  <div className="flex items-center gap-2">
                    {[
                      { id: 'all', label: 'All Colleges' },
                      { id: 'my-college', label: 'My College' },
                      { id: 'top', label: 'Top Hyped 🔥' },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setFilter(tab.id as 'all' | 'my-college' | 'top')}
                        className={`px-4 py-2 rounded-full text-xs font-bold border transition-all active:scale-95 cursor-pointer ${
                          filter === tab.id
                            ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {/* Campus Buzz & Live Polls Feed */}
                  {loading ? (
                    <div className="py-16 flex flex-col items-center gap-2 text-xs text-slate-500">
                      <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
                      <span>Loading Campus Hub...</span>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {buzzList.map((post, idx) => {
                        const pollIndex = Math.floor(idx / 3);
                        const showPollAfter =
                          idx > 0 && (idx + 1) % 3 === 0 && polls[pollIndex];
                        const poll = showPollAfter ? polls[pollIndex] : null;

                        return (
                          <React.Fragment key={post.id}>
                            <motion.article
                              initial={{ opacity: 0, y: 16 }}
                              whileInView={{ opacity: 1, y: 0 }}
                              viewport={{ once: true, amount: 0.15 }}
                              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                              className={`rounded-3xl border p-4 sm:p-5 space-y-3 shadow-[0_8px_30px_rgb(0,0,0,0.04)] ${
                                post.is_anonymous
                                  ? 'bg-gradient-to-br from-indigo-50 via-purple-50/70 to-white border-indigo-200'
                                  : 'bg-white border-slate-200/80'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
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
                                    />
                                  )}
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                                        {post.is_anonymous
                                          ? '🎭 Anonymous Wafy Student'
                                          : post.student_name}
                                      </span>
                                      {!post.is_anonymous && (
                                        <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[10px] font-extrabold text-amber-800">
                                          AFF-{post.aff_no}
                                        </span>
                                      )}
                                      {post.is_anonymous && post.target_aff_no && (
                                        <span className="px-2 py-0.5 rounded-full bg-indigo-100 border border-indigo-200 text-[10px] font-bold text-indigo-800">
                                          Shoutout to AFF-{post.target_aff_no}
                                        </span>
                                      )}
                                      {post.is_pinned && (
                                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-700">
                                          📌 Pinned
                                        </span>
                                      )}
                                      {!post.is_anonymous && (
                                        <BadgePills badges={post.badges} compact />
                                      )}
                                    </div>
                                    <p className="text-[11px] text-slate-500 truncate">
                                      {post.is_anonymous ? 'Campus Whisper' : post.college_name} •{' '}
                                      {formatRelativeTime(post.created_at)}
                                    </p>
                                  </div>
                                </div>
                              </div>

                              <p className="text-sm text-slate-800 leading-relaxed">
                                {post.content}
                              </p>

                              <div className="flex items-center justify-between gap-4 pt-1">
                                <button
                                  type="button"
                                  onClick={(e) => handleLikeBuzz(post.id, e)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-50 hover:bg-rose-50 border border-slate-200/80 text-xs font-bold text-slate-600 hover:text-rose-600 transition-all active:scale-95 cursor-pointer"
                                >
                                  <Heart className="w-3.5 h-3.5" />
                                  <span className="tabular-nums">{post.likes_count}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    setSharePayload({
                                      cicno: post.cicno,
                                      student_name: post.student_name,
                                      college_name: post.college_name,
                                      aff_no: post.aff_no,
                                      drive_file_id: post.drive_file_id,
                                      badges: post.badges,
                                      quote: post.content,
                                      kind: 'buzz',
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-50 hover:bg-emerald-50 border border-slate-200/80 text-[11px] font-bold text-slate-700 hover:text-emerald-700 transition-all active:scale-95 cursor-pointer"
                                >
                                  <Share2 className="w-3 h-3 text-emerald-600" />
                                  <span>Share Card</span>
                                </button>
                              </div>
                            </motion.article>

                            {poll && (
                              <motion.div
                                initial={{ opacity: 0, y: 16 }}
                                whileInView={{ opacity: 1, y: 0 }}
                                viewport={{ once: true, amount: 0.15 }}
                                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                                className="rounded-3xl bg-gradient-to-br from-indigo-50 via-white to-amber-50/70 border border-indigo-200 p-5 space-y-3 shadow-[0_8px_30px_rgb(0,0,0,0.04)]"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-indigo-700">
                                    <BarChart3 className="w-3.5 h-3.5" />
                                    Live Match Prediction Poll
                                  </span>
                                  <span className="text-[11px] font-semibold text-slate-500">
                                    {poll.totalVotes} votes
                                  </span>
                                </div>
                                <h4 className="font-display font-bold text-lg text-slate-900">
                                  {poll.question}
                                </h4>
                                <div className="space-y-2">
                                  {poll.options.map((opt) => {
                                    const votedOption = votedPolls[poll.id];
                                    const pct =
                                      poll.totalVotes > 0
                                        ? Math.round((opt.votes / poll.totalVotes) * 100)
                                        : 0;
                                    const isSelected = votedOption === opt.id;
                                    return (
                                      <button
                                        key={opt.id}
                                        type="button"
                                        onClick={(e) => handleVotePoll(poll.id, opt.id, e)}
                                        className={`relative w-full text-left px-3.5 py-2.5 rounded-xl border overflow-hidden transition-all active:scale-[0.99] cursor-pointer ${
                                          isSelected
                                            ? 'border-indigo-500 bg-indigo-50'
                                            : 'border-slate-200 bg-white hover:bg-slate-50'
                                        }`}
                                      >
                                        {votedOption && (
                                          <div
                                            className="absolute inset-y-0 left-0 bg-indigo-500/15 transition-[width] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
                                            style={{ width: `${pct}%` }}
                                          />
                                        )}
                                        <div className="relative z-10 flex items-center justify-between text-xs font-bold text-slate-800">
                                          <span>{opt.label}</span>
                                          {votedOption && (
                                            <span className="tabular-nums text-indigo-700">
                                              {pct}%
                                            </span>
                                          )}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </motion.div>
                            )}
                          </React.Fragment>
                        );
                      })}

                      {hasMoreBuzz && nextCursor && (
                        <div className="pt-2 flex justify-center">
                          <button
                            type="button"
                            disabled={loadingMore}
                            onClick={async () => {
                              setLoadingMore(true);
                              await fetchFeed(filter, nextCursor);
                              setLoadingMore(false);
                            }}
                            className="px-5 py-2.5 rounded-full bg-white hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 shadow-xs active:scale-95 transition-all"
                          >
                            {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            <span>Load Older Buzz</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* RIGHT SIDEBAR (Desktop): College Fan Cup Top 10 + Active Poll */}
            <aside className="hidden lg:block lg:col-span-3 space-y-5 sticky top-20">
              <FanCupLeaderboard
                studentCicno={verifiedStudent?.cicno}
                studentAffNo={verifiedStudent?.aff_no}
                variant="light"
                limit={10}
              />

              {polls[0] && (
                <div className="rounded-3xl bg-white border border-slate-200/80 p-5 space-y-3 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-indigo-700">
                    <BarChart3 className="w-3.5 h-3.5" />
                    Featured Poll
                  </span>
                  <h4 className="font-display font-bold text-base text-slate-900">
                    {polls[0].question}
                  </h4>
                  <div className="space-y-1.5">
                    {polls[0].options.map((opt) => {
                      const votedOption = votedPolls[polls[0].id];
                      const pct =
                        polls[0].totalVotes > 0
                          ? Math.round((opt.votes / polls[0].totalVotes) * 100)
                          : 0;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={(e) => handleVotePoll(polls[0].id, opt.id, e)}
                          className="relative w-full text-left px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-indigo-50 overflow-hidden cursor-pointer"
                        >
                          {votedOption && (
                            <div
                              className="absolute inset-y-0 left-0 bg-indigo-500/15 transition-[width] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
                              style={{ width: `${pct}%` }}
                            />
                          )}
                          <div className="relative z-10 flex justify-between text-[11px] font-bold text-slate-800">
                            <span className="truncate pr-2">{opt.label}</span>
                            {votedOption && <span className="text-indigo-700">{pct}%</span>}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </aside>
          </div>
        )}
      </main>

      {/* Mobile Floating Glassmorphic Bottom Action Pill */}
      {festMoodEnabled && (
        <nav
          aria-label="Mobile Fest Mood navigation"
          className="lg:hidden fixed bottom-4 left-1/2 -translate-x-1/2 z-40 px-2 py-1.5 rounded-full bg-white/90 backdrop-blur-md shadow-lg border border-slate-200 flex items-center gap-1"
        >
          {[
            { id: 'feed', label: 'Feed', icon: Flame },
            { id: 'fan-cup', label: 'Fan Cup', icon: Trophy },
            { id: 'stages', label: 'Stages', icon: Radio },
          ].map((item) => {
            const Icon = item.icon;
            const activeItem = mobileTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setMobileTab(item.id as 'feed' | 'fan-cup' | 'stages')}
                className={`px-3.5 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer ${
                  activeItem
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setAddStoryOpen(true)}
            className="px-3.5 py-2 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-xs font-extrabold inline-flex items-center gap-1 shadow-xs active:scale-95 transition-transform cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Post</span>
          </button>
        </nav>
      )}

      {networkToast && (
        <div className="fixed bottom-20 lg:bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-slate-900 text-white text-xs font-semibold shadow-xl">
          {networkToast}
        </div>
      )}

      {/* Full-Screen Story Viewer */}
      {viewerGroupIndex !== null && (
        <StoryViewerModal
          groups={activeStoryGroups}
          initialGroupIndex={viewerGroupIndex}
          onClose={() => setViewerGroupIndex(null)}
          onShareStory={(story) => {
            setViewerGroupIndex(null);
            setSharePayload({
              cicno: story.cicno,
              student_name: story.student_name,
              college_name: story.college_name,
              aff_no: story.aff_no,
              drive_file_id: story.drive_file_id,
              badges: story.badges,
              quote: story.caption_or_text || 'Live at Wafy State Arts Fest 2026!',
              kind: 'story',
            });
          }}
          onReactionIncrement={(storyId, type) => {
            setStoryGroups((prev) =>
              prev.map((g) => ({
                ...g,
                stories: g.stories.map((s) =>
                  s.id === storyId
                    ? {
                        ...s,
                        reactions_fire:
                          type === 'fire' ? s.reactions_fire + 1 : s.reactions_fire,
                        reactions_clap:
                          type === 'clap' ? s.reactions_clap + 1 : s.reactions_clap,
                      }
                    : s
                ),
              }))
            );
          }}
        />
      )}

      {/* Spotlight Top Story Viewer */}
      {spotlightOpen && topStory && (
        <StoryViewerModal
          groups={[
            {
              aff_no: topStory.aff_no,
              college_name: topStory.college_name,
              hasActiveStories: true,
              latestStoryAt: topStory.created_at,
              stories: [topStory],
            },
          ]}
          initialGroupIndex={0}
          onClose={() => setSpotlightOpen(false)}
          onShareStory={(story) => {
            setSpotlightOpen(false);
            setSharePayload({
              cicno: story.cicno,
              student_name: story.student_name,
              college_name: story.college_name,
              aff_no: story.aff_no,
              drive_file_id: story.drive_file_id,
              badges: story.badges,
              quote: story.caption_or_text || 'Top Trending Story at Wafy Arts Fest 2026!',
              kind: 'story',
            });
          }}
          onReactionIncrement={(storyId, type) => {
            setTopStory((prev) =>
              prev && prev.id === storyId
                ? {
                    ...prev,
                    reactions_fire:
                      type === 'fire' ? prev.reactions_fire + 1 : prev.reactions_fire,
                    reactions_clap:
                      type === 'clap' ? prev.reactions_clap + 1 : prev.reactions_clap,
                  }
                : prev
            );
          }}
        />
      )}

      {/* WhatsApp Share Card Generator */}
      {sharePayload && (
        <ShareCardModal
          payload={sharePayload}
          onClose={() => setSharePayload(null)}
        />
      )}

      {/* Add Story Modal */}
      {addStoryOpen && (
        <AddStoryModal
          verifiedStudent={verifiedStudent}
          remainingQuota={remainingQuota}
          onVerified={handleStudentVerified}
          onStoryCreated={handleStoryCreated}
          onClose={() => setAddStoryOpen(false)}
        />
      )}
    </div>
  );
}
