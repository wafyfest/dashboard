import { jsPDF } from 'jspdf';
import { College, Item, Registration, Student } from '../types/fest';
import { findStudentByIdentifier, getCanonicalChestNo } from './studentIdentity';

export interface AttendanceSheetOptions {
  college: College;
  registrations: Registration[];
  students: Student[];
  items: Item[];
}

interface AttendanceRow {
  chestNo: string;
  studentName: string;
  eventName: string;
  phaseBucket: 'Foundation' | 'Thamheediya' | 'Aliya' | 'General';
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

function resolvePhaseBucket(rawPhase?: string | null): AttendanceRow['phaseBucket'] {
  const p = (rawPhase || '').toLowerCase().trim();
  if (p.includes('foundation')) return 'Foundation';
  if (p.includes('thamheed')) return 'Thamheediya';
  if (p.includes('aliya') || p === 'pg') return 'Aliya';
  return 'General';
}

function isOffstageItem(item?: Item | null, reg?: Registration): boolean {
  const m = (item?.mode || reg?.item?.mode || (reg as any)?.mode || '').toLowerCase().trim();
  return m !== 'onstage' && m !== 'on_stage' && m !== 'on stage';
}

export async function generateCollegeAttendanceSheetPdf({
  college,
  registrations,
  students,
  items,
}: AttendanceSheetOptions): Promise<jsPDF> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 12;
  const marginTop = 14;
  const marginBottom = 14;
  const contentW = pageWidth - marginX * 2; // 186 mm
  const maxY = pageHeight - marginBottom; // 283 mm

  const emblemDataUrl = await getEmblemDataUrl();

  // 1. Top Header — Page 1 ONLY
  if (emblemDataUrl) {
    try {
      doc.addImage(emblemDataUrl, 'PNG', marginX, 12, 16, 16);
    } catch {
      // ignore
    }
  }

