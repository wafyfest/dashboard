'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { useFest } from '@/lib/context/FestContext';
import { festService } from '@/lib/services/festService';
import {
  GraduationCap,
  Share2,
  Award,
  Trophy,
  LogIn,
  LogOut,
  Calendar,
  Ticket,
  Star,
  Check,
  Building2,
  Hash,
  Search,
  ChevronRight,
  FileText,
  UserSearch,
  Copy,
  X,
  Bell,
  Sun,
  Moon,
  Palette,
  QrCode,
} from 'lucide-react';
import { TilePattern } from '@/components/fest/FestPattern';
import { getPointTableMode } from '@/lib/utils/championshipStandings';
import { Student, College, LeaderboardEntry, Registration, formatStudentCategory, hasResultPlaceOrGrade, getEffectiveStageMode, isNonTabulationEvent, isMultiStudentEvent } from '@/lib/types/fest';
import { ResultPosterModal, PosterInitialData } from '@/components/student/ResultPosterModal';
import { StudentQrPassCard } from '@/components/student/StudentQrPassCard';
import { StudentBottomNav } from '@/components/student/StudentBottomNav';
import {
  findStudentByIdentifier,
  getCanonicalChestNo,
  registrationContainsStudent,
} from '@/lib/utils/studentIdentity';
import { StudentDashboardTab } from '../student/tabs/StudentDashboardTab';
import { StudentScheduleTab } from '../student/tabs/StudentScheduleTab';
import { StudentMyResultsTab } from '../student/tabs/StudentMyResultsTab';
import { StudentAllResultsTab } from '../student/tabs/StudentAllResultsTab';

export type StudentTab = 'dashboard' | 'schedule' | 'my_results' | 'results' | 'pass';

interface StudentViewProps {
  activeTab?: StudentTab;
  onTabChange?: (tab: StudentTab) => void;
}

