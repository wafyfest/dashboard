import type { SupabaseClient } from '@supabase/supabase-js';
import type { StudentBadgeId } from './festMoodUtils';

/**
 * Computes earned Fest Mood badges for a batch of cicnos in 4 parallel queries (no N+1).
 */
export async function computeStudentBadgesBatch(
  admin: SupabaseClient,
  cicnos: string[]
): Promise<Map<string, StudentBadgeId[]>> {
  const result = new Map<string, StudentBadgeId[]>();
  const unique = Array.from(new Set(cicnos.map((c) => c.trim()).filter(Boolean)));
  if (unique.length === 0) return result;

  const [studentsRes, storiesRes, buzzRes, votesRes] = await Promise.all([
    admin
      .from('students_cache')
      .select('cicno, is_performer, streak_days')
      .in('cicno', unique),
    admin
      .from('college_stories')
      .select('cicno, reactions_fire, reactions_clap')
      .in('cicno', unique)
      .eq('is_hidden', false),
    admin
      .from('campus_buzz')
      .select('cicno, likes_count')
      .in('cicno', unique)
      .eq('is_hidden', false),
    admin
      .from('poll_votes')
      .select('cicno')
      .in('cicno', unique),
  ]);

  const performerSet = new Set<string>();
  const streakMap = new Map<string, number>();
  for (const row of studentsRes.data || []) {
    if (row.is_performer) performerSet.add(row.cicno);
    if (typeof row.streak_days === 'number') streakMap.set(row.cicno, row.streak_days);
  }

  const storyCountMap = new Map<string, number>();
  const engagementMap = new Map<string, number>();

  for (const row of storiesRes.data || []) {
    storyCountMap.set(row.cicno, (storyCountMap.get(row.cicno) ?? 0) + 1);
    const reacts = Number(row.reactions_fire || 0) + Number(row.reactions_clap || 0);
    engagementMap.set(row.cicno, (engagementMap.get(row.cicno) ?? 0) + reacts);
  }

  for (const row of buzzRes.data || []) {
    const likes = Number(row.likes_count || 0);
    engagementMap.set(row.cicno, (engagementMap.get(row.cicno) ?? 0) + likes);
  }

  const voteCountMap = new Map<string, number>();
  for (const row of votesRes.data || []) {
    voteCountMap.set(row.cicno, (voteCountMap.get(row.cicno) ?? 0) + 1);
  }

  for (const cic of unique) {
    const badges: StudentBadgeId[] = [];
    if (performerSet.has(cic)) badges.push('performer');
    if ((storyCountMap.get(cic) ?? 0) >= 3 || (engagementMap.get(cic) ?? 0) >= 25) {
      badges.push('hype_leader');
    }
    if ((voteCountMap.get(cic) ?? 0) >= 3) {
      badges.push('oracle');
    }
    if ((streakMap.get(cic) ?? 0) >= 3) {
      badges.push('streak');
    }
    result.set(cic, badges);
  }

  return result;
}

/**
 * Formats an ISO timestamp into YYYY-MM-DD in Asia/Kolkata timezone.
 */
export function toIstDateKey(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

/**
 * Computes consecutive active story days ending today (in IST) for each aff_no.
 */
export function computeCollegeStoryStreaks(
  recentStories: Array<{ aff_no: string; created_at: string }>
): Map<string, number> {
  const datesByAff = new Map<string, Set<string>>();
  for (const s of recentStories) {
    const aff = String(s.aff_no || '').trim();
    if (!aff) continue;
    const set = datesByAff.get(aff) ?? new Set<string>();
    set.add(toIstDateKey(s.created_at));
    datesByAff.set(aff, set);
  }

  const streaks = new Map<string, number>();
  const now = new Date();

  for (const [aff, dateSet] of datesByAff.entries()) {
    let count = 0;
    for (let offset = 0; offset < 7; offset++) {
      const checkDate = new Date(now.getTime() - offset * 86400 * 1000);
      const key = toIstDateKey(checkDate);
      if (dateSet.has(key)) {
        count++;
      } else {
        break;
      }
    }
    if (count > 0) streaks.set(aff, count);
  }

  return streaks;
}
