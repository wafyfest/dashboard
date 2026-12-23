'use client';

import React, { useMemo, useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Radio,
  FileText,
  ExternalLink,
  Award,
  Building2,
  Trophy,
  Star,
  Medal,
  ArrowUpRight,
  Clock,
  MapPin,
  Bell,
  Calendar,
  ChevronLeft,
  ChevronRight,
  X,
  GraduationCap,
  Zap,
} from 'lucide-react';
import { StudentTab } from '@/components/roles/StudentView';
import type { PointTableMode } from '@/lib/utils/championshipStandings';
import { Announcement, Schedule } from '@/lib/types/fest';
import { getEffectiveScheduleStatus, useCurrentTimeMs } from '@/lib/utils/scheduleStatus';
import { FestMoodHub } from '@/components/fest/mood/FestMoodHub';

interface NotableStarWin {
  itemName: string;
  rank: number;
  points: number;
  grade?: string;
  prize: string;
}

interface EnrichedNotableStar {
  student: any;
  points: number;
  golds: number;
  silvers: number;
  bronzes: number;
  collegeName?: string;
  collegeShort?: string;
  topWins?: NotableStarWin[];
}

interface StudentDashboardTabProps {
  onNavigateTab: (tab: StudentTab) => void;
  onSelectCollege?: (collegeCode: string) => void;
  rulebookUrl?: string | null;
  studentCollege: any;
  myCollegeResults: any[];
  notableStars: EnrichedNotableStar[];
  isLoadingNotableStars?: boolean;
  topCollegesDisplay: {
    list: any[];
    isLocked?: boolean;
    tableMode?: PointTableMode;
  };
  userAfflNo?: number;
  publishedResults: any[];
  displayedLatestResults: any[];
  resultsDisplayCount: number;
  setResultsDisplayCount: React.Dispatch<React.SetStateAction<number>>;
  studentSchedules: Schedule[];
  allSchedules: Schedule[];
  announcements: Announcement[];
  isScheduleLocked: boolean;
  isLoggedIn: boolean;
  myWinCount?: number;
  myTotalPoints?: number;
  myResults?: any[];
}

function getResultParticipantLabel(res: any): string {
  const isGroup = res?.item?.point_type === 'group' || res?.item?.item_type === 'Group';
  if (isGroup) {
    return res?.college?.short_name || res?.college?.name
      ? `${res.college.short_name || res.college.name} Team`
      : 'Group Team';
  }
  const name = res?.student?.full_name || res?.student?.name;
  if (name && String(name).trim()) return String(name).trim();
  return res?.chest_no ? `Chest ${res.chest_no}` : 'Participant';
}

function RankBadge({ rank }: { rank: number | null | undefined }) {
  if (rank === 1) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md font-mono font-bold text-[11px] bg-[var(--sp-gold-soft)] text-[var(--sp-gold-text)] border border-[var(--sp-gold)]/40">
        1st
      </span>
    );
  }
  if (rank === 2) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md font-mono font-bold text-[11px] bg-neutral-500/15 text-[var(--sp-ink)] border border-neutral-500/30">
        2nd
      </span>
    );
  }
  if (rank === 3) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md font-mono font-bold text-[11px] bg-orange-500/12 text-orange-700 dark:text-orange-300 border border-orange-500/25">
        3rd
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-md font-mono font-semibold text-[11px] bg-[var(--sp-subtle)] text-[var(--text-secondary)] border border-[var(--sp-border)]">
      Merit
    </span>
  );
}

function MedalTally({ gold, silver, bronze }: { gold: number; silver: number; bronze: number }) {
  return (
    <div className="inline-flex items-center gap-2 font-mono text-[11px] tabular-nums">
      <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]" title="First Prizes">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
        {gold}
      </span>
      <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]" title="Second Prizes">
        <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
        {silver}
      </span>
      <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]" title="Third Prizes">
        <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
        {bronze}
      </span>
    </div>
  );
}

function formatCountdownLabel(startTimeMs: number, nowMs: number, isLive: boolean): string {
  if (isLive) return 'On Stage Now';
  const diffMin = Math.round((startTimeMs - nowMs) / 60000);
  if (diffMin <= 0) return 'Starting Soon';
  if (diffMin < 60) return `Starts in ${diffMin}m`;
  const hrs = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  return mins > 0 ? `In ${hrs}h ${mins}m` : `In ${hrs}h`;
}

function buildPhotoCandidates(
  cic?: string | number | null,
  _chestNo?: string | null,
  photoUrl?: string | null
): string[] {
  const list: string[] = [];
  const cicStr = cic != null ? String(cic).trim() : '';
  if (cicStr) {
    list.push(`/api/student-photo?cic=${encodeURIComponent(cicStr)}`);
  }
  if (photoUrl) {
    list.push(photoUrl);
  }
  return list;
}

