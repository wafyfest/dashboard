import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { getGameSupabaseAdmin, getPrimarySupabaseAdmin } from '@/lib/gameSupabase';
import { LiveStageRow, LiveStageStatus } from '@/lib/festMoodUtils';
import { DEMO_LIVE_STAGES } from '@/lib/festMoodDemo';
import { getEffectiveScheduleStatus } from '@/lib/utils/scheduleStatusCore';

export const runtime = 'nodejs';

// Seeded placeholder rows in Game DB from initial setup (2026-12-05)
const SEED_CUTOFF_MS = new Date('2026-12-06T00:00:00Z').getTime();

function formatEventTitle(ev?: { name_eng?: string | null; item_code?: string | null } | null): string {
  if (!ev?.name_eng) return 'Scheduled Event';
  return ev.item_code ? `${ev.name_eng} (${ev.item_code})` : ev.name_eng;
}

const getCachedStages = unstable_cache(
  async (): Promise<{ stages: LiveStageRow[]; demoMode: boolean }> => {
    const primary = getPrimarySupabaseAdmin();
    const game = getGameSupabaseAdmin();

    if (!primary && !game) {
      return { stages: DEMO_LIVE_STAGES, demoMode: true };
    }

    const [primaryRes, gameRes] = await Promise.all([
      primary
        ? Promise.all([
            primary
              .from('stages')
              .select('stage_number, name, location')
              .order('stage_number', { ascending: true }),
            primary
              .from('schedules')
              .select('item_id, stage_number, starting, ending, status, status_override, updated_at')
              .order('starting', { ascending: true }),
            primary
              .from('events')
              .select('item_id, item_code, name_eng'),
          ])
        : Promise.resolve(null),
      game
        ? game
            .from('live_stages')
            .select('stage_id, stage_name, current_event, current_college_aff, status, next_event, updated_at')
            .order('stage_id', { ascending: true })
        : Promise.resolve(null),
    ]);

    const overrideMap = new Map<string, LiveStageRow>();
    if (gameRes && !gameRes.error && Array.isArray(gameRes.data)) {
      for (const row of gameRes.data as LiveStageRow[]) {
        const updatedMs = row.updated_at ? new Date(row.updated_at).getTime() : 0;
        if (updatedMs >= SEED_CUTOFF_MS) {
          overrideMap.set(row.stage_id, row);
        }
      }
    }

    if (primaryRes) {
      const [stagesRes, schedulesRes, eventsRes] = primaryRes;
      if (!stagesRes.error && Array.isArray(stagesRes.data) && stagesRes.data.length > 0) {
        const eventMap = new Map<number, { item_code?: string | null; name_eng?: string | null }>();
        for (const ev of eventsRes.data || []) {
          eventMap.set(Number(ev.item_id), ev);
        }

        const nowMs = Date.now();
        const allSchedules = schedulesRes.data || [];

        const stages: LiveStageRow[] = stagesRes.data.map((st) => {
          const stageNum = Number(st.stage_number);
          const stageId = `stage-${stageNum}`;
          const stageName = st.location ? `${st.name} (${st.location})` : st.name;

          const override = overrideMap.get(stageId);
          if (override) {
            return {
              ...override,
              stage_name: override.stage_name || stageName,
            };
          }

          const stageSchedules = allSchedules
            .filter((s) => Number(s.stage_number) === stageNum)
            .map((s) => ({
              ...s,
              effectiveStatus: getEffectiveScheduleStatus(s as any, nowMs),
            }));

          const ongoing = stageSchedules.find((s) => s.effectiveStatus === 'On_Going');
          const startingSoon = stageSchedules.find((s) => s.effectiveStatus === 'Starting_Soon');
          const upcomingList = stageSchedules.filter(
            (s) => s.effectiveStatus === 'Upcoming' || s.effectiveStatus === 'Starting_Soon'
          );

          let status: LiveStageStatus = 'BREAK';
          let currentEvent = 'Stage Break — Check schedule';
          let nextEvent: string | null = null;
          let updatedAt = new Date(nowMs).toISOString();

          if (ongoing) {
            status = 'ON_STAGE';
            currentEvent = formatEventTitle(eventMap.get(Number(ongoing.item_id)));
            updatedAt = ongoing.updated_at || updatedAt;
            const nextSch = upcomingList.find((s) => s.item_id !== ongoing.item_id);
            if (nextSch) {
              nextEvent = formatEventTitle(eventMap.get(Number(nextSch.item_id)));
            }
          } else if (startingSoon) {
            status = 'CALLING_GREEN_ROOM';
            currentEvent = formatEventTitle(eventMap.get(Number(startingSoon.item_id)));
            updatedAt = startingSoon.updated_at || updatedAt;
            const nextSch = upcomingList.find((s) => s.item_id !== startingSoon.item_id);
            if (nextSch) {
              nextEvent = formatEventTitle(eventMap.get(Number(nextSch.item_id)));
            }
          } else if (upcomingList.length > 0) {
            status = 'UPCOMING';
            const firstUp = upcomingList[0];
            currentEvent = formatEventTitle(eventMap.get(Number(firstUp.item_id)));
            updatedAt = firstUp.updated_at || updatedAt;
            if (upcomingList.length > 1) {
              nextEvent = formatEventTitle(eventMap.get(Number(upcomingList[1].item_id)));
            }
          }

          return {
            stage_id: stageId,
            stage_name: stageName,
            current_event: currentEvent,
            current_college_aff: null,
            status,
            next_event: nextEvent,
            updated_at: updatedAt,
          };
        });

        return { stages, demoMode: false };
      }
    }

    if (gameRes && !gameRes.error && Array.isArray(gameRes.data) && gameRes.data.length > 0) {
      return { stages: gameRes.data as LiveStageRow[], demoMode: false };
    }

    return { stages: DEMO_LIVE_STAGES, demoMode: true };
  },
  ['fest-mood-live-stages-v2'],
  { revalidate: 15, tags: ['fest-mood-stages'] }
);

export async function GET() {
  try {
    const data = await getCachedStages();
    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=30',
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load stages';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
