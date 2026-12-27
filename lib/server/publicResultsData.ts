import { unstable_cache } from 'next/cache';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getSupervisorDb, isSupervisorDbConfigured } from '@/lib/supervisorDb';
import { filterNumericChestNos, resolveStudentNamesByChest } from '@/lib/server/resolveStudentNames';
import { fetchAllPublishedResults } from '@/lib/server/supabasePagination';
import {
  College,
  Item,
  Result,
  Student,
  getEffectiveStageMode,
  hasResultPlaceOrGrade,
  isNonTabulationEvent,
  isSpecialEvent,
  normalizeCategoryKey,
} from '@/lib/types/fest';
import {
  ChampionshipSection,
  PointTableMode,
  computeChampionshipStandings,
  computeEmergingCollegeStandings,
  getPointTableMode,
} from '@/lib/utils/championshipStandings';

export interface PublicCollegeSummary {
  id: string;
  affl_no: number;
  name: string;
  short_name: string;
  type: string;
  place: string | null;
}

export interface PublicStandingRow {
  rank: number;
  college: PublicCollegeSummary;
  points: number;
  gold: number;
  silver: number;
  bronze: number;
  totalMedals: number;
  eventsCount: number;
  eligibleEventsCount: number;
  maxPossibleMarks: number;
  percentage: number;
  onstagePoints: number;
  onstageMaxMarks: number;
  onstagePercentage: number;
  offstagePoints: number;
  offstageMaxMarks: number;
  offstagePercentage: number;
}

export interface PublicEmergingCollege {
  college: PublicCollegeSummary;
  points: number;
  gold: number;
  silver: number;
  bronze: number;
}

export interface PublicTopScorer {
  rank: number;
  name: string;
  chestNo: string;
  cicNo: string | null;
  phase: string;
  collegeName: string;
  collegeShort: string;
  collegeAfflNo: number | null;
  points: number;
  golds: number;
  silvers: number;
  bronzes: number;
  wins: Array<{
    itemId: number;
    itemName: string;
    rank: number | null;
    grade: string;
    points: number;
  }>;
}

export interface PublicNotableStarItem {
  id: string;
  title: string | null;
  category: string;
  chest_no: string | null;
  cicNo: string | null;
  student_name: string;
  college_affl_no: number | null;
  college_name: string | null;
}

export interface PublicResultWinner {
  id: string;
  chestNo: string | null;
  studentName: string;
  members: string[];
  collegeAfflNo: number | null;
  collegeName: string;
  collegeShort: string;
  rank: number | null;
  grade: string;
  points: number;
  bestInFest: boolean;
}

export interface PublicEventResult {
  itemId: number;
  itemCode: string;
  nameEng: string;
  nameMal: string | null;
  phase: string;
  category: string;
  mode: string;
  effectiveMode: 'onstage' | 'offstage';
  isGroup: boolean;
  isSpecial: boolean;
  publishedAt: string | null;
  winners: PublicResultWinner[];
}

export interface PublicSpecialEventHighlight {
  itemId: number;
  itemCode: string;
  nameEng: string;
  nameMal: string | null;
  published: boolean;
  first: { collegeName: string; collegeShort: string; studentName: string } | null;
  second: { collegeName: string; collegeShort: string; studentName: string } | null;
  third: { collegeName: string; collegeShort: string; studentName: string } | null;
}

export interface PublicResultsPayload {
  festName: string;
  generatedAt: string;
  isPointTableLocked: boolean;
  hiddenSections: string[];
  visibleSections: ChampionshipSection[];
  pointTableMode: PointTableMode;
  notableStarsHidden: boolean;
  stats: {
    totalEvents: number;
    publishedEventsCount: number;
    totalColleges: number;
    totalMedalsAwarded: number;
    totalPointsAwarded: number;
  };
  colleges: PublicCollegeSummary[];
  standingsBySection: Partial<Record<ChampionshipSection, PublicStandingRow[]>>;
  emergingCollege: PublicEmergingCollege | null;
  notableStars: PublicNotableStarItem[];
  topScorers: PublicTopScorer[];
  specialEventHighlights: PublicSpecialEventHighlight[];
  eventResults: PublicEventResult[];
}

