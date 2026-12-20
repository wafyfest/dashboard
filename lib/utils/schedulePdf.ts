import { jsPDF } from 'jspdf';
import { Item, Stage, Schedule, getEffectiveStageMode, isSubmissionEvent, isScreeningEvent, isStageVenueApplicable } from '../types/fest';
import { formatIstDisplay } from './istDate';

export type ScheduleGroupBy = 'none' | 'day' | 'stage' | 'phase' | 'category' | 'mode';

export interface SchedulePdfFilterOptions {
  phase?: string; // 'all' or specific phase
  phases?: string[]; // multi-selected phases e.g. ['Foundation', 'Aliya']
  category?: string; // 'all' or specific category
  stageNumber?: string | number; // 'all' | 'offstage' | 'unassigned' | number
  mode?: string; // 'all' | 'onstage' | 'offstage' | 'submission' | 'screening'
  submissionFilter?: 'all' | 'submission_only' | 'non_submission_only'; // Filter submission vs non-submission events
  includeUnscheduled?: boolean; // Whether to include events without schedule (TBD date/time)
  itemType?: string; // 'all' | 'Single' | 'Group'
  status?: string; // 'all' | StageStatus
  date?: string; // 'all' or YYYY-MM-DD
  searchQuery?: string;
  sortBy?: 'time' | 'stage' | 'code' | 'category';
  groupBy?: ScheduleGroupBy;
  pageBreakPerGroup?: boolean;
  orientation?: 'landscape' | 'portrait';
  includeDraftWatermark?: boolean;
}

export interface GenerateSchedulePdfOptions {
  items: Item[];
  stages: Stage[];
  schedules: Schedule[];
  filters?: SchedulePdfFilterOptions;
  festTitle?: string;
}

export interface PreparedScheduleRow {
  index: number;
  itemCode: string;
  eventName: string;
  phase: string;
  category: string;
  typeAndMode: string;
  modeLabel: string;
  stageName: string;
  stageNumber: number | null;
  stageGroupKey: string;
  dateKey: string;
  startMinutesOfDay: number;
  endMinutesOfDay: number;
  dateStr: string;
  timeStr: string;
  status: string;
  rawStart: Date | null;
  rawEnd: Date | null;
}

export interface ScheduleSubGroupSection {
  key: string;
  label: string;
  rows: PreparedScheduleRow[];
}

export interface ScheduleGroupSection {
  key: string;
  label: string;
  rows: PreparedScheduleRow[];
  subGroups?: ScheduleSubGroupSection[];
}

const GROUP_BY_LABELS: Record<ScheduleGroupBy, string> = {
  none: 'None',
  day: 'Day / Date',
  stage: 'Stage / Venue',
  phase: 'Phase',
  category: 'Category',
  mode: 'Event Mode'
};

/**
 * Formats active schedule filter options into a single concise summary string.
 */
export function formatScheduleFilterSummary(filters: SchedulePdfFilterOptions = {}): string {
  const pieces: string[] = [];
  if (filters.groupBy && filters.groupBy !== 'none') {
    pieces.push(`Grouped by: ${GROUP_BY_LABELS[filters.groupBy] || filters.groupBy}`);
  }
  if (filters.phases && filters.phases.length > 0) {
    pieces.push(`Phases: ${filters.phases.join(', ')}`);
  } else if (filters.phase && filters.phase !== 'all') {
    pieces.push(`Phase: ${filters.phase}`);
  }
  if (filters.submissionFilter && filters.submissionFilter !== 'all') {
    pieces.push(filters.submissionFilter === 'submission_only' ? 'Submission Events Only' : 'Non-Submission Events Only');
  }
  if (filters.category && filters.category !== 'all') pieces.push(`Cat: ${filters.category}`);
  if (filters.stageNumber && filters.stageNumber !== 'all') {
    pieces.push(filters.stageNumber === 'offstage' ? 'Off-Stage' : `Stage ${filters.stageNumber}`);
  }
  if (filters.date && filters.date !== 'all') pieces.push(`Date: ${filters.date}`);
  if (filters.mode && filters.mode !== 'all') pieces.push(`Mode: ${filters.mode}`);
  if (filters.itemType && filters.itemType !== 'all') pieces.push(`Type: ${filters.itemType}`);
  if (filters.status && filters.status !== 'all') pieces.push(`Status: ${filters.status}`);
  if (filters.includeUnscheduled) pieces.push('Including Unscheduled');

  return pieces.length > 0 ? pieces.join(' | ') : 'All Catalog Events';
}

