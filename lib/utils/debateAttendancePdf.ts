import { jsPDF } from 'jspdf';
import { Item } from '../types/fest';

export interface DebateAttendancePdfRow {
  eventName: string;
  chestNo: string;
  studentName: string;
  collegeName?: string;
  roundLabel: string;
  codeLetter?: string | null;
}

let cachedFestLogoDataUrl: string | null = null;
let cachedFestLogoRatio = 2.6;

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
      // ignore logo fetch failure
    }
  }
  return { dataUrl: '', aspectRatio: cachedFestLogoRatio };
}

function renderDebateAttendanceIntoDoc(
  doc: jsPDF,
  item: Pick<Item, 'item_id' | 'item_code' | 'code' | 'name_eng' | 'name' | 'phase'>,
  rows: DebateAttendancePdfRow[],
  logo: { dataUrl: string; aspectRatio: number },
  headerTitle: string = 'Onstage Screening'
): void {
  const pageW = 210;
  const pageH = 297;
  const marginX = 10;
  const contentW = pageW - marginX * 2; // 190mm

  const phaseLabel = String(item.phase || 'GENERAL').toUpperCase();
  const eventNameLabel = String(item.name_eng || item.name || `ITEM #${item.item_id}`).toUpperCase();
  const itemCodeLabel = String(item.item_code || item.code || `ITM-${item.item_id}`).toUpperCase();

  const fitText = (text: string, maxWidth: number) => {
    if (doc.getTextWidth(text) <= maxWidth) return text;
    let truncated = text;
    while (truncated.length > 3 && doc.getTextWidth(`${truncated}…`) > maxWidth) {
      truncated = truncated.slice(0, -1);
    }
    return `${truncated}…`;
  };

  const drawHeader = (roundLabel?: string) => {
    if (logo.dataUrl) {
      try {
        const targetH = 19;
        const targetW = Math.min(80, logo.aspectRatio * targetH);
        doc.addImage(logo.dataUrl, 'PNG', marginX, 16, targetW, targetH);
      } catch {
        // ignore
      }
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(0, 0, 0);
      doc.text('Wafy Wafiyya State Arts Fest 2026', marginX, 25);
    }

    // Top-right bordered title box
    const boxW = 62;
    const boxH = 16;
    const boxX = pageW - marginX - boxW;
    const boxY = 17.5;
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.35);
    doc.rect(boxX, boxY, boxW, boxH);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(0, 0, 0);
    doc.text(headerTitle, boxX + 3, boxY + 6.5);
    doc.text(
      roundLabel ? `Attendance Sheet - ${roundLabel}` : 'Attendance Sheet',
      boxX + 3,
      boxY + 12.5
    );

    // 3-column metadata bar: PHASE | EVENT NAME | EVENT CODE
    const metaY = 40;
    const metaH = 8.5;
    const c1W = contentW * 0.30;
    const c2W = contentW * 0.44;
    const c3W = contentW * 0.26;

    doc.setFillColor(217, 217, 217);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.35);
    doc.rect(marginX, metaY, c1W, metaH, 'FD');
    doc.rect(marginX + c1W, metaY, c2W, metaH, 'FD');
    doc.rect(marginX + c1W + c2W, metaY, c3W, metaH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(0, 0, 0);
    doc.text(fitText(phaseLabel, c1W - 4), marginX + c1W / 2, metaY + 5.7, { align: 'center' });
    doc.text(fitText(eventNameLabel, c2W - 4), marginX + c1W + c2W / 2, metaY + 5.7, { align: 'center' });
    doc.text(fitText(itemCodeLabel, c3W - 4), marginX + c1W + c2W + c3W / 2, metaY + 5.7, { align: 'center' });
  };

  // Columns: SL NO | CHEST NO | NAME | COLLEGE | CODE LETTER | SIGN (total 190mm)
  const cols = [
    { label: 'SL NO', width: 12 },
    { label: 'CHEST NO', width: 20 },
    { label: 'NAME', width: 50 },
    { label: 'COLLEGE', width: 58 },
    { label: 'CODE LETTER', width: 22 },
    { label: 'SIGN', width: 28 },
  ];
  const headerH = 9.5;

  const drawTableHeader = (currY: number) => {
    doc.setFillColor(217, 217, 217);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.35);

    let x = marginX;
    for (const col of cols) {
      doc.rect(x, currY, col.width, headerH, 'FD');
      x += col.width;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(0, 0, 0);
    x = marginX;
    for (const col of cols) {
      doc.text(col.label, x + col.width / 2, currY + 6.0, { align: 'center' });
      x += col.width;
    }
    return currY + headerH;
  };

  drawHeader(rows[0]?.roundLabel);
  let y = drawTableHeader(54);

  if (rows.length === 0) {
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.3);
    doc.rect(marginX, y, contentW, 12);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9.5);
    doc.setTextColor(120, 120, 120);
    doc.text('No participants found for this event.', marginX + contentW / 2, y + 7.2, { align: 'center' });
    return;
  }

  const rowH = 10.5;
  // Group rows by roundLabel so each round starts on its own page
  const roundGroups: DebateAttendancePdfRow[][] = [];
  const groupMap = new Map<string, DebateAttendancePdfRow[]>();
  for (const row of rows) {
    const key = row.roundLabel || 'Group A';
    let list = groupMap.get(key);
    if (!list) {
      list = [];
      groupMap.set(key, list);
      roundGroups.push(list);
    }
    list.push(row);
  }

  roundGroups.forEach((groupRows, groupIdx) => {
    const currentRoundLabel = groupRows[0]?.roundLabel;
    if (groupIdx > 0) {
      doc.addPage();
      drawHeader(currentRoundLabel);
      y = drawTableHeader(54);
    }

    groupRows.forEach((row, idx) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      const wrappedName: string[] = doc.splitTextToSize(row.studentName, cols[2].width - 4);
      const wrappedCollege: string[] = doc.splitTextToSize(row.collegeName || '', cols[3].width - 4);
      const maxLines = Math.max(wrappedName.length, wrappedCollege.length, 1);
      const dynRowH = Math.max(rowH, maxLines * 4.0 + 4);

      if (y + dynRowH > pageH - 18) {
        doc.addPage();
        drawHeader(currentRoundLabel);
        y = drawTableHeader(54);
      }

      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.3);
      let x = marginX;
      for (const col of cols) {
        doc.rect(x, y, col.width, dynRowH);
        x += col.width;
      }

      const midY = y + dynRowH / 2 + 1.2;
      doc.setTextColor(0, 0, 0);

      // 1. SL NO
      x = marginX;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(`${idx + 1}.`, x + cols[0].width / 2, midY, { align: 'center' });
      x += cols[0].width;

      // 2. CHEST NO
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text(row.chestNo, x + cols[1].width / 2, midY, { align: 'center' });
      x += cols[1].width;

      // 3. NAME (wrapped)
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      const nameStartY = y + (dynRowH - (wrappedName.length - 1) * 4.0) / 2 + 1.1;
      doc.text(wrappedName, x + 2, nameStartY);
      x += cols[2].width;

      // 4. COLLEGE (wrapped)
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      const colStartY = y + (dynRowH - (wrappedCollege.length - 1) * 4.0) / 2 + 1.1;
      doc.text(wrappedCollege, x + 2, colStartY);
      x += cols[3].width;

      // 5. CODE LETTER (pre-filled if assigned, otherwise blank box for manual entry)
      if (row.codeLetter) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.text(String(row.codeLetter).trim().toUpperCase(), x + cols[4].width / 2, midY, { align: 'center' });
      }
      x += cols[4].width;

      // 6. SIGN (always blank for signature)
      y += dynRowH;
    });
  });
}

