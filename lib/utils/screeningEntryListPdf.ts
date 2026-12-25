import { jsPDF } from 'jspdf';
import {
  Item,
  Registration,
  Student,
  SubmissionEntry,
  isScreeningEvent,
  isSpecialGroupEvent
} from '../types/fest';
import { findStudentByIdentifier, getCanonicalChestNo } from './studentIdentity';

export interface ScreeningEntryPdfRow {
  chestNo: string;
  link: string;
  hasLink: boolean;
}

export interface ScreeningEntryListSection {
  item: Item;
  rows: ScreeningEntryPdfRow[];
  titleLines?: [string, string];
}

let cachedFestLogoDataUrl: string | null = null;
let cachedFestLogoRatio = 2.6; // fallback aspect ratio (w/h)

async function getFestLogo(): Promise<{ dataUrl: string; aspectRatio: number }> {
  if (cachedFestLogoDataUrl) {
    return { dataUrl: cachedFestLogoDataUrl, aspectRatio: cachedFestLogoRatio };
  }
  if (typeof window !== 'undefined') {
    try {
      const res = await fetch('/images/fest-logo.png');
      if (res.ok) {
        const blob = await res.blob();
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
        const aspectRatio = await new Promise<number>(resolve => {
          const img = new Image();
          img.onload = () => {
            if (img.naturalWidth > 0 && img.naturalHeight > 0) {
              resolve(img.naturalWidth / img.naturalHeight);
            } else {
              resolve(2.6);
            }
          };
          img.onerror = () => resolve(2.6);
          img.src = dataUrl;
        });
        cachedFestLogoDataUrl = dataUrl;
        cachedFestLogoRatio = aspectRatio;
        return { dataUrl, aspectRatio };
      }
    } catch {
      // ignore logo fetch failure and render header without image
    }
  }
  return { dataUrl: '', aspectRatio: cachedFestLogoRatio };
}

function compareChestNumbers(a: string, b: string): number {
  const numA = Number(a);
  const numB = Number(b);
  const aIsNum = Number.isFinite(numA) && /^\d+$/.test(a.trim());
  const bIsNum = Number.isFinite(numB) && /^\d+$/.test(b.trim());
  if (aIsNum && bIsNum) return numA - numB;
  if (aIsNum) return -1;
  if (bIsNum) return 1;
  return a.localeCompare(b);
}

/**
 * Builds deduplicated, chest-number-sorted screening/submission entry rows for a single event.
 * Group events are deduplicated per college team (one entry per college_affl_no).
 */
export function buildScreeningEntryRows(
  item: Item,
  registrations: Registration[],
  submissions: SubmissionEntry[],
  students: Student[]
): ScreeningEntryPdfRow[] {
  const itemId = Number(item.item_id ?? item.id);
  const eventRegs = registrations.filter(r => Number(r.item_id) === itemId);
  const eventSubs = submissions.filter(s => Number(s.item_id) === itemId);

  const isGroup =
    item.point_type === 'group' || item.item_type === 'Group' || isSpecialGroupEvent(item);
  const rows: ScreeningEntryPdfRow[] = [];

  if (isGroup) {
    const byCollege = new Map<number, Registration[]>();
    eventRegs.forEach(reg => {
      const affl = Number(reg.college_affl_no);
      const list = byCollege.get(affl) || [];
      list.push(reg);
      byCollege.set(affl, list);
    });

    byCollege.forEach((colRegs, affl) => {
      const sub = eventSubs.find(s => Number(s.college_affl_no) === affl);
      let chestNo = sub?.chest_no ? String(sub.chest_no).trim() : '';

      if (!chestNo || chestNo === '—') {
        const firstReg = colRegs[0];
        const stu = findStudentByIdentifier(students, firstReg?.cic_no || firstReg?.chest_no, affl);
        const canonical = getCanonicalChestNo(stu);
        chestNo =
          (firstReg?.chest_no && firstReg.chest_no !== '—' ? String(firstReg.chest_no).trim() : '') ||
          (canonical !== '—' ? canonical : '') ||
          `COL-${affl}`;
      }

      const rawUrl = sub?.file_url ? String(sub.file_url).trim() : '';
      rows.push({
        chestNo,
        link: rawUrl || 'Not Submitted',
        hasLink: Boolean(rawUrl)
      });
    });
  } else {
    const matchedSubIds = new Set<string>();
    eventRegs.forEach(reg => {
      const affl = Number(reg.college_affl_no);
      const stu = findStudentByIdentifier(students, reg.cic_no || reg.chest_no, affl);
      const canonical = getCanonicalChestNo(stu);
      const regChest = reg.chest_no && reg.chest_no !== '—' ? String(reg.chest_no).trim() : '';
      const candidateChest = regChest || (canonical !== '—' ? canonical : '');

      const sub =
        (candidateChest
          ? eventSubs.find(
              s => String(s.chest_no || '').trim().toUpperCase() === candidateChest.toUpperCase()
            )
          : undefined) ??
        eventSubs.find(
          s =>
            Number(s.college_affl_no) === affl &&
            (!s.chest_no || String(s.chest_no).trim() === '' || String(s.chest_no).trim() === '—')
        );

      if (sub?.id) matchedSubIds.add(String(sub.id));

      const subChest = sub?.chest_no && sub.chest_no !== '—' ? String(sub.chest_no).trim() : '';
      const chestNo = candidateChest || subChest || `COL-${affl}`;
      const rawUrl = sub?.file_url ? String(sub.file_url).trim() : '';

      rows.push({
        chestNo,
        link: rawUrl || 'Not Submitted',
        hasLink: Boolean(rawUrl)
      });
    });

    // Include any submitted entries that didn't match a registration row
    eventSubs.forEach(sub => {
      if (sub.id && matchedSubIds.has(String(sub.id))) return;
      const rawUrl = sub.file_url ? String(sub.file_url).trim() : '';
      if (!rawUrl) return;
      const subChest = sub.chest_no && sub.chest_no !== '—' ? String(sub.chest_no).trim() : '';
      const chestNo = subChest || `COL-${sub.college_affl_no}`;
      rows.push({
        chestNo,
        link: rawUrl,
        hasLink: true
      });
    });
  }

  rows.sort((a, b) => compareChestNumbers(a.chestNo, b.chestNo));
  return rows;
}

