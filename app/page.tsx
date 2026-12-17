import React from 'react';
import { createClient } from '@supabase/supabase-js';
import type { College, LeaderboardEntry } from '@/lib/types/fest';
import type { CategoryCloud } from '@/components/fest/sunlit/festData';
import { HomeClient } from '@/components/fest/sunlit/HomeClient';

export const revalidate = 60;

const CLOUD_TEMPLATES = [
  {
    id: 'aliya',
    title: 'Aliya',
    malayalam: 'ആലിയ',
    phases: ['aliya'],
    description: 'Senior collegiate competitions in classical Arabic, oratory, research, and fine arts.',
    blobShape: 'rounded-[48%_52%_58%_42%/44%_56%_44%_56%]',
  },
  {
    id: 'thamheediyya',
    title: 'Thamheediyya',
    malayalam: 'തംഹീദിയ്യ',
    phases: ['thamheediyya', 'thamheediya'],
    description: 'Higher-secondary scholarly debates, multilingual prose, calligraphy, and stagecraft.',
    blobShape: 'rounded-[54%_46%_44%_56%/52%_42%_58%_48%]',
  },
  {
    id: 'foundation',
    title: 'Foundation',
    malayalam: 'ഫൗണ്ടേഷൻ',
    phases: ['foundation'],
    description: 'Emerging talent across Qira’at, poetry, storytelling, and foundational arts.',
    blobShape: 'rounded-[44%_56%_50%_50%/56%_46%_54%_44%]',
  },
  {
    id: 'general-special',
    title: 'General & Special',
    malayalam: 'ജനറൽ & സ്പെഷ്യൽ',
    phases: ['general', 'special'],
    description: 'Open inter-campus team showcases, group nasheed, and special category competitions.',
    blobShape: 'rounded-[52%_48%_42%_58%/46%_54%_46%_54%]',
  },
];

