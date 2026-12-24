import jsPDF from 'jspdf';
import {
  College,
  Student,
  Volunteer,
  VolunteerCategory,
  formatVolunteerClassLabel,
} from '@/lib/types/fest';

export interface EnrichedVolunteerRow {
  volunteer: Volunteer;
  student?: Student;
  college?: College;
  category?: VolunteerCategory;
  categoryName: string;
  requiresTshirt: boolean;
  classLabel: string;
  phone10: string;
}

function cleanPhone10(raw?: string | null): string {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

function drawFestHeader(
  doc: jsPDF,
  mode: 'category' | 'college',
  totalCount: number
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 12;

  // Festive Gold -> Crimson -> Emerald header strip
  doc.setFillColor(180, 83, 9); // Deep Amber
  doc.roundedRect(margin, 10, pageWidth - margin * 2, 24, 3, 3, 'F');

  doc.setFillColor(245, 158, 11); // Marigold accent bar
  doc.rect(margin, 10, 4, 24, 'F');

  doc.setTextColor(255, 253, 245);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('WAFY STATE ARTS FEST 2026 — VOLUNTEER ROSTER', margin + 8, 19);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const subtitle =
    mode === 'category'
      ? `Grouped by Category • ${totalCount} Volunteers • Tap any phone number to open WhatsApp`
      : `Grouped by College • ${totalCount} Volunteers • Tap any phone number to open WhatsApp`;
  doc.text(subtitle, margin + 8, 26);

  doc.setFontSize(8);
  doc.text(
    `Generated: ${new Date().toLocaleDateString('en-IN')}`,
    pageWidth - margin - 4,
    26,
    { align: 'right' }
  );

  return 40;
}

function drawFooter(doc: jsPDF) {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(120, 113, 108);
    doc.text(
      '14th State Wafy Wafiyya Arts Fest • Official Volunteer Directory',
      12,
      pageHeight - 8
    );
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - 12, pageHeight - 8, {
      align: 'right',
    });
  }
}