/**
 * Extracts IST calendar date ('YYYY-MM-DD') and 24-hour minutes-since-midnight (0..1439)
 * so AM (0..719) is strictly ordered before PM (720..1439).
 */
function getIstDateAndMinutes(date: Date): { dateKey: string; minutesOfDay: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date);

  const get = (t: string) => parts.find(p => p.type === t)?.value || '00';
  const dateKey = `${get('year')}-${get('month')}-${get('day')}`;
  const hour = parseInt(get('hour'), 10) % 24;
  const minute = parseInt(get('minute'), 10);
  return {
    dateKey,
    minutesOfDay: hour * 60 + minute
  };
}

/**
 * Chronological comparator: scheduled rows sorted strictly by IST Date, then AM/PM Time
 * (00:00..11:59 AM before 12:00..11:59 PM), then end time, stage, and item code.
 */
export function compareRowsByTime(a: PreparedScheduleRow, b: PreparedScheduleRow): number {
  if (a.rawStart && b.rawStart) {
    const dateCmp = (a.dateKey || '9999-99-99').localeCompare(b.dateKey || '9999-99-99');
    if (dateCmp !== 0) return dateCmp;

    const aAmPm = a.startMinutesOfDay < 720 ? 0 : 1;
    const bAmPm = b.startMinutesOfDay < 720 ? 0 : 1;
    if (aAmPm !== bAmPm) return aAmPm - bAmPm;

    const minDiff = a.startMinutesOfDay - b.startMinutesOfDay;
    if (minDiff !== 0) return minDiff;

    const startDiff = a.rawStart.getTime() - b.rawStart.getTime();
    if (startDiff !== 0) return startDiff;

    if (a.rawEnd && b.rawEnd) {
      const endMinDiff = a.endMinutesOfDay - b.endMinutesOfDay;
      if (endMinDiff !== 0) return endMinDiff;
      const endDiff = a.rawEnd.getTime() - b.rawEnd.getTime();
      if (endDiff !== 0) return endDiff;
    }
  } else if (a.rawStart && !b.rawStart) {
    return -1;
  } else if (!a.rawStart && b.rawStart) {
    return 1;
  }

  const stageA = a.stageNumber ?? 999;
  const stageB = b.stageNumber ?? 999;
  if (stageA !== stageB) return stageA - stageB;
  return a.itemCode.localeCompare(b.itemCode, undefined, { numeric: true });
}

/**
 * Applies all schedule filters and sort sequence consistently for PDF and Excel exports.
 */
