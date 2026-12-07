import { jsPDF } from 'jspdf';
import { Appeal } from '../types/fest';
import { formatIstDisplay } from './istDate';

export interface GenerateAppealsPdfOptions {
  appeals: Appeal[];
  festTitle?: string;
  filterLabel?: string;
}

let cachedEmblemDataUrl: string | null = null;
let mokokoFontsLoaded = false;

/**
 * Loads Mokoko OpenType fonts into the browser FontFaceSet for crisp heading/banner rendering.
 * Falls back gracefully to Helvetica if fonts fail to load or in non-browser environments.
 */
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

/**
 * Renders high-DPI (3x) transparent canvas text using Mokoko font for headings/banners
 * (matching admitCardPdf.ts).
 */
function renderMokokoTextImage(
  lines: Array<{ text: string; weight: '400' | '700'; sizePx: number; color: string }>,
  widthMm: number,
  heightMm: number,
  align: 'left' | 'center' = 'left'
): string | null {
  if (typeof document === 'undefined') return null;
  try {
    const pxPerMm = 11.8; // ~300 DPI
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
      // ignore if emblem fails to load
    }
  }
  return '';
}

/**
 * Draws the subtle geometric fan-motif corner patterns and bottom wave matching the Hall Ticket A4 design.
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

  // Soft bottom decorative wave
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

  // Re-stroke outer frame cleanly over wave edges
  doc.setDrawColor(203, 210, 217);
  doc.setLineWidth(0.25);
  doc.rect(7, 7, 196, 283);
}

function cleanText(val?: string | number | null, fallback = '—'): string {
  if (val === undefined || val === null) return fallback;
  const s = String(val).replace(/\s+/g, ' ').trim();
  return s || fallback;
}

/**
 * Generates a Portrait A4 PDF matching the Hall Ticket header and visual style,
 * rendering strictly ONE appeal per page with comfortable, legible font sizes.
 */
