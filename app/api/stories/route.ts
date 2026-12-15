import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { getGameSupabaseAdmin } from '@/lib/gameSupabase';
import { CollegeStoryGroup, CollegeStoryItem } from '@/lib/festMoodUtils';
import {
  computeCollegeStoryStreaks,
  computeStudentBadgesBatch,
} from '@/lib/festMoodBadges';
import { DEMO_STORY_GROUPS } from '@/lib/festMoodDemo';

export const runtime = 'nodejs';

const getCachedStoriesData = unstable_cache(
  async (): Promise<{
    groups: CollegeStoryGroup[];
    topStory: CollegeStoryItem | null;
    festMoodEnabled: boolean;
    demoMode: boolean;
  }> => {
    const admin = getGameSupabaseAdmin();
    if (!admin) {
      const allDemo = DEMO_STORY_GROUPS.flatMap((g) => g.stories);
      const topStory =
        allDemo.sort(
          (a, b) =>
            b.reactions_fire + b.reactions_clap - (a.reactions_fire + a.reactions_clap)
        )[0] || null;
      return { groups: DEMO_STORY_GROUPS, topStory, festMoodEnabled: true, demoMode: true };
    }

    const nowIso = new Date().toISOString();
    const sevenDaysAgoIso = new Date(Date.now() - 7 * 86400 * 1000).toISOString();

    const [storiesRes, collegesRes, streakHistoryRes, enabledRes] = await Promise.all([
      admin
        .from('college_stories')
        .select(
          'id, cicno, student_name, college_name, aff_no, media_type, image_url, caption_or_text, bg_gradient, reactions_fire, reactions_clap, created_at, expires_at, students_cache(drive_file_id)'
        )
        .eq('is_hidden', false)
        .gt('expires_at', nowIso)
        .order('created_at', { ascending: false })
        .limit(200),
      admin
        .from('students_cache')
        .select('aff_no, college_name')
        .limit(2500),
      admin
        .from('college_stories')
        .select('aff_no, created_at')
        .eq('is_hidden', false)
        .gte('created_at', sevenDaysAgoIso)
        .limit(1000),
      admin
        .from('fest_settings')
        .select('value')
        .eq('key', 'fest_mood_enabled')
        .maybeSingle(),
    ]);

    const festMoodEnabled = enabledRes.data?.value !== 'false';

    if (storiesRes.error) {
      throw new Error(storiesRes.error.message);
    }

    const activeRows = storiesRes.data || [];
    const badgeMap = await computeStudentBadgesBatch(
      admin,
      activeRows.map((r) => r.cicno)
    );
    const streakMap = computeCollegeStoryStreaks(streakHistoryRes.data || []);

    const collegeMap = new Map<string, CollegeStoryGroup>();

    if (collegesRes.data) {
      for (const row of collegesRes.data) {
        const aff = String(row.aff_no || '').trim();
        if (!aff || collegeMap.has(aff)) continue;
        collegeMap.set(aff, {
          aff_no: aff,
          college_name: row.college_name,
          hasActiveStories: false,
          latestStoryAt: null,
          storyStreakDays: streakMap.get(aff) ?? 0,
          stories: [],
        });
      }
    }

    let topStory: CollegeStoryItem | null = null;
    let topScore = -1;

    for (const raw of activeRows) {
      const aff = String(raw.aff_no || '').trim();
      if (!aff) continue;
      const cachedJoin = Array.isArray(raw.students_cache)
        ? raw.students_cache[0]
        : raw.students_cache;

      const story: CollegeStoryItem = {
        id: raw.id,
        cicno: raw.cicno,
        student_name: raw.student_name,
        college_name: raw.college_name,
        aff_no: aff,
        media_type: raw.media_type,
        image_url: raw.image_url,
        caption_or_text: raw.caption_or_text,
        bg_gradient: raw.bg_gradient,
        reactions_fire: raw.reactions_fire ?? 0,
        reactions_clap: raw.reactions_clap ?? 0,
        created_at: raw.created_at,
        expires_at: raw.expires_at,
        drive_file_id: cachedJoin?.drive_file_id ?? null,
        badges: badgeMap.get(raw.cicno) ?? [],
      };

      const score = story.reactions_fire + story.reactions_clap;
      if (score > topScore) {
        topScore = score;
        topStory = story;
      }

      const existing: CollegeStoryGroup = collegeMap.get(aff) ?? {
        aff_no: aff,
        college_name: String(raw.college_name || ''),
        hasActiveStories: true,
        latestStoryAt: raw.created_at,
        storyStreakDays: streakMap.get(aff) ?? 1,
        stories: [],
      };

      existing.hasActiveStories = true;
      if (!existing.latestStoryAt || raw.created_at > existing.latestStoryAt) {
        existing.latestStoryAt = raw.created_at;
      }
      existing.stories.push(story);
      collegeMap.set(aff, existing);
    }

    const groups = Array.from(collegeMap.values()).sort((a, b) => {
      if (a.hasActiveStories && !b.hasActiveStories) return -1;
      if (!a.hasActiveStories && b.hasActiveStories) return 1;
      if (a.latestStoryAt && b.latestStoryAt) {
        return b.latestStoryAt.localeCompare(a.latestStoryAt);
      }
      return a.aff_no.localeCompare(b.aff_no, undefined, { numeric: true });
    });

    for (const group of groups) {
      group.stories.sort((a, b) => a.created_at.localeCompare(b.created_at));
    }

    return { groups, topStory, festMoodEnabled, demoMode: false };
  },
  ['fest-mood-stories-v3'],
  { revalidate: 15, tags: ['fest-mood-stories'] }
);

export async function GET() {
  try {
    const data = await getCachedStoriesData();
    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=30',
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load stories';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
