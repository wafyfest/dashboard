'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import * as THREE from 'three';
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  ArrowRight,
  Trophy,
  Play,
  RotateCcw,
  Loader2,
  User,
  Target,
  ShieldAlert,
  X,
  Volume2,
  VolumeX,
  Home,
  Camera,
  Crown,
} from 'lucide-react';
import { Top3PhotoCropperModal } from './Top3PhotoCropperModal';

interface LeaderboardRow {
  rank?: number;
  cicno: string;
  student_name: string;
  college_name: string;
  aff_no: string;
  player_type?: string;
  photo_url?: string | null;
  high_score: number;
  words_completed: number;
}

interface StudentProfile {
  cicno: string;
  student_name: string;
  college_name: string;
  aff_no: string;
  player_type?: string;
}

type GamePhase =
  | 'loading'
  | 'auth'
  | 'leaderboard'
  | 'guest-form'
  | 'tutorial'
  | 'playing'
  | 'gameover';

const WORDS = [
  'PEACE',
  'CHARITY',
  'SIMPLICITY',
  'HARMONY',
  'CALLIGRAPHY',
  'GRATITUDE',
  'PATIENCE',
  'WAFYFEST',
  'VIBEINVALUES',
  'SWAPNANAGARI',
];

const LANE_X = [-2.4, 0, 2.4];
const LOCAL_GUEST_ID_KEY = 'wafy_swapna_guest_id_v2';
const LOCAL_CIC_KEY = 'wafy_swapna_last_cic_v1';

/**
 * Progressive speed curve:
 * - 0 -> 1.0x
 * - ramps smoothly up to ~2.3x around 20k, 2.4x at 50k, 2.5x at 60k,
 *   2.7x at 100k, 2.9x at 105k, and 3.0x at 110k+
 */
function computeTargetSpeedMultiplier(s: number): number {
  if (s <= 0) return 1.0;
  if (s < 20000) return 1.0 + (s / 20000) * 1.3; // 1.0 -> 2.3
  if (s < 50000) return 2.3 + ((s - 20000) / 30000) * 0.1; // 2.3 -> 2.4
  if (s < 60000) return 2.4 + ((s - 50000) / 10000) * 0.1; // 2.4 -> 2.5
  if (s < 100000) return 2.5 + ((s - 60000) / 40000) * 0.2; // 2.5 -> 2.7
  if (s < 105000) return 2.7 + ((s - 100000) / 5000) * 0.2; // 2.7 -> 2.9
  if (s < 110000) return 2.9 + ((s - 105000) / 5000) * 0.1; // 2.9 -> 3.0
  return 3.0;
}

function createBackShirtTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#059669');
  grad.addColorStop(1, '#065f46');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(0, 0, 256, 18);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('VIBE IN', 128, 108);
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 36px sans-serif';
  ctx.fillText('VALUES', 128, 152);

  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('WAFY 2026', 128, 198);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRoadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 512, 512);

  // Warm laterite shoulders
  ctx.fillStyle = '#b45309';
  ctx.fillRect(0, 0, 32, 512);
  ctx.fillRect(480, 0, 32, 512);

  // Dashed lane dividers
  ctx.fillStyle = '#fffbeb';
  for (let y = 20; y < 512; y += 96) {
    ctx.fillRect(172, y, 10, 52);
    ctx.fillRect(330, y, 10, 52);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLetterTexture(letter: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(64, 64, 12, 64, 64, 64);
  grad.addColorStop(0, '#fef08a');
  grad.addColorStop(1, '#d97706');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 116, 116);

  ctx.fillStyle = '#2d1b06';
  ctx.font = 'bold 74px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, 64, 68);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function SunlitVectorPattern() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full opacity-25"
    >
      <defs>
        <pattern
          id="sunlit-floral-grid"
          width="64"
          height="64"
          patternUnits="userSpaceOnUse"
        >
          <circle
            cx="32"
            cy="32"
            r="22"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.2"
          />
          <path
            d="M32 6 L37 27 L58 32 L37 37 L32 58 L27 37 L6 32 L27 27 Z"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1"
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#sunlit-floral-grid)" />
    </svg>
  );
}

type ObstacleKind = 'car' | 'low' | 'high' | 'alcohol' | 'cigarette';

interface ObstacleSlot {
  active: boolean;
  kind: ObstacleKind;
  lane: number;
  z: number;
  speedBoost: number;
  mesh: THREE.Group;
}

interface LetterSlot {
  active: boolean;
  lane: number;
  z: number;
  char: string;
  mesh: THREE.Mesh;
}