export function exportVolunteersPdf(
  rows: EnrichedVolunteerRow[],
  mode: 'category' | 'college'
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 12;
  const usableWidth = pageWidth - margin * 2;

  let y = drawFestHeader(doc, mode, rows.length);

  // Group rows
  const groups = new Map<
    string,
    { title: string; badge: string; showTshirt: boolean; items: EnrichedVolunteerRow[] }
  >();

  for (const r of rows) {
    if (mode === 'category') {
      const key = r.categoryName;
      const existing = groups.get(key) || {
        title: r.categoryName,
        badge: r.requiresTshirt ? 'T-Shirt: Yes' : 'T-Shirt: No',
        showTshirt: r.requiresTshirt,
        items: [],
      };
      existing.items.push(r);
      groups.set(key, existing);
    } else {
      const colName =
        r.college?.short_name || r.college?.name || `College #${r.volunteer.college_affl_no}`;
      const key = `${r.volunteer.college_affl_no}`;
      const existing = groups.get(key) || {
        title: `${colName} (Affl #${r.volunteer.college_affl_no})`,
        badge: '',
        showTshirt: true,
        items: [],
      };
      existing.items.push(r);
      groups.set(key, existing);
    }
  }

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 16) {
      doc.addPage();
      y = 14;
    }
  };

  for (const group of groups.values()) {
    ensureSpace(24);

    // Group Banner
    doc.setFillColor(5, 150, 105); // Emerald 600
    doc.roundedRect(margin, y, usableWidth, 8, 1.5, 1.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(
      `${group.title} (${group.items.length})`,
      margin + 3,
      y + 5.5
    );
    if (group.badge) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(group.badge, pageWidth - margin - 3, y + 5.5, { align: 'right' });
    }
    y += 10;

    // Column definitions (total = 186mm for A4 with 12mm margins)
    const cols =
      mode === 'category'
        ? group.showTshirt
          ? [
              { label: 'Sl', w: 9 },
              { label: 'Student Name', w: 45 },
              { label: 'College', w: 34 },
              { label: 'Class', w: 14 },
              { label: 'Place', w: 39 },
              { label: 'Shirt', w: 13 },
              { label: 'Contact (WhatsApp)', w: 32 },
            ]
          : [
              { label: 'Sl', w: 10 },
              { label: 'Student Name', w: 48 },
              { label: 'College', w: 38 },
              { label: 'Class', w: 15 },
              { label: 'Place', w: 42 },
              { label: 'Contact (WhatsApp)', w: 33 },
            ]
        : [
            { label: 'Sl', w: 9 },
            { label: 'Category', w: 36 },
            { label: 'Student Name', w: 42 },
            { label: 'Class', w: 14 },
            { label: 'Place', w: 38 },
            { label: 'Shirt', w: 13 },
            { label: 'Contact (WhatsApp)', w: 34 },
          ];

    // Table Header
    const drawTableHeader = () => {
      doc.setFillColor(254, 243, 199); // Warm Amber 100
      doc.rect(margin, y, usableWidth, 7, 'F');
      doc.setTextColor(120, 53, 15);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      let x = margin;
      for (const col of cols) {
        doc.text(col.label, x + 1.5, y + 4.8);
        x += col.w;
      }
      y += 7;
    };

    drawTableHeader();

    group.items.forEach((item, idx) => {
      const placeText = item.volunteer.place || '—';
      const studentName = item.student?.name || 'Unknown Student';
      const collegeShort =
        item.college?.short_name ||
        item.college?.name ||
        `#${item.volunteer.college_affl_no}`;
      const shirtText = item.requiresTshirt
        ? item.volunteer.tshirt_size || '—'
        : '—';

      const rowHeight = 7.5;
      if (y + rowHeight > pageHeight - 16) {
        doc.addPage();
        y = 14;
        drawTableHeader();
      }

      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, usableWidth, rowHeight, 'F');
      }

      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y + rowHeight, margin + usableWidth, y + rowHeight);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(30, 41, 59);

      const cells =
        mode === 'category'
          ? group.showTshirt
            ? [
                String(idx + 1),
                studentName,
                collegeShort,
                item.classLabel,
                placeText,
                shirtText,
                item.phone10 || '—',
              ]
            : [
                String(idx + 1),
                studentName,
                collegeShort,
                item.classLabel,
                placeText,
                item.phone10 || '—',
              ]
          : [
              String(idx + 1),
              item.categoryName,
              studentName,
              item.classLabel,
              placeText,
              shirtText,
              item.phone10 || '—',
            ];

      let x = margin;
      cells.forEach((val, cIdx) => {
        const col = cols[cIdx];
        const isLast = cIdx === cells.length - 1;
        const clipped = doc.splitTextToSize(val, col.w - 3)[0] || val;

        if (isLast && item.phone10 && /^\d{10}$/.test(item.phone10)) {
          doc.setTextColor(5, 150, 105);
          doc.setFont('helvetica', 'bold');
          doc.textWithLink(clipped, x + 1.5, y + 5, {
            url: `https://wa.me/91${item.phone10}`,
          });
          doc.setTextColor(30, 41, 59);
          doc.setFont('helvetica', 'normal');
        } else {
          doc.text(clipped, x + 1.5, y + 5);
        }
        x += col.w;
      });

      y += rowHeight;
    });

    y += 5;
  }

  drawFooter(doc);
  const stamp = new Date().toISOString().slice(0, 10);
  doc.save(`Wafy_Volunteers_${mode === 'category' ? 'By_Category' : 'By_College'}_${stamp}.pdf`);
}

export function buildEnrichedVolunteerRows(
  volunteers: Volunteer[],
  studentsById: Map<string, Student>,
  collegesByAffl: Map<number, College>,
  categoriesById: Map<string, VolunteerCategory>
): EnrichedVolunteerRow[] {
  return volunteers.map((v) => {
    const student = studentsById.get(v.student_id) || v.student;
    const college = collegesByAffl.get(Number(v.college_affl_no));
    const category = v.category_id ? categoriesById.get(v.category_id) : undefined;
    const categoryName = category?.name || v.duty_preference || 'General Volunteer';
    const requiresTshirt = category ? category.requires_tshirt : Boolean(v.tshirt_size);
    return {
      volunteer: v,
      student,
      college,
      category,
      categoryName,
      requiresTshirt,
      classLabel: formatVolunteerClassLabel(student?.class),
      phone10: cleanPhone10(v.phone),
    };
  });
}
