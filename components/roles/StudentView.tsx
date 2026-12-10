'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useFest } from '@/lib/context/FestContext';
import { festService } from '@/lib/services/festService';
import {
  GraduationCap,
  Share2,
  Award,
  Trophy,
  Sparkles,
  LogIn,
  Calendar,
  Ticket,
  Star,
  Check,
  Building2,
  Hash,
  LayoutDashboard,
} from 'lucide-react';
import { TilePattern } from '@/components/fest/FestPattern';
import { Student, College, LeaderboardEntry, formatStudentCategory } from '@/lib/types/fest';
import { ResultPosterModal, PosterInitialData } from '@/components/student/ResultPosterModal';
import {
  findStudentByIdentifier,
  getCanonicalChestNo,
  registrationContainsStudent,
} from '@/lib/utils/studentIdentity';
import { StudentDashboardTab } from '../student/tabs/StudentDashboardTab';
import { StudentScheduleTab } from '../student/tabs/StudentScheduleTab';
import { StudentMyResultsTab } from '../student/tabs/StudentMyResultsTab';
import { StudentAllResultsTab } from '../student/tabs/StudentAllResultsTab';

export type StudentTab = 'dashboard' | 'schedule' | 'my_results' | 'results';

interface StudentViewProps {
  activeTab?: StudentTab;
  onTabChange?: (tab: StudentTab) => void;
}