export function SwapnaNagariGame() {
  const router = useRouter();
  const mountRef = useRef<HTMLDivElement>(null);

  const [phase, setPhase] = useState<GamePhase>('loading');
  const [loadProgress, setLoadProgress] = useState(15);

  // Player & Leaderboard State
  const [cicInput, setCicInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [verifyingAuth, setVerifyingAuth] = useState(false);
  const [student, setStudent] = useState<StudentProfile | null>(null);
  const [isGuest, setIsGuest] = useState(false);

  const [highScore, setHighScore] = useState(0);
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [myRank, setMyRank] = useState<number | null>(null);
  const [cropperOpen, setCropperOpen] = useState(false);

  // Guest registration state
  const [savedGuestId, setSavedGuestId] = useState<string | null>(null);
  const [guestName, setGuestName] = useState('');
  const [guestType, setGuestType] = useState<'student' | 'teacher' | 'common'>('student');
  const [guestOrgOrPlace, setGuestOrgOrPlace] = useState('');
  const [savingGuest, setSavingGuest] = useState(false);
  const [guestError, setGuestError] = useState<string | null>(null);
  const [editingGuest, setEditingGuest] = useState(false);

  // Live Run HUD
  const [startSpeedMult, setStartSpeedMult] = useState<number>(1.0);
  const startSpeedMultRef = useRef<number>(1.0);
  const [score, setScore] = useState(0);
  const [speedMult, setSpeedMult] = useState(1);
  const [wordIndex, setWordIndex] = useState(0);
  const [letterIndex, setLetterIndex] = useState(0);
  const [wordsCompleted, setWordsCompleted] = useState(0);
  const [crashReason, setCrashReason] = useState('');
  const [wordBanner, setWordBanner] = useState<string | null>(null);
  const [isRaining, setIsRaining] = useState(false);

  // Quit Confirmation & 3-2-1 Resume Countdown
  const [quitModalOpen, setQuitModalOpen] = useState(false);
  const [resumeCountdown, setResumeCountdown] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const songUrlsRef = useRef<string[]>([]);
  const songIdxRef = useRef(0);

  // Mutable refs for 60fps loop
  const phaseRef = useRef<GamePhase>('loading');
  const pausedRef = useRef(false);
  const wordIndexRef = useRef(0);
  const letterIndexRef = useRef(0);
  const wordsCompletedRef = useRef(0);
  const highScoreRef = useRef(0);
  const scoreRef = useRef(0);
  const studentRef = useRef<StudentProfile | null>(null);
  const isGuestRef = useRef(false);

  const inputQueueRef = useRef<Array<'left' | 'right' | 'up' | 'down'>>([]);
  const restartSignalRef = useRef(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    pausedRef.current = quitModalOpen || resumeCountdown !== null;
  }, [quitModalOpen, resumeCountdown]);

  useEffect(() => {
    studentRef.current = student;
  }, [student]);

  useEffect(() => {
    isGuestRef.current = isGuest;
  }, [isGuest]);

  useEffect(() => {
    highScoreRef.current = highScore;
  }, [highScore]);

  useEffect(() => {
    startSpeedMultRef.current = startSpeedMult;
  }, [startSpeedMult]);

  // Preload initial leaderboard, saved CIC, and pre-download 3 game music tracks into browser memory
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoadProgress(25);
        const savedCic = localStorage.getItem(LOCAL_CIC_KEY) || '';
        if (savedCic) setCicInput(savedCic);

        const profilePromise = fetch('/api/game/profile').then(async (res) => {
          if (!cancelled && res.ok) {
            const data = await res.json();
            setLeaderboard(data.leaderboard || []);
          }
        });

        const storedGuest = localStorage.getItem(LOCAL_GUEST_ID_KEY);
        if (storedGuest) setSavedGuestId(storedGuest);

        const tracks = [
          '/game-music/song1.mp3',
          '/game-music/song2.mp3',
          '/game-music/song3.mp3',
        ];
        const downloadedUrls: string[] = [];
        for (let i = 0; i < tracks.length; i++) {
          try {
            const r = await fetch(tracks[i]);
            if (r.ok) {
              const blob = await r.blob();
              downloadedUrls.push(URL.createObjectURL(blob));
            } else {
              downloadedUrls.push(tracks[i]);
            }
          } catch {
            downloadedUrls.push(tracks[i]);
          }
          if (!cancelled) {
            setLoadProgress(35 + (i + 1) * 20);
          }
        }
        if (!cancelled) {
          songUrlsRef.current = downloadedUrls;
        } else {
          downloadedUrls.forEach((u) => {
            if (u.startsWith('blob:')) URL.revokeObjectURL(u);
          });
        }

        await profilePromise;
      } catch {
        // Offline fallback
      } finally {
        if (!cancelled) {
          setLoadProgress(100);
          setTimeout(() => setPhase('auth'), 350);
        }
      }
    })();
    return () => {
      cancelled = true;
      songUrlsRef.current.forEach((u) => {
        if (u.startsWith('blob:')) URL.revokeObjectURL(u);
      });
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  // Manage looping 3-track soundtrack during gameplay
  useEffect(() => {
    const urls = songUrlsRef.current;
    if (!audioRef.current && typeof Audio !== 'undefined') {
      const audio = new Audio();
      audio.preload = 'auto';
      audio.onended = () => {
        const list = songUrlsRef.current;
        if (list.length === 0 || phaseRef.current !== 'playing') return;
        songIdxRef.current = (songIdxRef.current + 1) % list.length;
        audio.src = list[songIdxRef.current];
        audio.play().catch(() => {});
      };
      audioRef.current = audio;
    }

    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = muted;

    if (phase === 'playing' && !quitModalOpen && resumeCountdown === null) {
      if (urls.length > 0) {
        if (!audio.src) {
          songIdxRef.current = 0;
          audio.src = urls[0];
        }
        audio.play().catch(() => {});
      }
    } else if (phase === 'playing' && (quitModalOpen || resumeCountdown !== null)) {
      audio.pause();
    } else {
      audio.pause();
      audio.currentTime = 0;
      songIdxRef.current = 0;
      if (urls.length > 0) {
        audio.src = urls[0];
      }
    }
  }, [phase, quitModalOpen, resumeCountdown, muted]);

  // 3-2-1 Countdown effect when resuming from Quit modal
  useEffect(() => {
    if (resumeCountdown === null) return;
    if (resumeCountdown <= 0) {
      setResumeCountdown(null);
      return;
    }
    const id = setTimeout(() => {
      setResumeCountdown((prev) => (prev !== null ? prev - 1 : null));
    }, 850);
    return () => clearTimeout(id);
  }, [resumeCountdown]);

  const handleCicLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = cicInput.trim().toUpperCase();
    if (!clean) return;
    setAuthError(null);
    setVerifyingAuth(true);

    try {
      const res = await fetch(`/api/game/profile?cicno=${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'CIC number not found.');
        return;
      }

      localStorage.setItem(LOCAL_CIC_KEY, clean);
      setStudent(data.student);
      setIsGuest(false);

      const prog = data.progress || {};
      const wIdx = Math.min(WORDS.length - 1, Number(prog.current_word_index || 0));
      const lIdx = Number(prog.current_letter_index || 0);
      const wDone = Number(prog.words_completed || 0);

      setHighScore(Number(prog.high_score || 0));
      setLeaderboard(data.leaderboard || []);

      wordIndexRef.current = wIdx;
      letterIndexRef.current = lIdx;
      wordsCompletedRef.current = wDone;
      setWordIndex(wIdx);
      setLetterIndex(lIdx);
      setWordsCompleted(wDone);

      setPhase('tutorial');
    } catch {
      setAuthError('Network error. Try Guest Play or retry.');
    } finally {
      setVerifyingAuth(false);
    }
  };

  const handleOpenGuestScreen = async () => {
    setGuestError(null);
    const gid = savedGuestId || localStorage.getItem(LOCAL_GUEST_ID_KEY);
    if (gid) {
      try {
        const res = await fetch(`/api/game/profile?cicno=${encodeURIComponent(gid)}`);
        if (res.ok) {
          const data = await res.json();
          if (data.student) {
            setStudent(data.student);
            setIsGuest(true);
            setGuestName(data.student.student_name || '');
            setGuestType(
              (data.student.player_type as 'student' | 'teacher' | 'common') || 'student'
            );
            setGuestOrgOrPlace(data.student.college_name || '');

            const prog = data.progress || {};
            const wIdx = Math.min(WORDS.length - 1, Number(prog.current_word_index || 0));
            const lIdx = Number(prog.current_letter_index || 0);
            const wDone = Number(prog.words_completed || 0);
            setHighScore(Number(prog.high_score || 0));
            setLeaderboard(data.leaderboard || []);
            wordIndexRef.current = wIdx;
            letterIndexRef.current = lIdx;
            wordsCompletedRef.current = wDone;
            setWordIndex(wIdx);
            setLetterIndex(lIdx);
            setWordsCompleted(wDone);
            setEditingGuest(false);
            setPhase('guest-form');
            return;
          }
        }
      } catch {
        // Fall through to blank guest form
      }
    }
    setEditingGuest(true);
    setPhase('guest-form');
  };

  const handleSaveGuestAndContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    setGuestError(null);
    setSavingGuest(true);
    try {
      const res = await fetch('/api/game/guest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guest_id: savedGuestId || undefined,
          name: guestName.trim(),
          player_type: guestType,
          org_or_place: guestOrgOrPlace.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setGuestError(data.error || 'Could not save guest details.');
        return;
      }
      localStorage.setItem(LOCAL_GUEST_ID_KEY, data.student.cicno);
      setSavedGuestId(data.student.cicno);
      setStudent(data.student);
      setIsGuest(true);
      const prog = data.progress || {};
      const wIdx = Math.min(WORDS.length - 1, Number(prog.current_word_index || 0));
      const lIdx = Number(prog.current_letter_index || 0);
      const wDone = Number(prog.words_completed || 0);
      setHighScore(Number(prog.high_score || 0));
      wordIndexRef.current = wIdx;
      letterIndexRef.current = lIdx;
      wordsCompletedRef.current = wDone;
      setWordIndex(wIdx);
      setLetterIndex(lIdx);
      setWordsCompleted(wDone);
      setPhase('tutorial');
    } catch {
      setGuestError('Network error. Please try again.');
    } finally {
      setSavingGuest(false);
    }
  };

  const saveRunProgress = useCallback(async (finalScore: number) => {
    const wIdx = wordIndexRef.current;
    const lIdx = letterIndexRef.current;
    const wDone = wordsCompletedRef.current;

    if (!studentRef.current) return;

    try {
      const res = await fetch('/api/game/score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cicno: studentRef.current.cicno,
          student_name: studentRef.current.student_name,
          college_name: studentRef.current.college_name,
          aff_no: studentRef.current.aff_no,
          player_type: studentRef.current.player_type || (isGuestRef.current ? 'common' : 'cic'),
          score: finalScore,
          words_completed: wDone,
          current_word_index: wIdx,
          current_letter_index: lIdx,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setHighScore(Number(data.high_score || finalScore));
        setLeaderboard(data.leaderboard || []);
        setMyRank(data.myRank ?? null);
        if (data.needsPhoto) {
          setCropperOpen(true);
        }
      }
    } catch {
      // Offline resilient
    }
  }, []);

  const startRun = useCallback(() => {
    scoreRef.current = 0;
    setScore(0);
    setSpeedMult(1);
    setCrashReason('');
    setIsRaining(false);
    setQuitModalOpen(false);
    setResumeCountdown(null);
    restartSignalRef.current += 1;
    setPhase('playing');
  }, []);

  // Keyboard controls (Laptop)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phaseRef.current !== 'playing' || pausedRef.current) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        inputQueueRef.current.push('left');
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        inputQueueRef.current.push('right');
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') {
        e.preventDefault();
        inputQueueRef.current.push('up');
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        inputQueueRef.current.push('down');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Main Three.js 60fps Engine
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const sunnySky = new THREE.Color('#38bdf8');
    const rainSky = new THREE.Color('#64748b');
    scene.background = sunnySky.clone();
    scene.fog = new THREE.Fog('#bae6fd', 26, 92);

    const camera = new THREE.PerspectiveCamera(
      62,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      140
    );
    camera.position.set(0, 4.1, 7.3);
    camera.lookAt(0, 1.3, -12);

    scene.add(new THREE.HemisphereLight('#fef9c3', '#15803d', 1.2));
    const sun = new THREE.DirectionalLight('#fffbeb', 1.25);
    sun.position.set(12, 22, 10);
    scene.add(sun);

    const roadTex = createRoadTexture();
    const shirtBackTex = createBackShirtTexture();

    // --- Track Chunks Pool: Repeatedly cycling Buildings, Forest, & Water Area ---
    const CHUNK_LEN = 12;
    const NUM_CHUNKS = 12;
    const chunks: THREE.Group[] = [];

    const roadGeo = new THREE.PlaneGeometry(8.4, CHUNK_LEN);
    const roadMat = new THREE.MeshLambertMaterial({ map: roadTex });
    const groundGeo = new THREE.PlaneGeometry(36, CHUNK_LEN);
    const grassMat = new THREE.MeshLambertMaterial({ color: '#16a34a' });
    const waterMat = new THREE.MeshLambertMaterial({ color: '#0284c7' });
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 4.4, 6);
    const trunkMat = new THREE.MeshLambertMaterial({ color: '#78350f' });
    const frondGeo = new THREE.ConeGeometry(1.75, 1.5, 6);
    const frondMat = new THREE.MeshLambertMaterial({ color: '#15803d' });

    const buildingColors = ['#fde68a', '#fed7aa', '#fca5a5', '#bfdbfe'];
    const roofMat = new THREE.MeshLambertMaterial({ color: '#b45309' });

    for (let i = 0; i < NUM_CHUNKS; i++) {
      const grp = new THREE.Group();
      const road = new THREE.Mesh(roadGeo, roadMat);
      road.rotation.x = -Math.PI / 2;
      grp.add(road);

      const zone = i % 12; // 0-3: Buildings, 4-7: Forest, 8-11: Water Area
      const isWater = zone >= 8;
      const sideMat = isWater ? waterMat : grassMat;

      const sideL = new THREE.Mesh(groundGeo, sideMat);
      sideL.rotation.x = -Math.PI / 2;
      sideL.position.set(-22.2, isWater ? -0.18 : -0.05, 0);
      grp.add(sideL);

      const sideR = new THREE.Mesh(groundGeo, sideMat);
      sideR.rotation.x = -Math.PI / 2;
      sideR.position.set(22.2, isWater ? -0.18 : -0.05, 0);
      grp.add(sideR);

      if (zone < 4) {
        // Buildings / Town zone
        for (const side of [-1, 1]) {
          const h = 5 + ((i * 3) % 4);
          const bMat = new THREE.MeshLambertMaterial({
            color: buildingColors[(i + (side > 0 ? 1 : 0)) % buildingColors.length],
          });
          const bldg = new THREE.Mesh(new THREE.BoxGeometry(5.5, h, 7.5), bMat);
          bldg.position.set(side * 9.5, h / 2, 0);
          grp.add(bldg);

          const roof = new THREE.Mesh(new THREE.ConeGeometry(4.3, 1.8, 4), roofMat);
          roof.rotation.y = Math.PI / 4;
          roof.position.set(side * 9.5, h + 0.9, 0);
          grp.add(roof);
        }
      } else if (zone < 8) {
        // Forest zone (dense trees + hills)
        for (const side of [-1, 1]) {
          for (const zOff of [-3, 3]) {
            const trunk = new THREE.Mesh(trunkGeo, trunkMat);
            trunk.position.set(side * (6.8 + (zOff > 0 ? 1.8 : 0)), 2.2, zOff);
            grp.add(trunk);
            const crown = new THREE.Mesh(frondGeo, frondMat);
            crown.position.set(side * (6.8 + (zOff > 0 ? 1.8 : 0)), 4.6, zOff);
            grp.add(crown);
          }
        }
      } else {
        // Water Area (Kerala backwater riverbanks with coconut palms)
        for (const side of [-1, 1]) {
          const bank = new THREE.Mesh(
            new THREE.BoxGeometry(1.6, 0.35, CHUNK_LEN),
            grassMat
          );
          bank.position.set(side * 5.0, 0.05, 0);
          grp.add(bank);
          const trunk = new THREE.Mesh(trunkGeo, trunkMat);
          trunk.position.set(side * 5.2, 2.2, 0);
          trunk.rotation.z = side * -0.15;
          grp.add(trunk);
          const crown = new THREE.Mesh(frondGeo, frondMat);
          crown.position.set(side * 5.6, 4.5, 0);
          grp.add(crown);
        }
      }

      grp.position.z = -i * CHUNK_LEN;
      scene.add(grp);
      chunks.push(grp);
    }

    // --- Running Boy (Smaller proportions ~1.75 units tall, "Vibe in Values" back shirt) ---
    const playerGroup = new THREE.Group();
    const skinMat = new THREE.MeshLambertMaterial({ color: '#d97706' });
    const hairMat = new THREE.MeshLambertMaterial({ color: '#1e293b' });
    const pantsMat = new THREE.MeshLambertMaterial({ color: '#1e3a8a' });
    const torsoSideMat = new THREE.MeshLambertMaterial({ color: '#059669' });
    const torsoMaterials = [
      torsoSideMat,
      torsoSideMat,
      torsoSideMat,
      torsoSideMat,
      new THREE.MeshLambertMaterial({ map: shirtBackTex }),
      torsoSideMat,
    ];

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.05, 0.5), torsoMaterials);
    torso.position.y = 1.45;
    playerGroup.add(torso);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.56), skinMat);
    head.position.y = 2.3;
    playerGroup.add(head);

    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.22, 0.6), hairMat);
    hair.position.y = 2.58;
    playerGroup.add(hair);

    const legGeo = new THREE.BoxGeometry(0.32, 0.88, 0.34);
    const legL = new THREE.Mesh(legGeo, pantsMat);
    legL.position.set(-0.22, 0.45, 0);
    playerGroup.add(legL);

    const legR = new THREE.Mesh(legGeo, pantsMat);
    legR.position.set(0.22, 0.45, 0);
    playerGroup.add(legR);

    const armGeo = new THREE.BoxGeometry(0.24, 0.78, 0.26);
    const armL = new THREE.Mesh(armGeo, skinMat);
    armL.position.set(-0.62, 1.45, 0);
    playerGroup.add(armL);

    const armR = new THREE.Mesh(armGeo, skinMat);
    armR.position.set(0.62, 1.45, 0);
    playerGroup.add(armR);

    playerGroup.scale.set(0.68, 0.68, 0.68);
    scene.add(playerGroup);

    // --- Upgraded Appuppan Taadi Seed Ahead (Silky radial coma hairs + glowing core) ---
    const seedGroup = new THREE.Group();
    const seedBody = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 12, 12),
      new THREE.MeshLambertMaterial({ color: '#92400e' })
    );
    seedBody.scale.set(0.75, 1.35, 0.65);
    seedGroup.add(seedBody);

    const glowOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 12, 12),
      new THREE.MeshBasicMaterial({
        color: '#fef08a',
        transparent: true,
        opacity: 0.28,
      })
    );
    glowOrb.position.y = 0.45;
    seedGroup.add(glowOrb);

    const hairPositions: number[] = [];
    for (let h = 0; h < 28; h++) {
      const phi = (h / 28) * Math.PI * 2;
      const tilt = 0.45 + (h % 3) * 0.22;
      const len = 0.95 + (h % 2) * 0.2;
      hairPositions.push(0, 0.2, 0);
      hairPositions.push(
        Math.sin(tilt) * Math.cos(phi) * len,
        0.2 + Math.cos(tilt) * len,
        Math.sin(tilt) * Math.sin(phi) * len
      );
    }
    const hairGeo = new THREE.BufferGeometry();
    hairGeo.setAttribute('position', new THREE.Float32BufferAttribute(hairPositions, 3));
    const hairs = new THREE.LineSegments(
      hairGeo,
      new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.92 })
    );
    seedGroup.add(hairs);
    seedGroup.position.set(0, 2.3, -15);
    scene.add(seedGroup);

    // --- 3D Rain Particle System ---
    const RAIN_COUNT = 380;
    const rainPos = new Float32Array(RAIN_COUNT * 3);
    for (let i = 0; i < RAIN_COUNT; i++) {
      rainPos[i * 3] = (Math.random() - 0.5) * 18;
      rainPos[i * 3 + 1] = Math.random() * 14;
      rainPos[i * 3 + 2] = -Math.random() * 32 + 4;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    const rainMat = new THREE.PointsMaterial({
      color: '#e0f2fe',
      size: 0.16,
      transparent: true,
      opacity: 0.75,
    });
    const rainPoints = new THREE.Points(rainGeo, rainMat);
    rainPoints.visible = false;
    scene.add(rainPoints);

    // --- Obstacle Builders & Pool (Cars are taller than the boy!) ---
    function buildObstacleMesh(kind: ObstacleKind): THREE.Group {
      const g = new THREE.Group();
      if (kind === 'car') {
        const colors = ['#ef4444', '#f59e0b', '#3b82f6', '#0ea5e9'];
        const col = colors[Math.floor(Math.random() * colors.length)];
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(1.9, 1.35, 3.6),
          new THREE.MeshLambertMaterial({ color: col })
        );
        body.position.y = 0.85;
        g.add(body);
        const cabin = new THREE.Mesh(
          new THREE.BoxGeometry(1.68, 0.95, 2.1),
          new THREE.MeshLambertMaterial({ color: '#e2e8f0' })
        );
        cabin.position.set(0, 1.95, -0.15);
        g.add(cabin);
        const lightMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
        const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.24, 0.1), lightMat);
        hlL.position.set(-0.58, 0.85, 1.81);
        const hlR = hlL.clone();
        hlR.position.x = 0.58;
        g.add(hlL, hlR);
      } else if (kind === 'low') {
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(1.9, 0.9, 0.55),
          new THREE.MeshLambertMaterial({ color: '#f97316' })
        );
        bar.position.y = 0.45;
        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(1.94, 0.2, 0.58),
          new THREE.MeshBasicMaterial({ color: '#ffffff' })
        );
        stripe.position.y = 0.62;
        g.add(bar, stripe);
      } else if (kind === 'high') {
        const postGeo = new THREE.BoxGeometry(0.22, 2.35, 0.25);
        const postMat = new THREE.MeshLambertMaterial({ color: '#475569' });
        const pL = new THREE.Mesh(postGeo, postMat);
        pL.position.set(-0.9, 1.18, 0);
        const pR = new THREE.Mesh(postGeo, postMat);
        pR.position.set(0.9, 1.18, 0);
        const sign = new THREE.Mesh(
          new THREE.BoxGeometry(2.1, 1.0, 0.35),
          new THREE.MeshLambertMaterial({ color: '#dc2626' })
        );
        sign.position.y = 1.9;
        g.add(pL, pR, sign);
      } else if (kind === 'alcohol') {
        const bottle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.34, 1.1, 10),
          new THREE.MeshLambertMaterial({ color: '#991b1b' })
        );
        bottle.position.y = 0.8;
        const neck = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.14, 0.42, 8),
          new THREE.MeshLambertMaterial({ color: '#fbbf24' })
        );
        neck.position.y = 1.52;
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.62, 0.06, 6, 16),
          new THREE.MeshBasicMaterial({ color: '#ef4444' })
        );
        ring.position.y = 0.95;
        g.add(bottle, neck, ring);
      } else {
        const pack = new THREE.Mesh(
          new THREE.BoxGeometry(0.85, 1.1, 0.42),
          new THREE.MeshLambertMaterial({ color: '#dc2626' })
        );
        pack.position.y = 0.85;
        const tip = new THREE.Mesh(
          new THREE.BoxGeometry(0.86, 0.34, 0.44),
          new THREE.MeshLambertMaterial({ color: '#f8fafc' })
        );
        tip.position.y = 1.24;
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.62, 0.06, 6, 16),
          new THREE.MeshBasicMaterial({ color: '#ef4444' })
        );
        ring.position.y = 0.95;
        g.add(pack, tip, ring);
      }
      return g;
    }

    const OBSTACLE_POOL: ObstacleSlot[] = [];
    const KINDS: ObstacleKind[] = ['car', 'low', 'high', 'alcohol', 'cigarette', 'car', 'low'];
    for (const k of KINDS) {
      const mesh = buildObstacleMesh(k);
      mesh.visible = false;
      scene.add(mesh);
      OBSTACLE_POOL.push({
        active: false,
        kind: k,
        lane: 1,
        z: -80,
        speedBoost: k === 'car' ? 9.5 : 0,
        mesh,
      });
    }

    // --- Word Hunt Letter Collectible ---
    const letterMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.95, 0.95),
      new THREE.MeshBasicMaterial({ map: createLetterTexture('P') })
    );
    letterMesh.visible = false;
    scene.add(letterMesh);
    const letterSlot: LetterSlot = {
      active: false,
      lane: 1,
      z: -80,
      char: 'P',
      mesh: letterMesh,
    };

    // --- Runtime Simulation State ---
    let lane = 1;
    let targetX = 0;
    let playerX = 0;
    let playerY = 0;
    let velY = 0;
    let slideTimer = 0;
    let runTime = 0;
    let speed = 15;
    let currentMult = 1;
    let wordSlowTimer = 0;
    let nextLetterScoreGate = 140;
    let spawnCooldown = 1.2;
    let bendPhase = 0;
    let lastRestart = restartSignalRef.current;
    let rainActiveLocal = false;

    const getBaseWordStep = (wIdx: number) => {
      const w = WORDS[wIdx % WORDS.length];
      return 700 / Math.max(1, w.length);
    };

    const resetWorld = () => {
      lane = 1;
      targetX = 0;
      playerX = 0;
      playerY = 0;
      velY = 0;
      slideTimer = 0;
      runTime = 0;
      speed = 15.5 * startSpeedMultRef.current;
      currentMult = startSpeedMultRef.current;
      wordSlowTimer = 0;
      nextLetterScoreGate = Math.round(
        (letterIndexRef.current + 1) * getBaseWordStep(wordIndexRef.current)
      );
      spawnCooldown = 1.0;
      bendPhase = 0;
      rainActiveLocal = false;
      rainPoints.visible = false;
      scene.background = sunnySky.clone();
      inputQueueRef.current = [];
      for (const ob of OBSTACLE_POOL) {
        ob.active = false;
        ob.mesh.visible = false;
      }
      letterSlot.active = false;
      letterSlot.mesh.visible = false;
    };

    let rafId = 0;
    let lastTime = performance.now();
    let hudTick = 0;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (restartSignalRef.current !== lastRestart) {
        lastRestart = restartSignalRef.current;
        resetWorld();
      }

      if (phaseRef.current !== 'playing' || pausedRef.current) {
        seedGroup.position.y = 2.3 + Math.sin(now * 0.003) * 0.2;
        seedGroup.rotation.y += 0.008;
        renderer.render(scene, camera);
        return;
      }

      runTime += dt;
      const targetMult = Math.max(
        startSpeedMultRef.current,
        computeTargetSpeedMultiplier(scoreRef.current)
      );
      if (wordSlowTimer > 0) {
        wordSlowTimer = Math.max(0, wordSlowTimer - dt);
        currentMult = 1;
      } else {
        // Gradually ramp back up to targetMult after 5s normal-speed breather
        currentMult += (targetMult - currentMult) * Math.min(1, dt * 0.55);
      }
      const mult = currentMult;
      speed = 15.5 * mult;

      while (inputQueueRef.current.length > 0) {
        const act = inputQueueRef.current.shift()!;
        if (act === 'left' && lane > 0) {
          lane -= 1;
          targetX = LANE_X[lane];
        } else if (act === 'right' && lane < 2) {
          lane += 1;
          targetX = LANE_X[lane];
        } else if (act === 'up' && playerY <= 0.02) {
          velY = 12.6;
          slideTimer = 0;
        } else if (act === 'down') {
          if (playerY > 0.1) velY = -16;
          slideTimer = 0.65;
        }
      }

      playerX += (targetX - playerX) * Math.min(1, dt * 16);
      if (playerY > 0 || velY > 0) {
        playerY += velY * dt;
        velY -= 32 * dt;
        if (playerY <= 0) {
          playerY = 0;
          velY = 0;
        }
      }
      if (slideTimer > 0) {
        slideTimer = Math.max(0, slideTimer - dt);
      }

      playerGroup.position.set(playerX, playerY, 0);
      playerGroup.scale.set(0.68, slideTimer > 0 ? 0.36 : 0.68, 0.68);

      const swing = Math.sin(runTime * 13 * mult) * 0.65;
      legL.rotation.x = playerY > 0.1 ? 0.45 : swing;
      legR.rotation.x = playerY > 0.1 ? -0.45 : -swing;
      armL.rotation.x = -swing;
      armR.rotation.x = swing;

      bendPhase += dt * 0.45;
      const curveOffset = Math.sin(bendPhase) * 1.4;
      camera.position.x += (playerX * 0.45 - camera.position.x) * Math.min(1, dt * 8);
      camera.lookAt(playerX * 0.35 + curveOffset * 0.3, 1.3, -14);

      seedGroup.position.set(
        curveOffset * 0.5 + Math.sin(runTime * 1.8) * 1.0,
        2.35 + Math.sin(runTime * 3.1) * 0.3,
        -15.5
      );
      seedGroup.rotation.y += dt * 1.2;

      // Dynamic Rain Weather Cycle (appears after score milestones and clears later)
      const cyclePos = scoreRef.current % 1400;
      const shouldRain = scoreRef.current >= 550 && cyclePos >= 550 && cyclePos <= 980;
      if (shouldRain !== rainActiveLocal) {
        rainActiveLocal = shouldRain;
        rainPoints.visible = shouldRain;
        setIsRaining(shouldRain);
      }
      if (rainActiveLocal) {
        (scene.background as THREE.Color).lerp(rainSky, dt * 2);
        const posArr = rainGeo.attributes.position.array as Float32Array;
        for (let i = 0; i < RAIN_COUNT; i++) {
          posArr[i * 3 + 1] -= 22 * dt;
          if (posArr[i * 3 + 1] < 0) {
            posArr[i * 3 + 1] = 14;
            posArr[i * 3] = (Math.random() - 0.5) * 18;
          }
        }
        rainGeo.attributes.position.needsUpdate = true;
      } else {
        (scene.background as THREE.Color).lerp(sunnySky, dt * 2);
      }

      // Scroll chunks
      for (const ch of chunks) {
        ch.position.z += speed * dt;
        if (ch.position.z > CHUNK_LEN) {
          ch.position.z -= NUM_CHUNKS * CHUNK_LEN;
        }
        const distRatio = Math.max(0, -ch.position.z / 70);
        ch.position.x = curveOffset * distRatio * distRatio;
      }

      // Spawn obstacles
      spawnCooldown -= dt;
      if (spawnCooldown <= 0) {
        const free = OBSTACLE_POOL.filter((o) => !o.active);
        if (free.length > 0) {
          const picked = free[Math.floor(Math.random() * free.length)];
          picked.active = true;
          picked.lane = Math.floor(Math.random() * 3);
          picked.z = -78;
          picked.mesh.visible = true;
          picked.mesh.position.set(LANE_X[picked.lane], 0, picked.z);
        }
        spawnCooldown = Math.max(0.55, 1.35 / mult);
      }

      // Score-gated & speed-scaled Letter Spawning (~700 pts per word at 1x, scaling with speed)
      if (!letterSlot.active && scoreRef.current >= nextLetterScoreGate) {
        const curWord = WORDS[wordIndexRef.current % WORDS.length];
        const nextChar = curWord[letterIndexRef.current % curWord.length];
        letterSlot.char = nextChar;
        (letterSlot.mesh.material as THREE.MeshBasicMaterial).map =
          createLetterTexture(nextChar);
        (letterSlot.mesh.material as THREE.MeshBasicMaterial).needsUpdate = true;
        letterSlot.lane = Math.floor(Math.random() * 3);
        letterSlot.z = -78;
        letterSlot.active = true;
        letterSlot.mesh.visible = true;
        letterSlot.mesh.position.set(LANE_X[letterSlot.lane], 1.15, letterSlot.z);
      } else if (letterSlot.active) {
        letterSlot.z += speed * dt;
        letterSlot.mesh.position.z = letterSlot.z;
        letterSlot.mesh.rotation.y += dt * 2.5;

        if (
          Math.abs(letterSlot.z) < 1.25 &&
          Math.abs(LANE_X[letterSlot.lane] - playerX) < 1.15
        ) {
          letterSlot.active = false;
          letterSlot.mesh.visible = false;
          scoreRef.current += 100;

          const curWord = WORDS[wordIndexRef.current % WORDS.length];
          const nextL = letterIndexRef.current + 1;
          if (nextL >= curWord.length) {
            wordsCompletedRef.current += 1;
            const nextW = (wordIndexRef.current + 1) % WORDS.length;
            wordIndexRef.current = nextW;
            letterIndexRef.current = 0;
            setWordsCompleted(wordsCompletedRef.current);
            setWordIndex(nextW);
            setLetterIndex(0);
            setWordBanner(`Word Discovered: ${curWord}! (+250)`);
            scoreRef.current += 250;
            // 5-second normal speed breather, then gradual ramp-back
            wordSlowTimer = 5.0;
            currentMult = 1.0;
            nextLetterScoreGate =
              scoreRef.current + getBaseWordStep(nextW) * 1.1;
            setTimeout(() => setWordBanner(null), 2800);
          } else {
            letterIndexRef.current = nextL;
            setLetterIndex(nextL);
            nextLetterScoreGate =
              scoreRef.current + getBaseWordStep(wordIndexRef.current) * mult;
          }
        } else if (letterSlot.z > 8) {
          // Missed letter: stays at same index, waits another speed-scaled gap
          letterSlot.active = false;
          letterSlot.mesh.visible = false;
          nextLetterScoreGate =
            scoreRef.current + getBaseWordStep(wordIndexRef.current) * mult;
        }
      }

      // Move & collide obstacles
      for (const ob of OBSTACLE_POOL) {
        if (!ob.active) continue;
        const obSpeed = speed + ob.speedBoost * mult;
        ob.z += obSpeed * dt;
        const distRatio = Math.max(0, -ob.z / 70);
        const obX = LANE_X[ob.lane] + curveOffset * distRatio * distRatio;
        ob.mesh.position.set(obX, 0, ob.z);

        if (ob.kind === 'alcohol' || ob.kind === 'cigarette') {
          ob.mesh.rotation.y += dt * 2.2;
        }

        const zWindow = ob.kind === 'car' ? 1.95 : 0.85;
        if (Math.abs(ob.z) < zWindow && Math.abs(LANE_X[ob.lane] - playerX) < 0.92) {
          let hit = true;
          if (ob.kind === 'low' && playerY > 0.95) hit = false;
          if (ob.kind === 'high' && slideTimer > 0) hit = false;

          if (hit) {
            const finalScore = Math.floor(scoreRef.current);
            const reason =
              ob.kind === 'alcohol' || ob.kind === 'cigarette'
                ? 'Alcohol & smoking are Haram — stay on the pure path!'
                : ob.kind === 'car'
                ? 'Watch out for oncoming vehicles on the Kozhikode road!'
                : 'Crashed into an obstacle!';
            setCrashReason(reason);
            setScore(finalScore);
            setPhase('gameover');
            saveRunProgress(finalScore);
            break;
          }
        }

        if (ob.z > 10) {
          ob.active = false;
          ob.mesh.visible = false;
        }
      }

      scoreRef.current += dt * 18 * mult;
      hudTick += dt;
      if (hudTick >= 0.08) {
        hudTick = 0;
        setScore(Math.floor(scoreRef.current));
        setSpeedMult(Number(mult.toFixed(1)));
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    const onResize = () => {
      if (!container) return;
      renderer.setSize(container.clientWidth, container.clientHeight);
      camera.aspect = container.clientWidth / Math.max(1, container.clientHeight);
      camera.updateProjectionMatrix();
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
    };
  }, [saveRunProgress]);

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (phaseRef.current !== 'playing' || pausedRef.current || !touchStartRef.current)
      return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - touchStartRef.current.x;
    const dy = t.clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    if (Math.abs(dx) < 22 && Math.abs(dy) < 22) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      inputQueueRef.current.push(dx > 0 ? 'right' : 'left');
    } else {
      inputQueueRef.current.push(dy < 0 ? 'up' : 'down');
    }
  };

  const currentWord = WORDS[wordIndex % WORDS.length];

  // Dynamic Next Target from Top 20 Leaderboard:
  // Starts at #20 (lowest rank still above current live score) and steps up to #1 as score rises!
  const dynamicTargetEntry = React.useMemo(() => {
    const sorted = [...leaderboard]
      .map((r, i) => ({ ...r, rank: r.rank ?? i + 1 }))
      .filter((r) => Number(r.high_score) > score)
      .sort((a, b) => Number(a.high_score) - Number(b.high_score));
    return sorted[0] || null;
  }, [leaderboard, score]);

  const topLeader = leaderboard[0] || null;

  return (
    <div className="fixed inset-0 bg-[#F3E2A9]/40 flex items-center justify-center overflow-hidden select-none">
      {/* Portrait Game Frame */}
      <div
        className="relative w-full h-[100dvh] md:w-auto md:aspect-[9/16] md:h-[94dvh] md:max-w-[440px] md:rounded-[2.25rem] md:border-4 md:border-[#FFFDF5] md:shadow-[0_24px_70px_rgba(146,64,14,0.28)] overflow-hidden bg-[#FFF8E7] touch-none"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* 3D WebGL Canvas */}
        <div ref={mountRef} className="absolute inset-0 w-full h-full" />

        {/* Live HUD During Gameplay */}
        {phase === 'playing' && (
          <>
            {/* Quit & Mute Buttons */}
            <div className="absolute top-3 left-3 z-30 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setQuitModalOpen(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#FFF8E7]/90 backdrop-blur-md border border-[#E62E2D]/30 text-[11px] font-extrabold text-[#B91C1C] shadow-sm cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Quit</span>
              </button>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Unmute music' : 'Mute music'}
                className="p-1.5 rounded-full bg-[#FFF8E7]/90 backdrop-blur-md border border-[#FFB800]/40 text-[#2D1B06] shadow-sm cursor-pointer"
              >
                {muted ? (
                  <VolumeX className="w-3.5 h-3.5 text-[#E62E2D]" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-[#569E26]" />
                )}
              </button>
            </div>

            {/* Top-Left Score */}
            <div className="absolute top-12 left-3 z-20 rounded-2xl bg-[#FFF8E7]/90 backdrop-blur-md border border-[#FFB800]/50 px-3 py-1.5 text-[#2D1B06] shadow-sm">
              <p className="text-[10px] uppercase tracking-wider text-[#9A5B13] font-bold">
                Score • {speedMult}x {isRaining ? '🌧️' : ''}
              </p>
              <p className="text-xl font-extrabold tabular-nums leading-none">
                {score}
              </p>
            </div>

            {/* Right-Side Dynamic Next Target (Top 20 -> #1) + Mystery Word Letters */}
            <div className="absolute top-3 right-3 z-20 flex flex-col items-end gap-1.5">
              <div className="rounded-2xl bg-[#FFF8E7]/90 backdrop-blur-md border border-[#FFB800]/60 px-3 py-1.5 text-right text-[#2D1B06] shadow-sm max-w-[185px]">
                <p className="text-[9px] uppercase tracking-wider text-[#B45309] font-extrabold flex items-center justify-end gap-1">
                  <Target className="w-3 h-3 text-[#E62E2D]" />
                  <span>
                    {dynamicTargetEntry
                      ? `Target #${dynamicTargetEntry.rank}`
                      : 'Top Leader!'}
                  </span>
                </p>
                <p className="text-sm font-extrabold tabular-nums leading-tight">
                  {dynamicTargetEntry ? dynamicTargetEntry.high_score : score}
                </p>
                {dynamicTargetEntry && (
                  <>
                    <p className="text-[9px] font-bold text-[#2D1B06] truncate">
                      {dynamicTargetEntry.student_name}
                    </p>
                    <p className="text-[8px] font-semibold text-[#8A4B08] truncate">
                      {dynamicTargetEntry.college_name}
                    </p>
                  </>
                )}
              </div>

              {/* Mystery Word Tiles (? until collected!) */}
              <div className="rounded-2xl bg-[#FFF8E7]/90 backdrop-blur-md border border-[#569E26]/40 px-2.5 py-1.5 text-right shadow-sm">
                <p className="text-[9px] font-bold text-[#3F7D18] uppercase">
                  Mystery Word
                </p>
                <div className="flex flex-wrap justify-end gap-0.5 mt-0.5 max-w-[155px]">
                  {currentWord.split('').map((ch, idx) => (
                    <span
                      key={idx}
                      className={`w-4 h-4 rounded text-[9px] font-extrabold flex items-center justify-center ${
                        idx < letterIndex
                          ? 'bg-[#FFB800] text-[#2D1B06]'
                          : 'bg-[#F3E2A9] text-[#8A4B08]'
                      }`}
                    >
                      {idx < letterIndex ? ch : '?'}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {wordBanner && (
              <div className="pointer-events-none absolute top-28 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-2xl bg-[#FFB800] text-[#2D1B06] text-xs font-extrabold shadow-lg whitespace-nowrap animate-bounce">
                🎉 {wordBanner}
              </div>
            )}
          </>
        )}

        {/* QUIT CONFIRMATION MODAL */}
        {quitModalOpen && (
          <div className="absolute inset-0 z-50 bg-[#2D1B06]/60 backdrop-blur-xs flex items-center justify-center p-5">
            <div className="w-full max-w-xs rounded-3xl bg-[#FFF8E7] border-2 border-[#FFFDF5] p-6 text-center text-[#2D1B06] shadow-2xl space-y-4">
              <h3 className="font-display font-extrabold text-lg">
                Are you sure you want to quit?
              </h3>
              <p className="text-xs text-[#4A2C0A]">
                Your current score is <strong>{score}</strong>.
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => router.push('/')}
                  className="flex-1 py-2.5 rounded-2xl bg-[#E62E2D] text-white font-extrabold text-xs cursor-pointer"
                >
                  Yes, Quit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuitModalOpen(false);
                    setResumeCountdown(3);
                  }}
                  className="flex-1 py-2.5 rounded-2xl bg-[#569E26] text-white font-extrabold text-xs cursor-pointer"
                >
                  No, Resume
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 3-2-1 RESUME COUNTDOWN OVERLAY */}
        {resumeCountdown !== null && resumeCountdown > 0 && (
          <div className="absolute inset-0 z-50 bg-[#2D1B06]/35 backdrop-blur-[2px] flex items-center justify-center">
            <div className="w-24 h-24 rounded-full bg-[#FFF8E7] border-4 border-[#FFB800] flex items-center justify-center shadow-2xl">
              <span className="font-display font-extrabold text-5xl text-[#E62E2D] tabular-nums">
                {resumeCountdown}
              </span>
            </div>
          </div>
        )}

        {/* PHASE 1: LOADING WITH OFFICIAL LOGO & SUNLIT WHITE VECTOR PATTERN */}
        {phase === 'loading' && (
          <div
            className="absolute inset-0 z-40 flex flex-col items-center justify-center p-6 text-center text-[#2D1B06]"
            style={{
              background:
                'linear-gradient(160deg, #FFFDF5 0%, #FFF8E7 45%, #F3E2A9 100%)',
            }}
          >
            <SunlitVectorPattern />
            <div className="relative z-10 flex flex-col items-center">
              <img
                src="/images/fest-logo.png"
                alt="Wafy State Arts Fest Logo"
                className="w-28 h-28 object-contain mb-3 drop-shadow-md"
              />
              <h1 className="font-display font-extrabold text-2xl text-[#2D1B06]">
                Swapna Nagari Run
              </h1>
              <p className="text-xs text-[#8A4B08] font-semibold mt-1">
                Preparing Kozhikode track &amp; Appuppan Taadi...
              </p>
              <div className="w-56 h-2.5 rounded-full bg-[#F3E2A9] border border-[#FFB800]/40 overflow-hidden mt-5">
                <div
                  className="h-full bg-gradient-to-r from-[#E62E2D] to-[#FFB800] transition-all duration-300"
                  style={{ width: `${loadProgress}%` }}
                />
              </div>
              <p className="text-[11px] font-bold text-[#8A4B08] mt-2">
                {loadProgress}%
              </p>
            </div>
          </div>
        )}

        {/* PHASE 2: CIC NUMBER GATE + GUEST PLAY (LIGHT SUNLIT THEME) */}
        {phase === 'auth' && (
          <div
            className="absolute inset-0 z-40 flex flex-col items-center justify-center p-6 text-[#2D1B06]"
            style={{
              background:
                'linear-gradient(160deg, #FFFDF5 0%, #FFF8E7 50%, #F3E2A9 100%)',
            }}
          >
            <SunlitVectorPattern />
            <div className="relative z-10 w-full max-w-xs space-y-5 text-center">
              <div>
                <img
                  src="/images/fest-logo.png"
                  alt="Wafy Fest Logo"
                  className="w-16 h-16 object-contain mx-auto mb-2"
                />
                <span className="inline-block px-3 py-1 rounded-full bg-[#569E26]/15 border border-[#569E26]/30 text-[11px] font-bold text-[#3F7D18]">
                  Vibe in Values • Wafy Fest 2026
                </span>
                <h1 className="font-display font-extrabold text-2xl mt-2">
                  Swapna Nagari Run
                </h1>
                <p className="text-xs text-[#4A2C0A] mt-1">
                  Enter your CIC Number to compete on the official college leaderboard.
                </p>
              </div>

              <form onSubmit={handleCicLogin} className="space-y-3">
                <input
                  type="text"
                  value={cicInput}
                  onChange={(e) => setCicInput(e.target.value)}
                  placeholder="Enter CIC Number (e.g. 23125)"
                  className="w-full px-4 py-3 rounded-2xl bg-white border border-[#FFB800]/50 text-sm text-[#2D1B06] text-center font-bold focus:outline-none focus:ring-2 focus:ring-[#E62E2D]"
                />
                {authError && (
                  <p className="text-xs text-[#E62E2D] font-bold">{authError}</p>
                )}
                <button
                  type="submit"
                  disabled={verifyingAuth}
                  className="w-full py-3 rounded-2xl text-white font-extrabold text-sm cursor-pointer flex items-center justify-center gap-2 shadow-md"
                  style={{
                    background: 'linear-gradient(135deg, #E62E2D 0%, #FF8A00 100%)',
                  }}
                >
                  {verifyingAuth && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Play with CIC</span>
                </button>
              </form>

              <div className="relative py-1">
                <div className="border-t border-[#D97706]/25" />
                <span className="px-2 bg-[#FFF8E7] text-[10px] text-[#8A4B08] uppercase relative -top-2.5">
                  or
                </span>
              </div>

              <button
                type="button"
                onClick={handleOpenGuestScreen}
                className="w-full py-2.5 rounded-2xl bg-white hover:bg-[#FFFDF5] border border-[#FFB800]/40 text-xs font-bold text-[#2D1B06] cursor-pointer inline-flex items-center justify-center gap-1.5 shadow-xs"
              >
                <User className="w-3.5 h-3.5 text-[#569E26]" />
                <span>Play as Guest (For Fun)</span>
              </button>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPhase('leaderboard')}
                  className="flex-1 py-2.5 rounded-2xl bg-[#FFB800]/25 hover:bg-[#FFB800]/40 border border-[#FFB800]/50 text-xs font-extrabold text-[#9A5B13] cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <Trophy className="w-3.5 h-3.5 text-[#D97706]" />
                  <span>Leaderboard</span>
                </button>
                <button
                  type="button"
                  onClick={() => router.push('/')}
                  className="flex-1 py-2.5 rounded-2xl bg-white/80 hover:bg-white border border-[#F59E0B]/30 text-xs font-bold text-[#4A2C0A] cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <Home className="w-3.5 h-3.5 text-[#E62E2D]" />
                  <span>Fest Website</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* PHASE 2B: STANDALONE LEADERBOARD FROM AUTH SCREEN */}
        {phase === 'leaderboard' && (
          <div
            className="absolute inset-0 z-40 flex flex-col p-4 pt-6 text-[#2D1B06] overflow-y-auto"
            style={{
              background:
                'linear-gradient(160deg, #FFFDF5 0%, #FFF8E7 50%, #F3E2A9 100%)',
            }}
          >
            <SunlitVectorPattern />
            <div className="relative z-10 flex flex-col flex-1">
              <div className="flex items-center justify-between gap-2 mb-3">
                <button
                  type="button"
                  onClick={() => setPhase('auth')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-[#FFB800]/40 text-xs font-bold text-[#2D1B06] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  onClick={() => router.push('/')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#FFFDF5] border border-[#E62E2D]/30 text-xs font-bold text-[#B91C1C] cursor-pointer"
                >
                  <Home className="w-3.5 h-3.5" />
                  <span>Fest Website</span>
                </button>
              </div>

              <div className="rounded-3xl bg-white/90 border border-[#FFB800]/35 p-3.5 flex-1 overflow-y-auto shadow-xs">
                <h3 className="font-display font-bold text-sm text-[#B45309] flex items-center gap-1.5 mb-3">
                  <Trophy className="w-4 h-4 text-[#FFB800]" />
                  <span>Swapna Nagari Top 20</span>
                </h3>
                {leaderboard.length === 0 ? (
                  <p className="text-xs text-[#8A4B08] text-center py-8">
                    No scores recorded yet. Be the first!
                  </p>
                ) : (
                  <div className="space-y-2">
                    {leaderboard.map((row, idx) => (
                      <div
                        key={row.cicno}
                        className={`rounded-2xl px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                          idx < 3
                            ? 'bg-gradient-to-r from-[#FFF8E7] to-[#FEF3C7] border border-[#FFB800]/50'
                            : 'bg-[#FFF8E7]/70'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-5 text-center font-extrabold text-[#B45309] shrink-0">
                            {idx < 3 ? <Crown className="w-4 h-4 text-[#D97706] mx-auto" /> : idx + 1}
                          </span>
                          {idx < 3 && row.photo_url && (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={row.photo_url}
                              alt={row.student_name}
                              className="w-8 h-8 rounded-full object-cover border-2 border-[#FFB800] shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="font-bold text-[#2D1B06] truncate">
                              {row.student_name}
                            </p>
                            <p className="text-[10px] text-[#8A4B08] truncate">
                              {row.college_name}
                            </p>
                          </div>
                        </div>
                        <span className="font-extrabold text-[#E62E2D] tabular-nums shrink-0">
                          {row.high_score}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* PHASE 2C: GUEST PROFILE SETUP / RETURNING GUEST */}
        {phase === 'guest-form' && (
          <div
            className="absolute inset-0 z-40 flex flex-col items-center justify-center p-6 text-[#2D1B06] overflow-y-auto"
            style={{
              background:
                'linear-gradient(160deg, #FFFDF5 0%, #FFF8E7 50%, #F3E2A9 100%)',
            }}
          >
            <SunlitVectorPattern />
            <div className="relative z-10 w-full max-w-xs space-y-4">
              <button
                type="button"
                onClick={() => setPhase('auth')}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-[#FFB800]/40 text-xs font-bold text-[#2D1B06] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>

              {!editingGuest && student && isGuest ? (
                <div className="rounded-3xl bg-white/95 border border-[#FFB800]/40 p-5 text-center space-y-3 shadow-sm">
                  <span className="inline-block px-3 py-0.5 rounded-full bg-[#569E26]/15 text-[10px] font-extrabold text-[#3F7D18] uppercase">
                    Welcome Back, {student.player_type || 'Guest'}
                  </span>
                  <h2 className="font-display font-extrabold text-xl text-[#2D1B06]">
                    {student.student_name}
                  </h2>
                  <p className="text-xs text-[#8A4B08]">{student.college_name}</p>
                  <p className="text-xs font-bold text-[#B45309]">
                    Best Score: {highScore} • Words: {wordsCompleted}
                  </p>
                  <button
                    type="button"
                    onClick={() => setPhase('tutorial')}
                    className="w-full py-3 rounded-2xl bg-[#569E26] hover:bg-[#3F7D18] text-white font-extrabold text-sm cursor-pointer shadow-md"
                  >
                    Start Play
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingGuest(true)}
                    className="text-xs font-bold text-[#8A4B08] underline cursor-pointer"
                  >
                    Edit Guest Details
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={handleSaveGuestAndContinue}
                  className="rounded-3xl bg-white/95 border border-[#FFB800]/40 p-5 space-y-3 shadow-sm"
                >
                  <h2 className="font-display font-extrabold text-lg text-center">
                    Guest Runner Details
                  </h2>

                  <div>
                    <label className="block text-[11px] font-bold text-[#4A2C0A] mb-1">
                      Your Name
                    </label>
                    <input
                      type="text"
                      required
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="Enter your name"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF5] border border-[#FFB800]/40 text-sm font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[#4A2C0A] mb-1">
                      I am a
                    </label>
                    <select
                      value={guestType}
                      onChange={(e) =>
                        setGuestType(e.target.value as 'student' | 'teacher' | 'common')
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF5] border border-[#FFB800]/40 text-sm font-semibold"
                    >
                      <option value="student">Student</option>
                      <option value="teacher">Teacher</option>
                      <option value="common">Common (Public)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[#4A2C0A] mb-1">
                      {guestType === 'student'
                        ? 'College or School'
                        : guestType === 'teacher'
                        ? 'Teaching College or School'
                        : 'Place'}
                    </label>
                    <input
                      type="text"
                      required
                      value={guestOrgOrPlace}
                      onChange={(e) => setGuestOrgOrPlace(e.target.value)}
                      placeholder={
                        guestType === 'student'
                          ? 'Enter college or school name'
                          : guestType === 'teacher'
                          ? 'Enter teaching college or school'
                          : 'Enter your city / place'
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF5] border border-[#FFB800]/40 text-sm font-semibold"
                    />
                  </div>

                  {guestError && (
                    <p className="text-xs font-bold text-[#E62E2D]">{guestError}</p>
                  )}

                  <button
                    type="submit"
                    disabled={savingGuest}
                    className="w-full py-3 rounded-2xl bg-[#569E26] hover:bg-[#3F7D18] text-white font-extrabold text-sm cursor-pointer flex items-center justify-center gap-2"
                  >
                    {savingGuest && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Start Play</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        )}

        {/* PHASE 3: SWIPE TUTORIAL + ISLAMIC VALUES GUIDANCE */}
        {phase === 'tutorial' && (
          <div
            className="absolute inset-0 z-40 flex flex-col items-center justify-center p-5 text-[#2D1B06] text-center overflow-y-auto"
            style={{
              background:
                'linear-gradient(160deg, #FFFDF5 0%, #FFF8E7 50%, #F3E2A9 100%)',
            }}
          >
            <SunlitVectorPattern />
            <div className="relative z-10 w-full max-w-xs space-y-3.5">
              <div>
                <p className="text-xs font-bold text-[#3F7D18]">
                  {student
                    ? `${student.student_name} • ${student.college_name}`
                    : 'Guest Runner'}
                </p>
                <h2 className="font-display font-extrabold text-xl mt-1">
                  Head to Swapna Nagari!
                </h2>
              </div>

              {/* Islamic Guidance & Dodge Notice */}
              <div className="rounded-2xl bg-white/90 border border-[#E62E2D]/30 p-3 text-left shadow-xs">
                <p className="text-xs font-extrabold text-[#B91C1C] flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>Follow the Pure Path</span>
                </p>
                <p className="text-[11px] text-[#4A2C0A] mt-1 leading-relaxed">
                  Dodge oncoming <strong>Cars</strong>, <strong>Alcohol</strong>, and{' '}
                  <strong>Cigarettes</strong>. Alcohol &amp; smoking are Haram for us — stay clean and <strong>Vibe in Values</strong>!
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-left text-xs">
                <div className="rounded-2xl bg-white/90 border border-[#FFB800]/35 p-2.5">
                  <div className="flex items-center gap-1 text-[#B45309] font-extrabold">
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <ArrowRight className="w-3.5 h-3.5" />
                    <span>Swipe L / R</span>
                  </div>
                  <p className="text-[10px] text-[#4A2C0A] mt-0.5">
                    Switch 3 lanes
                  </p>
                </div>

                <div className="rounded-2xl bg-white/90 border border-[#FFB800]/35 p-2.5">
                  <div className="flex items-center gap-1 text-[#3F7D18] font-extrabold">
                    <ArrowUp className="w-3.5 h-3.5" />
                    <span>Swipe Up</span>
                  </div>
                  <p className="text-[10px] text-[#4A2C0A] mt-0.5">
                    Jump low barriers
                  </p>
                </div>

                <div className="rounded-2xl bg-white/90 border border-[#FFB800]/35 p-2.5">
                  <div className="flex items-center gap-1 text-[#0284C7] font-extrabold">
                    <ArrowDown className="w-3.5 h-3.5" />
                    <span>Swipe Down</span>
                  </div>
                  <p className="text-[10px] text-[#4A2C0A] mt-0.5">
                    Slide under gates
                  </p>
                </div>

                <div className="rounded-2xl bg-white/90 border border-[#FFB800]/35 p-2.5">
                  <div className="flex items-center gap-1 text-[#E62E2D] font-extrabold">
                    <Trophy className="w-3.5 h-3.5 text-[#D97706]" />
                    <span>High: {topLeader ? topLeader.high_score : 0}</span>
                  </div>
                  <p className="text-[10px] text-[#4A2C0A] truncate mt-0.5 font-bold">
                    {topLeader ? topLeader.student_name : 'Be the #1!'}
                  </p>
                  {topLeader && (
                    <p className="text-[9px] text-[#8A4B08] truncate">
                      {topLeader.college_name}
                    </p>
                  )}
                </div>
              </div>

              {/* Starting Speed Selector */}
              <div className="rounded-2xl bg-white/90 border border-[#FFB800]/40 p-2.5 space-y-1.5">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#9A5B13]">
                  Starting Speed (Faster = Faster Points!)
                </p>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { val: 1.0, label: 'Normal' },
                    { val: 1.5, label: '1.5x' },
                    { val: 1.8, label: '1.8x' },
                    { val: 2.2, label: '2.2x' },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => setStartSpeedMult(opt.val)}
                      className={`py-1.5 rounded-xl text-[11px] font-extrabold border transition-all cursor-pointer ${
                        startSpeedMult === opt.val
                          ? 'bg-[#E62E2D] text-white border-[#E62E2D] shadow-xs'
                          : 'bg-[#FFFDF5] text-[#4A2C0A] border-[#FFB800]/35 hover:bg-[#FFB800]/20'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={startRun}
                className="w-full py-3.5 rounded-2xl text-white font-extrabold text-sm cursor-pointer shadow-lg inline-flex items-center justify-center gap-2 active:scale-95 transition-transform"
                style={{
                  background: 'linear-gradient(135deg, #569E26 0%, #059669 100%)',
                }}
              >
                <Play className="w-4 h-4 fill-current" />
                <span>READY — START RUN!</span>
              </button>
            </div>
          </div>
        )}

        {/* PHASE 4: GAME OVER + COLLEGE-NAME LEADERBOARD (LIGHT SUNLIT THEME) */}
        {phase === 'gameover' && (
          <div
            className="absolute inset-0 z-40 flex flex-col p-4 pt-6 text-[#2D1B06] overflow-y-auto"
            style={{
              background:
                'linear-gradient(160deg, #FFFDF5 0%, #FFF8E7 50%, #F3E2A9 100%)',
            }}
          >
            <SunlitVectorPattern />
            <div className="relative z-10 flex flex-col flex-1">
              <div className="text-center space-y-1">
                <p className="text-xs font-extrabold text-[#E62E2D]">
                  {crashReason}
                </p>
                <h2 className="font-display font-extrabold text-4xl text-[#2D1B06] tabular-nums">
                  {score}
                </h2>
                <p className="text-[11px] text-[#4A2C0A]">
                  Best: <strong className="text-[#B45309]">{Math.max(highScore, score)}</strong>{' '}
                  • Words Discovered: <strong className="text-[#3F7D18]">{wordsCompleted}</strong>
                </p>
                {myRank && myRank <= 3 && student && (
                  <button
                    type="button"
                    onClick={() => setCropperOpen(true)}
                    className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#FFB800]/30 border border-[#D97706]/40 text-[11px] font-extrabold text-[#9A5B13] cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Rank #{myRank} • Upload / Update Photo</span>
                  </button>
                )}
              </div>

              <div className="flex gap-2 mt-4">
                <button
                  type="button"
                  onClick={startRun}
                  className="flex-1 py-3 rounded-2xl bg-[#569E26] hover:bg-[#3F7D18] font-extrabold text-xs text-white cursor-pointer inline-flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Run Again</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPhase('auth')}
                  className="px-3.5 py-3 rounded-2xl bg-white border border-[#FFB800]/40 font-bold text-xs text-[#2D1B06] cursor-pointer"
                >
                  Switch Player
                </button>
                <button
                  type="button"
                  onClick={() => router.push('/')}
                  className="px-3.5 py-3 rounded-2xl bg-[#FFFDF5] border border-[#FFB800]/50 font-bold text-xs text-[#B45309] cursor-pointer inline-flex items-center gap-1"
                >
                  <Home className="w-3.5 h-3.5" />
                  <span>Fest</span>
                </button>
              </div>

              {/* Leaderboard (College/Place only, Top 3 show cropped photo) */}
              <div className="mt-4 rounded-3xl bg-white/90 border border-[#FFB800]/35 p-3.5 flex-1 overflow-y-auto shadow-xs">
                <h3 className="font-display font-bold text-xs text-[#B45309] flex items-center gap-1.5 mb-2.5">
                  <Trophy className="w-4 h-4 text-[#FFB800]" />
                  <span>Swapna Nagari Leaderboard</span>
                </h3>
                {leaderboard.length === 0 ? (
                  <p className="text-xs text-[#8A4B08] text-center py-6">
                    No scores recorded yet. Be the first!
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {leaderboard.map((row, idx) => (
                      <div
                        key={row.cicno}
                        className={`rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                          student?.cicno === row.cicno
                            ? 'bg-[#569E26]/15 border border-[#569E26]/40'
                            : 'bg-[#FFF8E7]'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-5 text-center font-extrabold text-[#B45309] shrink-0">
                            {idx + 1}
                          </span>
                          {idx < 3 && row.photo_url && (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={row.photo_url}
                              alt={row.student_name}
                              className="w-7 h-7 rounded-full object-cover border border-[#FFB800] shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="font-bold text-[#2D1B06] truncate">
                              {row.student_name}
                            </p>
                            <p className="text-[10px] text-[#8A4B08] truncate">
                              {row.college_name}
                            </p>
                          </div>
                        </div>
                        <span className="font-extrabold text-[#E62E2D] tabular-nums shrink-0">
                          {row.high_score}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {cropperOpen && student && myRank && myRank <= 3 && (
              <Top3PhotoCropperModal
                cicno={student.cicno}
                rank={myRank}
                onSuccess={(_url, updatedLb) => {
                  setLeaderboard(updatedLb as LeaderboardRow[]);
                  setCropperOpen(false);
                }}
                onClose={() => setCropperOpen(false)}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
