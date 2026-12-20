import { NextRequest, NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { getGameSupabaseAdmin } from '@/lib/gameSupabase';
import { computeStudentBadgesBatch } from '@/lib/festMoodBadges';
import {
  CampusBuzzItem,
  FestPollItem,
  PollOption,
  mergeStageCheersWithColleges,
} from '@/lib/festMoodUtils';
import { DEMO_BUZZ, DEMO_CHEERS, DEMO_POLLS } from '@/lib/festMoodDemo';

export const runtime = 'nodejs';

const PAGE_SIZE = 20;

const getCachedFeedData = unstable_cache(
  async (filter: string, affNo: string, before: string) => {
    const admin = getGameSupabaseAdmin();
    if (!admin) {
      let buzz = [...DEMO_BUZZ];
      if (filter === 'my-college' && affNo) {
        buzz = buzz.filter((b) => b.aff_no === affNo);
      } else if (filter === 'top') {
        buzz.sort((a, b) => b.likes_count - a.likes_count);
      }
      return {
        buzz,
        polls: DEMO_POLLS,
        cheers: DEMO_CHEERS,
        pinnedPrompt: 'Drop your best 5-word hype for your college! 🔥',
        festMoodEnabled: true,
        hasMore: false,
        nextCursor: null,
        demoMode: true,
      };
    }

    let buzzQuery = admin
      .from('campus_buzz')
      .select(
        'id, cicno, student_name, college_name, aff_no, content, likes_count, is_anonymous, is_approved, is_pinned, target_aff_no, created_at, students_cache(drive_file_id)'
      )
      .eq('is_hidden', false)
      .eq('is_approved', true)
      .limit(PAGE_SIZE);

    if (before) {
      buzzQuery = buzzQuery.lt('created_at', before);
    }

    if (filter === 'my-college' && affNo) {
      buzzQuery = buzzQuery
        .eq('aff_no', affNo)
        .order('is_pinned', { ascending: false })
        .order('created_at', { ascending: false });
    } else if (filter === 'top') {
      buzzQuery = buzzQuery
        .order('likes_count', { ascending: false })
        .order('created_at', { ascending: false });
    } else {
      buzzQuery = buzzQuery
        .order('is_pinned', { ascending: false })
        .order('created_at', { ascending: false });
    }

    const [buzzRes, pollsRes, votesRes, cheersRes, fanCupRes, settingsRes] = await Promise.all([
      buzzQuery,
      admin
        .from('fest_polls')
        .select('id, question, options, is_active')
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(5),
      admin.from('poll_votes').select('poll_id, option_id'),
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
        .from('fest_settings')
        .select('key, value')
        .in('key', ['pinned_prompt', 'fest_mood_enabled']),
    ]);

    const settingsMap: Record<string, string> = {};
    for (const s of settingsRes.data || []) {
      settingsMap[s.key] = s.value;
    }

    const rawBuzz = buzzRes.data || [];
    const namedCicnos = rawBuzz
      .filter((r) => !r.is_anonymous)
      .map((r) => r.cicno);
    const badgeMap = await computeStudentBadgesBatch(admin, namedCicnos);

    const buzz: CampusBuzzItem[] = rawBuzz.map((row) => {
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
        is_approved: row.is_approved ?? true,
        is_pinned: Boolean(row.is_pinned),
        target_aff_no: row.target_aff_no ?? null,
      };
    });

    const voteCounts = new Map<string, Map<string, number>>();
    for (const v of votesRes.data || []) {
      const pMap = voteCounts.get(v.poll_id) ?? new Map<string, number>();
      pMap.set(v.option_id, (pMap.get(v.option_id) ?? 0) + 1);
      voteCounts.set(v.poll_id, pMap);
    }

    const polls: FestPollItem[] = (pollsRes.data || []).map((p) => {
      const rawOptions = Array.isArray(p.options) ? p.options : [];
      const pVotes = voteCounts.get(p.id) ?? new Map<string, number>();
      let totalVotes = 0;

      const options: PollOption[] = rawOptions.map(
        (opt: { id?: string; label?: string }, idx: number) => {
          const optId = String(opt?.id || `opt-${idx + 1}`);
          const votes = pVotes.get(optId) ?? 0;
          totalVotes += votes;
          return {
            id: optId,
            label: String(opt?.label || `Option ${idx + 1}`),
            votes,
          };
        }
      );

      return {
        id: p.id,
        question: p.question,
        options,
        totalVotes,
        is_active: Boolean(p.is_active),
      };
    });

    const cheers = mergeStageCheersWithColleges(
      cheersRes.data || [],
      fanCupRes.data || [],
      12
    );

    const hasMore = rawBuzz.length === PAGE_SIZE;
    const nextCursor = hasMore ? rawBuzz[rawBuzz.length - 1]?.created_at ?? null : null;

    return {
      buzz,
      polls,
      cheers,
      pinnedPrompt:
        settingsMap.pinned_prompt || 'Drop your best 5-word hype for your college! 🔥',
      festMoodEnabled: settingsMap.fest_mood_enabled !== 'false',
      hasMore,
      nextCursor,
      demoMode: false,
    };
  },
  ['fest-mood-feed-v3'],
  { revalidate: 15, tags: ['fest-mood-feed'] }
);

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const filter = searchParams.get('filter') || 'all';
    const affNo = searchParams.get('affNo') || '';
    const before = searchParams.get('before') || '';

    const data = await getCachedFeedData(filter, affNo, before);
    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=30',
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load Fest Mood feed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
