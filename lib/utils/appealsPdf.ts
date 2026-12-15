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
let cachedMalayalamFontFamily: string | null = null;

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
 * Resolves and pre-loads the Anek Malayalam (with Latin + Malayalam glyphs) font family
 * registered in RootLayout (`--font-anek-malayalam`), falling back to Noto Sans Malayalam / Google Fonts.
 */
async function ensureAnekMalayalamLoaded(): Promise<string> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return '"Anek Malayalam", "Noto Sans Malayalam", sans-serif';
  }
  if (cachedMalayalamFontFamily) return cachedMalayalamFontFamily;

  const computedStyle = window.getComputedStyle(document.documentElement);
  const anekVar = computedStyle.getPropertyValue('--font-anek-malayalam').trim();
  const notoVar = computedStyle.getPropertyValue('--font-malayalam').trim();

  const familyList = [
    anekVar,
    '"Anek Malayalam"',
    notoVar,
    '"Noto Sans Malayalam"',
    '"Nirmala UI"',
    '"Kartika"',
    'sans-serif',
  ].filter(Boolean);

  const primaryFamily = anekVar || '"Anek Malayalam"';

  // Ensure Google Fonts fallback stylesheet is injected if Next font variable wasn't present
  if (!anekVar && !document.getElementById('anek-malayalam-pdf-font')) {
    try {
      const link = document.createElement('link');
      link.id = 'anek-malayalam-pdf-font';
      link.rel = 'stylesheet';
      link.href =
        'https://fonts.googleapis.com/css2?family=Anek+Malayalam:wght@400;500;600;700&display=swap';
      document.head.appendChild(link);
    } catch {
      // ignore if CSP or offline blocks external link
    }
  }

  // Trigger actual font face download/activation before drawing to <canvas>
  if (document.fonts?.load) {
    try {
      await Promise.allSettled([
        document.fonts.load(`400 16px ${primaryFamily}`, 'അആഇഈ ABCabc'),
        document.fonts.load(`600 16px ${primaryFamily}`, 'അആഇഈ ABCabc'),
        document.fonts.load(`700 16px ${primaryFamily}`, 'അആഇഈ ABCabc'),
        ...(notoVar
          ? [document.fonts.load(`400 16px ${notoVar}`, 'അആഇഈ ABCabc')]
          : []),
      ]);
      await document.fonts.ready;
    } catch {
      // continue with available fallback fonts
    }
  }

  cachedMalayalamFontFamily = familyList.join(', ');
  return cachedMalayalamFontFamily;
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

interface TextSegmentInput {
  label?: string;
  text: string;
}

interface WrappedCanvasLine {
  label?: string;
  text: string;
  isSpacer?: boolean;
}

function hasNonLatinChars(text: string): boolean {
  return /[^\u0000-\u024F]/.test(text);
}

/**
 * Renders mixed English + Malayalam Unicode text blocks onto a 300 DPI transparent Canvas PNG
 * using Anek Malayalam so complex Malayalam conjuncts, vowel signs, and Latin letters shape cleanly.
 */
