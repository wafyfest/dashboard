import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { Student, College, Registration, FestSettings, HallTicketMode, Schedule, Item, isScreeningEvent } from '../types/fest';

interface GenerateAdmitCardOptions {
  student: Student;
  college?: College;
  registrations: Registration[];
  festSettings?: FestSettings;
  chestNo: string;
  hallTicketMode?: HallTicketMode;
  schedules?: Schedule[];
  items?: Item[];
}

// In-memory caches
let cachedEmblemDataUrl: string | null = null;
let mokokoFontsLoaded = false;

/**
 * Loads Mokoko OpenType fonts into the browser FontFaceSet for crisp heading/banner rendering.
 * Falls back gracefully to Helvetica in Node.js or if fonts fail to load.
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
 * Renders a high-DPI (3x) transparent canvas text image using Mokoko font for headings/banners
 * (since jsPDF's built-in font engine does not support CFF-flavored .otf files directly).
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

/**
 * Loads /images/fest-emblem.png as a base64 data URL in browser or Node.js.
 */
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

/**
 * Fits any student photo source into a rounded 3:4 portrait box (150x200 ratio) with cover crop.
 */
async function prepareCandidatePhoto(photoUrl: string): Promise<string | null> {
  if (!photoUrl || typeof photoUrl !== 'string') return null;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const canvasW = 300;
          const canvasH = 400; // 150:200 (3:4) portrait ratio
          const canvas = document.createElement('canvas');
          canvas.width = canvasW;
          canvas.height = canvasH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }

          const radius = 28;
          ctx.beginPath();
          ctx.moveTo(radius, 0);
          ctx.lineTo(canvasW - radius, 0);
          ctx.quadraticCurveTo(canvasW, 0, canvasW, radius);
          ctx.lineTo(canvasW, canvasH - radius);
          ctx.quadraticCurveTo(canvasW, canvasH, canvasW - radius, canvasH);
          ctx.lineTo(radius, canvasH);
          ctx.quadraticCurveTo(0, canvasH, 0, canvasH - radius);
          ctx.lineTo(0, radius);
          ctx.quadraticCurveTo(0, 0, radius, 0);
          ctx.closePath();
          ctx.clip();

          const targetRatio = canvasW / canvasH;
          const imgRatio = img.width / img.height;
          let drawW = canvasW;
          let drawH = canvasH;
          let offsetX = 0;
          let offsetY = 0;

          if (imgRatio > targetRatio) {
            drawW = canvasH * imgRatio;
            offsetX = -(drawW - canvasW) / 2;
          } else if (imgRatio < targetRatio) {
            drawH = canvasW / imgRatio;
            offsetY = -(drawH - canvasH) * 0.15;
          }

          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvasW, canvasH);
          ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

          ctx.strokeStyle = 'rgba(107, 114, 128, 0.35)';
          ctx.lineWidth = 3;
          ctx.stroke();

          resolve(canvas.toDataURL('image/png'));
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = photoUrl;
    });
  }

  if (typeof window === 'undefined' && typeof process !== 'undefined' && process.versions?.node) {
    try {
      const nodeRequire = eval('require');
      const sharp = nodeRequire('sharp');
      let inputBuffer: Buffer;
      if (photoUrl.startsWith('data:')) {
        const base64Data = photoUrl.split(',')[1];
        inputBuffer = Buffer.from(base64Data, 'base64');
      } else {
        const res = await fetch(photoUrl);
        if (!res.ok) return null;
        inputBuffer = Buffer.from(await res.arrayBuffer());
      }

      const w = 300;
      const h = 400;
      const resized = await sharp(inputBuffer)
        .resize(w, h, { fit: 'cover', position: 'north' })
        .png()
        .toBuffer();

      const maskSvg = Buffer.from(
        `<svg width="${w}" height="${h}"><rect x="0" y="0" width="${w}" height="${h}" rx="28" ry="28" fill="white"/></svg>`
      );
      const borderSvg = Buffer.from(
        `<svg width="${w}" height="${h}"><rect x="1.5" y="1.5" width="${w - 3}" height="${h - 3}" rx="27" ry="27" fill="none" stroke="rgba(107,114,128,0.35)" stroke-width="3"/></svg>`
      );

      const finalPhoto = await sharp(resized)
        .composite([
          { input: maskSvg, blend: 'dest-in' },
          { input: borderSvg, blend: 'over' }
        ])
        .png()
        .toBuffer();

      return 'data:image/png;base64,' + finalPhoto.toString('base64');
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Draws the subtle geometric fan-motif corner patterns and bottom wave matching the A4 paper design.
 */
function drawA4BackgroundDesign(doc: jsPDF): void {
  // Subtle outer frame
  doc.setDrawColor(203, 210, 217);
  doc.setLineWidth(0.25);
  doc.rect(7, 7, 196, 283);

  // Helper to draw a small radial fan of thin triangles (like the reference A4 paper watermark)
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

  // Top-right corner geometric fans (inside border x<=203, y>=7)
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

  // Bottom-left corner geometric fans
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

export async function generateAdmitCardPdf({
  student,
  college,
  registrations,
  festSettings,
  chestNo,
  hallTicketMode,
  schedules,
  items
}: GenerateAdmitCardOptions): Promise<jsPDF> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  // Load Mokoko font in browser + emblem image in parallel
  const [hasMokoko, emblemDataUrl] = await Promise.all([
    ensureMokokoFontsLoaded(),
    getEmblemDataUrl()
  ]);

  // 1. A4 Paper Background Design (outer frame, geometric corner fans, bottom wave)
  drawA4BackgroundDesign(doc);

  // 2. Top Header: Emblem (left) + Heading (middle) + CIC QR Code (right)
  const cicNumber = String(student.admission_no ?? student.cic_no ?? student.cic_number ?? chestNo);

  // Emblem (20x20 mm, symmetrically placed on top-left)
  if (emblemDataUrl) {
    try {
      doc.addImage(emblemDataUrl, 'PNG', 20, 17, 20, 20);
    } catch {
      // ignore if emblem fails
    }
  }

  // Heading: "Wafy Wafiyya / State Arts Fest’2026" centered on the A4 page (x = 105)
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

  if (headingImg) {
    doc.addImage(headingImg, 'PNG', 53, 17, 104, 20);
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    doc.setTextColor(17, 24, 39);
    doc.text('Wafy Wafiyya', 105, 25, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(16);
    doc.setTextColor(31, 41, 55);
    doc.text("State Arts Fest'2026", 105, 33, { align: 'center' });
  }

  // QR Code (20x20 mm, symmetrically placed on top-right)
  try {
    const qrDataUrl = await QRCode.toDataURL(cicNumber, {
      width: 260,
      margin: 1,
      color: {
        dark: '#000000',
        light: '#ffffff'
      }
    });
    doc.addImage(qrDataUrl, 'PNG', 170, 17, 20, 20);
  } catch (err) {
    console.error('Failed to generate QR code:', err);
  }

  // 3. Organization Description (centered)
  const centerX = 105;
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
  doc.text('Executive Member, Islamic Universities League, ISO 9001:2015 Certified HO: Wafa Campus,', centerX, 49.5, { align: 'center' });
  doc.text('Pang South PO. Kolathur (VIA) 679338. Malappuram, Kerala, India Ph: 7025687788, 9497313222,', centerX, 53.5, { align: 'center' });
  doc.text('Email: info@wafycic.com', centerX, 57.5, { align: 'center' });

  // Horizontal divider under description
  doc.setDrawColor(130, 136, 144);
  doc.setLineWidth(0.3);
  doc.line(15, 62, 195, 62);

  // 4. Hall Ticket Mode Banner
  const activeMode: HallTicketMode =
    hallTicketMode ||
    (festSettings?.hall_ticket_mode === 'onstage' || festSettings?.hall_ticket_mode === 'both'
      ? festSettings.hall_ticket_mode
      : 'offstage');

  const bannerTitle =
    activeMode === 'onstage'
      ? 'ON STAGE HALLTICKET'
      : activeMode === 'both'
      ? 'OFF & ON STAGE HALLTICKET'
      : 'OFF STAGE HALLTICKET';

  doc.setFillColor(64, 71, 78);
  doc.roundedRect(15, 67, 180, 10, 1.8, 1.8, 'F');

  const bannerImg = hasMokoko
    ? renderMokokoTextImage(
        [{ text: bannerTitle, weight: '700', sizePx: 17, color: '#FFFFFF' }],
        160,
        8,
        'center'
      )
    : null;

  if (bannerImg) {
    doc.addImage(bannerImg, 'PNG', 25, 68, 160, 8);
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(255, 255, 255);
    doc.text(bannerTitle, centerX, 73.5, { align: 'center' });
  }

  // 5. Candidate 5-Row Table (left, 48 mm tall) + 150x200 (3:4) Photo & Principal Signature (right)
  const tableX = 15;
  const tableY = 84;
  const labelColW = 34;
  const valueColW = 102;
  const candRowH = 9.6; // 5 * 9.6 = 48 mm matching photo height

  const studentName = (student.name || student.full_name || 'STUDENT').toUpperCase();
  const collegeName = (college?.name || `College #${student.college_affl_no || ''}`).toUpperCase();
  const phaseName = (student.phase || student.category || 'GENERAL').toUpperCase();

  const candidateRows: Array<[string, string]> = [
    ['CHEST NO', String(chestNo)],
    ['CIC NO', cicNumber],
    ['NAME', studentName],
    ['PHASE', phaseName],
    ['COLLEGE', collegeName],
  ];

  doc.setDrawColor(95, 102, 110);
  doc.setLineWidth(0.25);

  candidateRows.forEach(([label, value], idx) => {
    const ry = tableY + idx * candRowH;
    // Label cell background
    doc.setFillColor(236, 238, 240);
    doc.rect(tableX, ry, labelColW, candRowH, 'FD');
    // Value cell background
    doc.setFillColor(255, 255, 255);
    doc.rect(tableX + labelColW, ry, valueColW, candRowH, 'FD');

    // Label text
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(17, 24, 39);
    doc.text(label, tableX + 3, ry + 6.2);

    // Value text: keep COLLEGE same base size (9pt) as NAME
    let valFontSize = 9;
    if (label === 'NAME' && value.length > 30) valFontSize = 8.2;
    if (label === 'COLLEGE' && value.length > 52) valFontSize = 8.2;
    doc.setFontSize(valFontSize);
    const wrapped = doc.splitTextToSize(value, valueColW - 6);
    const textY = wrapped.length > 1 ? ry + 4.1 : ry + 6.2;
    doc.text(wrapped.slice(0, 2), tableX + labelColW + 3, textY);
  });

  // Candidate Photo Box (right side: 36x48 mm = exact 150:200 / 3:4 portrait aspect ratio)
  const photoX = 159;
  const photoY = 84;
  const photoW = 36;
  const photoH = 48;

  let renderedPhoto = false;
  const photoSources: string[] = [];
  if (student.photo_url) {
    photoSources.push(student.photo_url);
  }
  if (typeof window !== 'undefined' && cicNumber) {
    photoSources.push(`/api/student-photo?cic=${encodeURIComponent(cicNumber)}`);
  }

  for (const src of photoSources) {
    try {
      const fittedPhotoDataUrl = await prepareCandidatePhoto(src);
      if (fittedPhotoDataUrl) {
        doc.addImage(fittedPhotoDataUrl, 'PNG', photoX, photoY, photoW, photoH);
        renderedPhoto = true;
        break;
      }
    } catch {
      // Try next source
    }
  }

  if (!renderedPhoto) {
    // Rounded placeholder box with clean avatar silhouette
    doc.setFillColor(203, 210, 217);
    doc.roundedRect(photoX, photoY, photoW, photoH, 3.5, 3.5, 'F');

    const avatarCx = photoX + photoW / 2;
    doc.setFillColor(148, 163, 184);
    // Head
    doc.circle(avatarCx, photoY + 17.5, 6.2, 'F');
    // Shoulders
    doc.ellipse(avatarCx, photoY + 37.5, 11.5, 9.5, 'F');
    // Clip bottom corners cleanly inside the rounded box by re-stroking outer border
    doc.setDrawColor(180, 188, 198);
    doc.setLineWidth(0.3);
    doc.roundedRect(photoX, photoY, photoW, photoH, 3.5, 3.5, 'D');
  }

  // Space below photo for Principal's stamp/signature, then label
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(17, 24, 39);
  doc.text('Signature of Principal', photoX + photoW / 2, 144.5, { align: 'center' });

  // 6. Registered Events Table
  const itemsById = new Map<number, Item>();
  for (const it of items || []) {
    const idNum = Number(it.item_id ?? it.id);
    if (!Number.isNaN(idNum)) itemsById.set(idNum, it);
  }

  const screeningFilteredRegs = registrations.filter(r => {
    const item = r.item || itemsById.get(Number(r.item_id));
    const isScreening =
      isScreeningEvent(item) ||
      Boolean((r as any).is_screening) ||
      (item?.mode || (r as any).mode || '').toLowerCase().trim() === 'screening';
    return !isScreening || String(r.screening_status || '').trim().toLowerCase() === 'qualified';
  });
  const modeRegs = activeMode === 'both'
    ? screeningFilteredRegs
    : screeningFilteredRegs.filter(r => {
        const item = r.item || itemsById.get(Number(r.item_id));
        const m = (item?.mode || (r as any).mode || '').toLowerCase().trim();
        const isOnstage = m === 'onstage' || m === 'on_stage' || m === 'on stage';
        return activeMode === 'onstage' ? isOnstage : !isOnstage;
      });

  // Deduplicate by item_id / item_code
  const seenItems = new Set<string | number>();
  const displayEvents: Registration[] = [];
  for (const reg of modeRegs) {
    const key = reg.item_id || reg.item?.item_code || reg.item?.id;
    if (key && !seenItems.has(key)) {
      seenItems.add(key);
      displayEvents.push(reg);
    }
  }

  const showScheduleColumn = activeMode !== 'onstage';

  const evtTableX = 15;
  const evtHeaderY = 153;
  const evtHeaderH = 9;
  const cols = showScheduleColumn
    ? [
        { label: 'Sl No', width: 16, align: 'center' as const },
        { label: 'Code', width: 23, align: 'center' as const },
        { label: 'Item', width: 62, align: 'center' as const },
        { label: 'Date & Time', width: 48, align: 'center' as const },
        { label: 'Sign', width: 31, align: 'center' as const },
      ]
    : [
        { label: 'Sl No', width: 18, align: 'center' as const },
        { label: 'Code', width: 26, align: 'center' as const },
        { label: 'Item', width: 100, align: 'center' as const },
        { label: 'Sign', width: 36, align: 'center' as const },
      ]; // total = 180 mm

  // Dark header bar
  doc.setFillColor(64, 71, 78);
  doc.rect(evtTableX, evtHeaderY, 180, evtHeaderH, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  doc.setDrawColor(180, 186, 194);
  doc.setLineWidth(0.25);

  let colX = evtTableX;
  cols.forEach((col, i) => {
    doc.text(col.label, colX + col.width / 2, evtHeaderY + 6, { align: 'center' });
    if (i < cols.length - 1) {
      doc.line(colX + col.width, evtHeaderY + 1.5, colX + col.width, evtHeaderY + evtHeaderH - 1.5);
    }
    colX += col.width;
  });

  // Event rows (strictly according to registered items)
  const numEvents = displayEvents.length;
  const rowHeight = numEvents > 6 ? Math.max(7.5, Math.floor(60 / numEvents)) : 9.5;
  const rowsStartY = evtHeaderY + evtHeaderH;

  doc.setDrawColor(120, 124, 128);
  doc.setLineWidth(0.2);

  if (numEvents === 0) {
    const ry = rowsStartY;
    doc.rect(evtTableX, ry, 180, rowHeight, 'D');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(107, 114, 128);
    doc.text('No registered events for this category.', centerX, ry + 6.2, { align: 'center' });
  } else {
    const scheduleByItemId = new Map<number, Schedule>();
    if (showScheduleColumn) {
      for (const s of schedules || []) {
        const id = Number(s.item_id);
        if (!id) continue;
        const existing = scheduleByItemId.get(id);
        if (!existing || (!(existing.starting || existing.scheduled_start) && (s.starting || s.scheduled_start))) {
          scheduleByItemId.set(id, s);
        }
      }
    }

    displayEvents.forEach((reg, i) => {
      const yTop = rowsStartY + i * rowHeight;
      const yBottom = yTop + rowHeight;
      const yText = yTop + rowHeight * 0.64;

      const itemCode = reg.item?.item_code || reg.item?.code || `ITM-${reg.item_id}`;
      const itemName = reg.item?.name_eng || reg.item?.name || `Event #${reg.item_id}`;

      let timeStr = '';
      if (showScheduleColumn) {
        const regAny = reg as any;
        const itemIdNum = Number(reg.item_id || reg.item?.item_id);
        const sched = regAny.schedule || scheduleByItemId.get(itemIdNum);
        const rawStart = sched?.starting || sched?.scheduled_start;
        if (rawStart) {
          try {
            const d = new Date(rawStart);
            if (!Number.isNaN(d.getTime())) {
              const parts = new Intl.DateTimeFormat('en-GB', {
                timeZone: 'Asia/Kolkata',
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                hour12: true,
              }).formatToParts(d);
              const getPart = (t: string) => parts.find(p => p.type === t)?.value || '';
              const dayPeriod = getPart('dayPeriod').toUpperCase();
              timeStr = `${getPart('day')}/${getPart('month')}/${getPart('year')} ${getPart('hour')}:${getPart('minute')} ${dayPeriod}`;
            }
          } catch {
            timeStr = '';
          }
        }
      }

      // Row borders
      doc.line(evtTableX, yBottom, evtTableX + 180, yBottom);
      let cx = evtTableX;
      doc.line(cx, yTop, cx, yBottom);
      for (const col of cols) {
        cx += col.width;
        doc.line(cx, yTop, cx, yBottom);
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(numEvents > 6 ? 7.5 : 8.5);
      doc.setTextColor(17, 24, 39);

      // Sl No
      doc.text(String(i + 1), evtTableX + cols[0].width / 2, yText, { align: 'center' });
      // Code
      doc.text(itemCode, evtTableX + cols[0].width + cols[1].width / 2, yText, { align: 'center' });
      // Item
      const itemColX = evtTableX + cols[0].width + cols[1].width;
      const maxItemChars = showScheduleColumn ? 32 : 52;
      const truncatedItem = itemName.length > maxItemChars ? itemName.slice(0, maxItemChars - 3) + '...' : itemName;
      doc.text(truncatedItem, itemColX + 3, yText, { align: 'left' });
      // Date & Time (only for Off-Stage / Both)
      if (showScheduleColumn) {
        const dtColX = itemColX + cols[2].width;
        if (timeStr) {
          doc.text(timeStr, dtColX + cols[3].width / 2, yText, { align: 'center' });
        }
      }
      // Sign column left blank for invigilator
    });
  }

  // 7. Footer: Place, Date (dd/mm/yyyy), Vertical Divider, Candidate Signature & Committee Line
  const tableBottomY = rowsStartY + Math.max(1, numEvents) * rowHeight;
  const footerY = Math.max(226, tableBottomY + 14);

  const now = new Date();
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = now.getFullYear();
  const downloadDate = `${day}/${month}/${year}`;
  let hr = now.getHours();
  const ampm = hr >= 12 ? 'PM' : 'AM';
  hr = hr % 12 || 12;
  const hrStr = String(hr).padStart(2, '0');
  const minStr = String(now.getMinutes()).padStart(2, '0');
  const secStr = String(now.getSeconds()).padStart(2, '0');
  const issuedTimestamp = `${downloadDate} ${hrStr}:${minStr}:${secStr} ${ampm}`;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(17, 24, 39);
  doc.text('PLACE :', 18, footerY + 7);
  doc.text('Pang', 37, footerY + 7);

  doc.text('DATE   :', 18, footerY + 16);
  doc.text(downloadDate, 37, footerY + 16);

  // Middle vertical divider line
  doc.setDrawColor(107, 114, 128);
  doc.setLineWidth(0.25);
  doc.line(90, footerY + 1, 90, footerY + 23);

  // Right side: Candidate Signature & Committee
  const rightCenterX = 144;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(17, 24, 39);
  doc.text('Signature of the Candidate', rightCenterX, footerY + 4, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(55, 65, 81);
  doc.text('(To be signed in the presence of the identifying officer)', rightCenterX, footerY + 8.2, {
    align: 'center'
  });

  // Generous signing space, then committee line matching text width
  const committeeText = '14TH STATE WAFY FEST COMMITTEE';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(17, 24, 39);
  const committeeWidth = doc.getTextWidth(committeeText);
  const sigLineY = footerY + 29;
  doc.setDrawColor(55, 65, 81);
  doc.setLineWidth(0.3);
  doc.line(rightCenterX - committeeWidth / 2, sigLineY, rightCenterX + committeeWidth / 2, sigLineY);
  doc.text(committeeText, rightCenterX, sigLineY + 5, { align: 'center' });

  // Issued on timestamp underneath the hall ticket
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(75, 85, 99);
  doc.text(`Issued on: ${issuedTimestamp}`, centerX, Math.min(286, sigLineY + 14), { align: 'center' });

  return doc;
}