function getDefaultTitleLines(item: Item): [string, string] {
  if (isScreeningEvent(item) || item.is_screening) {
    return ['Onstage Screening', 'Entry List'];
  }
  return ['Pre-Fest Submission', 'Entry List'];
}

function renderSectionIntoDoc(
  doc: jsPDF,
  section: ScreeningEntryListSection,
  logo: { dataUrl: string; aspectRatio: number }
): void {
  const pageW = 210;
  const pageH = 297;
  const marginX = 25;
  const contentW = pageW - marginX * 2; // 160mm

  const { item, rows } = section;
  const titleLines = section.titleLines ?? getDefaultTitleLines(item);
  const phaseLabel = String(item.phase || 'GENERAL').toUpperCase();
  const eventNameLabel = String(item.name_eng || item.name || `ITEM #${item.item_id}`).toUpperCase();
  const itemCodeLabel = String(item.item_code || item.code || `ITM-${item.item_id}`).toUpperCase();

  const drawHeader = () => {
    if (logo.dataUrl) {
      try {
        const targetH = 19;
        const targetW = Math.min(80, logo.aspectRatio * targetH);
        doc.addImage(logo.dataUrl, 'PNG', marginX, 18, targetW, targetH);
      } catch {
        // ignore image draw errors
      }
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(0, 0, 0);
      doc.text('Wafy Wafiyya State Arts Fest 2026', marginX, 27);
    }

    // Top-right bordered title box
    const boxW = 54;
    const boxH = 16;
    const boxX = pageW - marginX - boxW;
    const boxY = 19.5;
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.35);
    doc.rect(boxX, boxY, boxW, boxH);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(0, 0, 0);
    doc.text(titleLines[0], boxX + 3, boxY + 6.5);
    doc.text(titleLines[1], boxX + 3, boxY + 12.5);

    // 3-column metadata bar: PHASE | EVENT NAME | EVENT CODE
    const metaY = 42;
    const metaH = 8.5;
    const c1W = contentW * 0.31;
    const c2W = contentW * 0.41;
    const c3W = contentW * 0.28;

    doc.setFillColor(217, 217, 217);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.35);
    doc.rect(marginX, metaY, c1W, metaH, 'FD');
    doc.rect(marginX + c1W, metaY, c2W, metaH, 'FD');
    doc.rect(marginX + c1W + c2W, metaY, c3W, metaH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(0, 0, 0);

    const fitText = (text: string, maxWidth: number) => {
      if (doc.getTextWidth(text) <= maxWidth) return text;
      let truncated = text;
      while (truncated.length > 3 && doc.getTextWidth(`${truncated}…`) > maxWidth) {
        truncated = truncated.slice(0, -1);
      }
      return `${truncated}…`;
    };

    doc.text(fitText(phaseLabel, c1W - 4), marginX + c1W / 2, metaY + 5.7, { align: 'center' });
    doc.text(fitText(eventNameLabel, c2W - 4), marginX + c1W + c2W / 2, metaY + 5.7, { align: 'center' });
    doc.text(fitText(itemCodeLabel, c3W - 4), marginX + c1W + c2W + c3W / 2, metaY + 5.7, { align: 'center' });
  };

  const col1W = 20; // SI NO
  const col2W = 26; // CHEST NO
  const col3W = contentW - col1W - col2W; // ENTRY LINK (114mm)
  const headerH = 9.5;

  const drawTableHeader = (currY: number) => {
    doc.setFillColor(217, 217, 217);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.35);
    doc.rect(marginX, currY, col1W, headerH, 'FD');
    doc.rect(marginX + col1W, currY, col2W, headerH, 'FD');
    doc.rect(marginX + col1W + col2W, currY, col3W, headerH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(0, 0, 0);
    doc.text('SI NO', marginX + col1W / 2, currY + 6.2, { align: 'center' });
    doc.text('CHEST NO', marginX + col1W + col2W / 2, currY + 6.2, { align: 'center' });
    doc.text('ENTRY LINK', marginX + col1W + col2W + col3W / 2, currY + 6.2, { align: 'center' });
    return currY + headerH;
  };

  drawHeader();
  let y = drawTableHeader(60);

  if (rows.length === 0) {
    const emptyH = 12;
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.3);
    doc.rect(marginX, y, contentW, emptyH);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9.5);
    doc.setTextColor(120, 120, 120);
    doc.text('No registered entries found for this event.', marginX + contentW / 2, y + 7.2, { align: 'center' });
    return;
  }

  const wrapUnbrokenToken = (text: string, maxWidth: number): string[] => {
    if (!text) return [''];
    if (doc.getTextWidth(text) <= maxWidth) return [text];

    const wrapped: string[] = [];
    let current = '';
    for (const ch of text) {
      const candidate = current + ch;
      if (doc.getTextWidth(candidate) <= maxWidth || current.length === 0) {
        current = candidate;
      } else {
        wrapped.push(current);
        current = ch;
      }
    }
    if (current) wrapped.push(current);
    return wrapped;
  };

  const wrapLinkText = (text: string, maxWidth: number): string[] => {
    const paragraphs = text.split(/\r?\n/);
    const lines: string[] = [];
    for (const para of paragraphs) {
      const splitLines = doc.splitTextToSize(para, maxWidth) as string[];
      for (const line of splitLines) {
        if (doc.getTextWidth(line) <= maxWidth) {
          lines.push(line);
        } else {
          lines.push(...wrapUnbrokenToken(line, maxWidth));
        }
      }
    }
    return lines.length > 0 ? lines : [''];
  };

  const baseRowH = 9.5;
  const lineH = 4.2;
  rows.forEach((row, idx) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const wrappedLink = row.hasLink ? wrapLinkText(row.link.trim(), col3W - 6) : ['Not Submitted'];
    const rowH = Math.max(baseRowH, wrappedLink.length * lineH + 4);

    if (y + rowH > pageH - 20) {
      doc.addPage();
      drawHeader();
      y = drawTableHeader(60);
    }

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.3);
    doc.rect(marginX, y, col1W, rowH);
    doc.rect(marginX + col1W, y, col2W, rowH);
    doc.rect(marginX + col1W + col2W, y, col3W, rowH);

    // SI NO
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(0, 0, 0);
    doc.text(`${idx + 1}.`, marginX + col1W / 2, y + rowH / 2 + 1.2, { align: 'center' });

    // CHEST NO
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(row.chestNo, marginX + col1W + col2W / 2, y + rowH / 2 + 1.2, { align: 'center' });

    // ENTRY LINK
    if (row.hasLink) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(29, 78, 216);
      const totalTextH = wrappedLink.length * lineH;
      const firstLineY = y + (rowH - totalTextH) / 2 + lineH / 2;
      wrappedLink.forEach((line, lineIdx) => {
        doc.text(line, marginX + col1W + col2W + 3, firstLineY + lineIdx * lineH, {
          baseline: 'middle',
        });
      });
      const firstUrl = row.link.match(/https?:\/\/[^\s]+/)?.[0] || row.link;
      doc.link(marginX + col1W + col2W, y, col3W, rowH, { url: firstUrl });
    } else {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8.5);
      doc.setTextColor(120, 120, 120);
      doc.text('Not Submitted', marginX + col1W + col2W + 3, y + rowH / 2 + 1.1);
    }

    y += rowH;
  });
}

/**
 * Generates an A4 Onstage Screening Entry List PDF for a single event.
 */
export async function generateScreeningEntryListPdf(
  section: ScreeningEntryListSection
): Promise<jsPDF> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });
  const logo = await getFestLogo();
  renderSectionIntoDoc(doc, section, logo);
  return doc;
}

/**
 * Generates a single multi-page A4 PDF containing one section per event.
 */
export async function generateCombinedScreeningEntryListPdf(
  sections: ScreeningEntryListSection[]
): Promise<jsPDF> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });
  const logo = await getFestLogo();
  sections.forEach((section, idx) => {
    if (idx > 0) doc.addPage();
    renderSectionIntoDoc(doc, section, logo);
  });
  return doc;
}