export async function generateAppealsPdf({
  appeals,
  filterLabel = 'All Appeals',
}: GenerateAppealsPdfOptions): Promise<jsPDF> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const centerX = 105; // A4 portrait center (210mm / 2)
  const contentX = 15;
  const contentW = 180; // 15mm..195mm matching admitCardPdf.ts

  const [hasMokoko, emblemDataUrl] = await Promise.all([
    ensureMokokoFontsLoaded(),
    getEmblemDataUrl(),
  ]);

  const headingImg = hasMokoko
    ? renderMokokoTextImage(
        [
          { text: 'Wafy Wafiyya', weight: '700', sizePx: 22, color: '#111827' },
          { text: "State Arts Fest’2026", weight: '400', sizePx: 21, color: '#1F2937' },
        ],
        104,
        20,
        'center'
      )
    : null;

  const bannerImg = hasMokoko
    ? renderMokokoTextImage(
        [{ text: 'EVENT APPEAL & GRIEVANCE RECORD', weight: '700', sizePx: 16, color: '#FFFFFF' }],
        160,
        8,
        'center'
      )
    : null;

  const now = new Date();
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = now.getFullYear();
  const downloadDate = `${day}/${month}/${year}`;
  const issuedTimestamp = formatIstDisplay(now);

  const drawHallTicketHeader = (appealIndex?: number, totalCount?: number, statusText?: string) => {
    drawA4BackgroundDesign(doc);

    // Emblem (top-left 20x20mm)
    if (emblemDataUrl) {
      try {
        doc.addImage(emblemDataUrl, 'PNG', 20, 17, 20, 20);
      } catch {
        // ignore if emblem fails
      }
    }

    // Centered Heading
    if (headingImg) {
      doc.addImage(headingImg, 'PNG', 53, 17, 104, 20);
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(17);
      doc.setTextColor(17, 24, 39);
      doc.text('Wafy Wafiyya', centerX, 25, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(16);
      doc.setTextColor(31, 41, 55);
      doc.text("State Arts Fest'2026", centerX, 33, { align: 'center' });
    }

    // Top-right balanced Appeal Serial & Status Badge (occupying symmetric 24x20mm area)
    if (appealIndex != null && totalCount != null) {
      const boxX = 166;
      const boxY = 17;
      const boxW = 24;
      const boxH = 20;

      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.3);
      doc.roundedRect(boxX, boxY, boxW, boxH, 1.8, 1.8, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text('APPEAL NO', boxX + boxW / 2, boxY + 5, { align: 'center' });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11.5);
      doc.setTextColor(17, 24, 39);
      doc.text(`#${String(appealIndex + 1).padStart(2, '0')}`, boxX + boxW / 2, boxY + 11.2, {
        align: 'center',
      });

      const st = (statusText || 'Pending').toUpperCase();
      if (st === 'APPROVED') {
        doc.setTextColor(4, 120, 87);
      } else if (st === 'REJECTED') {
        doc.setTextColor(190, 18, 60);
      } else {
        doc.setTextColor(180, 83, 9);
      }
      doc.setFontSize(7.2);
      doc.text(st, boxX + boxW / 2, boxY + 16.8, { align: 'center' });
    }

    // Organization Description (centered, identical to admitCardPdf.ts)
    doc.setFontSize(8.5);
    doc.setTextColor(17, 24, 39);
    const orgBold = "Wafy Students' Federation ";
    const orgReg = 'Under: Coordination of Islamic Colleges';
    doc.setFont('helvetica', 'bold');
    const wBold = doc.getTextWidth(orgBold);
    doc.setFont('helvetica', 'normal');
    const wReg = doc.getTextWidth(orgReg);
    const startOrgX = centerX - (wBold + wReg) / 2;
    doc.setFont('helvetica', 'bold');
    doc.text(orgBold, startOrgX, 45);
    doc.setFont('helvetica', 'normal');
    doc.text(orgReg, startOrgX + wBold, 45);

    doc.setFontSize(7.5);
    doc.setTextColor(55, 65, 81);
    doc.text(
      'Executive Member, Islamic Universities League, ISO 9001:2015 Certified HO: Wafa Campus,',
      centerX,
      49.5,
      { align: 'center' }
    );
    doc.text(
      'Pang South PO. Kolathur (VIA) 679338. Malappuram, Kerala, India Ph: 7025687788, 9497313222,',
      centerX,
      53.5,
      { align: 'center' }
    );
    doc.text('Email: info@wafycic.com', centerX, 57.5, { align: 'center' });

    // Horizontal divider under description
    doc.setDrawColor(130, 136, 144);
    doc.setLineWidth(0.3);
    doc.line(contentX, 62, contentX + contentW, 62);

    // Dark Slate Banner (identical style to Hall Ticket banner)
    doc.setFillColor(64, 71, 78);
    doc.roundedRect(contentX, 67, contentW, 10, 1.8, 1.8, 'F');

    if (bannerImg) {
      doc.addImage(bannerImg, 'PNG', 25, 68, 160, 8);
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12.5);
      doc.setTextColor(255, 255, 255);
      doc.text('EVENT APPEAL & GRIEVANCE RECORD', centerX, 73.5, { align: 'center' });
    }
  };

  if (appeals.length === 0) {
    drawHallTicketHeader();
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(11);
    doc.setTextColor(100, 116, 139);
    doc.text('No appeals found matching the selected filter.', centerX, 130, { align: 'center' });
    return doc;
  }

  const totalPages = appeals.length;

  appeals.forEach((appeal, idx) => {
    if (idx > 0) {
      doc.addPage();
    }

    const status = (appeal.status || appeal.current_status || 'Pending') as string;
    drawHallTicketHeader(idx, totalPages, status);

    const eventCode = cleanText(appeal.item?.item_code || appeal.item?.code, `ITM-${appeal.item_id}`);
    const eventName = cleanText(appeal.item?.name_eng || appeal.item?.name, `Item #${appeal.item_id}`);
    const phaseLabel = cleanText(appeal.item?.phase || appeal.phase, 'General');
    const chestNo = cleanText(appeal.chest_no || appeal.student?.chest_no, '—');
    const cicNo = cleanText(appeal.student?.cic_no, '');
    const codeLetter = cleanText(appeal.code_letter, '');
    const studentName = cleanText(
      appeal.participant_name || appeal.student?.full_name || appeal.student?.name,
      '—'
    );
    const collegeName = cleanText(
      appeal.college?.name,
      appeal.college_affl_no ? `College #${appeal.college_affl_no}` : '—'
    );
    const collegeMeta = [
      appeal.college_affl_no ? `Affl #${appeal.college_affl_no}` : '',
      cleanText(appeal.college?.place, ''),
    ]
      .filter(Boolean)
      .join('  •  ');
    const collegeDisplay = collegeMeta ? `${collegeName} (${collegeMeta})` : collegeName;

    const teamManager = cleanText(appeal.team_manager_name, '—');
    const mobile = cleanText(appeal.mobile_number, '—');
    const filedAt = appeal.created_at ? formatIstDisplay(appeal.created_at) : '—';

    // --- 1. KEY DETAILS TABLE (Hall Ticket table styling: #ECEEF0 labels, #FFFFFF values) ---
    let curY = 83;
    const labelColW = 46;
    const valueColW = contentW - labelColW; // 134mm

    const chestDisplayParts = [chestNo];
    // if (cicNo && cicNo !== '—' && cicNo !== chestNo) chestDisplayParts.push(`CIC: ${cicNo}`);
    if (codeLetter && codeLetter !== '—') chestDisplayParts.push(`Code Letter: ${codeLetter}`);

    const summaryRows: Array<{ label: string; value: string; accent?: 'status' | 'code' }> = [
      {
        label: 'APPEAL STATUS',
        value: `${status.toUpperCase()}   •   Filed on: ${filedAt}`,
        accent: 'status',
      },
      {
        label: 'EVENT CODE & NAME',
        value: `${eventCode}  —  ${eventName}  (${phaseLabel})`,
        accent: 'code',
      },
      {
        label: 'CHEST NUMBER',
        value: chestDisplayParts.join('   |   '),
      },
      {
        label: 'STUDENT NAME',
        value: studentName.toUpperCase(),
      },
      {
        label: 'COLLEGE',
        value: collegeDisplay.toUpperCase(),
      },
      {
        label: 'TEAM MANAGER',
        value: `${teamManager}   •   Ph: ${mobile}`,
      },
    ];

    doc.setDrawColor(95, 102, 110);
    doc.setLineWidth(0.25);

    summaryRows.forEach(row => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      const wrappedVal = doc.splitTextToSize(row.value, valueColW - 6);
      const linesToRender = wrappedVal.slice(0, 2);
      const rowH = linesToRender.length > 1 ? 12.2 : 9.4;

      // Label cell
      doc.setFillColor(236, 238, 240);
      doc.rect(contentX, curY, labelColW, rowH, 'FD');

      // Value cell
      doc.setFillColor(255, 255, 255);
      doc.rect(contentX + labelColW, curY, valueColW, rowH, 'FD');

      // Label text
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.8);
      doc.setTextColor(17, 24, 39);
      doc.text(row.label, contentX + 3.5, curY + (rowH > 10 ? 7.2 : 6.1));

      // Value text
      if (row.accent === 'status') {
        if (status === 'Approved') doc.setTextColor(4, 120, 87);
        else if (status === 'Rejected') doc.setTextColor(190, 18, 60);
        else doc.setTextColor(180, 83, 9);
      } else if (row.accent === 'code') {
        doc.setTextColor(17, 24, 39);
      } else {
        doc.setTextColor(17, 24, 39);
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      if (linesToRender.length === 1) {
        doc.text(linesToRender[0], contentX + labelColW + 3.5, curY + 6.1);
      } else {
        linesToRender.forEach((line: string, lineIdx: number) => {
          doc.text(line, contentX + labelColW + 3.5, curY + 4.7 + lineIdx * 4.4);
        });
      }

      curY += rowH;
    });

    // --- 2. APPEAL REASON & COMPLAINT DESCRIPTION BOX ---
    curY += 5;
    const mainReason = cleanText(appeal.reason || appeal.reason_for_appeal, '—');
    const extraDesc = cleanText(appeal.appeal_description, '');
    const hasDistinctDesc =
      extraDesc && extraDesc !== '—' && extraDesc.toLowerCase() !== mainReason.toLowerCase();

    const reasonHeaderH = 7.8;
    const reasonBoxH = 54; // spacious fixed area keeping 1 appeal strictly within 1 page

    doc.setFillColor(236, 238, 240);
    doc.setDrawColor(95, 102, 110);
    doc.setLineWidth(0.25);
    doc.rect(contentX, curY, contentW, reasonHeaderH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(17, 24, 39);
    doc.text('GROUNDS & DESCRIPTION OF APPEAL', contentX + 3.5, curY + 5.3);

    const reasonBodyY = curY + reasonHeaderH;
    doc.setFillColor(255, 255, 255);
    doc.rect(contentX, reasonBodyY, contentW, reasonBoxH, 'FD');

    const fullComplaintText = hasDistinctDesc
      ? `Reason: ${mainReason}\n\nDetails: ${extraDesc}`
      : mainReason;

    // Auto-scale font cleanly (10pt -> 9pt -> 8.2pt) if text is very long so it always fits inside box
    const candidateSizes = [10, 9.2, 8.4];
    let chosenFontSize = 8.4;
    let chosenLines: string[] = [];
    const maxBodyTextH = reasonBoxH - 8;

    for (const fz of candidateSizes) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(fz);
      const wrapped = doc.splitTextToSize(fullComplaintText, contentW - 8);
      const lineSpacing = fz * 0.48;
      if (wrapped.length * lineSpacing <= maxBodyTextH) {
        chosenFontSize = fz;
        chosenLines = wrapped;
        break;
      }
      chosenLines = wrapped;
    }

    const reasonLineH = chosenFontSize * 0.48;
    const maxReasonLines = Math.floor(maxBodyTextH / reasonLineH);
    const renderedReasonLines = chosenLines.slice(0, maxReasonLines);
    if (chosenLines.length > maxReasonLines && renderedReasonLines.length > 0) {
      const last = renderedReasonLines[renderedReasonLines.length - 1];
      renderedReasonLines[renderedReasonLines.length - 1] = `${last.slice(0, Math.max(0, last.length - 3))}...`;
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(chosenFontSize);
    doc.setTextColor(31, 41, 55);
    renderedReasonLines.forEach((line: string, lineIdx: number) => {
      doc.text(line, contentX + 4, reasonBodyY + 6 + lineIdx * reasonLineH);
    });

    curY = reasonBodyY + reasonBoxH + 5;

    // --- 3. FEE PROOF & EXECUTIVE COMMITTEE ADJUDICATION BOX ---
    const adjHeaderH = 7.8;
    const adjMetaH = 9.2;
    const adjRemarksH = 32;

    doc.setFillColor(236, 238, 240);
    doc.setDrawColor(95, 102, 110);
    doc.setLineWidth(0.25);
    doc.rect(contentX, curY, contentW, adjHeaderH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(17, 24, 39);
    doc.text('FEE PROOF & EXECUTIVE COMMITTEE ADJUDICATION', contentX + 3.5, curY + 5.3);

    // Fee & Transaction row
    const feeRowY = curY + adjHeaderH;
    const txNo = cleanText(appeal.transaction_number, '—');
    const receiptStatus = appeal.fee_receipt_url ? 'Fee Receipt Attached' : 'No Receipt Attached';

    doc.setFillColor(248, 250, 252);
    doc.rect(contentX, feeRowY, labelColW, adjMetaH, 'FD');
    doc.setFillColor(255, 255, 255);
    doc.rect(contentX + labelColW, feeRowY, valueColW, adjMetaH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(17, 24, 39);
    doc.text('FEE / TRANSACTION', contentX + 3.5, feeRowY + 6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(31, 41, 55);
    doc.text(`Ref: ${txNo}   •   ${receiptStatus}`, contentX + labelColW + 3.5, feeRowY + 6);

    // Jury / Admin Remarks box
    const remarksY = feeRowY + adjMetaH;
    doc.setFillColor(255, 255, 255);
    doc.rect(contentX, remarksY, contentW, adjRemarksH, 'FD');

    const adminRemarks = cleanText(appeal.admin_remarks, '');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(71, 85, 105);
    doc.text('ADMIN / JURY REMARKS:', contentX + 3.5, remarksY + 6);

    if (adminRemarks && adminRemarks !== '—') {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(17, 24, 39);
      const remWrapped = doc.splitTextToSize(adminRemarks, contentW - 8).slice(0, 4);
      remWrapped.forEach((line: string, lineIdx: number) => {
        doc.text(line, contentX + 3.5, remarksY + 12.2 + lineIdx * 4.6);
      });
    } else {
      // Neat ruled lines for physical jury remarks if still pending
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.2);
      doc.line(contentX + 4, remarksY + 16, contentX + contentW - 4, remarksY + 16);
      doc.line(contentX + 4, remarksY + 24, contentX + contentW - 4, remarksY + 24);
    }

    // --- 4. FOOTER (Place, Date, Vertical Divider, Signature & Committee Line matching admitCardPdf.ts) ---
    const footerY = Math.max(250, remarksY + adjRemarksH + 5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(17, 24, 39);
    doc.text('PLACE :', 18, footerY + 6);
    doc.text('Pang', 37, footerY + 6);

    doc.text('DATE   :', 18, footerY + 14);
    doc.text(downloadDate, 37, footerY + 14);

    // Middle vertical divider
    doc.setDrawColor(107, 114, 128);
    doc.setLineWidth(0.25);
    doc.line(90, footerY + 1, 90, footerY + 20);

    // Right side: Committee Signature
    const rightCenterX = 144;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(17, 24, 39);
    doc.text('Jury / Executive Committee', rightCenterX, footerY + 4, { align: 'center' });

    const committeeText = '14TH STATE WAFY FEST COMMITTEE';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(17, 24, 39);
    const committeeWidth = doc.getTextWidth(committeeText);
    const sigLineY = footerY + 20;
    doc.setDrawColor(55, 65, 81);
    doc.setLineWidth(0.3);
    doc.line(rightCenterX - committeeWidth / 2, sigLineY, rightCenterX + committeeWidth / 2, sigLineY);
    doc.text(committeeText, rightCenterX, sigLineY + 4.8, { align: 'center' });

    // Bottom page & issue timestamp
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(75, 85, 99);
    doc.text(
      `Appeal ${idx + 1} of ${totalPages}  (${filterLabel})   •   Issued on: ${issuedTimestamp}`,
      88.5,
      Math.min(286, sigLineY + 11.5),
      { align: 'right' }
    );
  });

  return doc;
}