const ALL_SECTIONS: ChampionshipSection[] = [
  'overall',
  'foundation',
  'thamheediyya',
  'aliya',
  'general',
  'special',
];

function getSupabaseClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    '';
  const key =
    serviceKey && serviceKey !== 'your-service-role-key' ? serviceKey : anonKey;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function toCollegeSummary(c: Partial<College>): PublicCollegeSummary {
  return {
    id: String(c.id || c.affl_no || ''),
    affl_no: Number(c.affl_no || 0),
    name: String(c.name || c.short_name || `College #${c.affl_no}`),
    short_name: String(c.short_name || c.code || ''),
    type: String(c.type || 'wafy'),
    place: c.place ?? null,
  };
}

const getCachedPublicResults = unstable_cache(
  async (): Promise<PublicResultsPayload> => {
    const emptyPayload: PublicResultsPayload = {
      festName: '14th State Wafy Wafiyya Arts Fest',
      generatedAt: new Date().toISOString(),
      isPointTableLocked: false,
      hiddenSections: [],
      visibleSections: ALL_SECTIONS,
      pointTableMode: 'percentage',
      notableStarsHidden: false,
      stats: {
        totalEvents: 0,
        publishedEventsCount: 0,
        totalColleges: 0,
        totalMedalsAwarded: 0,
        totalPointsAwarded: 0,
      },
      colleges: [],
      standingsBySection: {},
      emergingCollege: null,
      notableStars: [],
      topScorers: [],
      specialEventHighlights: [],
      eventResults: [],
    };

    const supabase =
      getSupabaseClient() || (isSupervisorDbConfigured() ? getSupervisorDb() : null);
    if (!supabase) return emptyPayload;

    const [settingsRes, collegesRes, eventsRes, resultsRes, starsRes] =
      await Promise.allSettled([
        supabase
          .from('fest_settings')
          .select('fest_name, point_table_locked, point_table_hidden_sections')
          .limit(1)
          .maybeSingle(),
        supabase
          .from('colleges')
          .select(
            'id, affl_no, name, short_name, type, place, st_pre_foundation, st_foundation, st_thamheediya, st_aliya'
          )
          .order('affl_no', { ascending: true }),
        supabase
          .from('events')
          .select(
            'id, item_id, item_code, name_eng, name_mal, phase, category, mode, point_type, tabulation, is_screening'
          )
          .order('item_code', { ascending: true }),
        fetchAllPublishedResults(
          supabase,
          'id, item_id, college_affl_no, chest_no, grade, rank, points, published, best_in_fest, created_at'
        ),
        supabase
          .from('notable_stars')
          .select('id, title, category, chest_no, student_name, college_affl_no, college_name')
          .eq('published', true)
          .not('student_name', 'is', null),
      ]);

    const settings =
      settingsRes.status === 'fulfilled' ? settingsRes.value.data : null;
    const festName =
      (settings?.fest_name &&
      String(settings.fest_name).trim().toUpperCase() !== '14TH WAFY ARTS FEST'
        ? String(settings.fest_name)
        : '14th State Wafy Wafiyya Arts Fest');
    const hiddenSections: string[] = Array.isArray(
      settings?.point_table_hidden_sections
    )
      ? settings.point_table_hidden_sections.map((s: unknown) => String(s))
      : [];
    const pointTableMode = getPointTableMode(hiddenSections);
    const isPointTableLocked = Boolean(settings?.point_table_locked);
    const notableStarsHidden = hiddenSections.includes('notable-stars');
    const visibleSections = isPointTableLocked
      ? []
      : ALL_SECTIONS.filter((sec) => !hiddenSections.includes(sec));

    const rawColleges =
      collegesRes.status === 'fulfilled' && Array.isArray(collegesRes.value.data)
        ? collegesRes.value.data
        : [];
    const collegesList: College[] = rawColleges.map((c: any) => ({
      ...c,
      affl_no: Number(c.affl_no),
      code: c.short_name || c.code || '',
    }));
    const collegeByAffl = new Map<number, PublicCollegeSummary>();
    const publicColleges: PublicCollegeSummary[] = [];
    for (const c of collegesList) {
      const summary = toCollegeSummary(c);
      collegeByAffl.set(summary.affl_no, summary);
      if (summary.affl_no !== 77) {
        publicColleges.push(summary);
      }
    }

    const rawEvents =
      eventsRes.status === 'fulfilled' && Array.isArray(eventsRes.value.data)
        ? eventsRes.value.data
        : [];
    const itemsList: Item[] = rawEvents.map((ev: any) => ({
      ...ev,
      id: ev.item_id ?? ev.id,
      item_id: Number(ev.item_id ?? ev.id),
    }));
    const itemsById = new Map<number, Item>(
      itemsList.map((ev) => [Number(ev.item_id), ev])
    );

    const rawResults =
      resultsRes.status === 'fulfilled' && Array.isArray(resultsRes.value.data)
        ? resultsRes.value.data
        : [];

    // Deduplicate published results safely
    const dedupedMap = new Map<string, any>();
    for (const r of rawResults) {
      const cleanChest = String(r.chest_no || '').trim().toUpperCase();
      const key = cleanChest
        ? `${r.item_id}:chest:${cleanChest}`
        : `${r.item_id}:col:${r.college_affl_no ?? r.id}`;
      if (!dedupedMap.has(key)) {
        dedupedMap.set(key, r);
      }
    }
    const dedupedRaw = Array.from(dedupedMap.values());

    const resultsList: Result[] = dedupedRaw.map((r: any) => ({
      ...r,
      item_id: r.item_id != null ? Number(r.item_id) : null,
      college_affl_no:
        r.college_affl_no != null ? Number(r.college_affl_no) : null,
      rank: r.rank != null ? Number(r.rank) : null,
      points: Number(r.points) || 0,
      published: Boolean(r.published),
    }));

    // Compute Championship Standings only for visible, unlocked sections
    const standingsBySection: Partial<
      Record<ChampionshipSection, PublicStandingRow[]>
    > = {};
    for (const sec of visibleSections) {
      const computed = computeChampionshipStandings({
        colleges: collegesList,
        items: itemsList,
        results: resultsList,
        section: sec,
        rankingMode: pointTableMode,
      });
      standingsBySection[sec] = computed.map((s) => ({
        rank: s.rank,
        college: toCollegeSummary(s.college),
        points: s.points,
        gold: s.gold,
        silver: s.silver,
        bronze: s.bronze,
        totalMedals: s.totalMedals,
        eventsCount: s.eventsCount,
        eligibleEventsCount: s.eligibleEventsCount,
        maxPossibleMarks: s.maxPossibleMarks,
        percentage: Number(s.percentage.toFixed(2)),
        onstagePoints: s.onstagePoints,
        onstageMaxMarks: s.onstageMaxMarks,
        onstagePercentage: Number(s.onstagePercentage.toFixed(2)),
        offstagePoints: s.offstagePoints,
        offstageMaxMarks: s.offstageMaxMarks,
        offstagePercentage: Number(s.offstagePercentage.toFixed(2)),
      }));
    }

    // Resolve student names for published winners + group members + TH-1 emerging college
    const groupItemIds = Array.from(
      new Set(
        resultsList
          .map((r) => Number(r.item_id))
          .filter((iid) => {
            const ev = itemsById.get(iid);
            return ev && (ev.point_type === 'group' || ev.item_type === 'Group');
          })
      )
    );

    let groupRegRows: Array<Record<string, unknown>> = [];
    if (groupItemIds.length > 0) {
      const [gRegRes, gLateRes] = await Promise.all([
        supabase
          .from('registrations')
          .select('item_id, college_affl_no, chest_no, cic_no, screening_status')
          .in('item_id', groupItemIds),
        supabase
          .from('late_registrations')
          .select('item_id, college_affl_no, chest_no, cic_no')
          .in('item_id', groupItemIds),
      ]);
      groupRegRows = [
        ...(Array.isArray(gRegRes.data) ? gRegRes.data : []),
        ...(Array.isArray(gLateRes.data) ? gLateRes.data : []),
      ];
    }

    const chestNos = [
      ...resultsList.filter((r) => r.chest_no).map((r) => String(r.chest_no).trim()),
      ...groupRegRows.filter((r) => r.chest_no).map((r) => String(r.chest_no).trim()),
    ];
    const groupCics = Array.from(
      new Set(
        groupRegRows
          .map((r) => Number(r.cic_no))
          .filter((n) => Number.isFinite(n) && n > 0)
      )
    );

    const [studentNamesByChest, cicStudentsRes, th1StudentsRes] =
      await Promise.all([
        resolveStudentNamesByChest(supabase, chestNos),
        groupCics.length > 0
          ? supabase.from('students').select('cic_no, name').in('cic_no', groupCics)
          : Promise.resolve({ data: [] }),
        visibleSections.includes('overall')
          ? supabase
              .from('students')
              .select('id, cic_no, college_affl_no, class')
              .in('class', ['TH-1', 'TH1', 'th-1', 'th1'])
          : Promise.resolve({ data: [] }),
      ]);

    const nameByCic = new Map<number, string>();
    for (const s of cicStudentsRes.data || []) {
      const nm = String(s.name || '').trim();
      if (s.cic_no != null && nm) nameByCic.set(Number(s.cic_no), nm);
    }

    const groupNamesByKey = new Map<string, string[]>();
    for (const reg of groupRegRows) {
      const iid = Number(reg.item_id);
      const affl = Number(reg.college_affl_no);
      if (!Number.isFinite(iid) || !Number.isFinite(affl)) continue;
      const ev = itemsById.get(iid);
      if (
        ev?.is_screening &&
        reg.screening_status &&
        reg.screening_status !== 'qualified'
      ) {
        continue;
      }
      const cic = Number(reg.cic_no);
      const ch = String(reg.chest_no || '').trim();
      const stuName =
        (Number.isFinite(cic) && nameByCic.get(cic)) ||
        (ch ? studentNamesByChest.get(ch) : undefined);
      if (!stuName) continue;
      const k = `${iid}:${affl}`;
      const list = groupNamesByKey.get(k) || [];
      if (!list.includes(stuName)) list.push(stuName);
      groupNamesByKey.set(k, list);
    }

    // Emerging College (TH-1)
    let emergingCollege: PublicEmergingCollege | null = null;
    if (visibleSections.includes('overall') && th1StudentsRes.data) {
      const th1List = (th1StudentsRes.data as any[]).map((s) => ({
        id: String(s.id),
        name: '',
        cic_no: s.cic_no,
        college_affl_no: Number(s.college_affl_no),
        class: s.class,
        phase: 'thamheediyya',
      })) as Student[];
      const em = computeEmergingCollegeStandings({
        colleges: collegesList,
        items: itemsList,
        results: resultsList,
        students: th1List,
      });
      if (em[0]) {
        emergingCollege = {
          college: toCollegeSummary(em[0].college),
          points: em[0].points,
          gold: em[0].gold,
          silver: em[0].silver,
          bronze: em[0].bronze,
        };
      }
    }

    // Group published winners by event (preserving latest published event order)
    const eventBuckets = new Map<
      number,
      { item: Item; latestCreatedAt: string | null; winners: PublicResultWinner[] }
    >();

    // Also tally top individual performers
    const individualTally = new Map<
      string,
      {
        chestNo: string;
        afflNo: number | null;
        points: number;
        golds: number;
        silvers: number;
        bronzes: number;
        wins: Array<{
          itemId: number;
          itemName: string;
          rank: number | null;
          grade: string;
          points: number;
        }>;
      }
    >();

    let totalMedalsAwarded = 0;
    let totalPointsAwarded = 0;

    for (const res of resultsList) {
      if (res.item_id == null) continue;
      const ev = itemsById.get(Number(res.item_id));
      if (!ev) continue;

      const rankNum = res.rank != null && res.rank > 0 ? Number(res.rank) : null;
      if (rankNum && rankNum <= 3) totalMedalsAwarded += 1;
      totalPointsAwarded += Number(res.points) || 0;

      if (!hasResultPlaceOrGrade(res)) continue;

      const iid = Number(ev.item_id);
      const affl = res.college_affl_no != null ? Number(res.college_affl_no) : null;
      const colSummary = affl != null ? collegeByAffl.get(affl) : undefined;
      const rawChest = String(res.chest_no || '').trim();
      const isGroup = ev.point_type === 'group' || ev.item_type === 'Group';
      const groupMembers =
        isGroup && affl != null
          ? groupNamesByKey.get(`${iid}:${affl}`) || []
          : [];
      const singleName = rawChest ? studentNamesByChest.get(rawChest) : undefined;
      const members =
        groupMembers.length > 0
          ? groupMembers
          : singleName
            ? [singleName]
            : rawChest && !/^TEAM-/i.test(rawChest)
              ? [`Chest #${rawChest}`]
              : [colSummary?.short_name || colSummary?.name || 'Campus Delegation'];
      const displayName = members.join(', ');

      const winnerRow: PublicResultWinner = {
        id: String(res.id),
        chestNo: rawChest || null,
        studentName: displayName,
        members,
        collegeAfflNo: affl,
        collegeName: colSummary?.name || (affl ? `College #${affl}` : 'Participating Campus'),
        collegeShort: colSummary?.short_name || (affl ? `#${affl}` : ''),
        rank: rankNum,
        grade: res.grade && res.grade !== 'None' ? String(res.grade) : '',
        points: Number(res.points) || 0,
        bestInFest: Boolean(res.best_in_fest),
      };

      let bucket = eventBuckets.get(iid);
      if (!bucket) {
        bucket = {
          item: ev,
          latestCreatedAt: res.created_at || null,
          winners: [],
        };
        eventBuckets.set(iid, bucket);
      }
      bucket.winners.push(winnerRow);

      // Tally individual stars (exclude group & non-tabulation events)
      if (!isGroup && !isNonTabulationEvent(ev) && rawChest) {
        const key = `${affl ?? 'na'}:${rawChest.toUpperCase()}`;
        let entry = individualTally.get(key);
        if (!entry) {
          entry = {
            chestNo: rawChest,
            afflNo: affl,
            points: 0,
            golds: 0,
            silvers: 0,
            bronzes: 0,
            wins: [],
          };
          individualTally.set(key, entry);
        }
        const pts = Number(res.points) || 0;
        entry.points += pts;
        if (rankNum === 1) entry.golds += 1;
        else if (rankNum === 2) entry.silvers += 1;
        else if (rankNum === 3) entry.bronzes += 1;
        entry.wins.push({
          itemId: iid,
          itemName: String(ev.name_eng || ev.name_mal || ev.item_code || `Event #${iid}`),
          rank: rankNum,
          grade: winnerRow.grade,
          points: pts,
        });
      }
    }

    const eventResults: PublicEventResult[] = Array.from(eventBuckets.values()).map(
      ({ item, latestCreatedAt, winners }) => {
        winners.sort((a, b) => {
          const ra = a.rank ?? 99;
          const rb = b.rank ?? 99;
          if (ra !== rb) return ra - rb;
          return b.points - a.points;
        });
        return {
          itemId: Number(item.item_id),
          itemCode: String(item.item_code || ''),
          nameEng: String(item.name_eng || item.name || `Event #${item.item_id}`),
          nameMal: item.name_mal ? String(item.name_mal) : null,
          phase: String(item.phase || 'General'),
          category: String(item.category || ''),
          mode: String(item.mode || 'offstage'),
          effectiveMode: getEffectiveStageMode(item),
          isGroup: item.point_type === 'group' || item.item_type === 'Group',
          isSpecial: isSpecialEvent(item),
          publishedAt: latestCreatedAt,
          winners,
        };
      }
    );

    // Special event highlights (for Special tab when visible)
    const specialEventHighlights: PublicSpecialEventHighlight[] = visibleSections.includes(
      'special'
    )
      ? itemsList
          .filter((ev) => isSpecialEvent(ev))
          .map((ev) => {
            const bucket = eventBuckets.get(Number(ev.item_id));
            const winners = bucket?.winners || [];
            const pick = (r: number) => {
              const w = winners.find((x) => x.rank === r);
              return w
                ? {
                    collegeName: w.collegeName,
                    collegeShort: w.collegeShort,
                    studentName: w.studentName,
                  }
                : null;
            };
            return {
              itemId: Number(ev.item_id),
              itemCode: String(ev.item_code || ''),
              nameEng: String(ev.name_eng || ev.name || ''),
              nameMal: ev.name_mal ? String(ev.name_mal) : null,
              published: winners.length > 0,
              first: pick(1),
              second: pick(2),
              third: pick(3),
            };
          })
      : [];

    // Top 3 individual scorers per phase (Aliya, Thamheediyya, Foundation)
    const allRawScorers = Array.from(individualTally.values())
      .filter((e) => e.points > 0)
      .sort(
        (a, b) =>
          b.points - a.points ||
          b.golds - a.golds ||
          b.silvers - a.silvers ||
          b.bronzes - a.bronzes ||
          a.chestNo.localeCompare(b.chestNo)
      );

    // Lookup student phase & cic_no for scorers via chest_no -> cic_no -> students
    const scorerChests = allRawScorers.map((s) => s.chestNo);
    const scorerPhaseMap = new Map<string, string>();
    const scorerCicMap = new Map<string, string>();
    const scorerNumericChests = filterNumericChestNos(scorerChests);
    if (scorerNumericChests.length > 0) {
      const cicSet = new Set<number>();
      for (let i = 0; i < scorerNumericChests.length; i += 200) {
        const chunk = scorerNumericChests.slice(i, i + 200);
        const { data: chestRows } = await supabase
          .from('chest_no')
          .select('chest_no, cic_no')
          .in('chest_no', chunk);
        for (const row of chestRows || []) {
          const ch = String(row.chest_no ?? '').trim().toUpperCase();
          const cicNum = Number(row.cic_no);
          if (ch && Number.isFinite(cicNum) && cicNum > 0) {
            scorerCicMap.set(ch, String(cicNum));
            cicSet.add(cicNum);
          }
        }
      }
      for (const ch of scorerChests) {
        const stripped = ch.replace(/^(ST-|CH-)/i, '').trim();
        if (/^\d+$/.test(stripped)) {
          const n = Number(stripped);
          if (Number.isFinite(n) && n > 0) {
            cicSet.add(n);
            if (!scorerCicMap.has(ch.toUpperCase())) {
              scorerCicMap.set(ch.toUpperCase(), String(n));
            }
          }
        }
      }
      if (cicSet.size > 0) {
        const cicArr = Array.from(cicSet);
        const phaseByCic = new Map<number, string>();
        for (let i = 0; i < cicArr.length; i += 200) {
          const chunk = cicArr.slice(i, i + 200);
          const { data: stuRows } = await supabase
            .from('students')
            .select('cic_no, phase')
            .in('cic_no', chunk);
          for (const st of stuRows || []) {
            if (st.cic_no != null && st.phase) {
              phaseByCic.set(Number(st.cic_no), String(st.phase));
            }
          }
        }
        for (const [chUpper, cicStr] of scorerCicMap.entries()) {
          const ph = phaseByCic.get(Number(cicStr));
          if (ph) {
            scorerPhaseMap.set(chUpper, ph);
          }
        }
      }
    }

    const PHASE_BUCKETS: Array<{ key: 'ALIYA' | 'THAMHEEDIYYA' | 'FOUNDATION'; label: string }> = [
      { key: 'ALIYA', label: 'Aliya' },
      { key: 'THAMHEEDIYYA', label: 'Thamheediyya' },
      { key: 'FOUNDATION', label: 'Foundation' },
    ];

    const topScorers: PublicTopScorer[] = [];
    for (const bucket of PHASE_BUCKETS) {
      const phaseScorers = allRawScorers
        .filter((e) => {
          const rawPhase = scorerPhaseMap.get(e.chestNo.toUpperCase()) || '';
          return normalizeCategoryKey(rawPhase) === bucket.key;
        })
        .slice(0, 3);

      phaseScorers.forEach((e, idx) => {
        const col = e.afflNo != null ? collegeByAffl.get(e.afflNo) : undefined;
        const upperChest = e.chestNo.toUpperCase();
        topScorers.push({
          rank: idx + 1,
          name: studentNamesByChest.get(e.chestNo) || `Chest #${e.chestNo}`,
          chestNo: e.chestNo,
          cicNo: scorerCicMap.get(upperChest) || null,
          phase: bucket.label,
          collegeName: col?.name || (e.afflNo ? `College #${e.afflNo}` : 'Wafy College'),
          collegeShort: col?.short_name || (e.afflNo ? `#${e.afflNo}` : ''),
          collegeAfflNo: e.afflNo,
          points: e.points,
          golds: e.golds,
          silvers: e.silvers,
          bronzes: e.bronzes,
          wins: e.wins.sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99)).slice(0, 5),
        });
      });
    }

    const rawNotable =
      !notableStarsHidden &&
      starsRes.status === 'fulfilled' &&
      Array.isArray(starsRes.value.data)
        ? starsRes.value.data
        : [];

    const notableChests = rawNotable
      .map((s: any) => String(s.chest_no || '').trim())
      .filter(Boolean);
    const notableCicMap = new Map<string, string>();
    const notableNumericChests = filterNumericChestNos(notableChests);
    if (notableNumericChests.length > 0) {
      const { data: nChestRows } = await supabase
        .from('chest_no')
        .select('chest_no, cic_no')
        .in('chest_no', notableNumericChests);
      for (const row of nChestRows || []) {
        const ch = String(row.chest_no ?? '').trim().toUpperCase();
        const cicNum = Number(row.cic_no);
        if (ch && Number.isFinite(cicNum) && cicNum > 0) {
          notableCicMap.set(ch, String(cicNum));
        }
      }
      for (const ch of notableChests) {
        const stripped = ch.replace(/^(ST-|CH-)/i, '').trim();
        if (/^\d+$/.test(stripped) && !notableCicMap.has(ch.toUpperCase())) {
          notableCicMap.set(ch.toUpperCase(), stripped);
        }
      }
    }

    const notableStars: PublicNotableStarItem[] = rawNotable.map((s: any) => {
      const ch = s.chest_no ? String(s.chest_no).trim() : null;
      return {
        id: String(s.id),
        title: s.title ? String(s.title) : null,
        category: String(s.category || ''),
        chest_no: ch,
        cicNo: ch ? notableCicMap.get(ch.toUpperCase()) || null : null,
        student_name: String(s.student_name || ''),
        college_affl_no:
          s.college_affl_no != null ? Number(s.college_affl_no) : null,
        college_name: s.college_name ? String(s.college_name) : null,
      };
    });

    return {
      festName,
      generatedAt: new Date().toISOString(),
      isPointTableLocked,
      hiddenSections,
      visibleSections,
      pointTableMode,
      notableStarsHidden,
      stats: {
        totalEvents: itemsList.filter((i) => !isNonTabulationEvent(i)).length || itemsList.length,
        publishedEventsCount: eventResults.length,
        totalColleges: publicColleges.length,
        totalMedalsAwarded,
        totalPointsAwarded,
      },
      colleges: publicColleges,
      standingsBySection,
      emergingCollege,
      notableStars,
      topScorers,
      specialEventHighlights,
      eventResults,
    };
  },
  ['public-results-center-v1'],
  { revalidate: 60, tags: ['public-snapshot'] }
);

export async function getPublicResultsPayload(): Promise<PublicResultsPayload> {
  return getCachedPublicResults();
}