function StarAvatar({
  cic,
  chestNo,
  photoUrl,
  name,
}: {
  cic?: string | number | null;
  chestNo?: string | null;
  photoUrl?: string | null;
  name: string;
}) {
  const candidatesKey = `${cic ?? ''}|${chestNo ?? ''}|${photoUrl ?? ''}`;
  const candidates = useMemo(
    () => buildPhotoCandidates(cic, chestNo, photoUrl),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [candidatesKey]
  );
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    setIdx(0);
  }, [candidatesKey]);

  const src = candidates[idx] || null;
  if (src) {
    return (
      <img
        key={src}
        src={src}
        alt={name}
        className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-cover border-2 border-[#FFD23F]/60 shadow-md shrink-0"
        onError={() => setIdx(prev => prev + 1)}
      />
    );
  }
  return (
    <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white/10 border-2 border-[#FFD23F]/40 flex items-center justify-center text-[#FFD23F] shrink-0">
      <GraduationCap className="w-6 h-6" />
    </div>
  );
}

const NOTABLE_STAR_GRADIENTS = [
  'linear-gradient(168deg, rgb(35, 18, 9) 8%, rgb(86, 50, 25) 48%, rgb(26, 13, 6) 92%)',
  'linear-gradient(168deg, rgb(192, 88, 0) 8%, rgb(180, 111, 33) 54%, rgb(113, 54, 0) 92%)',
  'linear-gradient(168deg, rgb(14, 31, 24) 8%, rgb(30, 66, 52) 54%, rgb(10, 23, 17) 92%)',
  'linear-gradient(168deg, rgb(21, 25, 51) 8%, rgb(41, 52, 98) 54%, rgb(13, 16, 36) 92%)',
  'linear-gradient(168deg, rgb(56, 16, 22) 8%, rgb(105, 30, 41) 54%, rgb(36, 9, 13) 92%)',
];

function StarPortrait({
  cic,
  chestNo,
  photoUrl,
  name,
}: {
  cic?: string | number | null;
  chestNo?: string | null;
  photoUrl?: string | null;
  name: string;
}) {
  const candidatesKey = `${cic ?? ''}|${chestNo ?? ''}|${photoUrl ?? ''}`;
  const candidates = useMemo(
    () => buildPhotoCandidates(cic, chestNo, photoUrl),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [candidatesKey]
  );
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    setIdx(0);
  }, [candidatesKey]);

  const src = candidates[idx] || null;
  return (
    <div className="w-[87px] h-[112px] rounded-[18px] bg-black/20 border border-white/15 overflow-hidden flex items-center justify-center shrink-0">
      {src ? (
        <img
          key={src}
          src={src}
          alt={name}
          className="w-full h-full object-cover"
          onError={() => setIdx(prev => prev + 1)}
        />
      ) : (
        <GraduationCap className="w-7 h-7 text-[#FFD23F]" />
      )}
    </div>
  );
}

