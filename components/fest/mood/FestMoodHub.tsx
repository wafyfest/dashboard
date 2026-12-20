'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  Plus,
  Flame,
  Home,
  Trophy,
  FileText,
  Loader2,
  Sparkles,
  Clock,
  Crown,
} from 'lucide-react';
import {
  CollegeStoryGroup,
  CollegeStoryItem,
  MAX_DAILY_STORIES,
  StudentCacheRow,
  formatRelativeTime,
  getAffNoGradient,
} from '@/lib/festMoodUtils';
import { StoryViewerModal } from './StoryViewerModal';
import { AddStoryModal } from './AddStoryModal';
import { GeometricAlabasterBackdrop } from './FestiveVectorAccents';
import { ShareCardModal, ShareCardPayload } from '@/components/ShareCardModal';
import {
  CheerCanvasOverlay,
  dispatchCheerBurst,
} from '@/components/CheerCanvasOverlay';

interface FestMoodHubProps {
  active: boolean;
  onExitFestMood: () => void;
}

interface HighlightPost {
  id: string;
  image_url: string;
  caption?: string | null;
  created_at: string;
}

interface CompetitionParticipant {
  item_id: number;
  cic_no: string;
  chest_no: string;
  student_name: string;
  college_affl_no: number;
  college_name: string;
  cheer_count: number;
}

interface CompetitionEvent {
  item_id: number;
  item_name: string;
  item_code: string;
  category: string;
  stage_number: number | null;
  starting: string;
  ending: string | null;
  fest_day: string;
  status: 'ON_GOING' | 'ENDED';
  participants: CompetitionParticipant[];
}

interface StandingRow extends CompetitionParticipant {
  item_name: string;
}

type BottomTab = 'home' | 'competition' | 'results';

const STUDENT_STORAGE_KEY = 'wafy_fest_mood_student';
const SEEN_STORIES_KEY = 'wafy_fest_mood_seen_stories_v1';

