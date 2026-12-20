import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { getGameSupabaseAdmin } from '@/lib/gameSupabase';
import { computeStudentBadgesBatch } from '@/lib/festMoodBadges';
import {
  CampusBuzzItem,
  CollegeStoryItem,
  mergeStageCheersWithColleges,
} from '@/lib/festMoodUtils';
import { DEMO_BUZZ, DEMO_CHEERS, DEMO_STORY_GROUPS } from '@/lib/festMoodDemo';

export const runtime = 'nodejs';

const getCachedScreenData = unstable_cache(
  async () => {
    const admin = getGameSupabaseAdmin();
    if (!admin) {
      const demoStories = DEMO_STORY_GROUPS.flatMap((g) => g.stories);
      return {
        cheers: DEMO_CHEERS.slice(0, 6),
        spotlightStories: demoStories.slice(0, 10),
        buzzTicker: DEMO_BUZZ.slice(0, 15),
        updatedAt: new Date().toISOString(),
        demoMode: true,
      };
    }

    const nowIso = new Date().toISOString();

    const [cheersRes, fanCupRes, storiesRes, buzzRes] = await Promise.all([
      admin
        .from('stage_cheers')
        .select('aff_no, college_name, cheer_count')
        .order('cheer_count', { ascending: false })
        .limit(50),
      admin
        .from('college_fan_cup')
        .select('aff_no, college_name, fan_points')
        .order('fan_points', { ascending: false })
        .limit(50),
      admin
        .from('college_stories')
        .select(
          'id, cicno, student_name, college_name, aff_no, media_type, image_url, caption_or_text, bg_gradient, reactions_fire, reactions_clap, is_featured, created_at, expires_at, students_cache(drive_file_id)'
        )
        .eq('is_hidden', false)
        .gt('expires_at', nowIso)
        .order('is_featured', { ascending: false })
        .order('reactions_fire', { ascending: false })
        .order('reactions_clap', { ascending: false })
        .limit(10),
      admin
        .from('campus_buzz')
        .select(
          'id, cicno, student_name, college_name, aff_no, content, likes_count, is_anonymous, target_aff_no, created_at, students_cache(drive_file_id)'
        )
        .eq('is_hidden', false)
        .eq('is_approved', true)
        .order('created_at', { ascending: false })
        .limit(15),
    ]);

    const rawStories = storiesRes.data || [];
    const rawBuzz = buzzRes.data || [];

    const badgeMap = await computeStudentBadgesBatch(admin, [
      ...rawStories.map((s) => s.cicno),
      ...rawBuzz.map((b) => b.cicno),
    ]);

    const spotlightStories: CollegeStoryItem[] = rawStories
      .map((raw) => {
        const joined = Array.isArray(raw.students_cache)
          ? raw.students_cache[0]
          : raw.students_cache;
        return {
          id: raw.id,
          cicno: raw.cicno,
          student_name: raw.student_name,
          college_name: raw.college_name,
          aff_no: raw.aff_no,
          media_type: raw.media_type,
          image_url: raw.image_url,
          caption_or_text: raw.caption_or_text,
          bg_gradient: raw.bg_gradient,
          reactions_fire: raw.reactions_fire ?? 0,
          reactions_clap: raw.reactions_clap ?? 0,
          created_at: raw.created_at,
          expires_at: raw.expires_at,
          drive_file_id: joined?.drive_file_id ?? null,
          badges: badgeMap.get(raw.cicno) ?? [],
        };
      })
      .sort(
        (a, b) =>
          b.reactions_fire + b.reactions_clap - (a.reactions_fire + a.reactions_clap)
      );

    const buzzTicker: CampusBuzzItem[] = rawBuzz.map((row) => {
      const isAnon = Boolean(row.is_anonymous);
      const joined = Array.isArray(row.students_cache)
        ? row.students_cache[0]
        : row.students_cache;
      return {
        id: row.id,
        cicno: isAnon ? '' : row.cicno,
        student_name: isAnon ? 'Anonymous Wafy Student' : row.student_name,
        college_name: isAnon ? 'Campus Whisper' : row.college_name,
        aff_no: row.aff_no,
        content: row.content,
        likes_count: row.likes_count ?? 0,
        created_at: row.created_at,
        drive_file_id: isAnon ? null : joined?.drive_file_id ?? null,
        badges: isAnon ? [] : badgeMap.get(row.cicno) ?? [],
        is_anonymous: isAnon,
        target_aff_no: row.target_aff_no ?? null,
      };
    });

    const cheers = mergeStageCheersWithColleges(
      cheersRes.data || [],
      fanCupRes.data || [],
      6
    );

    return {
      cheers,
      spotlightStories,
      buzzTicker,
      updatedAt: new Date().toISOString(),
      demoMode: false,
    };
  },
  ['fest-mood-screen-data-v2'],
  { revalidate: 15, tags: ['fest-mood-stories', 'fest-mood-feed'] }
);

export async function GET() {
  try {
    const data = await getCachedScreenData();
    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=30',
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load screen data';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