async function getInitialData(): Promise<{
  initialStandings: LeaderboardEntry[];
  initialClouds: CategoryCloud[];
  totalEventsCount: number;
}> {
  const emptyResult = { initialStandings: [], initialClouds: [], totalEventsCount: 0 };
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
    const supabaseKey =
      serviceRoleKey && serviceRoleKey !== 'your-service-role-key'
        ? serviceRoleKey
        : publicKey;

    if (!supabaseUrl || !supabaseKey) return emptyResult;

    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const [rpcRes, eventsRes, stagesRes, schedulesRes] = await Promise.all([
      supabase.rpc('get_fest_leaderboard'),
      supabase
        .from('events')
        .select('id, item_id, item_code, name_eng, name_mal, phase, mode, point_type')
        .order('item_code', { ascending: true }),
      supabase
        .from('stages')
        .select('id, stage_number, name')
        .order('stage_number', { ascending: true }),
      supabase
        .from('schedules')
        .select('item_id, stage_number, stage_id'),
    ]);

    let rows = !rpcRes.error && Array.isArray(rpcRes.data) ? rpcRes.data : null;

    if (!rows || rows.length === 0) {
      const viewRes = await supabase
        .from('fest_leaderboard')
        .select('*')
        .order('rank', { ascending: true })
        .limit(3);
      if (!viewRes.error && Array.isArray(viewRes.data)) {
        rows = viewRes.data;
      }
    }

    const initialStandings: LeaderboardEntry[] = (rows || []).slice(0, 3).map((row: Record<string, unknown>) => ({
      rank: Number(row.rank),
      college: {
        id: (row.college_id as string) || `col-${row.affl_no}`,
        affl_no: Number(row.affl_no),
        affiliation_no: String(row.affl_no),
        name: (row.college_name as string) || '',
        short_name: (row.college_short_name as string) || '',
        code: (row.college_short_name as string) || '',
        type: ((row.college_type as string) || 'wafy') as College['type'],
        place: (row.place as string) || (row.college_place as string) || undefined,
        st_foundation: 0,
        st_thamheediya: 0,
        st_aliya: 0,
        manual_lock_override: false,
      } as College,
      points: Number(row.points) || 0,
      gold: Number(row.gold) || 0,
      silver: Number(row.silver) || 0,
      bronze: Number(row.bronze) || 0,
      total_medals: Number(row.total_medals) || 0,
    }));

    const eventRows = !eventsRes.error && Array.isArray(eventsRes.data) ? eventsRes.data : [];
    const stageRows = !stagesRes.error && Array.isArray(stagesRes.data) ? stagesRes.data : [];
    const scheduleRows = !schedulesRes.error && Array.isArray(schedulesRes.data) ? schedulesRes.data : [];

    const stageNameByNumber = new Map<number, string>();
    const stageNameById = new Map<string, string>();
    stageRows.forEach((s: { id?: string; stage_number?: number; name?: string }) => {
      if (s.name && s.name.trim()) {
        if (s.stage_number != null) stageNameByNumber.set(Number(s.stage_number), s.name.trim());
        if (s.id) stageNameById.set(s.id, s.name.trim());
      }
    });

    const usedFeaturedNames = new Set<string>();

    // Count how many clouds each event name appears in so phase-unique events rank first
    const cloudCountByEventName = new Map<string, number>();
    CLOUD_TEMPLATES.forEach((tpl) => {
      const namesInCloud = new Set(
        eventRows
          .filter((ev: Record<string, unknown>) =>
            tpl.phases.includes(String(ev.phase || '').trim().toLowerCase())
          )
          .map((ev: Record<string, unknown>) =>
            String(ev.name_eng || ev.name_mal || ev.item_code || '').trim().toLowerCase()
          )
          .filter(Boolean)
      );
      namesInCloud.forEach((n) => {
        cloudCountByEventName.set(n, (cloudCountByEventName.get(n) || 0) + 1);
      });
    });

    const initialClouds: CategoryCloud[] =
      eventRows.length > 0
        ? CLOUD_TEMPLATES.map((tpl) => {
            const matched = eventRows.filter((ev: Record<string, unknown>) =>
              tpl.phases.includes(String(ev.phase || '').trim().toLowerCase())
            );
            const onstageItems = matched.filter(
              (ev: Record<string, unknown>) => String(ev.mode || '').toLowerCase() === 'onstage'
            );
            const onstageCount = onstageItems.length;
            const offstageCount = matched.length - onstageCount;

            // Only map stages from actual on-stage scheduled items
            const onstageItemIds = new Set(onstageItems.map((ev: Record<string, unknown>) => Number(ev.item_id)));
            const phaseStageNames = Array.from(
              new Set(
                scheduleRows
                  .filter((sch: { item_id?: number }) => onstageItemIds.has(Number(sch.item_id)))
                  .map(
                    (sch: { stage_number?: number | null; stage_id?: string | null }) =>
                      (sch.stage_number != null ? stageNameByNumber.get(Number(sch.stage_number)) : undefined) ||
                      (sch.stage_id ? stageNameById.get(sch.stage_id) : undefined)
                  )
                  .filter((n): n is string => Boolean(n))
              )
            );

            // Prioritize: 1) On-stage first, 2) Unique to this division (appears in fewest clouds), 3) Not shown in previous clouds
            const sortedMatched = [...matched].sort((a: Record<string, unknown>, b: Record<string, unknown>) => {
              const aOnstage = String(a.mode || '').toLowerCase() === 'onstage' ? 0 : 1;
              const bOnstage = String(b.mode || '').toLowerCase() === 'onstage' ? 0 : 1;
              if (aOnstage !== bOnstage) return aOnstage - bOnstage;

              const aName = String(a.name_eng || a.name_mal || a.item_code || '').trim().toLowerCase();
              const bName = String(b.name_eng || b.name_mal || b.item_code || '').trim().toLowerCase();
              const aFreq = cloudCountByEventName.get(aName) ?? 99;
              const bFreq = cloudCountByEventName.get(bName) ?? 99;
              return aFreq - bFreq;
            });

            const prioritizedNames = sortedMatched
              .map((ev: Record<string, unknown>) => String(ev.name_eng || ev.name_mal || ev.item_code || '').trim())
              .filter(Boolean);
            const uniqueNames = prioritizedNames.filter((name) => !usedFeaturedNames.has(name.toLowerCase()));
            const picked = (uniqueNames.length >= 4 ? uniqueNames : [...uniqueNames, ...prioritizedNames]).slice(0, 4);
            picked.forEach((name) => usedFeaturedNames.add(name.toLowerCase()));
            const featuredEvents = picked;

            return {
              id: tpl.id,
              title: tpl.title,
              malayalam: tpl.malayalam,
              eventCount: matched.length,
              stageNames:
                phaseStageNames.length > 0
                  ? phaseStageNames.slice(0, 3)
                  : [`${onstageCount} On-Stage`, `${offstageCount} Off-Stage`],
              featuredEvents,
              description: `${onstageCount} On-Stage • ${offstageCount} Off-Stage — ${tpl.description}`,
              blobShape: tpl.blobShape,
            };
          })
        : [];

    return {
      initialStandings,
      initialClouds,
      totalEventsCount: eventRows.length,
    };
  } catch {
    return emptyResult;
  }
}

export default async function HomePage() {
  const { initialStandings, initialClouds, totalEventsCount } = await getInitialData();
  return (
    <HomeClient
      initialStandings={initialStandings}
      initialClouds={initialClouds}
      totalEventsCount={totalEventsCount}
    />
  );
}