export function prepareScheduleRows({
  items,
  stages,
  schedules,
  filters = {}
}: {
  items: Item[];
  stages: Stage[];
  schedules: Schedule[];
  filters?: SchedulePdfFilterOptions;
}): PreparedScheduleRow[] {
  const stageMap = new Map<number, Stage>(stages.map(s => [Number(s.stage_number), s]));

  const scheduleByItemId = new Map<number, Schedule>();
  for (const s of schedules) {
    if (s && s.item_id != null) {
      scheduleByItemId.set(Number(s.item_id), s);
    }
  }

  const rawRows: PreparedScheduleRow[] = [];

  for (const item of items) {
    const itmId = Number(item.item_id || item.id);
    const sch = scheduleByItemId.get(itmId);

    // Apply Multi-Phase Checkboxes filter
    if (filters.phases && filters.phases.length > 0) {
      const itemPhaseOrCat = (item.phase || item.category || '').toLowerCase().trim();
      const isAllowed = filters.phases.some(p => {
        const pLower = p.toLowerCase().trim();
        return itemPhaseOrCat === pLower ||
               itemPhaseOrCat.includes(pLower) ||
               pLower.includes(itemPhaseOrCat);
      });
      if (!isAllowed) continue;
    }

    // Apply Phase filter (single)
    if (filters.phase && filters.phase !== 'all') {
      const p = (item.phase || '').toLowerCase().trim();
      if (p !== filters.phase.toLowerCase().trim()) continue;
    }

    // Apply Category filter
    if (filters.category && filters.category !== 'all') {
      const c = (item.category || item.phase || '').toLowerCase().trim();
      if (c !== filters.category.toLowerCase().trim()) continue;
    }

    // Apply Mode filter
    if (filters.mode && filters.mode !== 'all') {
      const effMode = getEffectiveStageMode(item);
      const isSub = isSubmissionEvent(item);
      const isScr = isScreeningEvent(item);

      if (filters.mode === 'onstage' && effMode !== 'onstage') continue;
      if (filters.mode === 'offstage' && effMode !== 'offstage') continue;
      if (filters.mode === 'submission' && !isSub) continue;
      if (filters.mode === 'screening' && !isScr) continue;
    }

    // Apply Submission filter
    if (filters.submissionFilter && filters.submissionFilter !== 'all') {
      const isSub = isSubmissionEvent(item);
      if (filters.submissionFilter === 'submission_only' && !isSub) continue;
      if (filters.submissionFilter === 'non_submission_only' && isSub) continue;
    }

    // Apply Item Type filter (Single vs Group)
    if (filters.itemType && filters.itemType !== 'all') {
      const isGroup = item.point_type === 'group' || item.item_type === 'Group';
      if (filters.itemType === 'Group' && !isGroup) continue;
      if (filters.itemType === 'Single' && isGroup) continue;
    }

    // Apply Stage filter
    if (filters.stageNumber && filters.stageNumber !== 'all') {
      const isStageApp = isStageVenueApplicable(item);
      if (filters.stageNumber === 'offstage') {
        if (isStageApp) continue;
      } else if (filters.stageNumber === 'unassigned') {
        if (!isStageApp || (sch && sch.stage_number != null)) continue;
      } else {
        const targetNum = parseInt(String(filters.stageNumber), 10);
        if (!sch || sch.stage_number !== targetNum) continue;
      }
    }

    // Apply Status filter
    if (filters.status && filters.status !== 'all') {
      const currentStatus = sch?.status || 'Upcoming';
      if (currentStatus !== filters.status) continue;
    }

    // Dates & Times
    let startDate: Date | null = null;
    let endDate: Date | null = null;
    let dateStr = 'TBD';
    let timeStr = 'TBD';
    let dateKey = '';
    let startMinutesOfDay = Number.MAX_SAFE_INTEGER;
    let endMinutesOfDay = Number.MAX_SAFE_INTEGER;
    let hasSchedule = false;

    const rawStartValue = sch?.starting || sch?.scheduled_start;
    if (rawStartValue) {
      const s = new Date(rawStartValue);
      if (!isNaN(s.getTime())) {
        hasSchedule = true;
        startDate = s;
        const istStart = getIstDateAndMinutes(s);
        dateKey = istStart.dateKey;
        startMinutesOfDay = istStart.minutesOfDay;
        dateStr = formatIstDisplay(s, { showDateOnly: true });

        const startTimeFormatted = formatIstDisplay(s, { showTimeOnly: true, includeTzLabel: false });

        if (sch?.ending) {
          const e = new Date(sch.ending);
          if (!isNaN(e.getTime())) {
            endDate = e;
            endMinutesOfDay = getIstDateAndMinutes(e).minutesOfDay;
            const endTimeFormatted = formatIstDisplay(e, { showTimeOnly: true, includeTzLabel: false });
            timeStr = `${startTimeFormatted} - ${endTimeFormatted}`;
          } else {
            timeStr = `${startTimeFormatted} onwards`;
          }
        } else {
          timeStr = `${startTimeFormatted} onwards`;
        }
      }
    }

    // Hide unscheduled events if includeUnscheduled is not enabled
    if (!filters.includeUnscheduled && !hasSchedule) {
      continue;
    }

    // Apply Specific Date filter
    if (filters.date && filters.date !== 'all') {
      if (!dateKey || dateKey !== filters.date) continue;
    }

    // Apply Search Query filter
    if (filters.searchQuery && filters.searchQuery.trim()) {
      const q = filters.searchQuery.toLowerCase().trim();
      const code = (item.item_code || item.code || '').toLowerCase();
      const nameEng = (item.name_eng || item.name || '').toLowerCase();
      const nameMal = (item.name_mal || '').toLowerCase();
      if (!code.includes(q) && !nameEng.includes(q) && !nameMal.includes(q)) {
        continue;
      }
    }

    // Delegated Stage / Venue resolution
    const stageNum = sch?.stage_number != null ? Number(sch.stage_number) : null;
    let stageName = 'Unassigned';
    let stageGroupKey = 'zz_unassigned';

    if (stageNum != null) {
      const stageObj = stageMap.get(stageNum) || sch?.stage;
      const rawStageName = (stageObj?.name || '').replace(/^Stage\s*\d+\s*[:\-–—]?\s*/i, '').trim();
      stageName = rawStageName ? `Stage ${stageNum}: ${rawStageName}` : `Stage ${stageNum}`;
      stageGroupKey = `stage:${String(stageNum).padStart(4, '0')}`;
    } else if (!isStageVenueApplicable(item)) {
      if (isSubmissionEvent(item)) {
        stageName = 'Digital Submission';
        stageGroupKey = 'zz_submission';
      } else {
        stageName = 'Off-Stage';
        stageGroupKey = 'zz_offstage';
      }
    }

    // Mode & Type formatting
    const isSub = isSubmissionEvent(item);
    const isScr = isScreeningEvent(item);
    const effMode = getEffectiveStageMode(item);
    const stageModeText = effMode === 'onstage' ? 'On-Stage' : 'Off-Stage';
    const modeLabel = isSub
      ? 'Digital Submission'
      : isScr
      ? `${stageModeText} (Screening)`
      : stageModeText;
    const groupText = (item.point_type === 'group' || item.item_type === 'Group') ? 'Group' : 'Single';
    const typeAndMode = `${stageModeText} (${groupText})`;

    rawRows.push({
      index: 0,
      itemCode: item.item_code || item.code || `ITM-${item.item_id}`,
      eventName: item.name_eng || item.name || `Event ${item.item_id}`,
      phase: item.phase || item.category || 'General',
      category: item.category || item.phase || 'General',
      typeAndMode,
      modeLabel,
      stageName,
      stageNumber: stageNum,
      stageGroupKey,
      dateKey: dateKey || 'TBD',
      startMinutesOfDay,
      endMinutesOfDay,
      dateStr,
      timeStr,
      status: sch?.status || 'Upcoming',
      rawStart: startDate,
      rawEnd: endDate
    });
  }

  // Sorting: when grouped, items inside groups are always sorted chronologically by date & time (AM before PM)
  const effectiveSort = filters.groupBy && filters.groupBy !== 'none' ? 'time' : (filters.sortBy || 'time');
  rawRows.sort((a, b) => {
    if (effectiveSort === 'time') {
      return compareRowsByTime(a, b);
    }

    if (effectiveSort === 'stage') {
      const stageA = a.stageNumber ?? 999;
      const stageB = b.stageNumber ?? 999;
      if (stageA !== stageB) return stageA - stageB;
      return compareRowsByTime(a, b);
    }

    if (effectiveSort === 'category') {
      const catCmp = a.category.localeCompare(b.category);
      if (catCmp !== 0) return catCmp;
      return compareRowsByTime(a, b);
    }

    return a.itemCode.localeCompare(b.itemCode, undefined, { numeric: true });
  });

  // Assign 1-based sequential index
  rawRows.forEach((r, idx) => {
    r.index = idx + 1;
  });

  return rawRows;
}