export function StudentView({ activeTab: controlledTab, onTabChange }: StudentViewProps = {}) {
  const [internalTab, setInternalTab] = useState<StudentTab>('dashboard');
  const activeTab = controlledTab ?? internalTab;
  const setActiveTab = (tab: StudentTab) => {
    if (onTabChange) {
      onTabChange(tab);
    } else {
      setInternalTab(tab);
    }
  };

  const [loggedInStudent, setLoggedInStudent] = useState<any>(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem('arts_fest_student_session');
        if (stored) return JSON.parse(stored);
      } catch {
        // Ignore malformed storage
      }
    }
    return null;
  });

  const [resultsDisplayCount, setResultsDisplayCount] = useState(5);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const [isPosterOpen, setIsPosterOpen] = useState(false);
  const [selectedPosterData, setSelectedPosterData] = useState<PosterInitialData>({
    studentName: '',
    itemEnglish: '',
    phase: '',
    prize: '',
    collegeName: '',
    chestNo: '',
  });
  const [guestSearchQuery, setGuestSearchQuery] = useState('');
  const [guestStudent, setGuestStudent] = useState<Student | null>(null);
  const [guestLookupError, setGuestLookupError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('arts_fest_student_session');
      if (stored) {
        try {
          setLoggedInStudent(JSON.parse(stored));
        } catch {
          // Ignore parse errors
        }
      }
    }
  }, []);

  const { currentCollegeAfflNo, currentRole, refreshKey } = useFest();

  const students = useMemo(() => festService.getStudents(), [refreshKey]);
  const colleges = useMemo(() => festService.getColleges(), [refreshKey]);
  const schedules = useMemo(() => festService.getSchedules(), [refreshKey]);
  const registrations = useMemo(() => festService.getRegistrations(), [refreshKey]);
  const results = useMemo(() => festService.getResults(), [refreshKey]);
  const announcements = useMemo(
    () => festService.getAnnouncements().filter(a => a.is_active !== false),
    [refreshKey]
  );
  const [serverLeaderboard, setServerLeaderboard] = useState<LeaderboardEntry[]>(() =>
    festService.getLeaderboard()
  );

  useEffect(() => {
    let isMounted = true;
    festService.fetchServerLeaderboard().then(data => {
      if (isMounted && data && data.length > 0) {
        setServerLeaderboard(data);
      }
    });
    return () => {
      isMounted = false;
    };
  }, [refreshKey]);

  const leaderboard = serverLeaderboard.length > 0 ? serverLeaderboard : festService.getLeaderboard();
  const festSettings = useMemo(() => festService.getFestSettings(), [refreshKey]);

  const currentStudent: Student | undefined = useMemo(() => {
    if (loggedInStudent) {
      return (
        findStudentByIdentifier(students, String(loggedInStudent.cic_no || loggedInStudent.id)) ||
        students.find(s => s.id === loggedInStudent.id || String(s.cic_no) === String(loggedInStudent.cic_no)) ||
        loggedInStudent
      );
    }
    return undefined;
  }, [loggedInStudent, students]);

  const targetStu = currentStudent || guestStudent || undefined;

  useEffect(() => {
    setPhotoFailed(false);
  }, [targetStu?.cic_no]);

  const userAfflNo: number | undefined = useMemo(() => {
    const raw =
      targetStu?.college_affl_no ??
      loggedInStudent?.college_affl_no ??
      (currentRole === 'student' ? currentCollegeAfflNo : undefined) ??
      (typeof window !== 'undefined'
        ? JSON.parse(localStorage.getItem('arts_fest_student_session') || '{}')?.college_affl_no
        : undefined);
    return raw !== undefined && raw !== null && raw !== '' ? Number(raw) : undefined;
  }, [targetStu, loggedInStudent, currentRole, currentCollegeAfflNo]);

  const studentCollege: College | undefined = useMemo(() => {
    if (userAfflNo !== undefined) {
      const found = colleges.find(c => Number(c.affl_no) === Number(userAfflNo) || c.id === targetStu?.college_id);
      if (found) return found;
      if (loggedInStudent?.college_name || loggedInStudent?.college_short_name) {
        return {
          id: `col-${userAfflNo}`,
          affl_no: userAfflNo,
          name: loggedInStudent.college_name || `College #${userAfflNo}`,
          short_name: loggedInStudent.college_short_name || `AFFL #${userAfflNo}`,
        } as College;
      }
    }
    if (!loggedInStudent && colleges.length > 0) {
      return colleges.find(c => Number(c.affl_no) === 1) || colleges[0];
    }
    return undefined;
  }, [colleges, userAfflNo, targetStu, loggedInStudent]);

  const studentRegistrations = useMemo(
    () => (targetStu ? registrations.filter(r => registrationContainsStudent(r, targetStu, students)) : []),
    [registrations, targetStu, students]
  );

  const studentSchedules = useMemo(() => {
    const itemIds = new Set(studentRegistrations.map(r => r.item_id));
    return schedules.filter(s => itemIds.has(s.item_id));
  }, [schedules, studentRegistrations]);

  const myCollegeResults = useMemo(() => {
    if (!userAfflNo) return [];
    return results
      .filter(
        r =>
          r.published &&
          Number(r.college_affl_no) === Number(userAfflNo) &&
          ((r.rank != null && [1, 2, 3].includes(Number(r.rank))) || (Number(r.points) || 0) > 0)
      )
      .sort((a, b) => (Number(a.rank) || 99) - (Number(b.rank) || 99) || (Number(b.points) || 0) - (Number(a.points) || 0));
  }, [results, userAfflNo]);

  const [serverNotableStars, setServerNotableStars] = useState<
    Array<{ student: Partial<Student>; points: number; golds: number; silvers: number; bronzes: number }>
  >([]);

  useEffect(() => {
    if (!userAfflNo) {
      setServerNotableStars([]);
      return;
    }
    let active = true;
    festService.fetchNotableStars(userAfflNo).then(stars => {
      if (active && stars.length > 0) {
        setServerNotableStars(stars);
      }
    });
    return () => {
      active = false;
    };
  }, [userAfflNo, refreshKey]);

  const clientNotableStars = useMemo(() => {
    if (!userAfflNo) return [];
    const collegeStudents = students.filter(s => Number(s.college_affl_no) === Number(userAfflNo));
    const studentPointsMap = new Map<string, { student: Student; points: number; golds: number; silvers: number; bronzes: number }>();

    collegeStudents.forEach(s => {
      const key = s.id || String(s.cic_no);
      studentPointsMap.set(key, { student: s, points: 0, golds: 0, silvers: 0, bronzes: 0 });
    });

    results.forEach(res => {
      if (res.published && Number(res.college_affl_no) === Number(userAfflNo) && res.chest_no) {
        const stu = findStudentByIdentifier(collegeStudents, res.chest_no, Number(userAfflNo));
        if (stu) {
          const key = stu.id || String(stu.cic_no);
          const current = studentPointsMap.get(key) || { student: stu, points: 0, golds: 0, silvers: 0, bronzes: 0 };
          current.points += Number(res.points) || 0;
          if (res.rank === 1) current.golds += 1;
          else if (res.rank === 2) current.silvers += 1;
          else if (res.rank === 3) current.bronzes += 1;
          studentPointsMap.set(key, current);
        }
      }
    });

    return Array.from(studentPointsMap.values())
      .filter(s => s.points > 0)
      .sort((a, b) => b.points - a.points)
      .slice(0, 4);
  }, [students, results, userAfflNo]);

  const notableStars = serverNotableStars.length > 0 ? serverNotableStars : clientNotableStars;

  const publishedResults = useMemo(() => {
    return results
      .filter(r => r.published && r.rank && r.rank <= 3)
      .sort((a, b) => new Date(b.created_at || '').getTime() - new Date(a.created_at || '').getTime());
  }, [results]);

  const displayedLatestResults = useMemo(() => {
    return publishedResults.slice(0, resultsDisplayCount);
  }, [publishedResults, resultsDisplayCount]);

  const topCollegesDisplay = useMemo(() => {
    const fullLeaderboard = festService.getLeaderboard();
    const top3 = fullLeaderboard.slice(0, 3);
    const userCollegeInTop3 = top3.some(c => Number(c.college.affl_no) === Number(userAfflNo));

    if (userCollegeInTop3 || !userAfflNo) {
      return { list: top3, isUserInTop3: true, userEntry: null };
    }

    const userEntry = fullLeaderboard.find(c => Number(c.college.affl_no) === Number(userAfflNo));
    if (userEntry) {
      return { list: [...top3, userEntry], isUserInTop3: false, userEntry };
    }

    return { list: top3, isUserInTop3: false, userEntry: null };
  }, [leaderboard, userAfflNo]);

  const myResults = useMemo(() => {
    if (!targetStu) return [];
    return results.filter(r => {
      if (!r.published) return false;
      const isDirectChest = Boolean(r.chest_no && targetStu.chest_no && r.chest_no.trim() === targetStu.chest_no.trim());
      const isStudentMatch = Boolean(targetStu.id && ((r as any).student_id === targetStu.id || r.student?.id === targetStu.id));
      return isDirectChest || isStudentMatch;
    });
  }, [results, targetStu]);

  const handleGuestLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const query = guestSearchQuery.trim();
    if (!query) return;

    setGuestLookupError(null);
    const matched = findStudentByIdentifier(students, query);
    if (matched) {
      setGuestStudent(matched);
      return;
    }

    const normalizedQ = query.replace(/^(ST-|CH-)/i, '').toLowerCase();
    const matchedResult = results.find(
      r =>
        r.published &&
        r.chest_no &&
        r.chest_no.replace(/^(ST-|CH-)/i, '').toLowerCase() === normalizedQ
    );

    if (matchedResult) {
      setGuestStudent({
        id: (matchedResult as any).student_id || `chest-${matchedResult.chest_no}`,
        name: matchedResult.student?.name || `Chest #${matchedResult.chest_no}`,
        chest_no: matchedResult.chest_no,
        college_affl_no: matchedResult.college_affl_no,
        phase: matchedResult.student?.phase || 'General',
      } as Student);
      return;
    }

    setGuestLookupError(`No participant found for "${query}". Try a valid Chest Number or sign in with your CIC.`);
  };

  const openPosterForResult = (res: any) => {
    const rankNum = Number(res?.rank);
    if (!res?.published || !Number.isFinite(rankNum) || rankNum < 1 || rankNum > 3) {
      return;
    }

    const itm = festService.getItem(res.item_id);
    const prizeStr = rankNum === 1 ? 'First Prize' : rankNum === 2 ? 'Second Prize' : 'Third Prize';

    setSelectedPosterData({
      studentName: targetStu?.full_name || targetStu?.name || 'Participant',
      itemEnglish: itm?.name_eng || itm?.name || 'Arts Fest Event',
      phase: itm?.phase || itm?.category || (targetStu?.phase ? formatStudentCategory(targetStu.phase) : 'Senior'),
      prize: prizeStr,
      collegeName: studentCollege?.name || studentCollege?.short_name || '',
      chestNo: targetStu ? getCanonicalChestNo(targetStu) : (res.chest_no || ''),
    });
    setIsPosterOpen(true);
  };

  const handleSharePortal = () => {
    if (navigator.share) {
      navigator.share({
        title: '14th Wafy Arts Fest Student Portal',
        text: 'Track my events, results, and celebration posters live on the Wafy Arts Fest portal!',
        url: window.location.href,
      }).catch(() => {});
    } else {
      navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const myTotalPoints = useMemo(
    () => myResults.reduce((sum, r) => sum + (Number(r.points) || 0), 0),
    [myResults]
  );

  const myWinCount = useMemo(
    () => myResults.filter(r => r.published && Number(r.rank) >= 1 && Number(r.rank) <= 3).length,
    [myResults]
  );

  const liveScheduleCount = useMemo(
    () => studentSchedules.filter(s => s.status === 'On_Going').length,
    [studentSchedules]
  );

  const canonicalChest = targetStu ? getCanonicalChestNo(targetStu) : '—';
  const cicIdentifier = targetStu?.admission_no || targetStu?.cic_no;
  const photoUrl = cicIdentifier ? `/api/student-photo?cic=${encodeURIComponent(String(cicIdentifier))}` : null;

  const portalTabs: Array<{ id: StudentTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
    { id: 'schedule', label: 'My Schedule', icon: Calendar, badge: targetStu ? studentSchedules.length : undefined },
    { id: 'my_results', label: 'My Results', icon: Award, badge: targetStu && myWinCount > 0 ? myWinCount : undefined },
    { id: 'results', label: 'All Results', icon: Trophy },
  ];

  return (
    <div className="student-portal-theme space-y-6">
      {/* ── Two-Tone Digital Participant Pass ── */}
      <section
        aria-label="Participant Digital Pass"
        className="relative overflow-hidden rounded-3xl border border-[var(--sp-border)] bg-[var(--bg-surface)] shadow-xl"
      >
        <div
          className="relative grid grid-cols-1 lg:grid-cols-12 text-white"
          style={{ background: 'var(--sp-pass-bg)' }}
        >
          <TilePattern id="tiles-student-pass" className="text-emerald-200 opacity-[0.045]" />
          <div
            className="pointer-events-none absolute -top-24 left-1/3 w-80 h-80 rounded-full bg-emerald-400/10 blur-[110px]"
            aria-hidden="true"
          />

          {/* Left 8 cols: Participant Identity */}
          <div className="lg:col-span-8 relative z-10 p-4 sm:p-7 flex flex-col justify-between gap-4 sm:gap-5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="inline-flex items-center gap-2 text-[10px] sm:text-[11px] font-heading font-bold uppercase tracking-[0.12em] text-emerald-300/90">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                <span>14th Wafy Arts Fest • Pass</span>
              </div>
              {loggedInStudent ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-400/15 text-emerald-200 text-[10px] sm:text-[11px] font-heading font-semibold border border-emerald-400/30">
                  Verified Credential
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-400/15 text-amber-200 text-[10px] sm:text-[11px] font-heading font-semibold border border-amber-400/30">
                  Public Viewer
                </span>
              )}
            </div>

            <div className="flex items-start sm:items-center gap-3.5 sm:gap-5 min-w-0">
              <div className="relative w-14 h-14 sm:w-20 sm:h-20 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0 overflow-hidden shadow-lg">
                {photoUrl && !photoFailed ? (
                  <img
                    src={photoUrl}
                    alt={targetStu?.full_name || targetStu?.name || 'Student photo'}
                    className="w-full h-full object-cover"
                    onError={() => setPhotoFailed(true)}
                  />
                ) : (
                  <GraduationCap className="w-7 h-7 sm:w-8 sm:h-8 text-amber-300" />
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-1.5 sm:space-y-2">
                <h1 className="text-xl sm:text-3xl font-heading font-black tracking-tight text-white leading-tight break-words">
                  {targetStu?.full_name || targetStu?.name || (loggedInStudent ? 'Student Participant' : 'Student Portal')}
                </h1>

                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-emerald-100/80 font-sans">
                  <span className="inline-flex items-center gap-1.5 font-medium text-white/95">
                    <Building2 className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span className="leading-snug">
                      {studentCollege?.name ||
                        (userAfflNo
                          ? loggedInStudent?.college_name || `College #${userAfflNo}`
                          : loggedInStudent
                          ? 'Student College'
                          : 'Open Fest Showcase')}
                    </span>
                    {studentCollege?.short_name && (
                      <span className="text-emerald-200/70">({studentCollege.short_name})</span>
                    )}
                  </span>

                  {cicIdentifier && (
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-100 bg-white/10 px-2 py-0.5 rounded-md border border-white/15">
                      <Hash className="w-3 h-3 text-emerald-300" />
                      CIC {cicIdentifier}
                    </span>
                  )}

                  {targetStu?.phase && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-400/15 text-amber-200 text-[11px] font-heading font-semibold border border-amber-400/25">
                      {formatStudentCategory(targetStu.phase)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right 4 cols: Perforated Ticket Stub */}
          <div
            className="lg:col-span-4 relative z-10 p-4 sm:p-7 border-t lg:border-t-0 lg:border-l border-dashed border-white/20 flex flex-col justify-between gap-3.5 sm:gap-4"
            style={{ backgroundColor: 'var(--sp-pass-stub)' }}
          >
            <div className="flex items-center lg:items-start justify-between gap-3">
              <div>
                <div className="text-[10px] font-heading font-bold uppercase tracking-[0.16em] text-emerald-300/75">
                  Official Chest No.
                </div>
                <div className="text-2xl sm:text-4xl font-mono font-black tracking-tight tabular-nums text-amber-300 mt-0.5 sm:mt-1">
                  {targetStu && canonicalChest !== '—' ? `#${canonicalChest}` : '—'}
                </div>
              </div>
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-400/15 border border-amber-400/30 flex items-center justify-center text-amber-300 shrink-0">
                <Ticket className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              {loggedInStudent ? (
                <>
                  <button
                    onClick={() => setActiveTab('my_results')}
                    className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#091a14] text-xs font-heading font-bold transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:outline-none"
                  >
                    <Award className="w-3.5 h-3.5" />
                    <span>My Results</span>
                  </button>
                  <button
                    onClick={handleSharePortal}
                    className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-heading font-semibold border border-white/15 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:outline-none"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Share2 className="w-3.5 h-3.5" />}
                    <span>{copiedLink ? 'Copied' : 'Share'}</span>
                  </button>
                </>
              ) : (
                <Link
                  href="/student-login"
                  className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#091a14] text-xs font-heading font-bold transition-colors focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:outline-none"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Sign In with CIC</span>
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Bottom 4-Metric Telemetry Bar (hairline grid on all breakpoints) */}
        {targetStu && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-[var(--sp-border)] border-t border-[var(--sp-border)]">
            <div className="bg-[var(--sp-surface)] px-4 sm:px-5 py-3 sm:py-3.5 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-sans text-[var(--text-muted)]">Registered</div>
                <div className="text-base sm:text-lg font-mono font-extrabold tabular-nums text-[var(--sp-ink)]">
                  {studentRegistrations.length}
                </div>
              </div>
              <Ticket className="w-4 h-4 text-[var(--sp-emerald)] opacity-80 shrink-0" />
            </div>

            <div className="bg-[var(--sp-surface)] px-4 sm:px-5 py-3 sm:py-3.5 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-sans text-[var(--text-muted)]">Scheduled</div>
                <div className="text-base sm:text-lg font-mono font-extrabold tabular-nums text-[var(--sp-ink)] flex items-baseline gap-1.5">
                  <span>{studentSchedules.length}</span>
                  {liveScheduleCount > 0 && (
                    <span className="text-[10px] font-sans font-bold text-[var(--sp-emerald-text)]">
                      {liveScheduleCount} live
                    </span>
                  )}
                </div>
              </div>
              <Calendar className="w-4 h-4 text-[var(--sp-emerald)] opacity-80 shrink-0" />
            </div>

            <div className="bg-[var(--sp-surface)] px-4 sm:px-5 py-3 sm:py-3.5 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-sans text-[var(--text-muted)]">Podium Wins</div>
                <div className="text-base sm:text-lg font-mono font-extrabold tabular-nums text-[var(--sp-ink)]">
                  {myWinCount}
                </div>
              </div>
              <Trophy className="w-4 h-4 text-[var(--sp-gold)] opacity-90 shrink-0" />
            </div>

            <div className="bg-[var(--sp-surface)] px-4 sm:px-5 py-3 sm:py-3.5 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-sans text-[var(--text-muted)]">Points Earned</div>
                <div className="text-base sm:text-lg font-mono font-extrabold tabular-nums text-[var(--sp-ink)]">
                  {myTotalPoints}
                </div>
              </div>
              <Star className="w-4 h-4 text-[var(--sp-gold)] opacity-90 shrink-0" />
            </div>
          </div>
        )}
      </section>

      {/* ── Segmented Portal Navigation Bar (2x2 on mobile, 4-col on sm+) ── */}
      <nav
        aria-label="Student Portal Sections"
        className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1.5 rounded-2xl bg-[var(--sp-subtle)] border border-[var(--sp-border)]"
      >
        {portalTabs.map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-h-[42px] inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 py-2 rounded-xl text-xs font-heading transition-all cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--sp-emerald)] focus-visible:outline-none ${
                isActive
                  ? 'bg-[var(--sp-surface)] text-[var(--sp-emerald-text)] font-bold shadow-sm border border-[var(--sp-border)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--sp-ink)] font-medium'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-[var(--sp-emerald)]' : 'text-[var(--text-muted)]'}`} />
              <span className="truncate">{tab.label}</span>
              {tab.badge !== undefined && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold tabular-nums ${
                    isActive
                      ? 'bg-[var(--sp-emerald-soft)] text-[var(--sp-emerald-text)]'
                      : 'bg-[var(--sp-surface)] text-[var(--text-muted)]'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* ── Active Tab View ── */}
      {activeTab === 'dashboard' && (
        <StudentDashboardTab
          onNavigateTab={setActiveTab}
          rulebookUrl={festSettings.rulebook_url}
          studentCollege={studentCollege}
          myCollegeResults={myCollegeResults}
          notableStars={notableStars}
          topCollegesDisplay={topCollegesDisplay}
          userAfflNo={userAfflNo}
          publishedResults={publishedResults}
          displayedLatestResults={displayedLatestResults}
          resultsDisplayCount={resultsDisplayCount}
          setResultsDisplayCount={setResultsDisplayCount}
          studentSchedules={studentSchedules}
          allSchedules={schedules}
          announcements={announcements}
          isScheduleLocked={festSettings?.schedule_locked !== false && currentRole !== 'admin'}
          isLoggedIn={Boolean(loggedInStudent)}
        />
      )}

      {activeTab === 'schedule' && (
        <StudentScheduleTab
          loggedInStudent={loggedInStudent}
          targetStu={targetStu}
          studentSchedules={studentSchedules}
          studentRegistrations={studentRegistrations}
        />
      )}

      {activeTab === 'my_results' && (
        <StudentMyResultsTab
          targetStu={targetStu || null}
          guestStudent={guestStudent}
          guestSearchQuery={guestSearchQuery}
          setGuestSearchQuery={(q) => {
            setGuestSearchQuery(q);
            if (guestLookupError) setGuestLookupError(null);
          }}
          setGuestStudent={setGuestStudent}
          handleGuestLookup={handleGuestLookup}
          guestLookupError={guestLookupError}
          myResults={myResults}
          openPosterForResult={openPosterForResult}
        />
      )}

      {activeTab === 'results' && (
        <StudentAllResultsTab
          results={results}
          leaderboard={leaderboard}
        />
      )}

      <ResultPosterModal
        isOpen={isPosterOpen}
        onClose={() => setIsPosterOpen(false)}
        initialData={selectedPosterData}
      />
    </div>
  );
}