export function StudentDashboardTab({
  onNavigateTab,
  onSelectCollege,
  rulebookUrl,
  studentCollege,
  myCollegeResults,
  notableStars,
  isLoadingNotableStars = false,
  topCollegesDisplay,
  userAfflNo,
  publishedResults,
  displayedLatestResults,
  resultsDisplayCount,
  setResultsDisplayCount,
  studentSchedules,
  allSchedules,
  announcements,
  isScheduleLocked,
  isLoggedIn,
  myWinCount = 0,
  myTotalPoints = 0,
  myResults = [],
}: StudentDashboardTabProps) {
  const nowMs = useCurrentTimeMs();
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const [activeStarIdx, setActiveStarIdx] = useState(0);
  const [isCarouselPaused, setIsCarouselPaused] = useState(false);
  const [announcementIdx, setAnnouncementIdx] = useState(0);
  const [selectedResultDetail, setSelectedResultDetail] = useState<any | null>(null);
  const [showAllStarsModal, setShowAllStarsModal] = useState(false);
  const [festMoodOpen, setFestMoodOpen] = useState(false);

  const displayStars: Array<{
    isPlaceholder: boolean;
    id: string;
    name: string;
    eventName: string;
    prizeLine: string;
    collegeName: string;
    cic?: string | number | null;
    chestNo?: string | null;
    photoUrl?: string | null;
  }> = useMemo(() => {
    if (notableStars.length > 0) {
      return notableStars.map((star, idx) => {
        const starName = star.student?.full_name || star.student?.name || 'Participant';
        const cic = star.student?.cic_no || star.student?.admission_no;
        const chestNo = star.student?.chest_no || null;
        const photoUrl = star.student?.photo_url || null;
        const topWin = star.topWins?.[0];
        return {
          isPlaceholder: false,
          id: String(star.student?.id || idx),
          name: starName,
          eventName: topWin?.itemName || '',
          prizeLine: topWin
            ? `${topWin.prize}${topWin.grade ? ` • Grade ${topWin.grade}` : ''}`
            : '',
          collegeName: star.collegeName || studentCollege?.name || 'Wafy Arts Fest',
          cic,
          chestNo,
          photoUrl,
        };
      });
    }
    return [
      {
        isPlaceholder: true,
        id: 'placeholder-empty',
        name: isLoadingNotableStars ? 'Loading Stars…' : 'Awaiting Results',
        eventName: '',
        prizeLine: '',
        collegeName: isLoadingNotableStars ? 'Fetching verified winners' : 'Stars appear as results are published',
        cic: null,
        chestNo: null,
        photoUrl: null,
      },
    ];
  }, [notableStars, isLoadingNotableStars, studentCollege]);

  const loopedStars = useMemo(() => {
    if (displayStars.length <= 1) return displayStars;
    return [...displayStars, { ...displayStars[0], id: `${displayStars[0].id}-loop-clone` }];
  }, [displayStars]);

  const liveStageCount = useMemo(
    () => allSchedules.filter(s => getEffectiveScheduleStatus(s, nowMs) === 'On_Going').length,
    [allSchedules, nowMs]
  );

  const publishedEventCount = useMemo(() => {
    const ids = new Set<string>();
    publishedResults.forEach((r) => {
      const id = r.item_id ?? r.item?.item_id;
      if (id != null) ids.add(String(id));
    });
    return ids.size;
  }, [publishedResults]);

  const nextPersonalEvent = useMemo(() => {
    if (!isLoggedIn || isScheduleLocked || studentSchedules.length === 0) return null;
    const active = studentSchedules
      .filter(s => getEffectiveScheduleStatus(s, nowMs) !== 'Ended')
      .sort((a, b) => new Date(a.scheduled_start || a.starting).getTime() - new Date(b.scheduled_start || b.starting).getTime());
    return active[0] || null;
  }, [isLoggedIn, isScheduleLocked, studentSchedules, nowMs]);

  const activeAnnouncement = announcements[announcementIdx] || announcements[0] || null;
  const topLeader = topCollegesDisplay.list[0];

  const handleCarouselScroll = () => {
    const el = carouselRef.current;
    if (!el || displayStars.length <= 1) return;
    const cardWidth = el.firstElementChild?.clientWidth || el.clientWidth;
    if (cardWidth > 0) {
      const step = cardWidth + 12;
      const rawIdx = Math.round(el.scrollLeft / step);
      if (rawIdx >= displayStars.length) {
        setActiveStarIdx(0);
      } else {
        setActiveStarIdx(Math.max(0, rawIdx));
      }
    }
  };

  const scrollToStar = (idx: number) => {
    const el = carouselRef.current;
    if (!el) return;
    const cardWidth = el.firstElementChild?.clientWidth || el.clientWidth;
    el.scrollTo({ left: idx * (cardWidth + 12), behavior: 'smooth' });
    setActiveStarIdx(idx % displayStars.length);
  };

  useEffect(() => {
    if (displayStars.length <= 1 || isCarouselPaused) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    let resetTimeout: ReturnType<typeof setTimeout> | null = null;
    const timer = setInterval(() => {
      setActiveStarIdx(prev => {
        const nextRaw = prev + 1;
        const el = carouselRef.current;
        if (el) {
          const cardWidth = el.firstElementChild?.clientWidth || el.clientWidth;
          el.scrollTo({ left: nextRaw * (cardWidth + 12), behavior: 'smooth' });
          if (nextRaw >= displayStars.length) {
            resetTimeout = setTimeout(() => {
              el.scrollTo({ left: 0, behavior: 'auto' });
            }, 480);
            return 0;
          }
        }
        return nextRaw % displayStars.length;
      });
    }, 3500);
    return () => {
      clearInterval(timer);
      if (resetTimeout) clearTimeout(resetTimeout);
    };
  }, [displayStars.length, isCarouselPaused]);

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Row 1: 12-Col Bento — Live Stage & Announcements Hub (8 cols) + Quick Actions Stack (4 cols on lg+) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 min-w-0 rounded-3xl bg-[var(--sp-surface)] border border-[var(--sp-border)] shadow-sm flex flex-col justify-between overflow-hidden">
          {/* Top Live Fest Pulse Strip */}
          <div className="px-5 py-3.5 border-b border-[var(--sp-border)] bg-[var(--sp-subtle)]/50 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-xs font-heading font-bold text-[var(--sp-ink)]">
              <span className={`w-2 h-2 rounded-full ${liveStageCount > 0 ? 'bg-[var(--sp-crimson)] animate-pulse' : 'bg-[var(--sp-emerald)]'}`} />
              <span>{liveStageCount > 0 ? `${liveStageCount} Live Stage${liveStageCount > 1 ? 's' : ''} Active` : 'Competitions Completed'}</span>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
              <span>{publishedEventCount} Event{publishedEventCount === 1 ? '' : 's'} Published</span>
              {topLeader && (
                <span className="hidden sm:inline text-[var(--sp-emerald-text)] font-semibold">
                  • Lead: {topLeader.college.code || topLeader.college.short_name} ({topLeader.points} pts)
                </span>
              )}
            </div>
          </div>

          {/* Center Dynamic Content: Next Personal Stage Call OR Official Announcement OR Standings Summary */}
          <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4">
            {nextPersonalEvent ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--sp-emerald-soft)] text-[var(--sp-emerald-text)] text-[11px] font-heading font-bold">
                    <Calendar className="w-3 h-3" />
                    <span>
                      {getEffectiveScheduleStatus(nextPersonalEvent, nowMs) === 'On_Going' ? 'On Stage Now' : 'Your Next Stage Call'}
                    </span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[var(--sp-crimson-soft)] text-[var(--sp-crimson)] text-[11px] font-mono font-bold">
                    {formatCountdownLabel(
                      new Date(nextPersonalEvent.scheduled_start || nextPersonalEvent.starting).getTime(),
                      nowMs,
                      getEffectiveScheduleStatus(nextPersonalEvent, nowMs) === 'On_Going'
                    )}
                  </span>
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-heading font-extrabold text-[var(--sp-ink)] leading-snug">
                    {nextPersonalEvent.item?.name || 'Scheduled Competition'}
                  </h2>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[var(--sp-gold)]" />
                      {nextPersonalEvent.stage?.name || 'Stage TBA'}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-[var(--sp-emerald)]" />
                      {new Date(nextPersonalEvent.scheduled_start || nextPersonalEvent.starting).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </div>
              </div>
            ) : activeAnnouncement ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--sp-gold-soft)] text-[var(--sp-gold-text)] text-[11px] font-heading font-bold">
                    <Bell className="w-3 h-3" />
                    <span>Official Bulletin</span>
                  </div>
                  {announcements.length > 1 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setAnnouncementIdx((i) => (i - 1 + announcements.length) % announcements.length)}
                        className="px-2 py-0.5 rounded-md bg-[var(--sp-subtle)] text-[10px] font-heading font-bold text-[var(--sp-ink)] cursor-pointer"
                      >
                        Prev
                      </button>
                      <span className="text-[10px] font-mono text-[var(--text-muted)]">
                        {announcementIdx + 1}/{announcements.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => setAnnouncementIdx((i) => (i + 1) % announcements.length)}
                        className="px-2 py-0.5 rounded-md bg-[var(--sp-subtle)] text-[10px] font-heading font-bold text-[var(--sp-ink)] cursor-pointer"
                      >
                        Next
                      </button>
                    </div>
                  )}
                </div>
                <h2 className="text-base sm:text-lg font-heading font-extrabold text-[var(--sp-ink)] leading-snug">
                  {activeAnnouncement.title}
                </h2>
                <p className="text-xs text-[var(--text-secondary)] font-sans leading-relaxed">
                  {activeAnnouncement.message}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--sp-gold-soft)] text-[var(--sp-gold-text)] text-[11px] font-heading font-bold">
                  <Zap className="w-3 h-3 fill-current" />
                  <span>Fest Mood</span>
                </div>
                <h2 className="text-lg sm:text-xl font-heading font-extrabold text-[var(--sp-ink)] leading-snug">
                  Live Campus Buzz, Stories &amp; Fan Cup
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-muted)] font-sans leading-relaxed">
                  Post college shoutouts, vote in live polls, share 24h stories, and cheer your college up the Fan Cup.
                </p>
              </div>
            )}

            <div className="pt-3 border-t border-[var(--sp-border)] flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] text-[var(--text-muted)] font-sans">
                {nextPersonalEvent
                  ? `${studentSchedules.length} total event${studentSchedules.length !== 1 ? 's' : ''} in your schedule`
                  : activeAnnouncement
                  ? 'Real-time updates synced from stage controllers'
                  : 'Interactive campus fan zone'}
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setFestMoodOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--sp-emerald)] text-[#FFFDF5] text-xs font-heading font-bold hover:opacity-95 active:scale-95 transition-all cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--sp-emerald)]"
                >
                  <Zap className="w-3.5 h-3.5 fill-current" />
                  <span>Open Fest Mood</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab(nextPersonalEvent ? 'schedule' : 'results')}
                  className="inline-flex items-center gap-1.5 text-xs font-heading font-bold text-[var(--sp-emerald-text)] hover:underline cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--sp-emerald)] rounded"
                >
                  <span>{nextPersonalEvent ? 'View Full Schedule' : 'Browse All Results'}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Vertical Quick Actions Command Stack (Desktop lg+ only per Figma mobile spec) */}
        <div className="hidden lg:flex lg:col-span-4 min-w-0 rounded-3xl bg-[var(--sp-surface)] border border-[var(--sp-border)] divide-y divide-[var(--sp-border)] flex-col justify-between overflow-hidden shadow-sm">
          <button
            type="button"
            onClick={() => onNavigateTab('schedule')}
            className="flex-1 p-4 flex items-center justify-between gap-3 hover:bg-[var(--sp-subtle)]/70 transition-colors text-left cursor-pointer group focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--sp-emerald)] focus-visible:outline-none"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[var(--sp-emerald-soft)] text-[var(--sp-emerald-text)] flex items-center justify-center shrink-0">
                <Radio className={`w-4 h-4 ${liveStageCount > 0 ? 'animate-pulse' : ''}`} />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-heading font-bold text-[var(--sp-ink)] group-hover:text-[var(--sp-emerald-text)] transition-colors truncate">
                  {liveStageCount > 0 ? 'Live Stage Tracking' : 'Competition Schedule'}
                </div>
                <div className="text-[11px] text-[var(--text-muted)] font-sans truncate">
                  {liveStageCount > 0 ? 'Check current venue timings' : 'All stage & off-stage rounds completed'}
                </div>
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--sp-emerald-text)] shrink-0" />
          </button>

          {rulebookUrl ? (
            <a
              href={rulebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 p-4 flex items-center justify-between gap-3 hover:bg-[var(--sp-subtle)]/70 transition-colors text-left group focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--sp-emerald)] focus-visible:outline-none"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-[var(--sp-gold-text)] flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-heading font-bold text-[var(--sp-ink)] group-hover:text-[var(--sp-emerald-text)] transition-colors truncate">
                    Official Fest Manual
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] font-sans truncate">
                    Download rulebook &amp; criteria
                  </div>
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--sp-emerald-text)] shrink-0" />
            </a>
          ) : (
            <div className="flex-1 p-4 flex items-center gap-3 opacity-60">
              <div className="w-9 h-9 rounded-xl bg-[var(--sp-subtle)] text-[var(--text-muted)] flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-heading font-bold text-[var(--sp-ink)] truncate">
                  Official Fest Manual
                </div>
                <div className="text-[11px] text-[var(--text-muted)] font-sans truncate">
                  Distributed via College Coordinator
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => onNavigateTab('results')}
            className="flex-1 p-4 flex items-center justify-between gap-3 hover:bg-[var(--sp-subtle)]/70 transition-colors text-left cursor-pointer group focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--sp-emerald)] focus-visible:outline-none"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[var(--sp-gold-soft)] text-[var(--sp-gold-text)] flex items-center justify-center shrink-0">
                <Trophy className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-heading font-bold text-[var(--sp-ink)] group-hover:text-[var(--sp-emerald-text)] transition-colors truncate">
                  All Results &amp; Trophy
                </div>
                <div className="text-[11px] text-[var(--text-muted)] font-sans truncate">
                  Explore event rankings &amp; standings
                </div>
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--sp-emerald-text)] shrink-0" />
          </button>
        </div>
      </div>

      {/* Row 1.5: Notable Stars Sliding Full Cards (Distinct Gradients) & My Results */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-5 items-stretch">
        {/* Card 1: Notable Stars — Full Card Carousel (each star has its own card & gradient) */}
        <div
          aria-label="Notable Stars"
          onMouseEnter={() => setIsCarouselPaused(true)}
          onMouseLeave={() => setIsCarouselPaused(false)}
          onTouchStart={() => setIsCarouselPaused(true)}
          onTouchEnd={() => setIsCarouselPaused(false)}
          className="space-y-2 lg:space-y-0 min-w-0 flex flex-col"
        >
          <div
            ref={carouselRef}
            onScroll={handleCarouselScroll}
            className="flex gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory lg:flex-1"
          >
            {loopedStars.map((star, idx) => {
              const realIdx = idx % displayStars.length;
              const cardGradient = NOTABLE_STAR_GRADIENTS[realIdx % NOTABLE_STAR_GRADIENTS.length];
              return (
                <section
                  key={star.id}
                  className={`snap-start shrink-0 ${displayStars.length > 1 ? 'w-[90%] lg:w-full' : 'w-full'} relative overflow-hidden rounded-[22px] border border-[#af9e81]/30 shadow-lg min-h-[187px] p-5 text-[#FFFDF5] flex flex-col justify-between gap-3`}
                  style={{ backgroundImage: cardGradient }}
                >
                  <div className="pointer-events-none absolute -top-10 right-[-36px] w-[102px] h-[89px] rounded-full bg-[#fdfbd4]/25" aria-hidden="true" />

                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-white text-[10px] font-heading font-extrabold uppercase tracking-wider">
                      <Star className="w-3 h-3 fill-white" />
                      Notable Stars
                    </span>
                    <div className="flex items-center gap-2">
                      {displayStars.length > 1 && (
                        <div className="hidden lg:inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => scrollToStar((activeStarIdx - 1 + displayStars.length) % displayStars.length)}
                            aria-label="Previous star"
                            className="w-6 h-6 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer transition-colors"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => scrollToStar((activeStarIdx + 1) % displayStars.length)}
                            aria-label="Next star"
                            className="w-6 h-6 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer transition-colors"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                      {!star.isPlaceholder ? (
                        <button
                          type="button"
                          onClick={() => setShowAllStarsModal(true)}
                          className="text-[11px] font-heading font-bold text-[#FFD23F] hover:underline cursor-pointer"
                        >
                          View all ({displayStars.length})
                        </button>
                      ) : (
                        <span className="text-[10px] font-heading font-semibold text-[#FFF8E7]/70">
                          Preview
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="relative z-10 flex items-end justify-between gap-3">
                    <div className="flex flex-col justify-between gap-2 min-w-0 flex-1">
                      <div className="space-y-1">
                        <div className="text-base font-heading font-black text-[#FFFDF5] truncate">
                          {star.isPlaceholder ? 'Awaiting Results' : star.name}
                        </div>
                        <div className="text-xs text-[#FFD23F] font-heading font-semibold truncate">
                          {star.collegeName}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => (star.isPlaceholder ? onNavigateTab('results') : setShowAllStarsModal(true))}
                        aria-label={star.isPlaceholder ? 'Browse results' : 'View all notable stars'}
                        className="w-fit text-[#FFFDF5] hover:text-[#FFD23F] transition-colors cursor-pointer"
                      >
                        <ArrowUpRight className="w-5 h-5" />
                      </button>
                    </div>

                    {star.isPlaceholder ? (
                      <div className="w-[87px] h-[112px] rounded-[18px] bg-black/20 border border-white/15 flex items-center justify-center shrink-0">
                        <Star className="w-6 h-6 text-[#FFD23F]/60" />
                      </div>
                    ) : (
                      <StarPortrait
                        cic={star.cic}
                        chestNo={star.chestNo}
                        photoUrl={star.photoUrl}
                        name={star.name}
                      />
                    )}
                  </div>
                </section>
              );
            })}
          </div>

          {displayStars.length > 1 && (
            <div className="flex lg:hidden items-center justify-center gap-1.5" role="tablist" aria-label="Notable Stars Slides">
              {displayStars.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => scrollToStar(idx)}
                  aria-label={`View star ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    activeStarIdx === idx ? 'w-4 bg-[var(--sp-emerald)]' : 'w-1.5 bg-[var(--sp-border)]'
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        {/* Card 2: My Results (Deep Forest Emerald Gradient — Figma 10:3639) */}
        <button
          type="button"
          onClick={() => onNavigateTab('my_results')}
          className="relative overflow-hidden rounded-[22px] border border-[#36322d]/40 shadow-lg min-h-[117px] lg:min-h-[187px] lg:h-full p-5 text-[#FFFDF5] text-left flex items-center justify-between gap-4 cursor-pointer group active:scale-[0.98] transition-transform"
          style={{ backgroundImage: 'linear-gradient(172deg, rgb(14, 31, 24) 8%, rgb(30, 66, 52) 54%, rgb(10, 23, 17) 92%)' }}
        >
          <div className="pointer-events-none absolute -left-12 top-14 w-[102px] h-[89px] rounded-full bg-[#fdfbd4]/25" aria-hidden="true" />

          <div className="relative z-10 space-y-1 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-[#FFFDF5] text-[10px] font-heading font-extrabold uppercase tracking-wider">
              <Award className="w-3 h-3" />
              My Results
            </span>
            <h3 className="text-base font-heading font-black text-[#FFFDF5] pt-0.5 truncate">
              {myResults.length > 0
                ? `${myWinCount} Podium Win${myWinCount !== 1 ? 's' : ''} • ${myTotalPoints} Pts`
                : isLoggedIn
                ? 'Your Results'
                : 'Find Student Results'}
            </h3>
            <p className="text-[11px] text-[#FFF8E7]/85 font-sans truncate">
              {myResults[0]
                ? `Latest: ${myResults[0].item?.name_eng || myResults[0].item?.name || 'Event'}`
                : 'Tap to check your ranks & download celebration posters'}
            </p>
          </div>

          <div className="relative z-10 flex items-end gap-2 shrink-0 self-stretch">
            <div className="px-3 py-2 rounded-[18px] bg-black/20 border border-white/15 text-center self-center min-w-[52px]">
              <div className="text-base font-mono font-black text-[#FFD23F] tabular-nums leading-none">
                {myWinCount}
              </div>
              <div className="text-[9px] uppercase tracking-wider text-[#FFF8E7]/80 font-heading mt-0.5">
                Wins
              </div>
            </div>
            <ArrowUpRight className="w-5 h-5 text-[#FFFDF5] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
          </div>
        </button>
      </div>

      {/* Mobile: My College Results placed right after Notable Stars & My Results */}
      <section className="lg:hidden rounded-[22px] bg-[var(--sp-surface)] border border-[var(--sp-border)] overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-[var(--sp-border)] flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-heading font-bold text-[var(--sp-ink)] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[var(--sp-emerald)]" />
              <span>My College Results</span>
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5 font-sans">
              Published ranks won by <strong>{studentCollege?.short_name || studentCollege?.name || 'My College'}</strong>
            </p>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-[var(--sp-emerald-soft)] text-[var(--sp-emerald-text)] font-mono text-xs font-bold tabular-nums shrink-0">
            {myCollegeResults.length} Wins
          </span>
        </div>

        {myCollegeResults.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <Trophy className="w-7 h-7 text-[var(--text-muted)] mx-auto opacity-40" />
            <p className="text-xs text-[var(--text-muted)] font-sans">
              No published results for your college yet.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--sp-border)]">
            {myCollegeResults.slice(0, 5).map(res => (
              <button
                key={res.id}
                type="button"
                onClick={() => setSelectedResultDetail(res)}
                className="w-full px-5 py-3 flex items-center justify-between gap-3 text-xs hover:bg-[var(--sp-subtle)]/40 transition-colors text-left cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="font-heading font-bold text-[var(--sp-ink)] truncate">
                    {res.item?.name_eng || res.item?.name}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] font-sans mt-0.5 truncate">
                    {getResultParticipantLabel(res)} {res.grade && res.grade !== 'None' ? `• Grade ${res.grade}` : '• Published'}
                  </div>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <RankBadge rank={res.rank} />
                  <span className="font-mono font-extrabold tabular-nums text-[var(--sp-ink)] min-w-[54px] text-right">
                    +{res.points || 0} pts
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Row 2: Latest Results (7 cols) + Top Colleges (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <section className="lg:col-span-7 rounded-[22px] lg:rounded-3xl bg-[var(--sp-surface)] border border-[var(--sp-border)] overflow-hidden shadow-sm flex flex-col">
          <div className="px-5 py-4 border-b border-[var(--sp-border)] flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-heading font-bold text-[var(--sp-ink)] flex items-center gap-2">
                <Medal className="w-4 h-4 text-[var(--sp-emerald)]" />
                <span>Latest Results</span>
              </h3>
              <p className="hidden lg:block text-xs text-[var(--text-muted)] mt-0.5 font-sans">
                Tap any result to inspect prize details
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-[var(--text-muted)] bg-[var(--sp-subtle)] px-2.5 py-1 rounded-lg">
              {displayedLatestResults.length} / {publishedResults.length}
            </span>
          </div>

          {displayedLatestResults.length === 0 ? (
            <div className="flex-1 p-10 flex items-center justify-center text-center text-xs text-[var(--text-muted)] font-sans">
              No results have been officially published yet.
            </div>
          ) : (
            <div className="divide-y divide-[var(--sp-border)]">
              {displayedLatestResults.map(res => (
                <button
                  key={res.id}
                  type="button"
                  onClick={() => setSelectedResultDetail(res)}
                  className="w-full px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[var(--sp-subtle)]/40 transition-colors text-left cursor-pointer"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-heading font-bold text-xs sm:text-sm text-[var(--sp-ink)] truncate">
                      {res.item?.name_eng || res.item?.name}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] font-sans truncate">
                      <span className="font-heading font-semibold text-[var(--text-secondary)]">
                        {res.college?.name || res.college?.short_name || res.college?.code}
                      </span>{' '}
                      • {getResultParticipantLabel(res)} • {res.item?.phase}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <RankBadge rank={res.rank} />
                    <span className="font-mono font-bold text-xs tabular-nums text-[var(--sp-emerald-text)] min-w-[46px] text-right">
                      +{res.points} pts
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                  </div>
                </button>
              ))}
            </div>
          )}

          {publishedResults.length > 5 && (
            <div className="p-3 border-t border-[var(--sp-border)] text-center bg-[var(--sp-subtle)]/50">
              {resultsDisplayCount < publishedResults.length ? (
                <button
                  type="button"
                  onClick={() => setResultsDisplayCount(prev => prev + 5)}
                  className="text-xs font-heading font-bold text-[var(--sp-emerald-text)] hover:underline cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--sp-emerald)] focus-visible:outline-none rounded"
                >
                  Show More ({publishedResults.length - resultsDisplayCount} remaining)
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setResultsDisplayCount(5)}
                  className="text-xs font-heading font-semibold text-[var(--text-muted)] hover:text-[var(--sp-ink)] hover:underline cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--sp-emerald)] focus-visible:outline-none rounded"
                >
                  Show Less
                </button>
              )}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 rounded-[22px] lg:rounded-3xl bg-[var(--sp-surface)] border border-[var(--sp-border)] overflow-hidden shadow-sm">
          <div className="px-5 py-4 border-b border-[var(--sp-border)]">
            <h3 className="text-sm font-heading font-bold text-[var(--sp-ink)] flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[var(--sp-gold)]" />
              <span>Top Colleges</span>
            </h3>
            <p className="hidden lg:block text-xs text-[var(--text-muted)] mt-0.5 font-sans">
              Tap a college to view its winning events
            </p>
          </div>

          {topCollegesDisplay.isLocked ? (
            <div className="p-10 text-center text-xs text-[var(--text-muted)] font-sans">
              Championship Point Table is currently locked by the tabulation committee.
            </div>
          ) : topCollegesDisplay.list.length === 0 ? (
            <div className="p-10 text-center text-xs text-[var(--text-muted)] font-sans">
              Leaderboard will populate as stage results are ratified.
            </div>
          ) : (
            <div className="divide-y divide-[var(--sp-border)]">
              {topCollegesDisplay.list.map((entry, index) => {
                const isUserCol = Number(entry.college.affl_no) === Number(userAfflNo);
                const collegeFilterKey = entry.college.short_name || entry.college.code || entry.college.name;
                return (
                  <button
                    key={entry.college.id || index}
                    type="button"
                    onClick={() => {
                      if (onSelectCollege && collegeFilterKey) {
                        onSelectCollege(collegeFilterKey);
                      } else {
                        onNavigateTab('results');
                      }
                    }}
                    className={`w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                      isUserCol ? 'bg-[var(--sp-emerald-soft)] hover:bg-[var(--sp-gold-soft)]' : 'hover:bg-[var(--sp-subtle)]/40'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center font-mono font-bold text-xs shrink-0 ${
                          entry.rank === 1
                            ? 'bg-[var(--sp-gold-soft)] text-[var(--sp-gold-text)] border border-[var(--sp-gold)]/40'
                            : entry.rank === 2
                            ? 'bg-neutral-500/15 text-[var(--text-primary)] border border-neutral-500/25'
                            : entry.rank === 3
                            ? 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border border-orange-500/25'
                            : 'bg-[var(--sp-subtle)] text-[var(--text-secondary)] border border-[var(--sp-border)]'
                        }`}
                      >
                        #{entry.rank}
                      </span>
                      <div className="min-w-0">
                        <div className="font-heading font-bold text-xs text-[var(--sp-ink)] flex items-center gap-1.5">
                          <span className="truncate">{entry.college.code || entry.college.short_name}</span>
                          {isUserCol && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--sp-emerald)] text-white font-heading font-semibold shrink-0">
                              My College
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)] truncate max-w-[170px] font-sans">
                          {entry.college.name}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono font-black text-sm tabular-nums text-[var(--sp-ink)]">
                        {topCollegesDisplay.tableMode === 'points'
                          ? `${entry.points} pts`
                          : (entry.percentage !== undefined ? `${Number(entry.percentage).toFixed(2)}%` : `${entry.points} pts`)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Row 3: My College Results (Desktop lg+ only; shown earlier on mobile) */}
      <section className="hidden lg:block rounded-3xl bg-[var(--sp-surface)] border border-[var(--sp-border)] overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-[var(--sp-border)] flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-heading font-bold text-[var(--sp-ink)] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[var(--sp-emerald)]" />
              <span>My College Results</span>
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5 font-sans">
              Published ranks won by <strong>{studentCollege?.short_name || studentCollege?.name || 'My College'}</strong>
            </p>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-[var(--sp-emerald-soft)] text-[var(--sp-emerald-text)] font-mono text-xs font-bold tabular-nums">
            {myCollegeResults.length} Wins
          </span>
        </div>

        {myCollegeResults.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <Trophy className="w-7 h-7 text-[var(--text-muted)] mx-auto opacity-40" />
            <p className="text-xs text-[var(--text-muted)] font-sans">
              No published results for your college yet.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--sp-border)]">
            {myCollegeResults.slice(0, 5).map(res => (
              <button
                key={res.id}
                type="button"
                onClick={() => setSelectedResultDetail(res)}
                className="w-full px-5 py-3 flex items-center justify-between gap-3 text-xs hover:bg-[var(--sp-subtle)]/40 transition-colors text-left cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="font-heading font-bold text-[var(--sp-ink)] truncate">
                    {res.item?.name_eng || res.item?.name}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] font-sans mt-0.5 truncate">
                    {getResultParticipantLabel(res)} {res.grade && res.grade !== 'None' ? `• Grade ${res.grade}` : '• Published'}
                  </div>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <RankBadge rank={res.rank} />
                  <span className="font-mono font-extrabold tabular-nums text-[var(--sp-ink)] min-w-[54px] text-right">
                    +{res.points || 0} pts
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* ── Result Detail Bottom-Sheet / Modal ── */}
      {selectedResultDetail && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedResultDetail(null)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[var(--sp-surface)] border border-[var(--sp-border)] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[var(--sp-border)] bg-[var(--sp-subtle)]/60 flex items-center justify-between">
              <span className="text-xs font-heading font-bold uppercase tracking-wider text-[var(--sp-emerald-text)]">
                Ratified Result Details
              </span>
              <button
                type="button"
                onClick={() => setSelectedResultDetail(null)}
                className="w-8 h-8 rounded-full bg-[var(--sp-surface)] flex items-center justify-center text-[var(--sp-ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h4 className="text-base font-heading font-extrabold text-[var(--sp-ink)]">
                    {selectedResultDetail.item?.name_eng || selectedResultDetail.item?.name}
                  </h4>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    {selectedResultDetail.item?.phase || 'General'} • Chest #{selectedResultDetail.chest_no || '—'}
                  </p>
                </div>
                <RankBadge rank={selectedResultDetail.rank} />
              </div>

              <div className="rounded-2xl bg-[var(--sp-subtle)]/60 border border-[var(--sp-border)] p-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Winner / Participant</span>
                  <span className="font-heading font-bold text-[var(--sp-ink)]">
                    {selectedResultDetail.student?.full_name || selectedResultDetail.student?.name || `Chest #${selectedResultDetail.chest_no}`}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">College</span>
                  <span className="font-heading font-semibold text-[var(--sp-ink)] text-right">
                    {selectedResultDetail.college?.name || selectedResultDetail.college?.short_name || '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Points Awarded</span>
                  <span className="font-mono font-extrabold text-[var(--sp-emerald-text)]">
                    +{selectedResultDetail.points || 0} pts
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSelectedResultDetail(null);
                  onNavigateTab('results');
                }}
                className="w-full min-h-[42px] rounded-xl bg-[var(--sp-emerald)] hover:bg-[var(--sp-emerald-hover)] text-white text-xs font-heading font-bold cursor-pointer transition-colors"
              >
                View Full Event Results
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── All Notable Stars Modal ── */}
      {showAllStarsModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowAllStarsModal(false)}
        >
          <div
            className="w-full sm:max-w-lg max-h-[85vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[var(--sp-surface)] border border-[var(--sp-border)] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[var(--sp-border)] bg-[var(--sp-subtle)]/60 flex items-center justify-between shrink-0">
              <h3 className="text-sm font-heading font-extrabold text-[var(--sp-ink)] flex items-center gap-2">
                <Star className="w-4 h-4 text-[var(--sp-gold)] fill-[var(--sp-gold)]" />
                Notable Stars &amp; Winning Events
              </h3>
              <button
                type="button"
                onClick={() => setShowAllStarsModal(false)}
                className="w-8 h-8 rounded-full bg-[var(--sp-surface)] flex items-center justify-center text-[var(--sp-ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 sm:p-5 space-y-3 overflow-y-auto">
              {notableStars.map((star, idx) => {
                const starName = star.student?.full_name || star.student?.name || 'Participant';
                const cic = star.student?.cic_no || star.student?.admission_no;
                return (
                  <div key={star.student?.id || idx} className="rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-subtle)]/35 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <StarAvatar
                          cic={cic}
                          chestNo={star.student?.chest_no}
                          photoUrl={star.student?.photo_url}
                          name={starName}
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-heading font-extrabold text-[var(--sp-ink)] truncate">
                            #{idx + 1} {starName}
                          </div>
                          <div className="text-xs text-[var(--text-muted)] truncate">
                            {star.collegeName || studentCollege?.name}
                          </div>
                        </div>
                      </div>
                      <div className="px-2.5 py-1 rounded-xl bg-[var(--sp-gold-soft)] shrink-0">
                        <MedalTally gold={star.golds} silver={star.silvers} bronze={star.bronzes} />
                      </div>
                    </div>
                    {star.topWins && star.topWins.length > 0 && (
                      <div className="pt-2 border-t border-[var(--sp-border)] space-y-1">
                        {star.topWins.map((w, wIdx) => (
                          <div key={wIdx} className="flex items-center justify-between text-[11px]">
                            <span className="text-[var(--sp-ink)] font-medium truncate">
                              <strong className="text-[var(--sp-emerald-text)]">{w.prize}</strong> • {w.itemName}
                            </span>
                            {w.grade && (
                              <span className="font-mono text-[var(--text-muted)] shrink-0">Grade {w.grade}</span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {festMoodOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[70] overflow-y-auto bg-[#FAFAFA]">
            <FestMoodHub active={festMoodOpen} onExitFestMood={() => setFestMoodOpen(false)} />
          </div>,
          document.body
        )}
    </div>
  );
}
