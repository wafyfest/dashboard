import { College, Item, Result, getEffectiveStageMode, isNonTabulationEvent, isSpecialEvent, normalizeCategoryKey } from '@/lib/types/fest';

export type ChampionshipSection = 'overall' | 'foundation' | 'thamheediyya' | 'aliya' | 'general' | 'special';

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
    if (isSpecialEvent(itm) || isNonTabulationEvent(itm)) return false;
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
    if (section === 'thamheediyya') return normPhase === 'THAMHEEDIYYA';
    if (section === 'aliya') return normPhase === 'ALIYA';
    if (section === 'general') return normPhase === 'GENERAL';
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
}): CollegeChampionshipStanding[] {
  const { colleges, items, results, section, includeDrafts = false } = params;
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
    if (section === 'overall') {
      matches = !isSpec && !isNonTabulationEvent(itm) && normPhase !== 'FOUNDATION' && normPhase !== 'SPECIAL_FOUNDATION';
    } else if (section === 'foundation') {
      matches = (normPhase === 'FOUNDATION' || normPhase === 'SPECIAL_FOUNDATION') && !isNonTabulationEvent(itm);
    } else if (section === 'thamheediyya') {
      matches = normPhase === 'THAMHEEDIYYA' && !isNonTabulationEvent(itm);
    } else if (section === 'aliya') {
      matches = normPhase === 'ALIYA' && !isNonTabulationEvent(itm);
    } else if (section === 'general') {
      matches = normPhase === 'GENERAL' && !isNonTabulationEvent(itm);
    } else if (section === 'special') {
      matches = isSpec;
    }

    if (!matches) return;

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
      const eligibleEvents =
        section === 'overall'
          ? getEligibleOverallEventsForCollege(col, items)
          : getEligiblePhaseEvents(section, items);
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
    if (section === 'overall') {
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
