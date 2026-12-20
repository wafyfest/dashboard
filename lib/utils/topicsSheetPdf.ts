import { jsPDF } from 'jspdf';
import {
  Topic,
  Item,
  College,
  Registration,
  Student,
  getEffectiveStageMode,
  isScreeningEvent,
  isSubmissionEvent
} from '../types/fest';
import { findStudentByIdentifier, getCanonicalChestNo } from './studentIdentity';
import { formatIstDisplay } from './istDate';

export interface TopicSheetRow {
  slNo: number;
  chestNo: string;
  collegeAfflNo: number | null;
  topicText: string;
}

export interface TopicSheetItemGroup {
  item: Item;
  itemCode: string;
  eventName: string;
  eventNameMal: string;
  phaseLabel: string;
  modeLabel: string;
  rows: TopicSheetRow[];
}

export interface GenerateTopicsSheetPdfOptions {
  topics: Topic[];
  items: Item[];
  colleges: College[];
  registrations: Registration[];
  students: Student[];
  minTopicsCount?: number; // strictly > minTopicsCount (default 5 => 6+)
}

let cachedEmblemDataUrl: string | null = null;
let mokokoFontsLoaded = false;

async function ensureMokokoFontsLoaded(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof FontFace === 'undefined') return false;
  if (mokokoFontsLoaded) return true;
  try {
    const [rgFont, bdFont] = await Promise.all([
      new FontFace('MokokoHT', 'url(/fonts/MokokoRg.otf)', { weight: '400' }).load(),
      new FontFace('MokokoHT', 'url(/fonts/MokokoBd.otf)', { weight: '700' }).load(),
    ]);
    document.fonts.add(rgFont);
    document.fonts.add(bdFont);
    mokokoFontsLoaded = true;
    return true;
  } catch {
    return false;
  }
}

function renderMokokoTextImage(
  lines: Array<{ text: string; weight: '400' | '700'; sizePx: number; color: string }>,
  widthMm: number,
  heightMm: number,
  align: 'left' | 'center' = 'left'
): string | null {
  if (typeof document === 'undefined') return null;
  try {
    const pxPerMm = 11.8;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(widthMm * pxPerMm);
    canvas.height = Math.round(heightMm * pxPerMm);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.textBaseline = 'middle';
    ctx.textAlign = align;

    const scale = pxPerMm / 3.78;
    const totalHeight = lines.reduce((sum, l) => sum + l.sizePx * scale * 1.2, 0);
    let y = (canvas.height - totalHeight) / 2;

    for (const line of lines) {
      const fontSize = line.sizePx * scale;
      const lineH = fontSize * 1.2;
      ctx.font = `${line.weight} ${fontSize}px "MokokoHT", "Outfit", sans-serif`;
      ctx.fillStyle = line.color;
      const x = align === 'center' ? canvas.width / 2 : 0;
      ctx.fillText(line.text, x, y + lineH / 2);
      y += lineH;
    }

    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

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

  if (typeof window === 'undefined' && typeof process !== 'undefined' && process.versions?.node) {
    try {
      const nodeRequire = eval('require');
      const fs = nodeRequire('fs');
      const path = nodeRequire('path');
      const emblemPath = path.resolve('public/images/fest-emblem.png');
      if (fs.existsSync(emblemPath)) {
        const b64 = fs.readFileSync(emblemPath).toString('base64');
        cachedEmblemDataUrl = 'data:image/png;base64,' + b64;
        return cachedEmblemDataUrl;
      }
    } catch {
      // ignore
    }
  }

  return '';
}

function hasNonLatinChars(text: string): boolean {
  return /[^\u0000-\u024F\u2000-\u206F]/.test(text);
}

function wrapCanvasTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxW: number
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const w of words) {
      const test = current ? `${current} ${w}` : w;
      if (ctx.measureText(test).width <= maxW) {
        current = test;
      } else {
        if (current) lines.push(current);
        current = w;
      }
    }
    if (current) lines.push(current);
  }
  return lines.length > 0 ? lines : ['—'];
}

