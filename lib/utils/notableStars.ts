import {
  College,
  Item,
  Result,
  Student,
  getEffectiveStageMode,
  isNonTabulationEvent,
  normalizeCategoryKey,
} from '@/lib/types/fest';
import { findStudentByIdentifier, getCanonicalChestNo } from '@/lib/utils/studentIdentity';

export interface NotableStarDefinition {
  award_key: string;
  title: string;
  category: 'Foundation' | 'Thamheediyya' | 'Aliya' | 'Emerging' | 'Special';
  mode: 'auto' | 'manual';
  description: string;
}

export interface NotableStarRecord {
  id?: string;
  award_key: string;
  title: string;
  category: string;
  mode: 'auto' | 'manual';
  chest_no: string | null;
  cic_no: string | null;
  student_name: string | null;
  college_affl_no: number | null;
  college_name: string | null;
  points: number;
  published: boolean;
  updated_at?: string;
}

export interface PublicNotableStar {
  id: string;
  award_key?: string;
  title?: string | null;
  category: string;
  chest_no: string | null;
  student_name: string | null;
  college_affl_no: number | null;
  college_name: string | null;
  points?: number;
}

export const NOTABLE_STAR_DEFINITIONS: NotableStarDefinition[] = [
  // Auto-computed titles (Chapter 4 Rules 1-4 & 9)
  {
    award_key: 'kalaprathibha_foundation',
    title: 'Kalaprathibha (Foundation)',
    category: 'Foundation',
    mode: 'auto',
    description: 'Highest individual pts with 1st + A+ in Cat A On-Stage & Cat A Off-Stage',
  },
  {
    award_key: 'sargaprathibha_foundation',
    title: 'Sargaprathibha (Foundation)',
    category: 'Foundation',
    mode: 'auto',
    description: 'Highest individual points in Foundation (excluding Kalaprathibha)',
  },
  {
    award_key: 'kalaprathibha_thamheediyya',
    title: 'Kalaprathibha (Thamheediyya)',
    category: 'Thamheediyya',
    mode: 'auto',
    description: 'Highest individual pts with 1st + A+ in Cat A On-Stage & Cat A Off-Stage',
  },
  {
    award_key: 'sargaprathibha_thamheediyya',
    title: 'Sargaprathibha (Thamheediyya)',
    category: 'Thamheediyya',
    mode: 'auto',
    description: 'Highest individual points in Thamheediyya (excluding Kalaprathibha)',
  },
  {
    award_key: 'kalaprathibha_aliya',
    title: 'Kalaprathibha (Aliya)',
    category: 'Aliya',
    mode: 'auto',
    description: 'Highest individual pts with 1st + A+ in Cat A On-Stage & Cat A Off-Stage',
  },
  {
    award_key: 'sargaprathibha_aliya',
    title: 'Sargaprathibha (Aliya)',
    category: 'Aliya',
    mode: 'auto',
    description: 'Highest individual points in Aliya (excluding Kalaprathibha)',
  },
  {
    award_key: 'emerging_star_foundation',
    title: 'Emerging Star (Foundation 1)',
    category: 'Emerging',
    mode: 'auto',
    description: 'Highest individual points from Foundation 1 (FD-1 & Pre-Foundation PFD1)',
  },
  {
    award_key: 'emerging_star_thamheediyya',
    title: 'Emerging Star (Thamheediyya 1)',
    category: 'Emerging',
    mode: 'auto',
    description: 'Highest individual points from Thamheediyya Oola (TH-1)',
  },
  // Manual special awards (Chapter 4 Rules 5-8)
  {
    award_key: 'kavyashreshtan',
    title: 'Kavyashreshtan',
    category: 'Special',
    mode: 'manual',
    description: 'Kavyappayattu — participant who recited the most poems',
  },
  {
    award_key: 'best_debater_thamheediyya',
    title: 'Best Debater (Thamheediyya)',
    category: 'Special',
    mode: 'manual',
    description: 'Best performer in Thamheediyya Malayalam Debate',
  },
  {
    award_key: 'best_debater_aliya',
    title: 'Best Debater (Aliya)',
    category: 'Special',
    mode: 'manual',
    description: 'Best performer in Aliya Malayalam Debate',
  },
  {
    award_key: 'best_artist',
    title: 'Salman Memorial Award',
    category: 'Special',
    mode: 'manual',
    description: 'Best Artist Award — given in the name of Salman',
  },
  {
    award_key: 'live_art',
    title: 'Live Art',
    category: 'Special',
    mode: 'manual',
    description: 'Live Art — Students, Alumni & Guest Artists',
  },
  {
    award_key: 'best_director',
    title: 'Best Director',
    category: 'Special',
    mode: 'manual',
    description: 'Moral Video Making — Best Director',
  },
  {
    award_key: 'best_script_writer',
    title: 'Best Script Writer',
    category: 'Special',
    mode: 'manual',
    description: 'Moral Video Making — Best Script Writer',
  },
  {
    award_key: 'best_video_editor',
    title: 'Best Video Editor',
    category: 'Special',
    mode: 'manual',
    description: 'Moral Video Making — Best Video Editor',
  },
  {
    award_key: 'young_diplomat',
    title: 'The Young Diplomat',
    category: 'Special',
    mode: 'manual',
    description: 'Best performer in Mock Interview',
  },
];

