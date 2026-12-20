export const MAX_DAILY_STORIES = 5;

export type StudentBadgeId = 'performer' | 'hype_leader' | 'oracle' | 'streak';

export interface BadgeMeta {
  id: StudentBadgeId;
  emoji: string;
  label: string;
  pillClass: string;
}

export const BADGE_META: Record<StudentBadgeId, BadgeMeta> = {
  performer: {
    id: 'performer',
    emoji: '🎤',
    label: 'Performer',
    pillClass: 'bg-teal-50 border-teal-200 text-teal-800',
  },
  hype_leader: {
    id: 'hype_leader',
    emoji: '🔥',
    label: 'Hype Leader',
    pillClass: 'bg-orange-50 border-orange-200 text-orange-800',
  },
  oracle: {
    id: 'oracle',
    emoji: '🏆',
    label: 'Oracle',
    pillClass: 'bg-amber-50 border-amber-200 text-amber-800',
  },
  streak: {
    id: 'streak',
    emoji: '⚡',
    label: 'Streak',
    pillClass: 'bg-indigo-50 border-indigo-200 text-indigo-800',
  },
};

export interface StudentCacheRow {
  cicno: string;
  student_name: string;
  college_name: string;
  aff_no: string;
  drive_file_id?: string | null;
  is_performer?: boolean;
  streak_days?: number;
  fan_points_contributed?: number;
}

export interface CollegeStoryItem {
  id: string;
  cicno: string;
  student_name: string;
  college_name: string;
  aff_no: string;
  media_type: 'image' | 'text';
  image_url?: string | null;
  storage_path?: string | null;
  caption_or_text?: string | null;
  bg_gradient?: string | null;
  reactions_fire: number;
  reactions_clap: number;
  created_at: string;
  expires_at: string;
  drive_file_id?: string | null;
  badges?: StudentBadgeId[];
}

export interface CollegeStoryGroup {
  aff_no: string;
  college_name: string;
  hasActiveStories: boolean;
  latestStoryAt: string | null;
  storyStreakDays?: number;
  stories: CollegeStoryItem[];
}

export interface CampusBuzzItem {
  id: string;
  cicno: string;
  student_name: string;
  college_name: string;
  aff_no: string;
  content: string;
  likes_count: number;
  created_at: string;
  drive_file_id?: string | null;
  badges?: StudentBadgeId[];
  is_anonymous?: boolean;
  is_approved?: boolean;
  is_pinned?: boolean;
  target_aff_no?: string | null;
}

export interface FanCupEntry {
  rank: number;
  aff_no: string;
  college_name: string;
  fan_points: number;
  cheers_count: number;
  stories_count: number;
  buzz_count: number;
  votes_count: number;
}

export type LiveStageStatus = 'ON_STAGE' | 'CALLING_GREEN_ROOM' | 'UPCOMING' | 'BREAK';

export interface LiveStageRow {
  stage_id: string;
  stage_name: string;
  current_event: string;
  current_college_aff?: string | null;
  status: LiveStageStatus;
  next_event?: string | null;
  updated_at: string;
}

export interface PollOption {
  id: string;
  label: string;
  votes: number;
}

export interface FestPollItem {
  id: string;
  question: string;
  options: PollOption[];
  totalVotes: number;
  is_active: boolean;
}

export interface StageCheerItem {
  aff_no: string;
  college_name: string;
  cheer_count: number;
}

export const HYPE_GRADIENTS = [
  {
    id: 'sunset-amber',
    label: 'Sunlit Amber',
    css: 'linear-gradient(135deg, #FF512F 0%, #F09819 100%)',
  },
  {
    id: 'crimson-rose',
    label: 'Crimson Pulse',
    css: 'linear-gradient(135deg, #E62E2D 0%, #9B1C31 100%)',
  },
  {
    id: 'emerald-glow',
    label: 'Wafy Emerald',
    css: 'linear-gradient(135deg, #11998E 0%, #38EF7D 100%)',
  },
  {
    id: 'royal-indigo',
    label: 'Night Stage',
    css: 'linear-gradient(135deg, #4776E6 0%, #8E54E9 100%)',
  },
  {
    id: 'obsidian-gold',
    label: 'Gold Noir',
    css: 'linear-gradient(135deg, #1F1C2C 0%, #D97706 100%)',
  },
];

