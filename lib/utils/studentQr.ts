import QRCode from 'qrcode';

export interface StudentQrCardOptions {
  cicNo: string;
  name: string;
  collegeName: string;
  chestNo?: string;
  festName?: string;
}

/**
 * Generates a crisp PNG data URL for a student's CIC Number QR code.
 */
export async function generateStudentQrDataUrl(cicNo: string, width = 360): Promise<string> {
  const payload = String(cicNo || '').trim();
  if (!payload) {
    throw new Error('CIC Number is required to generate QR code.');
  }

  return QRCode.toDataURL(payload, {
    width,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#1C1008',
      light: '#FFFFFF',
    },
  });
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 2
): number {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let currentLine = '';

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    if (ctx.measureText(testLine).width <= maxWidth) {
      currentLine = testLine;
    } else {
      if (currentLine) lines.push(currentLine);
      currentLine = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (currentLine && lines.length < maxLines) {
    lines.push(currentLine);
  }

  // Ellipsize last line if overflowed
  if (lines.length === maxLines) {
    let last = lines[maxLines - 1];
    while (ctx.measureText(last).width > maxWidth && last.length > 3) {
      last = last.slice(0, -1);
    }
    if (last !== lines[maxLines - 1]) {
      lines[maxLines - 1] = `${last.slice(0, -1)}…`;
    }
  }

  lines.forEach((line, idx) => {
    ctx.fillText(line, x, startY + idx * lineHeight);
  });

  return startY + lines.length * lineHeight;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Renders a branded, printable PNG card containing the student's QR code
 * (encoding their CIC Number) along with Name, College, and CIC details,
 * and triggers a browser file download.
 */
export async function downloadStudentQrCard({
  cicNo,
  name,
  collegeName,
  chestNo,
  festName = 'Wafy State Arts Fest',
}: StudentQrCardOptions): Promise<void> {
  const cleanCic = String(cicNo || '').trim();
  if (!cleanCic) {
    throw new Error('Missing CIC Number for QR download.');
  }

  const qrDataUrl = await generateStudentQrDataUrl(cleanCic, 520);

  const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load generated QR image.'));
    img.src = qrDataUrl;
  });

  const W = 900;
  const H = 1120;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  // Outer card background
  ctx.fillStyle = '#FFFDF5';
  ctx.fillRect(0, 0, W, H);

  // Outer subtle border
  ctx.strokeStyle = '#D9C8A9';
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, 18, 18, W - 36, H - 36, 36);
  ctx.stroke();

  // Top dark espresso header
  ctx.save();
  drawRoundedRect(ctx, 18, 18, W - 36, 190, 36);
  ctx.clip();
  const grad = ctx.createLinearGradient(0, 18, W, 208);
  grad.addColorStop(0, '#231209');
  grad.addColorStop(0.55, '#4A2B16');
  grad.addColorStop(1, '#1A0D06');
  ctx.fillStyle = grad;
  ctx.fillRect(18, 18, W - 36, 190);
  // Square off bottom corners of header
  ctx.fillRect(18, 160, W - 36, 48);
  ctx.restore();

  // Gold accent bar under header
  ctx.fillStyle = '#FFB800';
  ctx.fillRect(18, 204, W - 36, 6);

  // Header text
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFD23F';
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('PARTICIPANT QR PASS', W / 2, 86);

  ctx.fillStyle = '#FFFDF5';
  ctx.font = '800 32px system-ui, -apple-system, sans-serif';
  drawWrappedText(ctx, festName, W / 2, 140, W - 120, 38, 1);

  // QR Container card
  const qrBoxSize = 520;
  const qrBoxX = (W - qrBoxSize) / 2;
  const qrBoxY = 256;

  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#E5D5B5';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 28);
  ctx.fill();
  ctx.stroke();

  const qrPad = 24;
  ctx.drawImage(qrImg, qrBoxX + qrPad, qrBoxY + qrPad, qrBoxSize - qrPad * 2, qrBoxSize - qrPad * 2);

  // Student Details Section
  let cursorY = qrBoxY + qrBoxSize + 64;

  ctx.textAlign = 'center';
  ctx.fillStyle = '#1C1008';
  ctx.font = '800 36px system-ui, -apple-system, sans-serif';
  cursorY = drawWrappedText(ctx, name || 'Student Participant', W / 2, cursorY, W - 140, 44, 2);

  cursorY += 10;
  ctx.fillStyle = '#5C4028';
  ctx.font = '600 24px system-ui, -apple-system, sans-serif';
  cursorY = drawWrappedText(ctx, collegeName || 'Wafy Arts Fest', W / 2, cursorY, W - 160, 32, 2);

  // Divider line
  const dividerY = H - 175;
  ctx.strokeStyle = '#E8DCC4';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(80, dividerY);
  ctx.lineTo(W - 80, dividerY);
  ctx.stroke();

  // Bottom pills: CIC No & optional Chest No
  const hasChest = Boolean(chestNo && chestNo !== '—' && chestNo.trim() !== '');
  const pillY = dividerY + 26;
  const pillH = 74;

  if (hasChest) {
    const pillW = 340;
    const gap = 36;
    const leftX = (W - (pillW * 2 + gap)) / 2;
    const rightX = leftX + pillW + gap;

    // CIC Pill
    ctx.fillStyle = '#F7EFE0';
    ctx.strokeStyle = '#D9C8A9';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, leftX, pillY, pillW, pillH, 18);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#7C5D41';
    ctx.font = '700 15px system-ui, -apple-system, sans-serif';
    ctx.fillText('CIC NUMBER', leftX + pillW / 2, pillY + 26);
    ctx.fillStyle = '#1C1008';
    ctx.font = '800 26px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(cleanCic, leftX + pillW / 2, pillY + 56);

    // Chest Pill
    ctx.fillStyle = '#231209';
    drawRoundedRect(ctx, rightX, pillY, pillW, pillH, 18);
    ctx.fill();

    ctx.fillStyle = '#FFD23F';
    ctx.font = '700 15px system-ui, -apple-system, sans-serif';
    ctx.fillText('CHEST NUMBER', rightX + pillW / 2, pillY + 26);
    ctx.fillStyle = '#FFFDF5';
    ctx.font = '800 26px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`#${String(chestNo).trim()}`, rightX + pillW / 2, pillY + 56);
  } else {
    const pillW = 420;
    const pillX = (W - pillW) / 2;

    ctx.fillStyle = '#F7EFE0';
    ctx.strokeStyle = '#D9C8A9';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 18);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#7C5D41';
    ctx.font = '700 15px system-ui, -apple-system, sans-serif';
    ctx.fillText('CIC NUMBER', W / 2, pillY + 26);
    ctx.fillStyle = '#1C1008';
    ctx.font = '800 28px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(cleanCic, W / 2, pillY + 57);
  }

  // Footer caption
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8C735B';
  ctx.font = '500 16px system-ui, -apple-system, sans-serif';
  ctx.fillText('Scan QR code to verify participant CIC Number', W / 2, H - 40);

  const safeCic = cleanCic.replace(/[^a-zA-Z0-9_-]/g, '_');
  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `WSF-QR-${safeCic}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
