import { jsPDF } from 'jspdf';
import { Item, Stage, Schedule, StageStatus, getEffectiveStageMode, isSubmissionEvent, isScreeningEvent, isStageVenueApplicable } from '../types/fest';
import { formatIstDisplay } from './istDate';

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
  stageName: string;
  stageNumber: number | null;
  dateStr: string;
  timeStr: string;
  status: string;
  rawStart: Date | null;
  rawEnd: Date | null;
}

/**
 * Formats active schedule filter options into a single concise summary string.
 */
export function formatScheduleFilterSummary(filters: SchedulePdfFilterOptions = {}): string {
  const pieces: string[] = [];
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
    let hasSchedule = false;

    if (sch?.starting) {
      const s = new Date(sch.starting);
      if (!isNaN(s.getTime())) {
        hasSchedule = true;
        startDate = s;
        dateKey = s.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        dateStr = formatIstDisplay(s, { showDateOnly: true });

        const startTimeFormatted = formatIstDisplay(s, { showTimeOnly: true, includeTzLabel: false });

        if (sch.ending) {
          const e = new Date(sch.ending);
          if (!isNaN(e.getTime())) {
            endDate = e;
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

    // Stage Name
    const stageNum = sch?.stage_number != null ? Number(sch.stage_number) : null;
    let stageName = 'Unassigned Venue';
    if (stageNum != null && stageMap.has(stageNum)) {
      stageName = stageMap.get(stageNum)!.name || `Stage ${stageNum}`;
    } else if (sch?.stage?.name) {
      stageName = sch.stage.name;
    } else if (stageNum != null) {
      stageName = `Stage ${stageNum}`;
    } else if (!isStageVenueApplicable(item)) {
      stageName = isSubmissionEvent(item) ? 'Digital Submission' : 'Off-Stage Event';
    }

    // Mode & Type formatting
    const stageModeText = getEffectiveStageMode(item) === 'onstage' ? 'On-Stage' : 'Off-Stage';
    const groupText = (item.point_type === 'group' || item.item_type === 'Group') ? 'Group' : 'Single';
    const typeAndMode = `${stageModeText} (${groupText})`;

    rawRows.push({
      index: 0,
      itemCode: item.item_code || item.code || `ITM-${item.item_id}`,
      eventName: item.name_eng || item.name || `Event ${item.item_id}`,
      phase: item.phase || item.category || 'General',
      category: item.category || item.phase || 'General',
      typeAndMode,
      stageName,
      stageNumber: stageNum,
      dateStr,
      timeStr,
      status: sch?.status || 'Upcoming',
      rawStart: startDate,
      rawEnd: endDate
    });
  }

  // Sorting
  const sortBy = filters.sortBy || 'time';
  rawRows.sort((a, b) => {
    if (sortBy === 'time') {
      if (a.rawStart && b.rawStart) {
        const timeDiff = a.rawStart.getTime() - b.rawStart.getTime();
        if (timeDiff !== 0) return timeDiff;
      } else if (a.rawStart && !b.rawStart) {
        return -1;
      } else if (!a.rawStart && b.rawStart) {
        return 1;
      }
      return a.itemCode.localeCompare(b.itemCode, undefined, { numeric: true });
    }

    if (sortBy === 'stage') {
      const stageA = a.stageNumber ?? 999;
      const stageB = b.stageNumber ?? 999;
      if (stageA !== stageB) return stageA - stageB;
      if (a.rawStart && b.rawStart) {
        return a.rawStart.getTime() - b.rawStart.getTime();
      }
      return a.itemCode.localeCompare(b.itemCode, undefined, { numeric: true });
    }

    if (sortBy === 'category') {
      const catCmp = a.category.localeCompare(b.category);
      if (catCmp !== 0) return catCmp;
      return a.itemCode.localeCompare(b.itemCode, undefined, { numeric: true });
    }

    // Default code sort
    return a.itemCode.localeCompare(b.itemCode, undefined, { numeric: true });
  });

  // Assign 1-based sequential index
  rawRows.forEach((r, idx) => {
    r.index = idx + 1;
  });

  return rawRows;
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

  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = isLandscape ? 297 : 210;
  const pageHeight = isLandscape ? 210 : 297;
  const marginX = 12;
  const marginTop = 12;
  const marginBottom = 12;
  const contentW = pageWidth - marginX * 2; // Landscape: 273mm, Portrait: 186mm
  const maxY = pageHeight - marginBottom;

  // 1. Prepare and filter schedule rows using shared helper
  const rawRows = prepareScheduleRows({ items, stages, schedules, filters });

  // 4. Column Widths Definition - Strictly: #(sl.no), CODE, COMPETITION EVENT, DATE, TIMING
  // Landscape (Total width = 273mm)
  const landscapeCols = [
    { label: '#', width: 14, align: 'center' as const },
    { label: 'CODE', width: 28, align: 'center' as const },
    { label: 'COMPETITION EVENT', width: 135, align: 'left' as const },
    { label: 'DATE', width: 42, align: 'center' as const },
    { label: 'TIMING', width: 54, align: 'center' as const }
  ];

  // Portrait (Total width = 186mm)
  const portraitCols = [
    { label: '#', width: 12, align: 'center' as const },
    { label: 'CODE', width: 24, align: 'center' as const },
    { label: 'COMPETITION EVENT', width: 86, align: 'left' as const },
    { label: 'DATE', width: 30, align: 'center' as const },
    { label: 'TIMING', width: 34, align: 'center' as const }
  ];

  const cols = isLandscape ? landscapeCols : portraitCols;
  const colHeaderH = 7.5;
  const baseRowH = 7.2;

  // 5. Draw Top Header (Page 1)
  const emblemDataUrl = await getEmblemDataUrl();

  const drawPage1Header = (): number => {
    let curY = marginTop;

    // Emblem
    if (emblemDataUrl) {
      try {
        doc.addImage(emblemDataUrl, 'PNG', marginX, curY, 15, 15);
      } catch {
        // ignore
      }
    }

    const textX = emblemDataUrl ? marginX + 18 : marginX;

    // Title line
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(17, 24, 39);
    doc.text(festTitle, textX, curY + 5.5);

    // Subtitle
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(55, 65, 81);
    const subtitleText = filters.includeDraftWatermark
      ? 'OFFICIAL FESTIVAL SCHEDULE & STAGE TIMETABLE (DRAFT)'
      : 'OFFICIAL FESTIVAL SCHEDULE & STAGE TIMETABLE';
    doc.text(subtitleText, textX, curY + 10.5);

    // Organization info
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(107, 114, 128);
    doc.text("Wafy Students' Federation (WSF) | Under: Coordination of Islamic Colleges (CIC)", textX, curY + 14.5);

    // Right-aligned Metadata Box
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
    doc.text(filterText, metaX, curY + 14.5, { align: 'right' });

    curY += 18;

    // Horizontal Divider
    doc.setDrawColor(209, 213, 219);
    doc.setLineWidth(0.3);
    doc.line(marginX, curY, marginX + contentW, curY);

    curY += 4;
    return curY;
  };

  // Helper to draw Table Column Header
  const drawTableHeader = (yPos: number) => {
    doc.setFillColor(39, 45, 59); // Slate-800
    doc.rect(marginX, yPos, contentW, colHeaderH, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.2);

    let cx = marginX;
    cols.forEach((col, idx) => {
      const textX = col.align === 'center' ? cx + col.width / 2 : cx + 2;
      doc.text(col.label, textX, yPos + 4.8, { align: col.align });

      if (idx < cols.length - 1) {
        doc.line(cx + col.width, yPos + 1.2, cx + col.width, yPos + colHeaderH - 1.2);
      }
      cx += col.width;
    });
  };

  let cursorY = drawPage1Header();
  drawTableHeader(cursorY);
  cursorY += colHeaderH;

  // 6. Draw Table Rows
  if (rawRows.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(107, 114, 128);
    doc.text('No scheduled events found matching the selected filters.', marginX + 4, cursorY + 10);
  } else {
    rawRows.forEach((row, rowIdx) => {
      // Calculate row height based on event name wrap
      const eventColWidth = isLandscape ? 135 : 86;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      const wrappedName = doc.splitTextToSize(row.eventName, eventColWidth - 4);
      const linesCount = Math.max(1, wrappedName.length);
      const rowHeight = Math.max(baseRowH, linesCount * 4.0 + 2.5);

      // Page break check
      if (cursorY + rowHeight > maxY) {
        doc.addPage();
        cursorY = marginTop;
        drawTableHeader(cursorY);
        cursorY += colHeaderH;
      }

      // Alternating row background
      const isEven = rowIdx % 2 === 0;
      if (isEven) {
        doc.setFillColor(255, 255, 255);
      } else {
        doc.setFillColor(248, 250, 252); // slate-50
      }
      doc.rect(marginX, cursorY, contentW, rowHeight, 'F');

      // Bottom row divider
      doc.setDrawColor(226, 232, 240); // slate-200
      doc.setLineWidth(0.15);
      doc.line(marginX, cursorY + rowHeight, marginX + contentW, cursorY + rowHeight);

      // Cell Vertical dividers
      let cx = marginX;
      cols.forEach((col, idx) => {
        if (idx < cols.length - 1) {
          doc.line(cx + col.width, cursorY, cx + col.width, cursorY + rowHeight);
        }
        cx += col.width;
      });

      // Cell Contents
      const textY = cursorY + 4.8;
      let curColX = marginX;

      // 1. Index (#)
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(100, 116, 139);
      doc.text(String(row.index), curColX + cols[0].width / 2, textY, { align: 'center' });
      curColX += cols[0].width;

      // 2. CODE
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.0);
      doc.setTextColor(30, 41, 59);
      doc.text(row.itemCode, curColX + cols[1].width / 2, textY, { align: 'center' });
      curColX += cols[1].width;

      // 3. COMPETITION EVENT
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(15, 23, 42);
      if (wrappedName.length === 1) {
        doc.text(wrappedName[0], curColX + 3, textY);
      } else {
        wrappedName.forEach((line: string, lineIdx: number) => {
          doc.text(line, curColX + 3, cursorY + 4.2 + (lineIdx * 3.8));
        });
      }
      curColX += cols[2].width;

      // 4. DATE
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(51, 65, 85);
      doc.text(row.dateStr, curColX + cols[3].width / 2, textY, { align: 'center' });
      curColX += cols[3].width;

      // 5. TIMING
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(15, 23, 42);
      doc.text(row.timeStr, curColX + cols[4].width / 2, textY, { align: 'center' });

      cursorY += rowHeight;
    });
  }

  // 7. Watermark and Footer Page Numbering across all pages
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