const PHASE_ORDER = ['foundation', 'thamheediyya', 'thamheediya', 'aliya', 'pg', 'general', 'special'];
const MODE_ORDER = ['On-Stage', 'On-Stage (Screening)', 'Off-Stage (Screening)', 'Off-Stage', 'Digital Submission'];

/**
 * Groups prepared schedule rows by the chosen grouping key and sorts items
 * chronologically by scheduled time inside every group.
 */
export function groupScheduleRows(
  rows: PreparedScheduleRow[],
  groupBy: ScheduleGroupBy = 'none',
  stages: Stage[] = []
): ScheduleGroupSection[] {
  if (!groupBy || groupBy === 'none') {
    return [{ key: 'all', label: '', rows }];
  }

  const stageMap = new Map<number, Stage>(stages.map(s => [Number(s.stage_number), s]));
  const buckets = new Map<string, { label: string; sortRank: string; rows: PreparedScheduleRow[] }>();

  for (const row of rows) {
    let key = '';
    let label = '';
    let sortRank = '';

    if (groupBy === 'day') {
      key = row.dateKey || 'TBD';
      if (key === 'TBD' || !row.rawStart) {
        label = 'Unscheduled (Date TBD)';
        sortRank = '9999-99-99';
      } else {
        const formattedDay = row.rawStart.toLocaleDateString('en-IN', {
          timeZone: 'Asia/Kolkata',
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          year: 'numeric'
        });
        label = formattedDay;
        sortRank = key;
      }
    } else if (groupBy === 'stage') {
      key = row.stageGroupKey;
      if (row.stageNumber != null) {
        const stageObj = stageMap.get(row.stageNumber);
        const loc = stageObj?.location?.trim();
        label = loc ? `${row.stageName} (${loc})` : row.stageName;
      } else {
        label = row.stageName;
      }
      sortRank = row.stageGroupKey;
    } else if (groupBy === 'phase') {
      const phaseVal = (row.phase || 'General').trim();
      key = phaseVal.toLowerCase();
      label = phaseVal.replace(/_/g, ' ');
      const idx = PHASE_ORDER.indexOf(key);
      sortRank = idx >= 0 ? `0_${String(idx).padStart(2, '0')}` : `1_${key}`;
    } else if (groupBy === 'category') {
      const catVal = (row.category || 'General').trim();
      key = catVal.toLowerCase();
      label = `Category: ${catVal.replace(/_/g, ' ')}`;
      sortRank = key;
    } else if (groupBy === 'mode') {
      key = row.modeLabel;
      label = row.modeLabel;
      const idx = MODE_ORDER.indexOf(key);
      sortRank = idx >= 0 ? `0_${String(idx).padStart(2, '0')}` : `1_${key}`;
    }

    if (!buckets.has(key)) {
      buckets.set(key, { label, sortRank, rows: [] });
    }
    buckets.get(key)!.rows.push({ ...row });
  }

  const ordered = Array.from(buckets.entries()).sort((a, b) =>
    a[1].sortRank.localeCompare(b[1].sortRank, undefined, { numeric: true })
  );

  // Build global chronological Day 1, Day 2, ... mapping across all scheduled dates
  const distinctDateKeys = Array.from(
    new Set(rows.map(r => r.dateKey).filter(k => Boolean(k) && k !== 'TBD'))
  ).sort();
  const globalDayLabelMap = new Map<string, string>();
  distinctDateKeys.forEach((dk, i) => {
    const sampleRow = rows.find(r => r.dateKey === dk && r.rawStart);
    const formattedDay = sampleRow?.rawStart
      ? sampleRow.rawStart.toLocaleDateString('en-IN', {
          timeZone: 'Asia/Kolkata',
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          year: 'numeric'
        })
      : dk;
    globalDayLabelMap.set(dk, `Day ${i + 1} — ${formattedDay}`);
  });

  return ordered.map(([key, bucket]) => {
    // Strictly sort by chronological date & time (AM before PM) inside each group
    bucket.rows.sort(compareRowsByTime);
    bucket.rows.forEach((r, idx) => {
      r.index = idx + 1;
    });

    let finalLabel = bucket.label;
    if (groupBy === 'day' && key !== 'TBD') {
      finalLabel = globalDayLabelMap.get(key) || bucket.label;
    }

    // When grouped by stage, sub-group each stage by Day (Day 1, Day 2...) sorted AM to PM
    let subGroups: ScheduleSubGroupSection[] | undefined;
    if (groupBy === 'stage') {
      const dayBuckets = new Map<string, PreparedScheduleRow[]>();
      for (const r of bucket.rows) {
        const dk = r.dateKey || 'TBD';
        const list = dayBuckets.get(dk) || [];
        list.push({ ...r });
        dayBuckets.set(dk, list);
      }

      const orderedDayKeys = Array.from(dayBuckets.keys()).sort((a, b) => {
        if (a === 'TBD' && b !== 'TBD') return 1;
        if (a !== 'TBD' && b === 'TBD') return -1;
        return a.localeCompare(b);
      });

      subGroups = orderedDayKeys.map(dk => {
        const dayRows = dayBuckets.get(dk)!;
        dayRows.sort(compareRowsByTime);
        dayRows.forEach((r, idx) => {
          r.index = idx + 1;
        });
        return {
          key: dk,
          label: dk === 'TBD' ? 'Unscheduled (Date TBD)' : (globalDayLabelMap.get(dk) || dk),
          rows: dayRows
        };
      });
    }

    return {
      key,
      label: finalLabel,
      rows: bucket.rows,
      subGroups
    };
  });
}