  const textX = emblemDataUrl ? marginX + 20 : marginX;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(17, 24, 39);
  doc.text('Wafy Fest Attendance Sheet', textX, 18.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(55, 65, 81);
  const subheading = `${college.affl_no} - ${college.name}`;
  const wrappedSub = doc.splitTextToSize(subheading, contentW - (textX - marginX));
  doc.text(wrappedSub.slice(0, 2), textX, 24.5);

  const headerBottomY = wrappedSub.length > 1 ? 33 : 30.5;
  doc.setDrawColor(156, 163, 175);
  doc.setLineWidth(0.3);
  doc.line(marginX, headerBottomY, marginX + contentW, headerBottomY);

  // 2. Build Off-Stage Rows grouped by Phase
  const itemMap = new Map<number, Item>(items.map((i) => [Number(i.item_id), i]));
  const collegeRegs = registrations.filter(
    (r) => Number(r.college_affl_no) === Number(college.affl_no)
  );

  const rawRows: AttendanceRow[] = [];
  const seenKeys = new Set<string>();

  for (const reg of collegeRegs) {
    const item = itemMap.get(Number(reg.item_id)) || reg.item;
    if (!isOffstageItem(item, reg)) continue;

    const eventLabel = item?.item_code
      ? `${item.item_code} - ${item.name_eng || `Event #${reg.item_id}`}`
      : item?.name_eng || `Event #${reg.item_id}`;

    const participants =
      Array.isArray(reg.participants) && reg.participants.length > 0 ? reg.participants : null;

    if (participants) {
      for (const p of participants) {
        const stu =
          findStudentByIdentifier(students, p.cic_no || p.chest_no || p.id, college.affl_no) || p;
        const chest = getCanonicalChestNo(stu) || p.chest_no || reg.chest_no || '—';
        const name = (stu.name || stu.full_name || 'Participant').trim();
        const dedupKey = `${reg.item_id}:${chest}:${name}`.toUpperCase();
        if (seenKeys.has(dedupKey)) continue;
        seenKeys.add(dedupKey);

        rawRows.push({
          chestNo: String(chest),
          studentName: name,
          eventName: eventLabel,
          phaseBucket: resolvePhaseBucket(stu.phase || stu.category || item?.category),
        });
      }
    } else {
      const stu =
        reg.student ||
        findStudentByIdentifier(students, reg.cic_no || reg.chest_no, college.affl_no);
      const chest = (stu ? getCanonicalChestNo(stu) : '') || reg.chest_no || '—';
      const name = (stu?.name || stu?.full_name || `Chest #${chest}`).trim();
      const dedupKey = `${reg.item_id}:${chest}:${name}`.toUpperCase();
      if (seenKeys.has(dedupKey)) continue;
      seenKeys.add(dedupKey);

      rawRows.push({
        chestNo: String(chest),
        studentName: name,
        eventName: eventLabel,
        phaseBucket: resolvePhaseBucket(stu?.phase || stu?.category || item?.category),
      });
    }
  }

  const sectionsOrder: Array<AttendanceRow['phaseBucket']> = [
    'Foundation',
    'Thamheediya',
    'Aliya',
    'General',
  ];

  // Table columns (total = 186 mm)
  const cols = [
    { label: 'Sl No', width: 12, align: 'center' as const },
    { label: 'Chest No', width: 22, align: 'center' as const },
    { label: 'Name', width: 44, align: 'left' as const },
    { label: 'Event Name', width: 48, align: 'left' as const },
    { label: 'Sign', width: 36, align: 'center' as const },
    { label: 'Additional Sheet', width: 24, align: 'center' as const },
  ];

  const colHeaderH = 8.5;
  const rowH = 12; // Generous height for physical signature

  const drawTableHeader = (yPos: number) => {
    doc.setFillColor(55, 65, 81);
    doc.rect(marginX, yPos, contentW, colHeaderH, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(255, 255, 255);
    doc.setDrawColor(156, 163, 175);
    doc.setLineWidth(0.2);

    let cx = marginX;
    cols.forEach((col, idx) => {
      doc.text(col.label, cx + col.width / 2, yPos + 5.6, { align: 'center' });
      if (idx < cols.length - 1) {
        doc.line(cx + col.width, yPos + 1.2, cx + col.width, yPos + colHeaderH - 1.2);
      }
      cx += col.width;
    });
  };

  let cursorY = headerBottomY + 6;
  let hasAnyRows = false;

  for (const sectionName of sectionsOrder) {
    const sectionRows = rawRows
      .filter((r) => r.phaseBucket === sectionName)
      .sort((a, b) => {
        const chestCmp = a.chestNo.localeCompare(b.chestNo, undefined, { numeric: true });
        return chestCmp !== 0 ? chestCmp : a.eventName.localeCompare(b.eventName);
      });

    if (sectionRows.length === 0) continue;
    hasAnyRows = true;

    // Ensure enough room for section title + header + at least 1 row
    if (cursorY + 7 + colHeaderH + rowH > maxY) {
      doc.addPage();
      cursorY = marginTop;
    }

    // Section Heading
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(17, 24, 39);
    doc.text(`${sectionName.toUpperCase()} (${sectionRows.length})`, marginX, cursorY + 4.5);
    cursorY += 6.5;

    drawTableHeader(cursorY);
    cursorY += colHeaderH;

    sectionRows.forEach((row, idx) => {
      if (cursorY + rowH > maxY) {
        doc.addPage();
        cursorY = marginTop;
        drawTableHeader(cursorY);
        cursorY += colHeaderH;
      }

      // Alternating subtle row tint
      if (idx % 2 === 1) {
        doc.setFillColor(249, 250, 251);
        doc.rect(marginX, cursorY, contentW, rowH, 'F');
      }

      // Row borders
      doc.setDrawColor(156, 163, 175);
      doc.setLineWidth(0.2);
      doc.rect(marginX, cursorY, contentW, rowH, 'D');
      let cx = marginX;
      for (let c = 0; c < cols.length - 1; c++) {
        cx += cols[c].width;
        doc.line(cx, cursorY, cx, cursorY + rowH);
      }

      // Cell text
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(17, 24, 39);

      const textBaseline = cursorY + 7.2;

      // Sl No
      doc.setFont('helvetica', 'bold');
      doc.text(String(idx + 1), marginX + cols[0].width / 2, textBaseline, { align: 'center' });

      // Chest No
      const chestX = marginX + cols[0].width;
      doc.text(row.chestNo, chestX + cols[1].width / 2, textBaseline, { align: 'center' });

      // Name
      doc.setFont('helvetica', 'normal');
      const nameX = chestX + cols[1].width;
      const wrappedName = doc.splitTextToSize(row.studentName.toUpperCase(), cols[2].width - 4);
      const nameY = wrappedName.length > 1 ? cursorY + 4.8 : textBaseline;
      doc.text(wrappedName.slice(0, 2), nameX + 2, nameY);

      // Event Name
      const evtX = nameX + cols[2].width;
      const wrappedEvt = doc.splitTextToSize(row.eventName, cols[3].width - 4);
      const evtY = wrappedEvt.length > 1 ? cursorY + 4.8 : textBaseline;
      doc.text(wrappedEvt.slice(0, 2), evtX + 2, evtY);

      // Sign & Additional Sheet columns left blank for physical signatures/entries
      cursorY += rowH;
    });

    cursorY += 8; // Gap between Foundation, Thamheediya, Aliya tables
  }

  if (!hasAnyRows) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(107, 114, 128);
    doc.text('No off-stage registrations found for this college.', marginX, cursorY + 8);
  }

  return doc;
}