export function buildDebateAttendancePdfDoc(
  item: Pick<Item, 'item_id' | 'item_code' | 'code' | 'name_eng' | 'name' | 'phase'>,
  rows: DebateAttendancePdfRow[],
  logo: { dataUrl: string; aspectRatio: number },
  headerTitle: string = 'Onstage Screening'
): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  renderDebateAttendanceIntoDoc(doc, item, rows, logo, headerTitle);
  return doc;
}

export async function generateOnStageAttendancePdfDoc(
  item: Pick<Item, 'item_id' | 'item_code' | 'code' | 'name_eng' | 'name' | 'phase'>,
  rows: DebateAttendancePdfRow[],
  headerTitle: string = 'Onstage Event'
): Promise<jsPDF> {
  const logo = await getFestLogo();
  return buildDebateAttendancePdfDoc(item, rows, logo, headerTitle);
}

export async function generateCombinedOnStageAttendancePdfDoc(
  sections: Array<{
    item: Pick<Item, 'item_id' | 'item_code' | 'code' | 'name_eng' | 'name' | 'phase'>;
    rows: DebateAttendancePdfRow[];
  }>,
  headerTitle: string = 'Onstage Event'
): Promise<jsPDF> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  const logo = await getFestLogo();
  sections.forEach((section, idx) => {
    if (idx > 0) doc.addPage();
    renderDebateAttendanceIntoDoc(doc, section.item, section.rows, logo, headerTitle);
  });
  return doc;
}

export async function downloadDebateAttendancePdf(
  item: Pick<Item, 'item_id' | 'item_code' | 'code' | 'name_eng' | 'name' | 'phase'>,
  rows: DebateAttendancePdfRow[],
  filename?: string
): Promise<void> {
  const logo = await getFestLogo();
  const doc = buildDebateAttendancePdfDoc(item, rows, logo);
  const code = String(item.item_code || item.code || `ITM-${item.item_id}`).toUpperCase();
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
  doc.save(filename || `Event_${code}_Roster_${stamp}.pdf`);
}