const RING_BG_PALETTES = [
  'linear-gradient(135deg, #FF6B1A 0%, #E62E2D 100%)',
  'linear-gradient(135deg, #059669 0%, #10B981 100%)',
  'linear-gradient(135deg, #7C3AED 0%, #EC4899 100%)',
  'linear-gradient(135deg, #0284C7 0%, #2563EB 100%)',
  'linear-gradient(135deg, #D97706 0%, #F59E0B 100%)',
  'linear-gradient(135deg, #BE123C 0%, #FB7185 100%)',
];

export function getAffNoGradient(affNo: string): string {
  let hash = 0;
  for (let i = 0; i < affNo.length; i++) {
    hash = (hash * 31 + affNo.charCodeAt(i)) >>> 0;
  }
  return RING_BG_PALETTES[hash % RING_BG_PALETTES.length];
}

export function getStudentInitials(name: string): string {
  const parts = String(name || 'W').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

/**
 * Returns the student's Google Drive avatar URL if drive_file_id is cached,
 * otherwise routes through our 24h-cached Next.js image proxy /api/avatar/[cicno].
 */
export function getStudentAvatarUrl(student: {
  cicno: string;
  drive_file_id?: string | null;
}): string {
  if (student.drive_file_id) {
    return `https://lh3.googleusercontent.com/d/${encodeURIComponent(student.drive_file_id)}`;
  }
  return `/api/avatar/${encodeURIComponent(student.cicno)}`;
}

/**
 * Client-side HTML <canvas> image compressor:
 * Scales to max 720px x 1280px and encodes as WebP (~75-90 KB) to protect Supabase Free Tier storage.
 */
export async function compressStoryImageToWebP(file: File): Promise<Blob> {
  const MAX_W = 720;
  const MAX_H = 1280;
  const TARGET_MAX_BYTES = 95 * 1024;

  const imgUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to load image for compression'));
      el.src = imgUrl;
    });

    const scale = Math.min(1, MAX_W / img.width, MAX_H / img.height);
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');

    ctx.drawImage(img, 0, 0, targetW, targetH);

    let quality = 0.8;
    let blob: Blob | null = null;

    while (quality >= 0.45) {
      blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/webp', quality)
      );
      if (blob && blob.size <= TARGET_MAX_BYTES) break;
      quality -= 0.1;
    }

    if (!blob) throw new Error('Failed to encode WebP story image');
    return blob;
  } finally {
    URL.revokeObjectURL(imgUrl);
  }
}

export function formatRelativeTime(isoString: string): string {
  const diffMs = Date.now() - new Date(isoString).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

/**
 * Merges `stage_cheers` rows with real colleges from `college_fan_cup` (or `colleges`)
 * so every entry has its real college name and all active campuses are available to cheer.
 */
export function mergeStageCheersWithColleges(
  cheerRows: Array<{ aff_no: string; college_name?: string | null; cheer_count?: number | null }>,
  collegeRows: Array<{ aff_no: string; college_name?: string | null; fan_points?: number | null }>,
  limit = 12
): StageCheerItem[] {
  const map = new Map<string, StageCheerItem & { fan_points: number }>();

  for (const col of collegeRows) {
    const aff = String(col.aff_no || '').trim();
    if (!aff) continue;
    const name = String(col.college_name || '').trim() || `Campus AFF-${aff}`;
    map.set(aff, {
      aff_no: aff,
      college_name: name,
      cheer_count: 0,
      fan_points: Number(col.fan_points || 0),
    });
  }

  for (const ch of cheerRows) {
    const aff = String(ch.aff_no || '').trim();
    if (!aff) continue;
    const existing = map.get(aff);
    const rawName = String(ch.college_name || '').trim();
    const resolvedName =
      existing?.college_name ||
      (rawName && !/^Campus AFF-/i.test(rawName) ? rawName : `Campus AFF-${aff}`);

    map.set(aff, {
      aff_no: aff,
      college_name: resolvedName,
      cheer_count: Number(ch.cheer_count || 0),
      fan_points: existing?.fan_points ?? 0,
    });
  }

  return Array.from(map.values())
    .sort((a, b) => {
      if (b.cheer_count !== a.cheer_count) return b.cheer_count - a.cheer_count;
      if (b.fan_points !== a.fan_points) return b.fan_points - a.fan_points;
      return a.aff_no.localeCompare(b.aff_no, undefined, { numeric: true });
    })
    .slice(0, limit)
    .map(({ aff_no, college_name, cheer_count }) => ({
      aff_no,
      college_name,
      cheer_count,
    }));
}