function renderUnicodeTextBlockImage(
  segments: TextSegmentInput[],
  widthMm: number,
  heightMm: number,
  fontFamily: string,
  options: {
    candidatePtSizes?: number[];
    color?: string;
    labelColor?: string;
    lineHeightRatio?: number;
    verticalAlign?: 'top' | 'middle';
  } = {}
): string | null {
  if (typeof document === 'undefined') return null;
  try {
    const pxPerMm = 11.8; // ~300 DPI
    const ptToPx = 0.352778 * pxPerMm;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(widthMm * pxPerMm));
    canvas.height = Math.max(1, Math.round(heightMm * pxPerMm));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const candidateSizes = options.candidatePtSizes || [10.5, 9.6, 8.8, 8.0];
    const lineHeightRatio = options.lineHeightRatio ?? 1.45;
    const textColor = options.color || '#1F2937';
    const labelColor = options.labelColor || '#111827';
    const verticalAlign = options.verticalAlign || 'top';

    const padX = Math.round(1.0 * pxPerMm);
    const padY = verticalAlign === 'top' ? Math.round(1.5 * pxPerMm) : 0;
    const maxLineW = canvas.width - padX * 2;
    const maxBodyH = canvas.height - padY * 2;

    const wrapSegments = (fontPx: number): WrappedCanvasLine[] => {
      const lines: WrappedCanvasLine[] = [];

      segments.forEach((seg, segIdx) => {
        if (segIdx > 0) {
          lines.push({ text: '', isSpacer: true });
        }

        const paragraphs = seg.text.split(/\r?\n/);
        paragraphs.forEach((para, pIdx) => {
          const cleanPara = para.trim();
          if (!cleanPara) return;

          const words = cleanPara.split(/\s+/);
          let currentLine = '';
          let isFirstLineOfSegment = pIdx === 0 && Boolean(seg.label);

          const getPrefixWidth = (withLabel: boolean) => {
            if (!withLabel || !seg.label) return 0;
            ctx.font = `700 ${fontPx}px ${fontFamily}`;
            return ctx.measureText(`${seg.label} `).width;
          };

          const pushWord = (word: string) => {
            ctx.font = `400 ${fontPx}px ${fontFamily}`;
            const prefixW = getPrefixWidth(isFirstLineOfSegment);
            const availW = Math.max(20, maxLineW - prefixW);
            const test = currentLine ? `${currentLine} ${word}` : word;

            if (ctx.measureText(test).width <= availW) {
              currentLine = test;
              return;
            }

            if (currentLine) {
              lines.push({
                label: isFirstLineOfSegment ? seg.label : undefined,
                text: currentLine,
              });
              isFirstLineOfSegment = false;
              currentLine = '';
            }

            // If a single word/token is wider than the line, break by grapheme/char
            const freshAvailW = Math.max(20, maxLineW - getPrefixWidth(isFirstLineOfSegment));
            if (ctx.measureText(word).width <= freshAvailW) {
              currentLine = word;
            } else {
              let chunk = '';
              for (const ch of Array.from(word)) {
                const testChunk = chunk + ch;
                const chunkAvail = Math.max(20, maxLineW - getPrefixWidth(isFirstLineOfSegment));
                if (ctx.measureText(testChunk).width <= chunkAvail) {
                  chunk = testChunk;
                } else {
                  if (chunk) {
                    lines.push({
                      label: isFirstLineOfSegment ? seg.label : undefined,
                      text: chunk,
                    });
                    isFirstLineOfSegment = false;
                  }
                  chunk = ch;
                }
              }
              currentLine = chunk;
            }
          };

          words.forEach(pushWord);

          if (currentLine) {
            lines.push({
              label: isFirstLineOfSegment ? seg.label : undefined,
              text: currentLine,
            });
          } else if (isFirstLineOfSegment && seg.label) {
            lines.push({ label: seg.label, text: '' });
          }
        });
      });

      return lines;
    };

    let chosenFontPx = candidateSizes[candidateSizes.length - 1] * ptToPx;
    let chosenLines: WrappedCanvasLine[] = [];

    for (const pt of candidateSizes) {
      const fPx = pt * ptToPx;
      const wrapped = wrapSegments(fPx);
      const totalH = wrapped.reduce(
        (sum, l) => sum + (l.isSpacer ? fPx * 0.55 : fPx * lineHeightRatio),
        0
      );
      chosenFontPx = fPx;
      chosenLines = wrapped;
      if (totalH <= maxBodyH) {
        break;
      }
    }

    // Clip gracefully with ellipsis if even smallest candidate size overflows
    const regularLineH = chosenFontPx * lineHeightRatio;
    const spacerLineH = chosenFontPx * 0.55;
    const visibleLines: WrappedCanvasLine[] = [];
    let usedH = 0;

    for (let i = 0; i < chosenLines.length; i++) {
      const line = chosenLines[i];
      const h = line.isSpacer ? spacerLineH : regularLineH;
      if (usedH + h > maxBodyH) {
        // Add ellipsis to previous non-spacer line
        for (let j = visibleLines.length - 1; j >= 0; j--) {
          if (!visibleLines[j].isSpacer && visibleLines[j].text) {
            const t = visibleLines[j].text;
            visibleLines[j] = {
              ...visibleLines[j],
              text: t.length > 3 ? `${t.slice(0, -3)}...` : `${t}...`,
            };
            break;
          }
        }
        break;
      }
      visibleLines.push(line);
      usedH += h;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    let y =
      verticalAlign === 'middle'
        ? Math.max(0, (canvas.height - usedH) / 2)
        : padY;

    visibleLines.forEach(line => {
      if (line.isSpacer) {
        y += spacerLineH;
        return;
      }

      const midY = y + regularLineH / 2;
      let drawX = padX;

      if (line.label) {
        ctx.font = `700 ${chosenFontPx}px ${fontFamily}`;
        ctx.fillStyle = labelColor;
        const labelStr = `${line.label} `;
        ctx.fillText(labelStr, drawX, midY);
        drawX += ctx.measureText(labelStr).width;
      }

      if (line.text) {
        ctx.font = `400 ${chosenFontPx}px ${fontFamily}`;
        ctx.fillStyle = textColor;
        ctx.fillText(line.text, drawX, midY);
      }

      y += regularLineH;
    });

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
  const s = String(val).replace(/[ \t]+/g, ' ').trim();
  return s || fallback;
}

/**
 * Generates a Portrait A4 PDF matching the Hall Ticket header and visual style,
 * rendering strictly ONE appeal per page and using Anek Malayalam for bilingual English + Malayalam reasons.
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

  const [hasMokoko, emblemDataUrl, malayalamFontFamily] = await Promise.all([
    ensureMokokoFontsLoaded(),
    getEmblemDataUrl(),
    ensureAnekMalayalamLoaded(),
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

    // Top-right balanced Appeal Serial & Status Badge (symmetric 24x20mm area)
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
    let curY = 82;
    const labelColW = 46;
    const valueColW = contentW - labelColW; // 134mm

    const chestDisplayParts = [chestNo];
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
      const hasUnicode = hasNonLatinChars(row.value);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      const wrappedVal = doc.splitTextToSize(row.value, valueColW - 6);
      const linesToRender = wrappedVal.slice(0, 2);
      const rowH = hasUnicode
        ? row.value.length > 48
          ? 11.6
          : 9.2
        : linesToRender.length > 1
        ? 11.6
        : 9.0;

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

      if (hasUnicode) {
        const cellImg = renderUnicodeTextBlockImage(
          [{ text: row.value }],
          valueColW - 5,
          rowH - 1.2,
          malayalamFontFamily,
          {
            candidatePtSizes: [9.5, 8.5],
            color: '#111827',
            verticalAlign: 'middle',
            lineHeightRatio: 1.35,
          }
        );
        if (cellImg) {
          doc.addImage(cellImg, 'PNG', contentX + labelColW + 2.5, curY + 0.6, valueColW - 5, rowH - 1.2);
          curY += rowH;
          return;
        }
      }

      if (row.accent === 'status') {
        if (status === 'Approved') doc.setTextColor(4, 120, 87);
        else if (status === 'Rejected') doc.setTextColor(190, 18, 60);
        else doc.setTextColor(180, 83, 9);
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

    // --- 2. APPEAL REASON & COMPLAINT DESCRIPTION BOX (Anek Malayalam Unicode Renderer) ---
    curY += 4;
    const mainReason = cleanText(appeal.reason || appeal.reason_for_appeal, '—');
    const extraDesc = cleanText(appeal.appeal_description, '');
    const hasDistinctDesc =
      extraDesc && extraDesc !== '—' && extraDesc.toLowerCase() !== mainReason.toLowerCase();

    const reasonHeaderH = 7.4;
    const reasonBoxH = 44; // spacious fixed area keeping 1 appeal strictly within 1 page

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

    const reasonSegments: TextSegmentInput[] = hasDistinctDesc
      ? [
          { label: 'Reason:', text: mainReason },
          { label: 'Details:', text: extraDesc },
        ]
      : [{ text: mainReason }];

    // Always render Reason / Complaint via Anek Malayalam Canvas renderer so mixed English + Malayalam
    // characters share a single cohesive Unicode typeface and proper Malayalam script shaping.
    const reasonImg = renderUnicodeTextBlockImage(
      reasonSegments,
      contentW - 4,
      reasonBoxH - 3,
      malayalamFontFamily,
      {
        candidatePtSizes: [10.5, 9.6, 8.8, 8.0],
        color: '#1F2937',
        labelColor: '#111827',
        lineHeightRatio: 1.48,
        verticalAlign: 'top',
      }
    );

    if (reasonImg) {
      doc.addImage(reasonImg, 'PNG', contentX + 2, reasonBodyY + 1.5, contentW - 4, reasonBoxH - 3);
    } else {
      // Non-DOM fallback
      const fullComplaintText = hasDistinctDesc
        ? `Reason: ${mainReason}\n\nDetails: ${extraDesc}`
        : mainReason;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(31, 41, 55);
      const wrapped = doc.splitTextToSize(fullComplaintText, contentW - 8).slice(0, 10);
      wrapped.forEach((line: string, lineIdx: number) => {
        doc.text(line, contentX + 4, reasonBodyY + 6 + lineIdx * 4.5);
      });
    }

    curY = reasonBodyY + reasonBoxH + 4;

    // --- 3. FEE PROOF & EXECUTIVE COMMITTEE ADJUDICATION BOX ---
    const adjHeaderH = 7.4;
    const adjMetaH = 8.8;
    const adjRemarksH = 24;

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
      const remarksImg = renderUnicodeTextBlockImage(
        [{ text: adminRemarks }],
        contentW - 5,
        adjRemarksH - 9.5,
        malayalamFontFamily,
        {
          candidatePtSizes: [9.5, 8.8, 8.0],
          color: '#111827',
          lineHeightRatio: 1.45,
          verticalAlign: 'top',
        }
      );
      if (remarksImg) {
        doc.addImage(remarksImg, 'PNG', contentX + 2.5, remarksY + 8, contentW - 5, adjRemarksH - 9.5);
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
        doc.setTextColor(17, 24, 39);
        const remWrapped = doc.splitTextToSize(adminRemarks, contentW - 8).slice(0, 4);
        remWrapped.forEach((line: string, lineIdx: number) => {
          doc.text(line, contentX + 3.5, remarksY + 12.2 + lineIdx * 4.6);
        });
      }
    } else {
      // Neat ruled lines for physical jury remarks if still pending
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.2);
      doc.line(contentX + 4, remarksY + 13.5, contentX + contentW - 4, remarksY + 13.5);
      doc.line(contentX + 4, remarksY + 20, contentX + contentW - 4, remarksY + 20);
    }

    // --- 4. FOOTER (Place, Date, 2-line Appeal/Issued metadata, Vertical Divider, Signature & Committee Line) ---
    const footerY = Math.max(246, remarksY + adjRemarksH + 4);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(17, 24, 39);
    doc.text('PLACE :', 18, footerY + 5);
    doc.text('Pang', 37, footerY + 5);

    doc.text('DATE   :', 18, footerY + 11.5);
    doc.text(downloadDate, 37, footerY + 11.5);

    // Two lines in the bottom part under Place & Date (same 7.5pt normal style)
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(75, 85, 99);
    doc.text(`Appeal ${idx + 1} of ${totalPages} (${filterLabel})`, 18, footerY + 18);
    doc.text(`Issued on: ${issuedTimestamp}`, 18, footerY + 22);

    // Middle vertical divider
    doc.setDrawColor(107, 114, 128);
    doc.setLineWidth(0.25);
    doc.line(90, footerY + 1, 90, footerY + 23.5);

    // Right side: Committee Signature (raised comfortably inside outer border y<=290)
    const rightCenterX = 144;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(17, 24, 39);
    doc.text('Jury / Executive Committee', rightCenterX, footerY + 4.5, { align: 'center' });

    const committeeText = '14TH STATE WAFY FEST COMMITTEE';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(17, 24, 39);
    const committeeWidth = doc.getTextWidth(committeeText);
    const sigLineY = footerY + 17.5;
    doc.setDrawColor(55, 65, 81);
    doc.setLineWidth(0.3);
    doc.line(rightCenterX - committeeWidth / 2, sigLineY, rightCenterX + committeeWidth / 2, sigLineY);
    doc.text(committeeText, rightCenterX, sigLineY + 4.8, { align: 'center' });
  });

  return doc;
}
