import { College, Item, Result, Student, getEffectiveStageMode, isCampaignSettingEvent, isItemAllowedForCollegeOverride, isNonTabulationEvent, isSpecialEvent, normalizeCategoryKey } from '@/lib/types/fest';
import { findStudentByIdentifier } from '@/lib/utils/studentIdentity';

export type ChampionshipSection = 'overall' | 'foundation' | 'thamheediyya' | 'aliya' | 'general' | 'special';
export type PointTableMode = 'percentage' | 'points';

export const POINT_TABLE_MODE_TOKEN = '__mode:points';

export function getPointTableMode(hiddenSections?: string[] | null): PointTableMode {
  if (Array.isArray(hiddenSections) && hiddenSections.includes(POINT_TABLE_MODE_TOKEN)) {
    return 'points';
  }
  return 'percentage';
}

export interface CollegeChampionshipStanding {
  rank: number;
  college: College;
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

/**
 * Maximum possible points for an event (1st place + A+ grade = Rank Points + 7).
 * Cat A: 12 + 7 = 19, Cat B: 10 + 7 = 17, Cat C: 20 + 7 = 27, Cat D / non-tabulation: 0.
 */
export function getEventMaxMarksMap(items: Item[]): Map<number, number> {
  const map = new Map<number, number>();
  items.forEach(itm => {
    const id = Number(itm.item_id || itm.id);
    if (isCampaignSettingEvent(itm)) {
      map.set(id, 30);
      return;
    }
    if (isNonTabulationEvent(itm)) {
      map.set(id, 0);
      return;
    }
    const cat = (itm.category || '').trim().toUpperCase();
    let maxPts = 17;
    if (cat === 'A') maxPts = 19;
    else if (cat === 'C') maxPts = 27;
    else if (cat === 'D') maxPts = 0;
    map.set(id, maxPts);
  });
  return map;
}

export function collegeHasChampionshipPhase(col: College, section: ChampionshipSection): boolean {
  if (Number(col.affl_no) === 77) return false;
  const totalWingStudents =
    (col.st_pre_foundation ?? 0) +
    (col.st_foundation ?? 0) +
    (col.st_thamheediya ?? 0) +
    (col.st_aliya ?? 0);
  if (totalWingStudents <= 0) return false;

  if (section === 'overall') {
    return (col.st_thamheediya ?? 0) > 0 || (col.st_aliya ?? 0) > 0;
  }
  if (section === 'special') return true;
  if (section === 'foundation') {
    return (col.st_foundation ?? 0) > 0 || (col.st_pre_foundation ?? 0) > 0;
  }
  if (section === 'thamheediyya') {
    return (col.st_thamheediya ?? 0) > 0;
  }
  if (section === 'aliya') {
    return (col.st_aliya ?? 0) > 0;
  }
  if (section === 'general') {
    return (col.st_thamheediya ?? 0) > 0 || (col.st_aliya ?? 0) > 0;
  }
  return true;
}

export function getEligibleOverallEventsForCollege(col: College, items: Item[]): Item[] {
  const hasTh = (col.st_thamheediya ?? 0) > 0;
  const hasAl = (col.st_aliya ?? 0) > 0;

  return items.filter(itm => {
    if (isNonTabulationEvent(itm)) return false;
    if (isCampaignSettingEvent(itm)) return hasTh || hasAl;
    if (isSpecialEvent(itm)) return false;
    const normPhase = normalizeCategoryKey(itm.phase || itm.category);
    if (normPhase === 'FOUNDATION' || normPhase === 'SPECIAL_FOUNDATION') return false;

    if (normPhase === 'THAMHEEDIYYA') return hasTh;
    if (normPhase === 'ALIYA') return hasAl;
    if (normPhase === 'GENERAL') return hasTh || hasAl;
    return false;
  });
}

export function getEligiblePhaseEvents(section: ChampionshipSection, items: Item[]): Item[] {
  return items.filter(itm => {
    if (isNonTabulationEvent(itm)) return false;
    const normPhase = normalizeCategoryKey(itm.phase || itm.category);
    if (section === 'foundation') {
      return normPhase === 'FOUNDATION' || normPhase === 'SPECIAL_FOUNDATION';
    }
    if (section === 'thamheediyya') return normPhase === 'THAMHEEDIYYA' && !isCampaignSettingEvent(itm);
    if (section === 'aliya') return normPhase === 'ALIYA' && !isCampaignSettingEvent(itm);
    if (section === 'general') return normPhase === 'GENERAL' || isCampaignSettingEvent(itm);
    return false;
  });
}

/**
 * Computes official percentage-based championship standings for a given section.
 */
export function computeChampionshipStandings(params: {
  colleges: College[];
  items: Item[];
  results: Result[];
  section: ChampionshipSection;
  includeDrafts?: boolean;
  rankingMode?: PointTableMode;
}): CollegeChampionshipStanding[] {
  const { colleges, items, results, section, includeDrafts = false, rankingMode = 'percentage' } = params;
  const itemsById = new Map<number, Item>(items.map(i => [Number(i.item_id || i.id), i]));
  const eventMaxMarks = getEventMaxMarksMap(items);
  const publishedResults = includeDrafts ? results : results.filter(r => r.published);
  const eligibleColleges = colleges.filter(c => collegeHasChampionshipPhase(c, section));

  const map = new Map<
    number,
    {
      points: number;
      onstagePoints: number;
      offstagePoints: number;
      gold: number;
      silver: number;
      bronze: number;
      events: Set<number>;
    }
  >();
  eligibleColleges.forEach(c => {
    map.set(c.affl_no, {
      points: 0,
      onstagePoints: 0,
      offstagePoints: 0,
      gold: 0,
      silver: 0,
      bronze: 0,
      events: new Set(),
    });
  });

  publishedResults.forEach(res => {
    if (!res.college_affl_no) return;
    const itm = res.item_id != null ? itemsById.get(Number(res.item_id)) : undefined;
    if (!itm) return;

    const normPhase = normalizeCategoryKey(itm.phase || itm.category);
    const isSpec = isSpecialEvent(itm);

    let matches = false;
    const isCampaign = isCampaignSettingEvent(itm);
    if (section === 'overall') {
      matches =
        !isNonTabulationEvent(itm) &&
        (isCampaign ||
          (!isSpec &&
            (normPhase === 'THAMHEEDIYYA' ||
              normPhase === 'ALIYA' ||
              normPhase === 'GENERAL')));
    } else if (section === 'foundation') {
      matches = (normPhase === 'FOUNDATION' || normPhase === 'SPECIAL_FOUNDATION') && !isNonTabulationEvent(itm) && !isCampaign;
    } else if (section === 'thamheediyya') {
      matches = normPhase === 'THAMHEEDIYYA' && !isNonTabulationEvent(itm) && !isCampaign;
    } else if (section === 'aliya') {
      matches = normPhase === 'ALIYA' && !isNonTabulationEvent(itm) && !isCampaign;
    } else if (section === 'general') {
      matches = (normPhase === 'GENERAL' || isCampaign) && !isNonTabulationEvent(itm);
    } else if (section === 'special') {
      matches = isSpec;
    }

    if (!matches) return;
    if (!isItemAllowedForCollegeOverride(res.college_affl_no, itm.item_id || itm.id)) return;

    const standing = map.get(res.college_affl_no);
    if (standing) {
      const pts = section === 'special' && isNonTabulationEvent(itm) ? 0 : (res.points || 0);
      standing.points += pts;
      if (getEffectiveStageMode(itm) === 'onstage') {
        standing.onstagePoints += pts;
      } else {
        standing.offstagePoints += pts;
      }
      if (res.rank === 1) standing.gold += 1;
      else if (res.rank === 2) standing.silver += 1;
      else if (res.rank === 3) standing.bronze += 1;
      if (res.item_id) standing.events.add(Number(res.item_id));
    }
  });

  const list = eligibleColleges.map(col => {
    const stats = map.get(col.affl_no) || {
      points: 0,
      onstagePoints: 0,
      offstagePoints: 0,
      gold: 0,
      silver: 0,
      bronze: 0,
      events: new Set(),
    };
    let eligibleEventsCount = 0;
    let maxPossibleMarks = 0;
    let percentage = 0;
    let onstageMaxMarks = 0;
    let offstageMaxMarks = 0;

    if (section !== 'special') {
      const baseEligibleEvents =
        section === 'overall'
          ? getEligibleOverallEventsForCollege(col, items)
          : getEligiblePhaseEvents(section, items);
      const eligibleEvents = baseEligibleEvents.filter(itm =>
        isItemAllowedForCollegeOverride(col.affl_no, itm.item_id || itm.id)
      );
      eligibleEventsCount = eligibleEvents.length;
      eligibleEvents.forEach(itm => {
        const m = eventMaxMarks.get(Number(itm.item_id || itm.id)) || 0;
        maxPossibleMarks += m;
        if (getEffectiveStageMode(itm) === 'onstage') {
          onstageMaxMarks += m;
        } else {
          offstageMaxMarks += m;
        }
      });
      if (maxPossibleMarks > 0) {
        percentage = (stats.points / maxPossibleMarks) * 100;
      }
    }

    const onstagePercentage = onstageMaxMarks > 0 ? (stats.onstagePoints / onstageMaxMarks) * 100 : 0;
    const offstagePercentage = offstageMaxMarks > 0 ? (stats.offstagePoints / offstageMaxMarks) * 100 : 0;

    return {
      rank: 0,
      college: col,
      points: stats.points,
      gold: stats.gold,
      silver: stats.silver,
      bronze: stats.bronze,
      totalMedals: stats.gold + stats.silver + stats.bronze,
      eventsCount: stats.events.size,
      eligibleEventsCount,
      maxPossibleMarks,
      percentage,
      onstagePoints: stats.onstagePoints,
      onstageMaxMarks,
      onstagePercentage,
      offstagePoints: stats.offstagePoints,
      offstageMaxMarks,
      offstagePercentage,
    };
  });

  list.sort((a, b) => {
    if (rankingMode === 'percentage' && section === 'overall') {
      if (Math.abs(b.percentage - a.percentage) > 0.001) {
        return b.percentage - a.percentage;
      }
    }
    if (b.points !== a.points) return b.points - a.points;
    if (b.gold !== a.gold) return b.gold - a.gold;
    if (b.silver !== a.silver) return b.silver - a.silver;
    if (b.bronze !== a.bronze) return b.bronze - a.bronze;
    return (a.college.name || '').localeCompare(b.college.name || '');
  });

  return list.map((entry, idx) => ({ ...entry, rank: idx + 1 }));
}

/**
 * Rule 4 (Championship): Emerging College is the institution with the highest
 * points earned by Thamheediyya Oola (TH-1) students.
 */
export function computeEmergingCollegeStandings(params: {
  colleges: College[];
  items: Item[];
  results: Result[];
  students: Student[];
  includeDrafts?: boolean;
}): Array<{
  college: College;
  points: number;
  gold: number;
  silver: number;
  bronze: number;
}> {
  const { colleges, items, results, students, includeDrafts = false } = params;
  const itemsById = new Map<number, Item>(items.map(i => [Number(i.item_id || i.id), i]));
  const collegesByAffl = new Map<number, College>(colleges.map(c => [Number(c.affl_no), c]));
  const publishedResults = includeDrafts ? results : results.filter(r => r.published);

  const tally = new Map<number, { college: College; points: number; gold: number; silver: number; bronze: number }>();

  for (const res of publishedResults) {
    if (!res.college_affl_no || Number(res.college_affl_no) === 77) continue;
    const itm = res.item_id != null ? itemsById.get(Number(res.item_id)) : undefined;
    if (!itm || isNonTabulationEvent(itm)) continue;
    if (!isItemAllowedForCollegeOverride(res.college_affl_no, itm.item_id || itm.id)) continue;

    const identifier = res.chest_no;
    if (!identifier) continue;
    const stu = findStudentByIdentifier(students, identifier, res.college_affl_no);
    if (!stu) continue;

    const classCode = String(stu.class || '').trim().toUpperCase();
    if (classCode !== 'TH-1' && classCode !== 'TH1') continue;

    const affl = Number(res.college_affl_no);
    const col = collegesByAffl.get(affl);
    if (!col) continue;

    let entry = tally.get(affl);
    if (!entry) {
      entry = { college: col, points: 0, gold: 0, silver: 0, bronze: 0 };
      tally.set(affl, entry);
    }

    entry.points += Number(res.points) || 0;
    if (Number(res.rank) === 1) entry.gold += 1;
    else if (Number(res.rank) === 2) entry.silver += 1;
    else if (Number(res.rank) === 3) entry.bronze += 1;
  }

  return Array.from(tally.values())
    .filter(e => e.points > 0)
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.gold !== a.gold) return b.gold - a.gold;
      if (b.silver !== a.silver) return b.silver - a.silver;
      if (b.bronze !== a.bronze) return b.bronze - a.bronze;
      return (a.college.name || '').localeCompare(b.college.name || '');
    });
}
