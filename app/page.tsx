import React from 'react';
import { createClient } from '@supabase/supabase-js';
import type { College, Item, LeaderboardEntry, Result } from '@/lib/types/fest';
import { computeChampionshipStandings, getPointTableMode, PointTableMode } from '@/lib/utils/championshipStandings';
import { fetchAllPublishedResults } from '@/lib/server/supabasePagination';
import type { CategoryCloud } from '@/components/fest/sunlit/festData';
import { HomeClient } from '@/components/fest/sunlit/HomeClient';

export const revalidate = 60;

const CLOUD_TEMPLATES = [
  {
    id: 'foundation',
    title: 'Foundation',
    malayalam: 'ഫൗണ്ടേഷൻ',
    phases: ['foundation'],
    description: 'Emerging talent across Qira’at, poetry, storytelling, and foundational arts.',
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
    id: 'aliya',
    title: 'Aliya',
    malayalam: 'ആലിയ',
    phases: ['aliya'],
    description: 'Senior collegiate competitions in classical Arabic, oratory, research, and fine arts.',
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
  isPointTableLocked: boolean;
  pointTableMode: PointTableMode;
  initialClouds: CategoryCloud[];
  totalEventsCount: number;
}> {
  const emptyResult = { initialStandings: [], isPointTableLocked: false, pointTableMode: 'percentage' as PointTableMode, initialClouds: [], totalEventsCount: 0 };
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

    const [collegesRes, resultsRes, settingsRes, eventsRes] = await Promise.all([
      supabase
        .from('colleges')
        .select('id, affl_no, name, short_name, type, place, st_pre_foundation, st_foundation, st_thamheediya, st_aliya')
        .order('affl_no', { ascending: true }),
      fetchAllPublishedResults(
        supabase,
        'id, item_id, college_affl_no, rank, points, published'
      ),
      supabase
        .from('fest_settings')
        .select('point_table_locked, point_table_hidden_sections')
        .limit(1)
        .maybeSingle(),
      supabase
        .from('events')
        .select('id, item_id, item_code, name_eng, name_mal, phase, category, mode, point_type, tabulation')
        .order('item_code', { ascending: true }),
    ]);

    const settings = settingsRes.data as {
      point_table_locked?: boolean;
      point_table_hidden_sections?: string[];
    } | null;
    const hiddenSections = Array.isArray(settings?.point_table_hidden_sections)
      ? settings.point_table_hidden_sections
      : [];
    const pointTableMode = getPointTableMode(hiddenSections);
    const isPointTableLocked =
      Boolean(settings?.point_table_locked) || hiddenSections.includes('overall');

    const eventRows = !eventsRes.error && Array.isArray(eventsRes.data) ? eventsRes.data : [];

    const collegesList = (!collegesRes.error && Array.isArray(collegesRes.data) ? collegesRes.data : []).map((c: any) => ({
      ...c,
      affl_no: Number(c.affl_no),
      code: c.short_name || c.code || '',
    })) as College[];

    const itemsList = eventRows.map((ev: any) => ({
      ...ev,
      id: ev.item_id ?? ev.id,
      item_id: Number(ev.item_id ?? ev.id),
    })) as Item[];

    const resultsList = (!resultsRes.error && Array.isArray(resultsRes.data) ? resultsRes.data : []).map((r: any) => ({
      ...r,
      item_id: r.item_id != null ? Number(r.item_id) : null,
      college_affl_no: r.college_affl_no != null ? Number(r.college_affl_no) : null,
      rank: r.rank != null ? Number(r.rank) : null,
      points: Number(r.points) || 0,
      published: Boolean(r.published),
    })) as Result[];

    const initialStandings: LeaderboardEntry[] = isPointTableLocked
      ? []
      : computeChampionshipStandings({
          colleges: collegesList,
          items: itemsList,
          results: resultsList,
          section: 'overall',
          rankingMode: pointTableMode,
        })
          .slice(0, 3)
          .map((s) => ({
            rank: s.rank,
            college: s.college,
            points: s.points,
            percentage: Number(s.percentage.toFixed(2)),
            gold: s.gold,
            silver: s.silver,
            bronze: s.bronze,
            total_medals: s.totalMedals,
          }));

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
              stageNames: [`${onstageCount} On-Stage`, `${offstageCount} Off-Stage`],
              featuredEvents,
              description: `${onstageCount} On-Stage • ${offstageCount} Off-Stage — ${tpl.description}`,
              blobShape: tpl.blobShape,
            };
          })
        : [];

    return {
      initialStandings,
      isPointTableLocked,
      pointTableMode,
      initialClouds,
      totalEventsCount: eventRows.length,
    };
  } catch {
    return emptyResult;
  }
}

export default async function HomePage() {
  const { initialStandings, isPointTableLocked, pointTableMode, initialClouds, totalEventsCount } = await getInitialData();
  return (
    <HomeClient
      initialStandings={initialStandings}
      isPointTableLocked={isPointTableLocked}
      pointTableMode={pointTableMode}
      initialClouds={initialClouds}
      totalEventsCount={totalEventsCount}
    />
  );
}