let cachedEmblemDataUrl: string | null = null;

async function getEmblemDataUrl(): Promise<string> {
  if (cachedEmblemDataUrl) return cachedEmblemDataUrl;
  if (typeof window !== 'undefined') {
    try {
      const res = await fetch('/images/fest-emblem.png');
      if (res.ok) {
        const blob = await res.blob();
        return await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => {
            cachedEmblemDataUrl = reader.result as string;
            resolve(cachedEmblemDataUrl);
          };
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
      }
    } catch {
      // ignore
    }
  }
  return '';
}

export async function generateSchedulePdf({
  items,
  stages,
  schedules,
  filters = {},
  festTitle = "Wafy Wafiyya / State Arts Fest'2026"
}: GenerateSchedulePdfOptions): Promise<jsPDF> {
  const orientation = filters.orientation || 'landscape';
  const isLandscape = orientation === 'landscape';
  const groupBy: ScheduleGroupBy = filters.groupBy || 'none';
  const isGrouped = groupBy !== 'none';

  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = isLandscape ? 297 : 210;
  const pageHeight = isLandscape ? 210 : 297;
  const marginX = 12;
  const marginTop = 12;
  const marginBottom = 13;
  const contentW = pageWidth - marginX * 2; // Landscape: 273mm, Portrait: 186mm
  const maxY = pageHeight - marginBottom;

  // 1. Prepare and filter schedule rows using shared helper
  const rawRows = prepareScheduleRows({ items, stages, schedules, filters });
  const sections = groupScheduleRows(rawRows, groupBy, stages);

  // 2. Column Widths Definition: #, CODE, COMPETITION EVENT, STAGE / VENUE, DATE, TIMING
  // Landscape (Total width = 273mm)
  const landscapeCols = [
    { label: '#', width: 12, align: 'center' as const },
    { label: 'CODE', width: 24, align: 'center' as const },
    { label: 'COMPETITION EVENT', width: 95, align: 'left' as const },
    { label: 'STAGE / VENUE', width: 54, align: 'left' as const },
    { label: 'DATE', width: 36, align: 'center' as const },
    { label: 'TIMING', width: 52, align: 'center' as const }
  ];

  // Portrait (Total width = 186mm)
  const portraitCols = [
    { label: '#', width: 10, align: 'center' as const },
    { label: 'CODE', width: 20, align: 'center' as const },
    { label: 'COMPETITION EVENT', width: 56, align: 'left' as const },
    { label: 'STAGE / VENUE', width: 38, align: 'left' as const },
    { label: 'DATE', width: 26, align: 'center' as const },
    { label: 'TIMING', width: 36, align: 'center' as const }
  ];

  const cols = isLandscape ? landscapeCols : portraitCols;
  const colHeaderH = 7.5;
  const groupBannerH = 8.0;
  const baseRowH = 7.2;

  // 3. Draw Top Header (Page 1)
  const emblemDataUrl = await getEmblemDataUrl();

  const drawPage1Header = (): number => {
    let curY = marginTop;

    if (emblemDataUrl) {
      try {
        doc.addImage(emblemDataUrl, 'PNG', marginX, curY, 15, 15);
      } catch {
        // ignore
      }
    }

    const textX = emblemDataUrl ? marginX + 18 : marginX;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(17, 24, 39);
    doc.text(festTitle, textX, curY + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(55, 65, 81);
    const subtitleText = filters.includeDraftWatermark
      ? 'OFFICIAL FESTIVAL SCHEDULE & STAGE TIMETABLE (DRAFT)'
      : 'OFFICIAL FESTIVAL SCHEDULE & STAGE TIMETABLE';
    doc.text(subtitleText, textX, curY + 10.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(107, 114, 128);
    doc.text("Wafy Students' Federation (WSF) | Under: Coordination of Islamic Colleges (CIC)", textX, curY + 14.5);

    const metaX = marginX + contentW;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(17, 24, 39);
    doc.text(`Total Scheduled: ${rawRows.length} Events`, metaX, curY + 5.5, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(107, 114, 128);
    const printedAt = formatIstDisplay(new Date());
    doc.text(`Printed: ${printedAt}`, metaX, curY + 10.5, { align: 'right' });

    const filterText = formatScheduleFilterSummary(filters);
    const maxFilterW = contentW * 0.56;
    let displayFilter = filterText;
    if (doc.getTextWidth(displayFilter) > maxFilterW) {
      while (displayFilter.length > 10 && doc.getTextWidth(displayFilter + '...') > maxFilterW) {
        displayFilter = displayFilter.slice(0, -1);
      }
      displayFilter += '...';
    }
    doc.text(displayFilter, metaX, curY + 14.5, { align: 'right' });

    curY += 18;

    doc.setDrawColor(209, 213, 219);
    doc.setLineWidth(0.3);
    doc.line(marginX, curY, marginX + contentW, curY);

    curY += 4;
    return curY;
  };

  // Helper to draw Group Section Banner
  const drawGroupBanner = (yPos: number, label: string, count: number, isContinuation = false): number => {
    const h = isContinuation ? 6.4 : groupBannerH;
    doc.setFillColor(238, 242, 246); // subtle slate tint
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.rect(marginX, yPos, contentW, h, 'FD');

    // Left saffron accent bar
    doc.setFillColor(217, 119, 6);
    doc.rect(marginX, yPos, 2.2, h, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isContinuation ? 8.2 : 9.2);
    doc.setTextColor(15, 23, 42);
    const titleStr = isContinuation ? `${label} (continued)` : label;
    doc.text(titleStr, marginX + 5, yPos + h / 2 + 0.3, { baseline: 'middle' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`${count} ${count === 1 ? 'Event' : 'Events'}`, marginX + contentW - 3.5, yPos + h / 2 + 0.3, {
      align: 'right',
      baseline: 'middle'
    });

    return yPos + h;
  };

  // Helper to draw Day Sub-Group Banner inside a Stage group
  const subGroupBannerH = 6.6;
  const drawSubGroupBanner = (yPos: number, label: string, count: number): number => {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.2);
    doc.rect(marginX, yPos, contentW, subGroupBannerH, 'FD');

    // Subtle slate-blue left indicator
    doc.setFillColor(71, 85, 105);
    doc.rect(marginX, yPos, 1.8, subGroupBannerH, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.1);
    doc.setTextColor(30, 41, 59);
    doc.text(label, marginX + 4.5, yPos + subGroupBannerH / 2 + 0.3, { baseline: 'middle' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(`${count} ${count === 1 ? 'Event' : 'Events'}`, marginX + contentW - 3.5, yPos + subGroupBannerH / 2 + 0.3, {
      align: 'right',
      baseline: 'middle'
    });

    return yPos + subGroupBannerH;
  };

  // Helper to draw Table Column Header
  const drawTableHeader = (yPos: number): number => {
    doc.setFillColor(39, 45, 59); // Slate-800
    doc.rect(marginX, yPos, contentW, colHeaderH, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.2);

    let cx = marginX;
    cols.forEach((col, idx) => {
      const textX = col.align === 'center' ? cx + col.width / 2 : cx + 2.5;
      doc.text(col.label, textX, yPos + 4.8, { align: col.align });

      if (idx < cols.length - 1) {
        doc.line(cx + col.width, yPos + 1.2, cx + col.width, yPos + colHeaderH - 1.2);
      }
      cx += col.width;
    });

    return yPos + colHeaderH;
  };

  // Helper to draw a single data row
  const drawDataRow = (
    row: PreparedScheduleRow,
    rowIdx: number,
    cursorY: number,
    activeGroupLabel: string,
    activeGroupCount: number
  ): number => {
    const eventColWidth = cols[2].width;
    const stageColWidth = cols[3].width;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.0);
    const wrappedName = doc.splitTextToSize(row.eventName, eventColWidth - 5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    const wrappedStage = doc.splitTextToSize(row.stageName, stageColWidth - 4);

    const linesCount = Math.max(1, wrappedName.length, wrappedStage.length);
    const rowHeight = Math.max(baseRowH, linesCount * 3.8 + 3.0);

    let nextY = cursorY;

    // Page break check
    if (nextY + rowHeight > maxY) {
      doc.addPage();
      nextY = marginTop;
      if (isGrouped && activeGroupLabel) {
        nextY = drawGroupBanner(nextY, activeGroupLabel, activeGroupCount, true);
      }
      nextY = drawTableHeader(nextY);
    }

    // Alternating row background
    if (rowIdx % 2 === 0) {
      doc.setFillColor(255, 255, 255);
    } else {
      doc.setFillColor(248, 250, 252); // slate-50
    }
    doc.rect(marginX, nextY, contentW, rowHeight, 'F');

    // Bottom row divider
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.15);
    doc.line(marginX, nextY + rowHeight, marginX + contentW, nextY + rowHeight);

    // Cell Vertical dividers
    let cx = marginX;
    cols.forEach((col, idx) => {
      if (idx < cols.length - 1) {
        doc.line(cx + col.width, nextY, cx + col.width, nextY + rowHeight);
      }
      cx += col.width;
    });

    const singleLineY = nextY + rowHeight / 2 + 0.3;
    let curColX = marginX;

    // 1. Index (#)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    doc.text(String(row.index), curColX + cols[0].width / 2, singleLineY, { align: 'center', baseline: 'middle' });
    curColX += cols[0].width;

    // 2. CODE
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(30, 41, 59);
    doc.text(row.itemCode, curColX + cols[1].width / 2, singleLineY, { align: 'center', baseline: 'middle' });
    curColX += cols[1].width;

    // 3. COMPETITION EVENT
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.0);
    doc.setTextColor(15, 23, 42);
    if (wrappedName.length === 1) {
      doc.text(wrappedName[0], curColX + 2.5, singleLineY, { baseline: 'middle' });
    } else {
      const startTextY = nextY + (rowHeight - (wrappedName.length - 1) * 3.8) / 2 + 0.2;
      wrappedName.forEach((line: string, lineIdx: number) => {
        doc.text(line, curColX + 2.5, startTextY + lineIdx * 3.8, { baseline: 'middle' });
      });
    }
    curColX += cols[2].width;

    // 4. STAGE / VENUE
    doc.setFont('helvetica', row.stageNumber != null ? 'bold' : 'normal');
    doc.setFontSize(7.6);
    if (row.stageNumber != null) {
      doc.setTextColor(30, 41, 59);
    } else {
      doc.setTextColor(100, 116, 139);
    }
    if (wrappedStage.length === 1) {
      doc.text(wrappedStage[0], curColX + 2.5, singleLineY, { baseline: 'middle' });
    } else {
      const startStageY = nextY + (rowHeight - (wrappedStage.length - 1) * 3.6) / 2 + 0.2;
      wrappedStage.forEach((line: string, lineIdx: number) => {
        doc.text(line, curColX + 2.5, startStageY + lineIdx * 3.6, { baseline: 'middle' });
      });
    }
    curColX += cols[3].width;

    // 5. DATE
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(51, 65, 85);
    doc.text(row.dateStr, curColX + cols[4].width / 2, singleLineY, { align: 'center', baseline: 'middle' });
    curColX += cols[4].width;

    // 6. TIMING
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text(row.timeStr, curColX + cols[5].width / 2, singleLineY, { align: 'center', baseline: 'middle' });

    return nextY + rowHeight;
  };

  let cursorY = drawPage1Header();

  if (rawRows.length === 0) {
    cursorY = drawTableHeader(cursorY);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(107, 114, 128);
    doc.text('No scheduled events found matching the selected filters.', marginX + 4, cursorY + 10);
  } else if (!isGrouped) {
    cursorY = drawTableHeader(cursorY);
    rawRows.forEach((row, rowIdx) => {
      cursorY = drawDataRow(row, rowIdx, cursorY, '', rawRows.length);
    });
  } else {
    sections.forEach((section, secIdx) => {
      const hasSubGroups = Boolean(section.subGroups && section.subGroups.length > 0);
      const firstSubGroupH = hasSubGroups ? subGroupBannerH : 0;

      if (filters.pageBreakPerGroup && secIdx > 0) {
        doc.addPage();
        cursorY = marginTop;
      } else if (cursorY + groupBannerH + firstSubGroupH + colHeaderH + baseRowH > maxY) {
        doc.addPage();
        cursorY = marginTop;
      }

      cursorY = drawGroupBanner(cursorY, section.label, section.rows.length, false);

      if (section.subGroups && section.subGroups.length > 0) {
        section.subGroups.forEach((sub, subIdx) => {
          if (subIdx > 0 && cursorY + subGroupBannerH + colHeaderH + baseRowH > maxY) {
            doc.addPage();
            cursorY = marginTop;
            cursorY = drawGroupBanner(cursorY, section.label, section.rows.length, true);
          }

          cursorY = drawSubGroupBanner(cursorY, sub.label, sub.rows.length);
          cursorY = drawTableHeader(cursorY);

          const contLabel = `${section.label} › ${sub.label}`;
          sub.rows.forEach((row, rowIdx) => {
            cursorY = drawDataRow(row, rowIdx, cursorY, contLabel, sub.rows.length);
          });

          cursorY += 2.5;
        });
        cursorY += 2.5;
      } else {
        cursorY = drawTableHeader(cursorY);

        section.rows.forEach((row, rowIdx) => {
          cursorY = drawDataRow(row, rowIdx, cursorY, section.label, section.rows.length);
        });

        cursorY += 4.5;
      }
    });
  }

  // 4. Watermark and Footer Page Numbering across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);

    // DRAFT Watermark with 70% transparency (30% opacity)
    if (filters.includeDraftWatermark) {
      doc.saveGraphicsState();
      const gState = new (doc as any).GState({ opacity: 0.30 });
      doc.setGState(gState);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(isLandscape ? 82 : 64);
      doc.setTextColor(220, 38, 38); // Crimson Red
      doc.text('DRAFT', pageWidth / 2, pageHeight / 2, {
        align: 'center',
        angle: isLandscape ? 30 : 45
      });
      doc.restoreGraphicsState();
    }

    // Fine line above footer
    doc.setDrawColor(209, 213, 219);
    doc.setLineWidth(0.2);
    doc.line(marginX, pageHeight - 9, marginX + contentW, pageHeight - 9);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(156, 163, 175);
    doc.text(
      filters.includeDraftWatermark
        ? 'DRAFT Schedule Timetable — Subject to Official Committee Revisions'
        : 'Official Master Schedule — Wafy Students\' Federation (WSF) Tabulation Directorate',
      marginX,
      pageHeight - 5.5
    );

    doc.text(`Page ${p} of ${totalPages}`, marginX + contentW, pageHeight - 5.5, { align: 'right' });
  }

  return doc;
}