interface StudentTally {
  key: string;
  student: Student;
  chestNo: string;
  collegeAfflNo: number;
  collegeName: string;
  phaseKey: string;
  classCode: string;
  totalPoints: number;
  aPlusCount: number;
  catAPoints: number;
  hasCatAOnStageFirstAPlus: boolean;
  hasCatAOffStageFirstAPlus: boolean;
}

function compareTallies(a: StudentTally, b: StudentTally): number {
  if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
  if (b.aPlusCount !== a.aPlusCount) return b.aPlusCount - a.aPlusCount;
  if (b.catAPoints !== a.catAPoints) return b.catAPoints - a.catAPoints;
  return (a.student.name || '').localeCompare(b.student.name || '');
}

/**
 * Computes Kalaprathibha, Sargaprathibha (for Foundation, Thamheediyya, Aliya)
 * and Emerging Star (FD-1 / TH-1) from published individual event results.
 */
export function computeAutoIndividualChampions(params: {
  results: Result[];
  items: Item[];
  students: Student[];
  colleges: College[];
}): Record<string, NotableStarRecord> {
  const { results, items, students, colleges } = params;

  const itemsById = new Map<number, Item>(
    items.map(i => [Number(i.item_id || i.id), i])
  );
  const collegesByAffl = new Map<number, College>(
    colleges.map(c => [Number(c.affl_no), c])
  );

  const tallies = new Map<string, StudentTally>();

  for (const res of results) {
    if (!res.published) continue;
    const item = res.item_id != null ? itemsById.get(Number(res.item_id)) : undefined;
    if (!item) continue;

    // Rule 4: Group events and non-tabulation events do not count toward individual titles
    const isGroup = item.point_type === 'group' || item.item_type === 'Group';
    if (isGroup || isNonTabulationEvent(item)) continue;

    const identifier = res.chest_no;
    if (!identifier) continue;

    const stu = findStudentByIdentifier(students, identifier, res.college_affl_no || undefined);
    if (!stu) continue;

    const key = String(stu.id || stu.cic_no || identifier);
    const col = collegesByAffl.get(Number(stu.college_affl_no || res.college_affl_no));
    const canonicalChest = getCanonicalChestNo(stu);
    const chestNo = canonicalChest && canonicalChest !== '—' ? canonicalChest : String(res.chest_no || '');

    let entry = tallies.get(key);
    if (!entry) {
      entry = {
        key,
        student: stu,
        chestNo,
        collegeAfflNo: Number(stu.college_affl_no || res.college_affl_no || 0),
        collegeName: col?.short_name || col?.name || `College #${stu.college_affl_no || ''}`,
        phaseKey: normalizeCategoryKey(stu.phase || stu.category),
        classCode: String(stu.class || '').trim().toUpperCase(),
        totalPoints: 0,
        aPlusCount: 0,
        catAPoints: 0,
        hasCatAOnStageFirstAPlus: false,
        hasCatAOffStageFirstAPlus: false,
      };
      tallies.set(key, entry);
    }

    const pts = Number(res.points) || 0;
    const grade = String(res.grade || '').trim().toUpperCase();
    const cat = String(item.category || '').trim().toUpperCase();
    const stageMode = getEffectiveStageMode(item);

    entry.totalPoints += pts;
    if (grade === 'A+') entry.aPlusCount += 1;
    if (cat === 'A') {
      entry.catAPoints += pts;
      if (Number(res.rank) === 1 && grade === 'A+') {
        if (stageMode === 'onstage') entry.hasCatAOnStageFirstAPlus = true;
        else entry.hasCatAOffStageFirstAPlus = true;
      }
    }
  }

  const allTallies = Array.from(tallies.values()).filter(t => t.totalPoints > 0);
  const out: Record<string, NotableStarRecord> = {};

  const toRecord = (def: NotableStarDefinition, t: StudentTally | undefined): NotableStarRecord => ({
    award_key: def.award_key,
    title: def.title,
    category: def.category,
    mode: 'auto',
    chest_no: t ? t.chestNo : null,
    cic_no: t?.student.cic_no != null ? String(t.student.cic_no) : null,
    student_name: t ? (t.student.full_name || t.student.name) : null,
    college_affl_no: t ? t.collegeAfflNo : null,
    college_name: t ? t.collegeName : null,
    points: t ? t.totalPoints : 0,
    published: false,
  });

  const phases: Array<{ phaseKey: string; kalaKey: string; sargaKey: string }> = [
    { phaseKey: 'FOUNDATION', kalaKey: 'kalaprathibha_foundation', sargaKey: 'sargaprathibha_foundation' },
    { phaseKey: 'THAMHEEDIYYA', kalaKey: 'kalaprathibha_thamheediyya', sargaKey: 'sargaprathibha_thamheediyya' },
    { phaseKey: 'ALIYA', kalaKey: 'kalaprathibha_aliya', sargaKey: 'sargaprathibha_aliya' },
  ];

  for (const p of phases) {
    const phaseCandidates = allTallies.filter(t => t.phaseKey === p.phaseKey).sort(compareTallies);
    const kala = phaseCandidates.find(
      t => t.hasCatAOnStageFirstAPlus && t.hasCatAOffStageFirstAPlus
    );
    const sarga = phaseCandidates.find(t => !kala || t.key !== kala.key);

    const kalaDef = NOTABLE_STAR_DEFINITIONS.find(d => d.award_key === p.kalaKey)!;
    const sargaDef = NOTABLE_STAR_DEFINITIONS.find(d => d.award_key === p.sargaKey)!;
    out[p.kalaKey] = toRecord(kalaDef, kala);
    out[p.sargaKey] = toRecord(sargaDef, sarga);
  }

  // Rule 9: Emerging Star (separate for Foundation 1 / PFD1 and Thamheediyya Oola TH-1)
  const emergingFoundationCandidates = allTallies
    .filter(
      t =>
        t.classCode === 'FD-1' ||
        t.classCode === 'FD1' ||
        t.classCode === 'PFD1' ||
        t.classCode === 'PFD-1'
    )
    .sort(compareTallies);
  const emergingFoundationDef = NOTABLE_STAR_DEFINITIONS.find(
    d => d.award_key === 'emerging_star_foundation'
  )!;
  out.emerging_star_foundation = toRecord(
    emergingFoundationDef,
    emergingFoundationCandidates[0]
  );

  const emergingThamheediyyaCandidates = allTallies
    .filter(t => t.classCode === 'TH-1' || t.classCode === 'TH1')
    .sort(compareTallies);
  const emergingThamheediyyaDef = NOTABLE_STAR_DEFINITIONS.find(
    d => d.award_key === 'emerging_star_thamheediyya'
  )!;
  out.emerging_star_thamheediyya = toRecord(
    emergingThamheediyyaDef,
    emergingThamheediyyaCandidates[0]
  );

  return out;
}