function measureUnicodeTopicHeight(
  text: string,
  widthMm: number,
  fontMm = 3.1
): { linesCount: number; minHeightMm: number } {
  if (typeof document === 'undefined') {
    const approxChars = Math.max(18, Math.floor(widthMm / 1.8));
    const lines = Math.max(1, Math.ceil(text.length / approxChars));
    return { linesCount: lines, minHeightMm: lines * 4.4 + 4 };
  }
  const pxPerMm = 11.8;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { linesCount: 1, minHeightMm: 10 };
  }
  const fontPx = Math.round(fontMm * pxPerMm);
  ctx.font = `500 ${fontPx}px "Noto Sans Malayalam", "Nirmala UI", "Kartika", "MokokoHT", sans-serif`;
  const lines = wrapCanvasTextLines(ctx, text, Math.max(20, (widthMm - 1) * pxPerMm));
  const lineHMm = fontMm * 1.4;
  return {
    linesCount: lines.length,
    minHeightMm: Math.max(10, lines.length * lineHMm + 4)
  };
}

function renderUnicodeTopicImage(
  text: string,
  widthMm: number,
  heightMm: number,
  fontMm = 3.1
): string | null {
  if (typeof document === 'undefined') return null;
  try {
    const pxPerMm = 11.8;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(widthMm * pxPerMm);
    canvas.height = Math.round(heightMm * pxPerMm);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#111827';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    const fontPx = Math.round(fontMm * pxPerMm);
    ctx.font = `500 ${fontPx}px "Noto Sans Malayalam", "Nirmala UI", "Kartika", "MokokoHT", sans-serif`;

    const maxW = canvas.width - 4;
    const lines = wrapCanvasTextLines(ctx, text, maxW);
    const lineH = fontPx * 1.38;
    const maxLines = Math.max(1, Math.floor((canvas.height - 4) / lineH));
    const drawLines = lines.slice(0, maxLines);

    const startY = canvas.height / 2 - ((drawLines.length - 1) * lineH) / 2;
    drawLines.forEach((line, idx) => {
      ctx.fillText(line, 2, startY + idx * lineH);
    });

    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

/**
 * Draws the subtle geometric fan-motif corner patterns and bottom wave matching the Hall Ticket A4 paper design.
 */
function drawA4BackgroundDesign(doc: jsPDF): void {
  doc.setDrawColor(203, 210, 217);
  doc.setLineWidth(0.25);
  doc.rect(7, 7, 196, 283);

  const drawFan = (cx: number, cy: number, radius: number, startAngleDeg: number, sweepDeg: number) => {
    doc.setFillColor(230, 233, 237);
    const rays = 5;
    const step = sweepDeg / rays;
    for (let i = 0; i < rays; i++) {
      const a1 = ((startAngleDeg + i * step) * Math.PI) / 180;
      const a2 = ((startAngleDeg + (i + 0.55) * step) * Math.PI) / 180;
      const x1 = cx + Math.cos(a1) * radius;
      const y1 = cy + Math.sin(a1) * radius;
      const x2 = cx + Math.cos(a2) * radius;
      const y2 = cy + Math.sin(a2) * radius;
      doc.triangle(cx, cy, x1, y1, x2, y2, 'F');
    }
  };

  const topRightFans = [
    [152, 16, 7.5, -135, 110],
    [167, 15, 8.0, -130, 115],
    [183, 16, 8.5, -140, 120],
    [196, 17, 7.5, -145, 110],
    [175, 27, 7.5, -135, 115],
    [190, 28, 8.0, -140, 115],
    [197, 39, 7.0, -150, 105],
  ];
  for (const [cx, cy, r, s, sw] of topRightFans) {
    drawFan(cx, cy, r, s, sw);
  }

  const bottomLeftFans = [
    [14, 274, 7.5, -80, 115],
    [26, 277, 8.0, -85, 115],
    [15, 286, 7.5, -75, 105],
    [28, 287, 7.5, -85, 110],
    [40, 287, 7.0, -90, 105],
  ];
  for (const [cx, cy, r, s, sw] of bottomLeftFans) {
    drawFan(cx, cy, r, s, sw);
  }

  doc.setFillColor(232, 235, 239);
  doc.lines(
    [
      [48, -4, 96, -12, 140, -3],
      [25, 4, 42, -3, 56, -9],
      [0, 16],
      [-196, 0],
    ],
    7,
    285,
    [1, 1],
    'F',
    true
  );

  doc.setDrawColor(203, 210, 217);
  doc.setLineWidth(0.25);
  doc.rect(7, 7, 196, 283);
}

/**
 * Groups topics by item_id, filters to items having topics count strictly above `minTopicsCount` (default 5),
 * and resolves registered Chest No(s) for each topic's item + college.
 */
export function buildTopicSheetGroups({
  topics,
  items,
  registrations,
  students,
  minTopicsCount = 5
}: Omit<GenerateTopicsSheetPdfOptions, 'colleges'>): TopicSheetItemGroup[] {
  const itemMap = new Map<number, Item>();
  items.forEach(it => {
    const idNum = Number(it.item_id ?? it.id);
    if (!Number.isNaN(idNum)) itemMap.set(idNum, it);
  });

  // Index registrations by `${itemId}:${collegeAfflNo}`
  const regsByItemAndCollege = new Map<string, Registration[]>();
  for (const r of registrations) {
    const itemId = Number(r.item_id);
    const colAffl = Number(r.college_affl_no);
    if (!itemId || !colAffl) continue;
    const key = `${itemId}:${colAffl}`;
    const list = regsByItemAndCollege.get(key) || [];
    list.push(r);
    regsByItemAndCollege.set(key, list);
  }

  // Group topics by item_id
  const topicsByItem = new Map<number, Topic[]>();
  for (const t of topics) {
    const itemId = Number(t.item_id);
    if (!itemId) continue;
    const list = topicsByItem.get(itemId) || [];
    list.push(t);
    topicsByItem.set(itemId, list);
  }

  const groups: TopicSheetItemGroup[] = [];

  for (const [itemId, itemTopics] of topicsByItem.entries()) {
    if (itemTopics.length <= minTopicsCount) continue;

    const item = itemMap.get(itemId) || itemTopics[0].item;
    const itemCode = item?.item_code || item?.code || `ITM-${itemId}`;
    const eventName = item?.name_eng || item?.name || `Subject #${itemId}`;
    const eventNameMal = item?.name_mal || '';
    const phaseLabel = item?.phase || item?.category || 'General';
    const modeLabel = item
      ? isSubmissionEvent(item)
        ? 'Submission'
        : isScreeningEvent(item)
        ? 'Screening'
        : getEffectiveStageMode(item) === 'onstage'
        ? 'On Stage'
        : 'Off Stage'
      : '—';

    const resolvedRows: TopicSheetRow[] = itemTopics.map(t => {
      const colAffl = t.college_affl_no != null ? Number(t.college_affl_no) : null;
      let chestNo = '—';

      if (colAffl != null && !Number.isNaN(colAffl)) {
        const matchedRegs = regsByItemAndCollege.get(`${itemId}:${colAffl}`) || [];
        const chestSet = new Set<string>();

        for (const r of matchedRegs) {
          const stu = findStudentByIdentifier(students, r.cic_no || r.chest_no, colAffl);
          const resolved = (r.chest_no || (stu ? getCanonicalChestNo(stu) : '') || stu?.chest_no || '').trim();
          if (resolved && resolved !== '—') {
            chestSet.add(resolved);
          }
        }

        if (chestSet.size > 0) {
          chestNo = Array.from(chestSet)
            .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
            .join(', ');
        }
      }

      return {
        slNo: 0,
        chestNo,
        collegeAfflNo: colAffl,
        topicText: (t.topic || '').trim() || '—'
      };
    });

    // Sort by Chest No numerically ascending (unregistered '—' at the end, sorted by college_affl_no)
    resolvedRows.sort((a, b) => {
      const aValid = a.chestNo !== '—' ? 0 : 1;
      const bValid = b.chestNo !== '—' ? 0 : 1;
      if (aValid !== bValid) return aValid - bValid;
      if (aValid === 0) {
        const cmp = a.chestNo.localeCompare(b.chestNo, undefined, { numeric: true, sensitivity: 'base' });
        if (cmp !== 0) return cmp;
      }
      return (a.collegeAfflNo ?? 99999) - (b.collegeAfflNo ?? 99999);
    });

    resolvedRows.forEach((r, idx) => {
      r.slNo = idx + 1;
    });

    groups.push({
      item: item || ({ id: String(itemId), item_id: itemId, item_code: itemCode, name_eng: eventName, name_mal: eventNameMal, phase: phaseLabel, category: phaseLabel, mode: 'offstage', tabulation: true, point_type: 'individual', no_of_participants: 1, l_star: false, em_star: false, is_locked: false } as Item),
      itemCode,
      eventName,
      eventNameMal,
      phaseLabel,
      modeLabel,
      rows: resolvedRows
    });
  }

  groups.sort((a, b) => a.itemCode.localeCompare(b.itemCode, undefined, { numeric: true }));
  return groups;
}

/**
 * Generates a Portrait A4 PDF styled like the official Hall Ticket, with separate page(s)
 * for each item having topics count > 5, columns: Sl.no | Chest no | Topic | Remarks (blank),
 * and stretched row heights for comfortable medium vertical spacing.
 */
export async function generateTopicsSheetPdf({
  topics,
  items,
  colleges,
  registrations,
  students,
  minTopicsCount = 5
}: GenerateTopicsSheetPdfOptions): Promise<{ doc: jsPDF; groupsCount: number; totalRows: number }> {
  void colleges;
  const groups = buildTopicSheetGroups({
    topics,
    items,
    registrations,
    students,
    minTopicsCount
  });

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const [hasMokoko, emblemDataUrl] = await Promise.all([
    ensureMokokoFontsLoaded(),
    getEmblemDataUrl()
  ]);

  const centerX = 105;
  const tableX = 15;
  const tableW = 180;
  const bottomSafeY = 266; // Leaves footer space inside A4 border (y=290)

  // Column widths summing to 180 mm
  const cols = [
    { label: 'Sl.no', width: 16, align: 'center' as const },
    { label: 'Chest no', width: 28, align: 'center' as const },
    { label: 'Topic', width: 96, align: 'left' as const },
    { label: 'Remarks', width: 40, align: 'center' as const },
  ];

  const drawItemPageChrome = (group: TopicSheetItemGroup, isContinuation: boolean): number => {
    drawA4BackgroundDesign(doc);

    // Top Emblem (18x18 mm)
    if (emblemDataUrl) {
      try {
        doc.addImage(emblemDataUrl, 'PNG', 18, 14, 18, 18);
      } catch {
        // ignore
      }
    }

    // Centered Heading matching Hall Ticket
    const headingImg = hasMokoko
      ? renderMokokoTextImage(
          [
            { text: 'Wafy Wafiyya', weight: '700', sizePx: 20, color: '#111827' },
            { text: "State Arts Fest’2026", weight: '400', sizePx: 19, color: '#1F2937' },
          ],
          104,
          18,
          'center'
        )
      : null;

    if (headingImg) {
      doc.addImage(headingImg, 'PNG', 53, 14, 104, 18);
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(17, 24, 39);
      doc.text('Wafy Wafiyya', centerX, 21, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(15);
      doc.setTextColor(31, 41, 55);
      doc.text("State Arts Fest'2026", centerX, 28, { align: 'center' });
    }

    // Organization line
    doc.setFontSize(8);
    doc.setTextColor(17, 24, 39);
    const orgBold = "Wafy Students' Federation ";
    const orgReg = 'Under: Coordination of Islamic Colleges';
    doc.setFont('helvetica', 'bold');
    const wBold = doc.getTextWidth(orgBold);
    doc.setFont('helvetica', 'normal');
    const wReg = doc.getTextWidth(orgReg);
    const startOrgX = centerX - (wBold + wReg) / 2;
    doc.setFont('helvetica', 'bold');
    doc.text(orgBold, startOrgX, 37.5);
    doc.setFont('helvetica', 'normal');
    doc.text(orgReg, startOrgX + wBold, 37.5);

    doc.setDrawColor(130, 136, 144);
    doc.setLineWidth(0.3);
    doc.line(15, 41, 195, 41);

    // Dark Banner Bar (like Hall Ticket Mode Banner)
    const bannerY = 44.5;
    const bannerTitle = isContinuation
      ? 'ITEM TOPICS SHEET (CONTINUED)'
      : 'ITEM TOPICS ALLOCATION SHEET';
    doc.setFillColor(64, 71, 78);
    doc.roundedRect(tableX, bannerY, tableW, 9, 1.8, 1.8, 'F');

    const bannerImg = hasMokoko
      ? renderMokokoTextImage(
          [{ text: bannerTitle, weight: '700', sizePx: 15.5, color: '#FFFFFF' }],
          160,
          7.5,
          'center'
        )
      : null;

    if (bannerImg) {
      doc.addImage(bannerImg, 'PNG', 25, bannerY + 0.8, 160, 7.5);
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(255, 255, 255);
      doc.text(bannerTitle, centerX, bannerY + 5.8, { align: 'center' });
    }

    // Item Metadata Grid (styled like Hall Ticket candidate info table)
    const metaY = 57;
    const metaRowH = 9;
    const labelW = 30;

    doc.setDrawColor(95, 102, 110);
    doc.setLineWidth(0.25);

    // Row 1: EVENT & CODE
    doc.setFillColor(236, 238, 240);
    doc.rect(tableX, metaY, labelW, metaRowH, 'FD');
    doc.setFillColor(255, 255, 255);
    doc.rect(tableX + labelW, metaY, tableW - labelW, metaRowH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(17, 24, 39);
    doc.text('ITEM & CODE', tableX + 3, metaY + 5.8);

    const eventLabel = `${group.eventName.toUpperCase()} (${group.itemCode})`;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(eventLabel, tableX + labelW + 3, metaY + 5.8);

    // Row 2: PHASE / MODE & TOTAL TOPICS
    const row2Y = metaY + metaRowH;
    const leftValW = 84;
    const rightLabelW = 28;
    const rightValW = tableW - labelW - leftValW - rightLabelW; // 38mm

    doc.setFillColor(236, 238, 240);
    doc.rect(tableX, row2Y, labelW, metaRowH, 'FD');
    doc.setFillColor(255, 255, 255);
    doc.rect(tableX + labelW, row2Y, leftValW, metaRowH, 'FD');
    doc.setFillColor(236, 238, 240);
    doc.rect(tableX + labelW + leftValW, row2Y, rightLabelW, metaRowH, 'FD');
    doc.setFillColor(255, 255, 255);
    doc.rect(tableX + labelW + leftValW + rightLabelW, row2Y, rightValW, metaRowH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(17, 24, 39);
    doc.text('CATEGORY', tableX + 3, row2Y + 5.8);
    doc.text(`${group.phaseLabel.toUpperCase()} • ${group.modeLabel.toUpperCase()}`, tableX + labelW + 3, row2Y + 5.8);

    doc.text('TOPICS', tableX + labelW + leftValW + 3, row2Y + 5.8);
    doc.text(`${group.rows.length} Entries`, tableX + labelW + leftValW + rightLabelW + 3, row2Y + 5.8);

    // Table Header Bar
    const tblHeaderY = row2Y + metaRowH + 5; // 80mm
    const tblHeaderH = 9.5;
    doc.setFillColor(64, 71, 78);
    doc.rect(tableX, tblHeaderY, tableW, tblHeaderH, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(255, 255, 255);
    doc.setDrawColor(180, 186, 194);
    doc.setLineWidth(0.25);

    let cx = tableX;
    cols.forEach((col, i) => {
      const tx = col.align === 'center' ? cx + col.width / 2 : cx + 3.5;
      doc.text(col.label, tx, tblHeaderY + 6.2, { align: col.align });
      if (i < cols.length - 1) {
        doc.line(cx + col.width, tblHeaderY + 1.5, cx + col.width, tblHeaderY + tblHeaderH - 1.5);
      }
      cx += col.width;
    });

    return tblHeaderY + tblHeaderH; // ~89.5mm
  };

  if (groups.length === 0) {
    const startY = drawItemPageChrome(
      {
        item: {
          id: '0',
          item_id: 0,
          item_code: 'N/A',
          name_eng: 'No Eligible Items',
          name_mal: '',
          phase: 'All',
          category: 'All',
          mode: 'offstage',
          tabulation: true,
          point_type: 'individual',
          no_of_participants: 1,
          l_star: false,
          em_star: false,
          is_locked: false
        },
        itemCode: 'N/A',
        eventName: 'No Items With > 5 Topics',
        eventNameMal: '',
        phaseLabel: 'All',
        modeLabel: '—',
        rows: []
      },
      false
    );
    doc.setDrawColor(120, 124, 128);
    doc.setLineWidth(0.25);
    doc.rect(tableX, startY, tableW, 18, 'D');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(107, 114, 128);
    doc.text(
      `No items found with more than ${minTopicsCount} configured topics.`,
      centerX,
      startY + 10,
      { align: 'center' }
    );
    return { doc, groupsCount: 0, totalRows: 0 };
  }

  let totalRows = 0;

  groups.forEach((group, groupIdx) => {
    if (groupIdx > 0) {
      doc.addPage();
    }

    totalRows += group.rows.length;
    let cursorY = drawItemPageChrome(group, false);
    const availableBodyH = bottomSafeY - cursorY; // ~176.5mm

    // Stretch row height for medium comfortable spacing (15mm .. 24mm)
    const stretchedBaseRowH = Math.min(
      24,
      Math.max(15, Math.floor((availableBodyH / Math.max(1, group.rows.length)) * 10) / 10)
    );

    const topicColW = cols[2].width;
    const chestColW = cols[1].width;

    group.rows.forEach((row, rowIdx) => {
      const isUnicodeTopic = hasNonLatinChars(row.topicText);
      let minNeededH = stretchedBaseRowH;
      let wrappedTopicLines: string[] = [];

      if (isUnicodeTopic) {
        const measured = measureUnicodeTopicHeight(row.topicText, topicColW - 6, 3.2);
        minNeededH = Math.max(stretchedBaseRowH, measured.minHeightMm);
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.2);
        wrappedTopicLines = doc.splitTextToSize(row.topicText, topicColW - 6);
        const textNeededH = Math.max(1, wrappedTopicLines.length) * 4.3 + 5;
        minNeededH = Math.max(stretchedBaseRowH, textNeededH);
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      const wrappedChestLines: string[] = doc.splitTextToSize(row.chestNo, chestColW - 4);
      const chestNeededH = Math.max(1, wrappedChestLines.length) * 4.2 + 5;
      const rowH = Math.max(minNeededH, chestNeededH);

      if (cursorY + rowH > bottomSafeY) {
        doc.addPage();
        cursorY = drawItemPageChrome(group, true);
      }

      // Subtle alternating tint
      if (rowIdx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(tableX, cursorY, tableW, rowH, 'F');
      } else {
        doc.setFillColor(255, 255, 255);
        doc.rect(tableX, cursorY, tableW, rowH, 'F');
      }

      // Cell borders
      doc.setDrawColor(120, 124, 128);
      doc.setLineWidth(0.22);
      doc.rect(tableX, cursorY, tableW, rowH, 'D');
      let cx = tableX;
      for (let i = 0; i < cols.length - 1; i++) {
        cx += cols[i].width;
        doc.line(cx, cursorY, cx, cursorY + rowH);
      }

      const rowCenterY = cursorY + rowH / 2;

      // 1. Sl.no
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(17, 24, 39);
      doc.text(String(row.slNo), tableX + cols[0].width / 2, rowCenterY, {
        align: 'center',
        baseline: 'middle'
      });

      // 2. Chest no
      const chestX = tableX + cols[0].width;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(wrappedChestLines.length > 1 ? 8.5 : 9.8);
      doc.setTextColor(15, 23, 42);
      if (wrappedChestLines.length === 1) {
        doc.text(wrappedChestLines[0], chestX + cols[1].width / 2, rowCenterY, {
          align: 'center',
          baseline: 'middle'
        });
      } else {
        const chestStartY = cursorY + (rowH - (wrappedChestLines.length - 1) * 4.0) / 2;
        wrappedChestLines.forEach((line, lIdx) => {
          doc.text(line, chestX + cols[1].width / 2, chestStartY + lIdx * 4.0, {
            align: 'center',
            baseline: 'middle'
          });
        });
      }

      // 3. Topic
      const topicX = chestX + cols[1].width;
      if (isUnicodeTopic) {
        const imgData = renderUnicodeTopicImage(row.topicText, topicColW - 5, rowH - 3, 3.2);
        if (imgData) {
          doc.addImage(imgData, 'PNG', topicX + 2.5, cursorY + 1.5, topicColW - 5, rowH - 3);
        } else {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(9);
          doc.setTextColor(17, 24, 39);
          doc.text(row.topicText, topicX + 3, rowCenterY, { baseline: 'middle' });
        }
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.2);
        doc.setTextColor(17, 24, 39);
        if (wrappedTopicLines.length === 1) {
          doc.text(wrappedTopicLines[0], topicX + 3, rowCenterY, { baseline: 'middle' });
        } else {
          const lineH = 4.3;
          const startTopicY = cursorY + (rowH - (wrappedTopicLines.length - 1) * lineH) / 2;
          wrappedTopicLines.forEach((line, lIdx) => {
            doc.text(line, topicX + 3, startTopicY + lIdx * lineH, { baseline: 'middle' });
          });
        }
      }

      // 4. Remarks — intentionally left blank
      cursorY += rowH;
    });
  });

  // Footer across all pages (Hall Ticket style)
  const totalPages = doc.getNumberOfPages();
  const generatedIst = formatIstDisplay(new Date());
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);

    doc.setDrawColor(160, 166, 174);
    doc.setLineWidth(0.2);
    doc.line(tableX, 273, tableX + tableW, 273);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(17, 24, 39);
    doc.text('14TH STATE WAFY FEST COMMITTEE', centerX, 278.5, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(75, 85, 99);
    doc.text(`Generated: ${generatedIst}`, tableX, 284);
    doc.text(`Page ${p} of ${totalPages}`, tableX + tableW, 284, { align: 'right' });
  }

  return { doc, groupsCount: groups.length, totalRows };
}