export function StudentView({ activeTab: controlledTab, onTabChange }: StudentViewProps = {}) {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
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
  const [copiedField, setCopiedField] = useState<'chest' | 'cic' | null>(null);
  const [showQuickLookup, setShowQuickLookup] = useState(false);
  const [selectedCollegeFilter, setSelectedCollegeFilter] = useState<string>('');
  const [portalThemePreset, setPortalThemePreset] = useState<'sunlit' | 'emerald' | 'blue'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('wsf_student_color_theme');
      if (saved === 'emerald' || saved === 'blue' || saved === 'sunlit') return saved;
    }
    return 'emerald';
  });

  const handleSelectColorTheme = (preset: 'sunlit' | 'emerald' | 'blue') => {
    setPortalThemePreset(preset);
    if (typeof window !== 'undefined') {
      localStorage.setItem('wsf_student_color_theme', preset);
    }
  };

  const { currentCollegeAfflNo, currentRole, refreshKey, triggerRefresh, signOut, theme, toggleTheme } = useFest();

  const themeOverrideStyle: React.CSSProperties | undefined = useMemo(() => {
    if (portalThemePreset === 'sunlit') {
      return theme === 'dark'
        ? ({
          '--sp-canvas': '#09090B',
          '--sp-surface': '#141418',
          '--sp-subtle': '#1F1F26',
          '--sp-ink': '#FAFAFA',
          '--sp-emerald': '#D97706',
          '--sp-emerald-hover': '#B45309',
          '--sp-emerald-soft': 'rgba(245, 158, 11, 0.14)',
          '--sp-emerald-text': '#FBBF24',
          '--sp-border': 'rgba(255, 255, 255, 0.1)',
        } as React.CSSProperties)
        : ({
          '--sp-canvas': '#FFF8E7',
          '--sp-surface': '#FFFDF5',
          '--sp-subtle': '#FEF3C7',
          '--sp-ink': '#2D1B06',
          '--sp-emerald': '#D97706',
          '--sp-emerald-hover': '#B45309',
          '--sp-emerald-soft': 'rgba(245, 158, 11, 0.14)',
          '--sp-emerald-text': '#92400E',
          '--sp-border': 'rgba(245, 158, 11, 0.28)',
        } as React.CSSProperties);
    }
    if (portalThemePreset === 'emerald') {
      return theme === 'dark'
        ? ({
          '--sp-canvas': '#09090B',
          '--sp-surface': '#121816',
          '--sp-subtle': '#1A2420',
          '--sp-ink': '#ECFDF5',
          '--sp-emerald': '#10B981',
          '--sp-emerald-hover': '#059669',
          '--sp-emerald-soft': 'rgba(16, 185, 129, 0.14)',
          '--sp-emerald-text': '#6EE7B7',
          '--sp-border': 'rgba(255, 255, 255, 0.1)',
        } as React.CSSProperties)
        : undefined;
    }
    if (portalThemePreset === 'blue') {
      return theme === 'dark'
        ? ({
          '--sp-canvas': '#09090B',
          '--sp-surface': '#111622',
          '--sp-subtle': '#192133',
          '--sp-ink': '#F8FAFC',
          '--sp-emerald': '#3B82F6',
          '--sp-emerald-hover': '#2563EB',
          '--sp-emerald-soft': 'rgba(59, 130, 246, 0.16)',
          '--sp-emerald-text': '#93C5FD',
          '--sp-border': 'rgba(255, 255, 255, 0.1)',
        } as React.CSSProperties)
        : ({
          '--sp-canvas': '#F5F8FC',
          '--sp-surface': '#FFFFFF',
          '--sp-subtle': '#E8EFFA',
          '--sp-ink': '#0F172A',
          '--sp-emerald': '#1D4ED8',
          '--sp-emerald-hover': '#1E40AF',
          '--sp-emerald-soft': 'rgba(29, 78, 216, 0.1)',
          '--sp-emerald-text': '#1E3A8A',
          '--sp-border': 'rgba(29, 78, 216, 0.16)',
        } as React.CSSProperties);
    }
    return undefined;
  }, [portalThemePreset, theme]);

  const [isPosterOpen, setIsPosterOpen] = useState(false);
  const [selectedPosterData, setSelectedPosterData] = useState<PosterInitialData>({
    studentName: '',
    itemEnglish: '',
    phase: '',
    prize: '',
    rank: 1,
    stageMode: 'onstage',
    photoUrl: null,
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

  const [bulletinCount, setBulletinCount] = useState(0);

  useEffect(() => {
    const handleCount = (e: Event) => {
      const customEvent = e as CustomEvent<{ count: number }>;
      if (customEvent.detail && typeof customEvent.detail.count === 'number') {
        setBulletinCount(customEvent.detail.count);
      }
    };
    window.addEventListener('wsf_notices_count', handleCount);
    return () => window.removeEventListener('wsf_notices_count', handleCount);
  }, []);

  const students = useMemo(() => festService.getStudents(), [refreshKey]);
  const colleges = useMemo(() => festService.getColleges(), [refreshKey]);
  const items = useMemo(() => festService.getItems(), [refreshKey]);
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

  const snapshotFetchedRef = React.useRef(false);

  useEffect(() => {
    let isMounted = true;
    festService.fetchServerLeaderboard().then(data => {
      if (isMounted && data && data.length > 0) {
        setServerLeaderboard(data);
      }
    });
    if (!snapshotFetchedRef.current) {
      const hasMissingNames = festService
        .getResults()
        .some(r => r.published && r.chest_no && !r.student_name);
      if (hasMissingNames) {
        snapshotFetchedRef.current = true;
        festService.fetchPublicSnapshotResults().then(ok => {
          if (isMounted && ok) triggerRefresh();
        });
      }
    }
    return () => {
      isMounted = false;
    };
  }, [refreshKey]);

  const leaderboard = serverLeaderboard.length > 0 ? serverLeaderboard : festService.getLeaderboard();
  const festSettings = useMemo(() => festService.getFestSettings(), [refreshKey]);

  const currentStudent: Student | undefined = useMemo(() => {
    if (loggedInStudent) {
      const targetId = loggedInStudent.id ? String(loggedInStudent.id) : '';
      const targetCic = loggedInStudent.cic_no != null ? String(loggedInStudent.cic_no).trim() : '';
      const targetAffl =
        loggedInStudent.college_affl_no != null && loggedInStudent.college_affl_no !== ''
          ? Number(loggedInStudent.college_affl_no)
          : undefined;

      const matched =
        (targetId ? students.find(s => String(s.id) === targetId) : undefined) ||
        (targetCic
          ? students.find(s => {
              const sCic = String(s.cic_no ?? s.admission_no ?? '').trim();
              if (!sCic || sCic !== targetCic) return false;
              if (targetAffl !== undefined && s.college_affl_no != null) {
                return Number(s.college_affl_no) === targetAffl;
              }
              return true;
            })
          : undefined);

      return matched || loggedInStudent;
    }
    return undefined;
  }, [loggedInStudent, students]);

  const targetStu = currentStudent || guestStudent || undefined;

  useEffect(() => {
    setPhotoFailed(false);
  }, [targetStu?.cic_no]);

  const userAfflNo: number | undefined = useMemo(() => {
    const raw =
      guestStudent?.college_affl_no ??
      loggedInStudent?.college_affl_no ??
      targetStu?.college_affl_no ??
      (currentRole === 'student' ? currentCollegeAfflNo : undefined) ??
      (typeof window !== 'undefined'
        ? JSON.parse(localStorage.getItem('arts_fest_student_session') || '{}')?.college_affl_no
        : undefined);
    return raw !== undefined && raw !== null && raw !== '' ? Number(raw) : undefined;
  }, [guestStudent, targetStu, loggedInStudent, currentRole, currentCollegeAfflNo]);

  const studentCollege: College | undefined = useMemo(() => {
    if (userAfflNo !== undefined) {
      const found =
        colleges.find(c => Number(c.affl_no) === Number(userAfflNo)) ||
        (targetStu?.college_id ? colleges.find(c => c.id === targetStu.college_id) : undefined);
      if (found) return found;
      if (
        loggedInStudent &&
        Number(loggedInStudent.college_affl_no) === Number(userAfflNo) &&
        (loggedInStudent.college_name || loggedInStudent.college_short_name)
      ) {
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

  const studentRegistrations = useMemo(() => {
    if (!targetStu) return [];
    const matched = registrations.filter(r => registrationContainsStudent(r, targetStu, students));
    // Deduplicate by item_id: group/submission events attach all team members to every row's participants[]
    const targetCic = String(targetStu.cic_no ?? targetStu.admission_no ?? '').trim();
    const byItem = new Map<string, Registration>();
    for (const reg of matched) {
      const key = String(reg.item_id ?? reg.id);
      const existing = byItem.get(key);
      if (!existing) {
        byItem.set(key, reg);
      } else if (targetCic && String(reg.cic_no ?? '').trim() === targetCic) {
        byItem.set(key, reg);
      }
    }
    return Array.from(byItem.values());
  }, [registrations, targetStu, students]);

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

  const [serverTop5Stars, setServerTop5Stars] = useState<any[]>([]);
  const [isLoadingNotableStars, setIsLoadingNotableStars] = useState(true);

  useEffect(() => {
    let active = true;
    setIsLoadingNotableStars(true);
    fetch('/api/notable-stars?scope=top5')
      .then(r => (r.ok ? r.json() : { stars: [] }))
      .then(payload => {
        if (active && Array.isArray(payload?.stars) && payload.stars.length > 0) {
          setServerTop5Stars(payload.stars);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsLoadingNotableStars(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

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
        const itm = res.item || items.find(i => Number(i.item_id || i.id) === Number(res.item_id));
        const isGroup = itm?.point_type === 'group' || itm?.item_type === 'Group';
        if (isGroup || isNonTabulationEvent(itm)) return;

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
      .slice(0, 5);
  }, [students, results, userAfflNo]);

  // Fest-wide fallback when the student's own college has no published podium points yet
  const festWideNotableStars = useMemo(() => {
    const map = new Map<string, { student: Partial<Student>; points: number; golds: number; silvers: number; bronzes: number }>();

    results.forEach(res => {
      if (!res.published || !res.chest_no) return;
      const itm = res.item || items.find(i => Number(i.item_id || i.id) === Number(res.item_id));
      const isGroup = itm?.point_type === 'group' || itm?.item_type === 'Group';
      if (isGroup || isNonTabulationEvent(itm)) return;

      const pts = Number(res.points) || 0;
      const rankNum = Number(res.rank) || 0;
      if (pts <= 0 && (rankNum < 1 || rankNum > 3)) return;

      const matchedStu =
        findStudentByIdentifier(students, res.chest_no, res.college_affl_no ? Number(res.college_affl_no) : undefined) ||
        findStudentByIdentifier(students, res.chest_no);
      const stuObj: Partial<Student> = matchedStu || {
        id: (res as any).student_id || `chest-${res.chest_no}`,
        name: res.student?.full_name || res.student?.name || `Chest #${res.chest_no}`,
        full_name: res.student?.full_name || res.student?.name,
        chest_no: res.chest_no,
        cic_no: res.student?.cic_no,
        admission_no: res.student?.admission_no,
        college_affl_no: res.college_affl_no ?? undefined,
        college_id: res.college?.id,
        phase: res.student?.phase || res.item?.phase,
      };

      const key = stuObj.id || String(stuObj.cic_no || res.chest_no);
      const current = map.get(key) || { student: stuObj, points: 0, golds: 0, silvers: 0, bronzes: 0 };
      current.points += pts;
      if (rankNum === 1) current.golds += 1;
      else if (rankNum === 2) current.silvers += 1;
      else if (rankNum === 3) current.bronzes += 1;
      map.set(key, current);
    });

    return Array.from(map.values())
      .sort((a, b) => b.points - a.points || b.golds - a.golds)
      .slice(0, 5);
  }, [students, results]);

  // Top 5 Notable Stars derived directly from individual-event Student Points (published only)
  const notableStars = useMemo(() => {
    const itemsById = new Map(items.map(i => [Number(i.item_id || i.id), i]));
    const collegesByAffl = new Map(colleges.map(c => [Number(c.affl_no), c]));

    type StarTally = {
      key: string;
      student: Partial<Student>;
      collegeName: string;
      collegeShort: string;
      points: number;
      golds: number;
      silvers: number;
      bronzes: number;
      wins: Array<{
        itemName: string;
        rank: number;
        points: number;
        grade?: string;
        prize: string;
      }>;
    };

    const map = new Map<string, StarTally>();

    results.forEach(res => {
      if (!res.published || !hasResultPlaceOrGrade(res)) return;
      const itm = res.item_id != null ? itemsById.get(Number(res.item_id)) : res.item;
      const isGroup = itm?.point_type === 'group' || itm?.item_type === 'Group';
      if (isGroup || isNonTabulationEvent(itm)) return;

      const cleanChest = (res.chest_no || '').trim();
      if (!cleanChest && !res.student?.id) return;

      const resAffl = res.college_affl_no != null ? Number(res.college_affl_no) : undefined;
      const matchedStu =
        (cleanChest ? findStudentByIdentifier(students, cleanChest, resAffl) : undefined) ||
        res.student ||
        undefined;

      const resolvedAffl = matchedStu?.college_affl_no != null
        ? Number(matchedStu.college_affl_no)
        : resAffl;
      const col = resolvedAffl != null
        ? collegesByAffl.get(resolvedAffl)
        : colleges.find(c => c.id === matchedStu?.college_id);

      const canonicalChest = matchedStu ? getCanonicalChestNo(matchedStu) : '';
      const chestNo = canonicalChest && canonicalChest !== '—' ? canonicalChest : cleanChest;

      const stuObj: Partial<Student> = matchedStu
        ? { ...matchedStu, chest_no: chestNo }
        : {
            id: (res as any).student_id || `chest-${chestNo}`,
            name: `Chest #${chestNo}`,
            full_name: `Chest #${chestNo}`,
            chest_no: chestNo,
            college_affl_no: resolvedAffl,
            phase: itm?.phase || '',
          };

      const key = stuObj.id
        ? `id:${stuObj.id}`
        : chestNo
          ? `chest:${chestNo.toUpperCase()}`
          : `cic:${stuObj.cic_no}`;

      let entry = map.get(key);
      if (!entry) {
        entry = {
          key,
          student: stuObj,
          collegeName: col?.name || col?.short_name || (resolvedAffl ? `College #${resolvedAffl}` : 'Wafy College'),
          collegeShort: col?.short_name || col?.code || (resolvedAffl ? `#${resolvedAffl}` : ''),
          points: 0,
          golds: 0,
          silvers: 0,
          bronzes: 0,
          wins: [],
        };
        map.set(key, entry);
      }

      const pts = Number(res.points) || 0;
      const rankNum = Number(res.rank) || 0;
      entry.points += pts;
      if (rankNum === 1) entry.golds += 1;
      else if (rankNum === 2) entry.silvers += 1;
      else if (rankNum === 3) entry.bronzes += 1;

      entry.wins.push({
        itemName: itm?.name_eng || itm?.name || 'Competition Event',
        rank: rankNum,
        points: pts,
        grade: res.grade && res.grade !== 'None' ? String(res.grade) : undefined,
        prize:
          rankNum === 1
            ? '1st Prize'
            : rankNum === 2
              ? '2nd Prize'
              : rankNum === 3
                ? '3rd Prize'
                : 'Merit',
      });
    });

    const top5FromPointsTable = Array.from(map.values())
      .filter(e => e.points > 0)
      .sort((a, b) =>
        b.points - a.points ||
        b.golds - a.golds ||
        b.silvers - a.silvers ||
        b.bronzes - a.bronzes ||
        String(a.student.full_name || a.student.name || '').localeCompare(
          String(b.student.full_name || b.student.name || '')
        )
      )
      .slice(0, 5)
      .map(e => ({
        student: e.student,
        points: e.points,
        golds: e.golds,
        silvers: e.silvers,
        bronzes: e.bronzes,
        collegeName: e.collegeName,
        collegeShort: e.collegeShort,
        topWins: [...e.wins].sort((a, b) => (a.rank || 99) - (b.rank || 99)).slice(0, 3),
      }));

    if (serverTop5Stars.length > 0) {
      return serverTop5Stars.slice(0, 5);
    }

    if (isLoadingNotableStars) {
      return [];
    }

    if (top5FromPointsTable.length > 0) {
      return top5FromPointsTable;
    }

    return [];
  }, [serverTop5Stars, isLoadingNotableStars, results, items, students, colleges]);

  const publishedResults = useMemo(() => {
    return results
      .filter(r => r.published && r.rank && r.rank <= 3)
      .sort((a, b) => new Date(b.created_at || '').getTime() - new Date(a.created_at || '').getTime());
  }, [results]);

  const displayedLatestResults = useMemo(() => {
    return publishedResults.slice(0, resultsDisplayCount);
  }, [publishedResults, resultsDisplayCount]);

  const topCollegesDisplay = useMemo(() => {
    const settings = festService.getFestSettings();
    const hiddenSections = Array.isArray(settings.point_table_hidden_sections)
      ? settings.point_table_hidden_sections
      : [];
    const tableMode = getPointTableMode(hiddenSections);
    const isLocked = Boolean(settings.point_table_locked) || hiddenSections.includes('overall');
    if (isLocked) {
      return { list: [], isUserInTop3: false, userEntry: null, isLocked: true, tableMode };
    }

    const fullLeaderboard = festService.getLeaderboard();
    const top3 = fullLeaderboard.slice(0, 3);
    const userCollegeInTop3 = top3.some(c => Number(c.college.affl_no) === Number(userAfflNo));

    if (userCollegeInTop3 || !userAfflNo) {
      return { list: top3, isUserInTop3: true, userEntry: null, isLocked: false, tableMode };
    }

    const userEntry = fullLeaderboard.find(c => Number(c.college.affl_no) === Number(userAfflNo));
    if (userEntry) {
      return { list: [...top3, userEntry], isUserInTop3: false, userEntry, isLocked: false, tableMode };
    }

    return { list: top3, isUserInTop3: false, userEntry: null, isLocked: false, tableMode };
  }, [leaderboard, userAfflNo, refreshKey]);

  const myResults = useMemo(() => {
    if (!targetStu) return [];
    return results.filter(r => {
      if (!r.published || !hasResultPlaceOrGrade(r)) return false;
      const isDirectChest = Boolean(r.chest_no && targetStu.chest_no && r.chest_no.trim() === targetStu.chest_no.trim());
      const isStudentMatch = Boolean(targetStu.id && ((r as any).student_id === targetStu.id || r.student?.id === targetStu.id));
      return isDirectChest || isStudentMatch;
    });
  }, [results, targetStu]);

  const resultsTargetStu = guestStudent || targetStu || null;

  const lookedUpResults = useMemo(() => {
    if (!resultsTargetStu) return [];
    return results.filter(r => {
      if (!r.published || !hasResultPlaceOrGrade(r)) return false;
      const isDirectChest = Boolean(r.chest_no && resultsTargetStu.chest_no && r.chest_no.trim() === resultsTargetStu.chest_no.trim());
      const isStudentMatch = Boolean(resultsTargetStu.id && ((r as any).student_id === resultsTargetStu.id || r.student?.id === resultsTargetStu.id));
      return isDirectChest || isStudentMatch;
    });
  }, [results, resultsTargetStu]);

  const handleGuestLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const query = guestSearchQuery.trim();
    if (!query) return;

    setGuestLookupError(null);
    const matched = findStudentByIdentifier(students, query);
    if (matched) {
      setGuestStudent(matched);
      setShowQuickLookup(false);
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
      const resStu = matchedResult.student as any;
      setGuestStudent({
        id: (matchedResult as any).student_id || `chest-${matchedResult.chest_no}`,
        name: resStu?.full_name || resStu?.name || `Chest #${matchedResult.chest_no}`,
        full_name: resStu?.full_name || resStu?.name,
        cic_no: resStu?.cic_no ?? resStu?.admission_no,
        admission_no: resStu?.admission_no ?? resStu?.cic_no,
        photo_url: resStu?.photo_url ?? null,
        chest_no: matchedResult.chest_no,
        college_affl_no: matchedResult.college_affl_no,
        phase: resStu?.phase || 'General',
      } as Student);
      setShowQuickLookup(false);
      return;
    }

    setGuestLookupError(`No participant found for "${query}". Try a valid Chest Number or sign in with your CIC.`);
  };

  const openPosterForResult = (res: any) => {
    const rawRank = Number(res?.rank);
    let rankNum: number = Number.isFinite(rawRank) ? rawRank : 0;
    if (rankNum < 1 || rankNum > 3) {
      const prizeLower = String(res?.prize || '').toLowerCase();
      if (prizeLower.includes('1') || prizeLower.includes('first')) rankNum = 1;
      else if (prizeLower.includes('2') || prizeLower.includes('second')) rankNum = 2;
      else if (prizeLower.includes('3') || prizeLower.includes('third')) rankNum = 3;
    }
    if (!res?.published || rankNum < 1 || rankNum > 3) {
      return;
    }

    const itm =
      res.item ||
      items.find(i => Number(i.item_id) === Number(res.item_id)) ||
      festService.getItem(res.item_id);
    if (isMultiStudentEvent(itm)) {
      return;
    }
    const defaultPrize = rankNum === 1 ? 'First Prize' : rankNum === 2 ? 'Second Prize' : 'Third Prize';
    const prizeStr = String(res?.prize || '').trim() || defaultPrize;
    const stageMode = getEffectiveStageMode(itm);
    const posterStu = resultsTargetStu;
    const resStu = res.student as any;
    const posterCol = posterStu?.college_affl_no
      ? colleges.find(c => Number(c.affl_no) === Number(posterStu.college_affl_no) || c.id === posterStu.college_id)
      : undefined;

    const posterCic =
      posterStu?.admission_no ||
      posterStu?.cic_no ||
      posterStu?.cic_number ||
      resStu?.admission_no ||
      resStu?.cic_no;
    const canonicalChest = posterStu ? getCanonicalChestNo(posterStu) : (res.chest_no || '');
    const dbPhotoUrl = posterStu?.photo_url || resStu?.photo_url || null;

    const photoCandidates: string[] = [];
    if (posterCic) {
      photoCandidates.push(`/api/student-photo?cic=${encodeURIComponent(String(posterCic))}`);
    }
    if (canonicalChest && canonicalChest !== '—' && String(canonicalChest) !== String(posterCic || '')) {
      photoCandidates.push(`/api/student-photo?cic=${encodeURIComponent(String(canonicalChest))}`);
    }
    if (dbPhotoUrl) {
      photoCandidates.push(String(dbPhotoUrl));
    }

    setSelectedPosterData({
      studentKey: String(posterCic || canonicalChest || posterStu?.id || resStu?.id || 'student').trim(),
      studentName: posterStu?.full_name || posterStu?.name || resStu?.full_name || resStu?.name || 'Participant',
      itemEnglish: itm?.name_eng || itm?.name || res.item_name || 'Arts Fest Event',
      phase: itm?.phase || itm?.category || (posterStu?.phase ? formatStudentCategory(posterStu.phase) : 'Senior'),
      prize: prizeStr,
      rank: rankNum as 1 | 2 | 3,
      stageMode,
      photoUrl: photoCandidates[0] || null,
      photoUrls: photoCandidates,
      collegeName: res.college?.name || res.college?.short_name || posterCol?.name || posterCol?.short_name || studentCollege?.name || '',
      chestNo: canonicalChest,
    });
    setIsPosterOpen(true);
  };

  const handleSharePortal = () => {
    if (navigator.share) {
      navigator.share({
        title: '14th State Wafy Wafiyya Arts Fest Student Portal',
        text: 'Track my events, results, and celebration posters live on the 14th State Wafy Wafiyya Arts Fest portal!',
        url: window.location.href,
      }).catch(() => { });
    } else {
      navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const handleCopyIdentifier = (type: 'chest' | 'cic', value: string) => {
    if (!value || value === '—') return;
    navigator.clipboard.writeText(value).catch(() => { });
    setCopiedField(type);
    setTimeout(() => setCopiedField(null), 1800);
  };

  const handleSignOutStudent = async () => {
    await signOut();
    router.push('/student-login');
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
  const displayName = targetStu?.full_name || targetStu?.name || (loggedInStudent ? 'Student Participant' : 'Guest Viewer');

  const handleCollegeSelectForResults = (collegeCode: string) => {
    setSelectedCollegeFilter(collegeCode);
    setActiveTab('results');
  };

  return (
    <div
      className="student-portal-theme space-y-4 sm:space-y-5 select-none"
      style={themeOverrideStyle}
    >
      {/* ── Native Mobile App Top Bar (replaces website Header on < md) ── */}
      <header className="flex md:hidden items-center justify-between gap-3 px-0.5 pt-2.5">
        {activeTab === 'dashboard' ? (
          <button
            type="button"
            onClick={() => setActiveTab('pass')}
            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer group active:scale-[0.98] transition-transform"
          >
            <div className="w-11 h-11 rounded-full bg-[var(--sp-pass-bg)] border-2 border-[var(--sp-gold)]/75 flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
              {photoUrl && !photoFailed ? (
                <img
                  src={photoUrl}
                  alt={displayName}
                  className="w-full h-full object-cover"
                  onError={() => setPhotoFailed(true)}
                />
              ) : (
                <GraduationCap className="w-5 h-5 text-[#FFD23F]" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-sans text-[var(--text-muted)] leading-none">
                {loggedInStudent || guestStudent ? 'Hello,' : 'Welcome to'}
              </div>
              <div className="text-sm font-heading font-black text-[var(--sp-ink)] truncate mt-0.5 group-hover:text-[var(--sp-emerald-text)] transition-colors">
                {loggedInStudent || guestStudent ? displayName : 'Wafy Arts Fest'}
              </div>
              {(loggedInStudent || guestStudent) && (
                <div className="text-[10px] font-sans text-[var(--text-muted)] truncate mt-0.5 flex items-center gap-1">
                  <span className="truncate">
                    {studentCollege?.short_name || studentCollege?.name || (userAfflNo ? `College #${userAfflNo}` : 'Wafy Arts Fest')}
                  </span>
                  {cicIdentifier && (
                    <span className="font-mono opacity-80 shrink-0">• CIC {cicIdentifier}</span>
                  )}
                </div>
              )}
            </div>
          </button>
        ) : (
          <div className="min-w-0 px-1">
            <div className="text-[10px] font-heading font-bold uppercase tracking-wider text-[var(--sp-emerald-text)]">
              14th State Wafy Wafiyya Arts Fest
            </div>
            <h1 className="text-lg font-heading font-black text-[var(--sp-ink)] leading-tight truncate">
              {activeTab === 'schedule'
                ? 'My Schedule'
                : activeTab === 'my_results'
                  ? 'My Results'
                  : activeTab === 'results'
                    ? 'Results & Trophy'
                    : 'Profile'}
            </h1>
          </div>
        )}

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('wsf_open_notices'))}
            aria-label="Festival Bulletins"
            className="relative w-10 h-10 rounded-full bg-[var(--sp-surface)] border border-[var(--sp-border)] flex items-center justify-center text-[var(--sp-ink)] active:scale-95 transition-transform cursor-pointer shadow-xs"
          >
            <Bell className="w-4 h-4" />
            {(bulletinCount > 0 || announcements.length > 0) && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[var(--sp-crimson)] text-white text-[9px] font-mono font-bold flex items-center justify-center ring-2 ring-[var(--sp-canvas)]">
                {bulletinCount > 0 ? bulletinCount : announcements.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
            className="w-10 h-10 rounded-full bg-[var(--sp-surface)] border border-[var(--sp-border)] flex items-center justify-center text-[var(--sp-ink)] active:scale-95 transition-transform cursor-pointer shadow-xs"
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-[var(--sp-gold)]" />}
          </button>
        </div>
      </header>

      {/* ── Quick Guest Lookup Bar (toggled from Public Viewer or Pass tab) ── */}
      {showQuickLookup && (
        <div className="rounded-2xl border border-[var(--sp-border)] bg-[var(--sp-surface)] p-3.5 shadow-sm space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-heading font-bold text-[var(--sp-ink)] flex items-center gap-1.5">
              <UserSearch className="w-3.5 h-3.5 text-[var(--sp-emerald)]" />
              Find Participant by Chest No, CIC or Name
            </span>
            <button
              type="button"
              onClick={() => setShowQuickLookup(false)}
              className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--sp-ink)] cursor-pointer"
              aria-label="Close lookup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <form onSubmit={handleGuestLookup} className="flex items-center gap-2">
            <input
              type="text"
              value={guestSearchQuery}
              onChange={(e) => {
                setGuestSearchQuery(e.target.value);
                if (guestLookupError) setGuestLookupError(null);
              }}
              placeholder="e.g. 412 or CIC number..."
              className="flex-1 min-w-0 px-3 py-2 text-xs rounded-xl bg-[var(--sp-subtle)]/70 border border-[var(--sp-border)] text-[var(--sp-ink)] placeholder:text-[var(--text-muted)] focus-visible:ring-2 focus-visible:ring-[var(--sp-emerald)] focus-visible:outline-none"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-[var(--sp-emerald)] hover:bg-[var(--sp-emerald-hover)] text-white text-xs font-heading font-bold shrink-0 cursor-pointer"
            >
              Find
            </button>
          </form>
          {guestLookupError && (
            <p className="text-[11px] text-[var(--sp-crimson)] font-sans">{guestLookupError}</p>
          )}
        </div>
      )}

      {/* ── Two-Tone Digital Participant Pass (Desktop md+ on Overview only; Profile has its own card) ── */}
      {activeTab === 'dashboard' && (
        <section
          aria-label="Participant Digital Pass"
          className="hidden md:block relative overflow-hidden rounded-3xl border border-[var(--sp-border)] bg-[var(--sp-surface)] shadow-xl"
        >
          <div
            className="relative grid grid-cols-1 lg:grid-cols-12 text-[#FFFDF5]"
            style={{ background: 'var(--sp-pass-bg)' }}
          >
            <TilePattern id="tiles-student-pass" className="text-amber-200 opacity-[0.055]" />
            <div
              className="pointer-events-none absolute -top-24 left-1/3 w-80 h-80 rounded-full bg-[#FFB800]/15 blur-[110px]"
              aria-hidden="true"
            />

            {/* Left 8 cols: Participant Identity */}
            <div className="lg:col-span-8 relative z-10 p-4 sm:p-7 flex flex-col justify-between gap-4 sm:gap-5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="inline-flex items-center gap-2 text-[10px] sm:text-[11px] font-heading font-bold uppercase tracking-[0.12em] text-[#FFD23F]">
                  <span className="w-2 h-2 rounded-full bg-[#E62E2D] animate-pulse shrink-0" />
                  <span>14th State Wafy Wafiyya Arts Fest • Pass</span>
                </div>
                {loggedInStudent ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FFB800]/15 text-[#FFD23F] text-[10px] sm:text-[11px] font-heading font-semibold border border-[#FFB800]/35">
                    Verified Credential
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 text-[#FFF8E7] text-[10px] sm:text-[11px] font-heading font-semibold border border-white/20">
                    {guestStudent ? 'Guest Lookup' : 'Public Viewer'}
                  </span>
                )}
              </div>

              <div className="flex items-start sm:items-center gap-3.5 sm:gap-5 min-w-0">
                <div className="relative w-14 h-14 sm:w-20 sm:h-20 rounded-2xl bg-white/10 border border-[#FFD23F]/30 flex items-center justify-center shrink-0 overflow-hidden shadow-lg">
                  {photoUrl && !photoFailed ? (
                    <img
                      src={photoUrl}
                      alt={displayName}
                      className="w-full h-full object-cover"
                      onError={() => setPhotoFailed(true)}
                    />
                  ) : (
                    <GraduationCap className="w-7 h-7 sm:w-8 sm:h-8 text-[#FFD23F]" />
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1.5 sm:space-y-2">
                  <h1 className="text-xl sm:text-3xl font-heading font-black tracking-tight text-[#FFFDF5] leading-tight break-words">
                    {targetStu?.full_name || targetStu?.name || (loggedInStudent ? 'Student Participant' : 'Student Portal')}
                  </h1>

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-[#FFF8E7]/85 font-sans">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#FFFDF5]">
                      <Building2 className="w-3.5 h-3.5 text-[#FFD23F] shrink-0" />
                      <span className="leading-snug">
                        {studentCollege?.short_name ||
                          studentCollege?.name ||
                          (userAfflNo
                            ? loggedInStudent?.college_name || `College #${userAfflNo}`
                            : loggedInStudent
                              ? 'Student College'
                              : 'Open Fest Showcase')}
                      </span>
                    </span>

                    {cicIdentifier && (
                      <button
                        type="button"
                        onClick={() => handleCopyIdentifier('cic', String(cicIdentifier))}
                        className="inline-flex items-center gap-1 font-mono text-[11px] text-[#FFF8E7] bg-white/10 hover:bg-white/20 px-2 py-0.5 rounded-md border border-white/15 transition-colors cursor-pointer"
                        title="Tap to copy CIC"
                      >
                        <Hash className="w-3 h-3 text-[#FFD23F]" />
                        <span>{copiedField === 'cic' ? 'Copied!' : `CIC ${cicIdentifier}`}</span>
                      </button>
                    )}

                    {targetStu?.phase && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#FFB800]/20 text-[#FFD23F] text-[11px] font-heading font-semibold border border-[#FFB800]/30">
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
                <button
                  type="button"
                  onClick={() => handleCopyIdentifier('chest', canonicalChest)}
                  className="text-left group cursor-pointer"
                  title="Tap to copy Chest No."
                >
                  <div className="text-[10px] font-heading font-bold uppercase tracking-[0.16em] text-[#FFD23F]/80 flex items-center gap-1.5">
                    <span>Official Chest No.</span>
                    {targetStu && canonicalChest !== '—' && (
                      <span className="inline-flex items-center gap-0.5 text-[9px] text-[#FFF8E7]/70">
                        {copiedField === 'chest' ? <Check className="w-2.5 h-2.5 text-[#FFD23F]" /> : <Copy className="w-2.5 h-2.5" />}
                        {copiedField === 'chest' ? 'Copied' : ''}
                      </span>
                    )}
                  </div>
                  <div className="text-2xl sm:text-4xl font-mono font-black tracking-tight tabular-nums text-[#FFD23F] mt-0.5 sm:mt-1 group-hover:scale-[1.02] transition-transform">
                    {targetStu && canonicalChest !== '—' ? `#${canonicalChest}` : '—'}
                  </div>
                </button>
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#FFB800]/15 border border-[#FFD23F]/30 flex items-center justify-center text-[#FFD23F] shrink-0">
                  <Ticket className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                {targetStu ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setActiveTab('my_results')}
                      className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFB800] hover:bg-[#FFD23F] text-[#2D1B06] text-xs font-heading font-extrabold transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[#FFD23F] focus-visible:outline-none"
                    >
                      <Award className="w-3.5 h-3.5" />
                      <span>My Results</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSharePortal}
                      className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-[#FFFDF5] text-xs font-heading font-semibold border border-white/15 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[#FFD23F] focus-visible:outline-none"
                    >
                      {copiedLink ? <Check className="w-3.5 h-3.5 text-[#FFD23F]" /> : <Share2 className="w-3.5 h-3.5" />}
                      <span>{copiedLink ? 'Copied' : 'Share'}</span>
                    </button>
                    {cicIdentifier && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('pass')}
                        title="View & Download QR Pass"
                        className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-[#FFD23F] text-xs font-heading font-semibold border border-[#FFD23F]/30 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[#FFD23F] focus-visible:outline-none"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>QR</span>
                      </button>
                    )}
                  </>
                ) : (
                  <div className="flex items-center gap-2 w-full">
                    <Link
                      href="/student-login"
                      className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-[#FFB800] hover:bg-[#FFD23F] text-[#2D1B06] text-xs font-heading font-extrabold transition-colors focus-visible:ring-2 focus-visible:ring-[#FFD23F] focus-visible:outline-none"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>Sign In</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => setShowQuickLookup(true)}
                      className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-[#FFFDF5] text-xs font-heading font-semibold border border-white/15 transition-colors cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>Find</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bottom 4-Metric Telemetry Bar (hairline grid on all breakpoints) */}
          {targetStu && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-[var(--sp-border)] border-t border-[var(--sp-border)]">
              <button
                type="button"
                onClick={() => setActiveTab('schedule')}
                className="bg-[var(--sp-surface)] hover:bg-[var(--sp-subtle)]/50 px-4 sm:px-5 py-3 sm:py-3.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
              >
                <div>
                  <div className="text-[11px] font-sans text-[var(--text-muted)]">Registered</div>
                  <div className="text-base sm:text-lg font-mono font-extrabold tabular-nums text-[var(--sp-ink)]">
                    {studentRegistrations.length}
                  </div>
                </div>
                <Ticket className="w-4 h-4 text-[var(--sp-emerald)] opacity-85 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('schedule')}
                className="bg-[var(--sp-surface)] hover:bg-[var(--sp-subtle)]/50 px-4 sm:px-5 py-3 sm:py-3.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
              >
                <div>
                  <div className="text-[11px] font-sans text-[var(--text-muted)]">Scheduled</div>
                  <div className="text-base sm:text-lg font-mono font-extrabold tabular-nums text-[var(--sp-ink)] flex items-baseline gap-1.5">
                    <span>{studentSchedules.length}</span>
                    {liveScheduleCount > 0 && (
                      <span className="text-[10px] font-sans font-bold text-[var(--sp-crimson)]">
                        {liveScheduleCount} live
                      </span>
                    )}
                  </div>
                </div>
                <Calendar className="w-4 h-4 text-[var(--sp-emerald)] opacity-85 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('my_results')}
                className="bg-[var(--sp-surface)] hover:bg-[var(--sp-subtle)]/50 px-4 sm:px-5 py-3 sm:py-3.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
              >
                <div>
                  <div className="text-[11px] font-sans text-[var(--text-muted)]">Podium Wins</div>
                  <div className="text-base sm:text-lg font-mono font-extrabold tabular-nums text-[var(--sp-ink)]">
                    {myWinCount}
                  </div>
                </div>
                <Trophy className="w-4 h-4 text-[var(--sp-gold)] shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('my_results')}
                className="bg-[var(--sp-surface)] hover:bg-[var(--sp-subtle)]/50 px-4 sm:px-5 py-3 sm:py-3.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
              >
                <div>
                  <div className="text-[11px] font-sans text-[var(--text-muted)]">Points Earned</div>
                  <div className="text-base sm:text-lg font-mono font-extrabold tabular-nums text-[var(--sp-ink)]">
                    {myTotalPoints}
                  </div>
                </div>
                <Star className="w-4 h-4 text-[var(--sp-gold)] shrink-0" />
              </button>
            </div>
          )}
        </section>
      )}

      {/* ── Active Tab View ── */}
      <div>
        <motion.div
          key={activeTab}
          initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.12, ease: 'easeOut' }}
        >
          {activeTab === 'dashboard' && (
            <StudentDashboardTab
              onNavigateTab={setActiveTab}
              onSelectCollege={handleCollegeSelectForResults}
              rulebookUrl={festSettings.rulebook_url}
              studentCollege={studentCollege}
              myCollegeResults={myCollegeResults}
              notableStars={notableStars}
            isLoadingNotableStars={isLoadingNotableStars}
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
              myWinCount={myWinCount}
              myTotalPoints={myTotalPoints}
              myResults={myResults}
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
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setActiveTab('results')}
                className="md:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--sp-surface)] border border-[var(--sp-border)] text-xs font-heading font-bold text-[var(--sp-ink)] active:scale-95 transition-transform cursor-pointer"
              >
                <span>← All Results &amp; Trophy</span>
              </button>
              <StudentMyResultsTab
                targetStu={resultsTargetStu}
                guestStudent={guestStudent}
                guestSearchQuery={guestSearchQuery}
                setGuestSearchQuery={(q) => {
                  setGuestSearchQuery(q);
                  if (guestLookupError) setGuestLookupError(null);
                }}
                setGuestStudent={setGuestStudent}
                handleGuestLookup={handleGuestLookup}
                guestLookupError={guestLookupError}
                myResults={lookedUpResults}
                students={students}
                openPosterForResult={openPosterForResult}
              />
            </div>
          )}

          {activeTab === 'results' && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setActiveTab('my_results')}
                className="md:hidden w-full rounded-2xl p-4 text-[#FFFDF5] flex items-center justify-between gap-3 shadow-sm active:scale-[0.98] transition-transform cursor-pointer"
                style={{ backgroundImage: 'linear-gradient(172deg, rgb(14, 31, 24) 8%, rgb(30, 66, 52) 54%, rgb(10, 23, 17) 92%)' }}
              >
                <div className="flex items-center gap-3 min-w-0 text-left">
                  <span className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                    <Award className="w-4 h-4 text-[#FFD23F]" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-heading font-extrabold text-[#FFFDF5] truncate">
                      My Results &amp; Celebration Posters
                    </div>
                    <div className="text-[11px] text-[#FFF8E7]/80 truncate">
                      {myWinCount > 0 ? `${myWinCount} wins • ${myTotalPoints} pts` : 'Check your personal wins & posters'}
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#FFD23F] shrink-0" />
              </button>

              <StudentAllResultsTab
                results={results}
                leaderboard={leaderboard}
                colleges={colleges}
                items={items}
                userAfflNo={userAfflNo}
                initialCollegeFilter={selectedCollegeFilter}
                onClearCollegeFilter={() => setSelectedCollegeFilter('')}
              />
            </div>
          )}

          {activeTab === 'pass' && (
            <div className="space-y-5 max-w-2xl mx-auto">
              {/* Deep Espresso Identity Card with Inset Frosted-Gold Tiles (NAPS Profile Pattern) */}
              <section
                className="relative overflow-hidden rounded-3xl p-5 sm:p-7 text-[#FFFDF5] shadow-xl border border-[#af9e81]/30"
                style={{ background: 'linear-gradient(168deg, rgb(35, 18, 9) 8%, rgb(86, 50, 25) 48%, rgb(26, 13, 6) 92%)' }}
              >
                <TilePattern id="tiles-pass-tab" className="text-amber-200 opacity-[0.06]" />
                <div className="relative z-10 space-y-5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-16 h-16 rounded-2xl bg-white/10 border border-[#FFD23F]/40 flex items-center justify-center overflow-hidden shrink-0">
                        {photoUrl && !photoFailed ? (
                          <img
                            src={photoUrl}
                            alt={displayName}
                            className="w-full h-full object-cover"
                            onError={() => setPhotoFailed(true)}
                          />
                        ) : (
                          <GraduationCap className="w-7 h-7 text-[#FFD23F]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-lg sm:text-xl font-heading font-black text-[#FFFDF5] leading-tight break-words">
                          {displayName}
                        </h2>
                        <p className="text-xs font-mono text-[#FAF0E6]/80 mt-0.5">
                          {cicIdentifier ? `@cic-${cicIdentifier}` : 'Public Fest Viewer'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Inset Frosted Metadata Tiles */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 px-3.5 py-2.5">
                      <div className="text-[10px] uppercase tracking-wider text-[#FAF0E6]/70 font-heading font-semibold">
                        College
                      </div>
                      <div className="text-xs font-heading font-bold text-[#FFFDF5] truncate mt-0.5">
                        {studentCollege?.short_name ||
                          studentCollege?.name ||
                          (userAfflNo
                            ? loggedInStudent?.college_short_name || loggedInStudent?.college_name || `College #${userAfflNo}`
                            : 'Wafy Arts Fest')}
                      </div>
                    </div>
                    <div className="rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 px-3.5 py-2.5">
                      <div className="text-[10px] uppercase tracking-wider text-[#FAF0E6]/70 font-heading font-semibold">
                        Category
                      </div>
                      <div className="text-xs font-heading font-bold text-[#FFFDF5] truncate mt-0.5">
                        {targetStu?.phase ? formatStudentCategory(targetStu.phase) : 'General'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyIdentifier('chest', canonicalChest)}
                      className="rounded-2xl bg-white/10 hover:bg-white/15 backdrop-blur-sm border border-white/15 px-3.5 py-2.5 text-left transition-colors cursor-pointer"
                    >
                      <div className="text-[10px] uppercase tracking-wider text-[#FAF0E6]/70 font-heading font-semibold">
                        Chest No.
                      </div>
                      <div className="text-xs font-mono font-extrabold text-[#FDE68A] mt-0.5">
                        {copiedField === 'chest' ? 'Copied!' : targetStu && canonicalChest !== '—' ? `#${canonicalChest}` : '—'}
                      </div>
                    </button>
                  </div>
                </div>
              </section>

              {cicIdentifier && (
                <StudentQrPassCard
                  cicNo={String(cicIdentifier)}
                  name={displayName}
                  collegeName={
                    studentCollege?.name ||
                    studentCollege?.short_name ||
                    loggedInStudent?.college_name ||
                    (userAfflNo ? `College #${userAfflNo}` : 'Wafy Arts Fest')
                  }
                  chestNo={canonicalChest}
                  festName={festSettings?.fest_name}
                />
              )}

              {/* Grouped Action List */}
              <section className="rounded-3xl bg-[var(--sp-surface)] border border-[var(--sp-border)] divide-y divide-[var(--sp-border)] overflow-hidden shadow-sm">
                <button
                  type="button"
                  onClick={() => setActiveTab('my_results')}
                  className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-[var(--sp-subtle)]/50 transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-xl bg-[var(--sp-emerald-soft)] text-[var(--sp-emerald-text)] flex items-center justify-center">
                      <UserSearch className="w-4 h-4" />
                    </span>
                    <div>
                      <div className="text-sm font-heading font-bold text-[var(--sp-ink)]">Find Another Participant</div>
                      <div className="text-[11px] text-[var(--text-muted)]">View results by Chest No., CIC, or Name</div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[var(--text-muted)]" />
                </button>

                {/* Color Theme Selector */}
                <div className="px-5 py-4 space-y-2.5">
                  <div className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-xl bg-[var(--sp-gold-soft)] text-[var(--sp-gold-text)] flex items-center justify-center shrink-0">
                      <Palette className="w-4 h-4" />
                    </span>
                    <div>
                      <div className="text-sm font-heading font-bold text-[var(--sp-ink)]">Color Theme</div>
                      <div className="text-[11px] text-[var(--text-muted)]">Customize your portal palette</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    {(
                      [
                        { id: 'emerald', label: 'Emerald', swatch: 'bg-[#0F5132]' },
                        { id: 'sunlit', label: 'Sunlit', swatch: 'bg-[#FFB800]' },
                        { id: 'blue', label: 'Blue', swatch: 'bg-[#1D4ED8]' },
                      ] as const
                    ).map((opt) => {
                      const active = portalThemePreset === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleSelectColorTheme(opt.id)}
                          className={`min-h-[38px] px-2.5 py-2 rounded-xl border text-xs font-heading font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${active
                              ? 'bg-[var(--sp-emerald-soft)] border-[var(--sp-emerald)] text-[var(--sp-emerald-text)] shadow-xs'
                              : 'bg-[var(--sp-subtle)]/50 border-[var(--sp-border)] text-[var(--text-secondary)] hover:text-[var(--sp-ink)]'
                            }`}
                        >
                          <span className={`w-2.5 h-2.5 rounded-full ${opt.swatch} shrink-0`} />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {festSettings.rulebook_url && (
                  <a
                    href={festSettings.rulebook_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-[var(--sp-subtle)]/50 transition-colors text-left"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-9 h-9 rounded-xl bg-amber-500/15 text-[var(--sp-gold-text)] flex items-center justify-center">
                        <FileText className="w-4 h-4" />
                      </span>
                      <div>
                        <div className="text-sm font-heading font-bold text-[var(--sp-ink)]">Official Fest Rulebook</div>
                        <div className="text-[11px] text-[var(--text-muted)]">Guidelines &amp; judging criteria</div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[var(--text-muted)]" />
                  </a>
                )}

                {loggedInStudent ? (
                  <button
                    type="button"
                    onClick={handleSignOutStudent}
                    className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-rose-500/10 transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-9 h-9 rounded-xl bg-[var(--sp-crimson-soft)] text-[var(--sp-crimson)] flex items-center justify-center">
                        <LogOut className="w-4 h-4" />
                      </span>
                      <div>
                        <div className="text-sm font-heading font-bold text-[var(--sp-crimson)]">Sign Out</div>
                        <div className="text-[11px] text-[var(--text-muted)]">Exit your verified student session</div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[var(--sp-crimson)]" />
                  </button>
                ) : (
                  <Link
                    href="/student-login"
                    className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-[var(--sp-subtle)]/50 transition-colors text-left"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-9 h-9 rounded-xl bg-[var(--sp-emerald)] text-white flex items-center justify-center">
                        <LogIn className="w-4 h-4" />
                      </span>
                      <div>
                        <div className="text-sm font-heading font-bold text-[var(--sp-ink)]">Sign In with CIC Number</div>
                        <div className="text-[11px] text-[var(--text-muted)]">Access personal schedule &amp; results</div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[var(--text-muted)]" />
                  </Link>
                )}
              </section>
            </div>
          )}
        </motion.div>
      </div>

      {/* ── Sticky Mobile Bottom Navigation Bar ── */}
      <StudentBottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        scheduleCount={targetStu ? studentSchedules.length : undefined}
        liveScheduleCount={liveScheduleCount}
        winCount={targetStu ? myWinCount : undefined}
      />

      <ResultPosterModal
        isOpen={isPosterOpen}
        onClose={() => setIsPosterOpen(false)}
        initialData={selectedPosterData}
      />
    </div>
  );
}