export function FestMoodHub({ active, onExitFestMood }: FestMoodHubProps) {
  const [bottomTab, setBottomTab] = useState<BottomTab>('home');
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [loadingHome, setLoadingHome] = useState(false);
  const [loadingComp, setLoadingComp] = useState(false);

  const [festMoodEnabled, setFestMoodEnabled] = useState(true);
  const [storyGroups, setStoryGroups] = useState<CollegeStoryGroup[]>([]);
  const [highlights, setHighlights] = useState<HighlightPost[]>([]);
  const [seenStoryIds, setSeenStoryIds] = useState<Set<string>>(new Set());

  // Competition & Results state
  const [ongoingEvents, setOngoingEvents] = useState<CompetitionEvent[]>([]);
  const [finishedEvents, setFinishedEvents] = useState<CompetitionEvent[]>([]);
  const [standing, setStanding] = useState<StandingRow[]>([]);
  const [resultsDayFilter, setResultsDayFilter] = useState<'all' | '2026-12-21' | '2026-12-22'>('all');

  // 5-second cheer cooldown & sprouting feedback
  const [cheerCooldownSec, setCheerCooldownSec] = useState(0);
  const [sproutingKey, setSproutingKey] = useState<string | null>(null);

  // Student & Modals
  const [verifiedStudent, setVerifiedStudent] = useState<StudentCacheRow | null>(null);
  const [remainingQuota, setRemainingQuota] = useState(MAX_DAILY_STORIES);
  const [viewerGroupIndex, setViewerGroupIndex] = useState<number | null>(null);
  const [addStoryOpen, setAddStoryOpen] = useState(false);
  const [sharePayload, setSharePayload] = useState<ShareCardPayload | null>(null);

  // Load saved student & seen stories from browser localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STUDENT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StudentCacheRow;
        if (parsed?.cicno) setVerifiedStudent(parsed);
      }
      const seenRaw = localStorage.getItem(SEEN_STORIES_KEY);
      if (seenRaw) {
        const arr = JSON.parse(seenRaw) as string[];
        if (Array.isArray(arr)) setSeenStoryIds(new Set(arr));
      }
    } catch {
      // Ignore malformed storage
    }
  }, []);

  // 5-second cheer cooldown ticker
  useEffect(() => {
    if (cheerCooldownSec <= 0) return;
    const id = setInterval(() => {
      setCheerCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [cheerCooldownSec]);

  const markStorySeen = useCallback((storyId: string) => {
    setSeenStoryIds((prev) => {
      if (prev.has(storyId)) return prev;
      const next = new Set(prev);
      next.add(storyId);
      try {
        localStorage.setItem(
          SEEN_STORIES_KEY,
          JSON.stringify(Array.from(next).slice(-500))
        );
      } catch {
        // Ignore storage quota issues
      }
      return next;
    });
  }, []);

  const loadHomeData = useCallback(async () => {
    setLoadingHome(true);
    try {
      const [storiesRes, highlightsRes] = await Promise.all([
        fetch('/api/stories'),
        fetch('/api/fest-mood/highlights'),
      ]);
      if (storiesRes.ok) {
        const d = await storiesRes.json();
        setStoryGroups(d.groups || []);
        if (typeof d.festMoodEnabled === 'boolean') {
          setFestMoodEnabled(d.festMoodEnabled);
        }
      }
      if (highlightsRes.ok) {
        const h = await highlightsRes.json();
        setHighlights(h.highlights || []);
      }
    } finally {
      setLoadingHome(false);
    }
  }, []);

  const loadCompetitionData = useCallback(async () => {
    setLoadingComp(true);
    try {
      const res = await fetch('/api/fest-mood/live-competition');
      if (res.ok) {
        const data = await res.json();
        setOngoingEvents(data.ongoingEvents || []);
        setFinishedEvents(data.finishedEvents || []);
        setStanding(data.standing || []);
      }
    } finally {
      setLoadingComp(false);
    }
  }, []);

  useEffect(() => {
    if (!active || hasLoadedOnce) return;
    setHasLoadedOnce(true);
    loadHomeData();
    loadCompetitionData();
  }, [active, hasLoadedOnce, loadHomeData, loadCompetitionData]);

  // Refresh competition data when switching to Fan Standing or Cheer Results
  useEffect(() => {
    if (!active || !hasLoadedOnce) return;
    if (bottomTab === 'competition' || bottomTab === 'results') {
      loadCompetitionData();
    }
  }, [bottomTab, active, hasLoadedOnce, loadCompetitionData]);

  // Sort active story groups: unseen first, seen after
  const activeStoryGroups = useMemo(() => {
    const withStories = storyGroups.filter((g) => g.stories.length > 0);
    return [...withStories].sort((a, b) => {
      const aUnseen = a.stories.some((s) => !seenStoryIds.has(s.id));
      const bUnseen = b.stories.some((s) => !seenStoryIds.has(s.id));
      if (aUnseen === bUnseen) return 0;
      return aUnseen ? -1 : 1;
    });
  }, [storyGroups, seenStoryIds]);

  const handleCheerParticipant = async (
    participant: CompetitionParticipant,
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    if (cheerCooldownSec > 0) return;

    const rect = e.currentTarget.getBoundingClientRect();
    dispatchCheerBurst(rect.left + rect.width / 2, rect.top + rect.height / 2);

    const key = `${participant.item_id}:${participant.cic_no}`;
    setSproutingKey(key);
    setTimeout(() => setSproutingKey(null), 900);

    // Enforce 5-second cooldown
    setCheerCooldownSec(5);

    // Optimistic update in ongoingEvents and standing
    setOngoingEvents((prev) =>
      prev.map((ev) => {
        if (ev.item_id !== participant.item_id) return ev;
        return {
          ...ev,
          participants: ev.participants.map((p) =>
            p.cic_no === participant.cic_no
              ? { ...p, cheer_count: p.cheer_count + 1 }
              : p
          ),
        };
      })
    );

    setStanding((prev) => {
      const exists = prev.some(
        (s) => s.item_id === participant.item_id && s.cic_no === participant.cic_no
      );
      const updated = exists
        ? prev.map((s) =>
            s.item_id === participant.item_id && s.cic_no === participant.cic_no
              ? { ...s, cheer_count: s.cheer_count + 1 }
              : s
          )
        : prev;
      return [...updated].sort((a, b) => b.cheer_count - a.cheer_count);
    });

    try {
      await fetch('/api/fest-mood/participant-cheer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          item_id: participant.item_id,
          cic_no: participant.cic_no,
          chest_no: participant.chest_no,
          student_name: participant.student_name,
          college_affl_no: participant.college_affl_no,
          college_name: participant.college_name,
        }),
      });
    } catch {
      // Ignore transient offline error
    }
  };

  const filteredFinishedEvents = useMemo(() => {
    if (resultsDayFilter === 'all') return finishedEvents;
    return finishedEvents.filter((ev) => ev.fest_day === resultsDayFilter);
  }, [finishedEvents, resultsDayFilter]);

  const isFanMode = bottomTab === 'competition';

  return (
    <div
      className={`min-h-screen relative overflow-x-hidden pb-24 transition-colors duration-500 ${
        isFanMode
          ? 'bg-slate-950 text-white'
          : 'bg-slate-50 text-slate-900'
      }`}
    >
      {!isFanMode && <GeometricAlabasterBackdrop />}
      <CheerCanvasOverlay />

      {/* Top Sticky Bar — Identical on Mobile & Laptop */}
      <header
        className={`sticky top-0 z-30 backdrop-blur-md border-b transition-colors duration-300 ${
          isFanMode
            ? 'bg-slate-950/90 border-slate-800 text-white'
            : 'bg-white/90 border-slate-200 text-slate-900'
        }`}
      >
        <div className="max-w-lg mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onExitFestMood}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold cursor-pointer ${
              isFanMode
                ? 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Official Site</span>
          </button>

          <div className="flex items-center gap-1.5">
            <span
              className={`font-display font-extrabold text-sm tracking-wide ${
                isFanMode ? 'text-amber-400' : 'text-emerald-700'
              }`}
            >
              {isFanMode ? 'FAN MOOD • LIVE' : 'FEST MOOD'}
            </span>
          </div>

          <div className="w-20 flex justify-end">
            {isFanMode && cheerCooldownSec > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[11px] font-extrabold tabular-nums">
                <Clock className="w-3 h-3" />
                {cheerCooldownSec}s
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Main Single-Column Instagram-Style Container (Same on Mobile & Laptop) */}
      <main className="relative z-10 max-w-lg mx-auto px-4 pt-4">
        {!festMoodEnabled ? (
          <div className="rounded-3xl bg-white border border-slate-200 p-8 text-center mt-8">
            <p className="font-bold text-base text-slate-900">
              Fest Mood is taking a quick break
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Check back soon for live stories &amp; highlights!
            </p>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            {/* TAB 1: HOME (Stories + Fest Committee Highlights) */}
            {bottomTab === 'home' && (
              <motion.div
                key="tab-home"
                initial={{ opacity: 0, rotateX: -10 }}
                animate={{ opacity: 1, rotateX: 0 }}
                exit={{ opacity: 0, rotateX: 10 }}
                transition={{ duration: 0.3 }}
                className="space-y-5"
              >
                {/* Horizontal Story Tray */}
                <section className="rounded-3xl bg-white border border-slate-200 p-3.5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
                  <div className="flex items-center gap-3.5 overflow-x-auto pb-1 snap-x snap-mandatory">
                    {/* + Add Story */}
                    <button
                      type="button"
                      onClick={() => setAddStoryOpen(true)}
                      className="flex flex-col items-center gap-1.5 shrink-0 snap-start cursor-pointer group"
                    >
                      <div className="w-16 h-16 rounded-full bg-emerald-50 border-2 border-dashed border-emerald-400 flex items-center justify-center group-active:scale-95 transition-transform">
                        <Plus className="w-6 h-6 text-emerald-600" />
                      </div>
                      <span className="text-[11px] font-semibold text-slate-600">
                        Add Story
                      </span>
                    </button>

                    {activeStoryGroups.map((group, idx) => {
                      const hasUnseen = group.stories.some(
                        (s) => !seenStoryIds.has(s.id)
                      );
                      return (
                        <button
                          key={group.aff_no}
                          type="button"
                          onClick={() => setViewerGroupIndex(idx)}
                          className="flex flex-col items-center gap-1.5 shrink-0 snap-start cursor-pointer group"
                        >
                          <div
                            className={`p-[3px] rounded-full transition-transform group-active:scale-95 ${
                              hasUnseen
                                ? 'bg-gradient-to-tr from-amber-500 via-rose-500 to-emerald-500'
                                : 'bg-slate-200'
                            }`}
                          >
                            <div
                              className={`w-[58px] h-[58px] rounded-full ring-2 ring-white bg-gradient-to-br ${getAffNoGradient(
                                group.aff_no
                              )} flex flex-col items-center justify-center text-white ${
                                !hasUnseen ? 'opacity-70' : ''
                              }`}
                            >
                              <span className="text-[9px] uppercase tracking-wider opacity-85">
                                AFF
                              </span>
                              <span className="font-display text-sm font-extrabold leading-none">
                                {group.aff_no}
                              </span>
                            </div>
                          </div>
                          <span
                            className={`text-[11px] max-w-[68px] truncate ${
                              hasUnseen
                                ? 'font-bold text-slate-900'
                                : 'font-medium text-slate-400'
                            }`}
                          >
                            {group.college_name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Fest Committee Highlights Feed (Latest -> Oldest) */}
                <section className="space-y-4">
                  <div className="flex items-center justify-between px-1">
                    <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-amber-500" />
                      <span>Fest Highlights</span>
                    </h2>
                    <span className="text-[11px] text-slate-400 font-medium">
                      Latest First
                    </span>
                  </div>

                  {loadingHome ? (
                    <div className="py-12 flex justify-center">
                      <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
                    </div>
                  ) : highlights.length === 0 ? (
                    <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center text-xs text-slate-500">
                      No fest highlights uploaded yet.
                    </div>
                  ) : (
                    <div className="space-y-5">
                      {highlights.map((post) => (
                        <article
                          key={post.id}
                          className="rounded-3xl bg-white border border-slate-200 overflow-hidden shadow-[0_8px_30px_rgb(0,0,0,0.04)]"
                        >
                          <div className="px-4 py-3 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-emerald-600 to-amber-500 text-white text-[10px] font-extrabold flex items-center justify-center">
                                WF
                              </div>
                              <div>
                                <p className="text-xs font-bold text-slate-900">
                                  Wafy Fest Committee
                                </p>
                                <p className="text-[10px] text-slate-400">
                                  Official Highlight
                                </p>
                              </div>
                            </div>
                            <span className="text-[11px] text-slate-400">
                              {formatRelativeTime(post.created_at)}
                            </span>
                          </div>

                          <img
                            src={post.image_url}
                            alt={post.caption || 'Fest highlight'}
                            loading="lazy"
                            decoding="async"
                            className="w-full max-h-[520px] object-cover bg-slate-100"
                          />

                          {post.caption && (
                            <div className="px-4 py-3 text-xs sm:text-sm text-slate-800 leading-relaxed">
                              <span className="font-bold mr-1.5">Wafy Fest</span>
                              {post.caption}
                            </div>
                          )}
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              </motion.div>
            )}

            {/* TAB 2: FAN COMPETITION MODE (Upside-Down Flip -> Ongoing Programmes & Standing at Bottom) */}
            {bottomTab === 'competition' && (
              <motion.div
                key="tab-competition"
                initial={{ opacity: 0, rotateX: 180, scale: 0.96 }}
                animate={{ opacity: 1, rotateX: 0, scale: 1 }}
                exit={{ opacity: 0, rotateX: -180, scale: 0.96 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-6"
              >
                {loadingComp ? (
                  <div className="py-16 flex justify-center">
                    <Loader2 className="w-7 h-7 animate-spin text-amber-400" />
                  </div>
                ) : ongoingEvents.length === 0 ? (
                  <div className="rounded-3xl bg-slate-900 border border-slate-800 p-10 text-center space-y-2">
                    <Trophy className="w-8 h-8 text-slate-600 mx-auto" />
                    <p className="text-sm font-bold text-slate-200">
                      No programme is currently ongoing
                    </p>
                    <p className="text-xs text-slate-400">
                      Live participant cheering appears here as soon as a stage programme starts.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Ongoing Programmes & Participants */}
                    <div className="space-y-4">
                      {ongoingEvents.map((ev) => (
                        <section
                          key={ev.item_id}
                          className="rounded-3xl bg-slate-900 border border-slate-800 p-4 space-y-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-[10px] font-extrabold">
                                  <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-ping" />
                                  LIVE ON STAGE
                                </span>
                                {ev.stage_number && (
                                  <span className="text-[11px] font-bold text-amber-400">
                                    Stage {ev.stage_number}
                                  </span>
                                )}
                              </div>
                              <h3 className="font-display font-bold text-base text-white mt-1">
                                {ev.item_name}
                              </h3>
                              {ev.category && (
                                <p className="text-[11px] text-slate-400">
                                  {ev.category}
                                </p>
                              )}
                            </div>
                          </div>

                          {ev.participants.length === 0 ? (
                            <p className="text-xs text-slate-400 py-2">
                              No registered participants found for this event.
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {ev.participants.map((p) => {
                                const pKey = `${p.item_id}:${p.cic_no}`;
                                const isSprouting = sproutingKey === pKey;
                                return (
                                  <div
                                    key={pKey}
                                    className="relative rounded-2xl bg-slate-800/80 border border-slate-700/80 px-3.5 py-2.5 flex items-center justify-between gap-3"
                                  >
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2">
                                        <span className="px-2 py-0.5 rounded-lg bg-amber-500/20 text-amber-300 text-[11px] font-extrabold shrink-0">
                                          #{p.chest_no}
                                        </span>
                                        <p className="text-xs sm:text-sm font-bold text-white truncate">
                                          {p.student_name}
                                        </p>
                                      </div>
                                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                                        {p.college_name}
                                      </p>
                                    </div>

                                    <div className="relative shrink-0">
                                      {isSprouting && (
                                        <motion.span
                                          initial={{ opacity: 1, y: 0, scale: 0.8 }}
                                          animate={{ opacity: 0, y: -36, scale: 1.4 }}
                                          transition={{ duration: 0.75 }}
                                          className="pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 text-base font-extrabold text-amber-400"
                                        >
                                          🔥+1
                                        </motion.span>
                                      )}
                                      <button
                                        type="button"
                                        disabled={cheerCooldownSec > 0}
                                        onClick={(e) => handleCheerParticipant(p, e)}
                                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all active:scale-95 cursor-pointer ${
                                          cheerCooldownSec > 0
                                            ? 'bg-slate-700 text-slate-400 cursor-not-allowed'
                                            : 'bg-gradient-to-r from-amber-500 to-rose-500 text-white shadow-md hover:brightness-110'
                                        }`}
                                      >
                                        <Flame className="w-3.5 h-3.5" />
                                        <span className="tabular-nums">
                                          {cheerCooldownSec > 0
                                            ? `${cheerCooldownSec}s`
                                            : p.cheer_count}
                                        </span>
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </section>
                      ))}
                    </div>

                    {/* Fan Competition Standing (Shown at Bottom) */}
                    <section className="rounded-3xl bg-slate-900 border border-amber-500/30 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="font-display font-bold text-sm text-amber-400 flex items-center gap-1.5">
                          <Trophy className="w-4 h-4" />
                          <span>Fan Competition Standing</span>
                        </h3>
                        <span className="text-[11px] text-slate-400">Live Cheers</span>
                      </div>

                      {standing.length === 0 ? (
                        <p className="text-xs text-slate-400">No cheers yet.</p>
                      ) : (
                        <div className="space-y-2">
                          {standing.slice(0, 10).map((row, idx) => (
                            <div
                              key={`${row.item_id}:${row.cic_no}`}
                              className="flex items-center justify-between gap-2 rounded-2xl bg-slate-800/60 px-3 py-2 text-xs"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-extrabold shrink-0 ${
                                    idx === 0
                                      ? 'bg-amber-400 text-black'
                                      : idx === 1
                                      ? 'bg-slate-300 text-black'
                                      : idx === 2
                                      ? 'bg-amber-700 text-white'
                                      : 'bg-slate-700 text-slate-300'
                                  }`}
                                >
                                  {idx + 1}
                                </span>
                                <div className="min-w-0">
                                  <p className="font-bold text-white truncate">
                                    #{row.chest_no} • {row.student_name}
                                  </p>
                                  <p className="text-[10px] text-slate-400 truncate">
                                    {row.college_name} • {row.item_name}
                                  </p>
                                </div>
                              </div>
                              <span className="font-extrabold text-amber-400 tabular-nums shrink-0">
                                🔥 {row.cheer_count}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  </>
                )}
              </motion.div>
            )}

            {/* TAB 3: CHEER RESULTS OF FINISHED EVENTS (DAY 21 & DAY 22) */}
            {bottomTab === 'results' && (
              <motion.div
                key="tab-results"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.25 }}
                className="space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display font-bold text-base text-slate-900">
                    Finished Event Cheer Results
                  </h2>
                  <div className="flex gap-1.5">
                    {[
                      { id: 'all', label: 'All' },
                      { id: '2026-12-21', label: '21 Dec' },
                      { id: '2026-12-22', label: '22 Dec' },
                    ].map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() =>
                          setResultsDayFilter(
                            d.id as 'all' | '2026-12-21' | '2026-12-22'
                          )
                        }
                        className={`px-3 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                          resultsDayFilter === d.id
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white text-slate-600 border-slate-200'
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>

                {loadingComp ? (
                  <div className="py-14 flex justify-center">
                    <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
                  </div>
                ) : filteredFinishedEvents.length === 0 ? (
                  <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center text-xs text-slate-500">
                    No finished events with cheer results yet.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredFinishedEvents.map((ev) => {
                      const topCheered = ev.participants.slice(0, 5);
                      return (
                        <section
                          key={ev.item_id}
                          className="rounded-3xl bg-white border border-slate-200 p-4 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="inline-block px-2 py-0.5 rounded-full bg-slate-100 text-[10px] font-bold text-slate-600">
                                {ev.fest_day === '2026-12-21' ? 'Day 1 • 21 Dec' : 'Day 2 • 22 Dec'}
                              </span>
                              <h3 className="font-display font-bold text-sm sm:text-base text-slate-900 mt-1">
                                {ev.item_name}
                              </h3>
                            </div>
                          </div>

                          {topCheered.length === 0 ? (
                            <p className="text-xs text-slate-400">No participants.</p>
                          ) : (
                            <div className="space-y-2">
                              {topCheered.map((p, idx) => (
                                <div
                                  key={`${ev.item_id}:${p.cic_no}`}
                                  className={`rounded-2xl px-3 py-2 flex items-center justify-between gap-2 text-xs border ${
                                    idx === 0 && p.cheer_count > 0
                                      ? 'bg-amber-50 border-amber-200'
                                      : 'bg-slate-50 border-slate-100'
                                  }`}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    {idx === 0 && p.cheer_count > 0 ? (
                                      <Crown className="w-4 h-4 text-amber-500 shrink-0" />
                                    ) : (
                                      <span className="w-4 text-center font-bold text-slate-400 shrink-0">
                                        {idx + 1}
                                      </span>
                                    )}
                                    <div className="min-w-0">
                                      <p className="font-bold text-slate-900 truncate">
                                        #{p.chest_no} • {p.student_name}
                                      </p>
                                      <p className="text-[10px] text-slate-500 truncate">
                                        {p.college_name}
                                      </p>
                                    </div>
                                  </div>
                                  <span className="font-extrabold text-amber-600 tabular-nums shrink-0">
                                    🔥 {p.cheer_count}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </section>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </main>

      {/* Instagram-Style Fixed 3-Tab Bottom Navbar (Shown on Both Mobile & Laptop) */}
      <nav
        className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-sm rounded-full backdrop-blur-md border px-4 py-2 flex items-center justify-around shadow-xl transition-colors ${
          isFanMode
            ? 'bg-slate-900/95 border-slate-700 text-slate-300'
            : 'bg-white/95 border-slate-200 text-slate-600'
        }`}
      >
        <button
          type="button"
          onClick={() => setBottomTab('home')}
          aria-label="Home"
          className={`flex flex-col items-center gap-0.5 px-4 py-1.5 rounded-full cursor-pointer transition-all ${
            bottomTab === 'home'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'hover:opacity-80'
          }`}
        >
          <Home className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => setBottomTab('competition')}
          aria-label="Fan Competition Standing"
          className={`flex flex-col items-center gap-0.5 px-4 py-1.5 rounded-full cursor-pointer transition-all ${
            bottomTab === 'competition'
              ? 'bg-gradient-to-r from-amber-500 to-rose-500 text-white shadow-xs'
              : 'hover:opacity-80'
          }`}
        >
          <Trophy className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => setBottomTab('results')}
          aria-label="Finished Event Cheer Results"
          className={`flex flex-col items-center gap-0.5 px-4 py-1.5 rounded-full cursor-pointer transition-all ${
            bottomTab === 'results'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'hover:opacity-80'
          }`}
        >
          <FileText className="w-5 h-5" />
        </button>
      </nav>

      {/* Story Viewer Modal */}
      {viewerGroupIndex !== null && activeStoryGroups.length > 0 && (
        <StoryViewerModal
          groups={activeStoryGroups}
          initialGroupIndex={viewerGroupIndex}
          onClose={() => setViewerGroupIndex(null)}
          onStoryView={markStorySeen}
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
          onShareStory={(story: CollegeStoryItem) => {
            setViewerGroupIndex(null);
            setSharePayload({
              kind: 'story',
              student_name: story.student_name,
              aff_no: story.aff_no,
              college_name: story.college_name,
              cicno: story.cicno,
              drive_file_id: story.drive_file_id,
              quote: story.caption_or_text || 'Live from Wafy State Arts Fest 2026!',
              badges: story.badges,
            });
          }}
        />
      )}

      {/* Add Story Modal */}
      {addStoryOpen && (
        <AddStoryModal
          verifiedStudent={verifiedStudent}
          remainingQuota={remainingQuota}
          onVerified={(student, quotaLeft) => {
            setVerifiedStudent(student);
            setRemainingQuota(quotaLeft);
          }}
          onClose={() => setAddStoryOpen(false)}
          onStoryCreated={(newStory, quotaLeft) => {
            setRemainingQuota(quotaLeft);
            setAddStoryOpen(false);
            setStoryGroups((prev) => {
              const existingIdx = prev.findIndex((g) => g.aff_no === newStory.aff_no);
              if (existingIdx >= 0) {
                const updated = [...prev];
                updated[existingIdx] = {
                  ...updated[existingIdx],
                  stories: [newStory, ...updated[existingIdx].stories],
                };
                return updated;
              }
              return [
                {
                  aff_no: newStory.aff_no,
                  college_name: newStory.college_name,
                  stories: [newStory],
                  hasActiveStories: true,
                  latestStoryAt: newStory.created_at,
                },
                ...prev,
              ];
            });
          }}
        />
      )}

      {sharePayload && (
        <ShareCardModal
          payload={sharePayload}
          onClose={() => setSharePayload(null)}
        />
      )}
    </div>
  );
}
