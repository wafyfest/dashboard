import { jsPDF } from 'jspdf';

export interface ScreeningLinkRow {
  chestNo: string;
  link: string; // URL or 'Not Submitted'
}

export interface ScreeningLinksEventData {
  itemCode: string;
  eventName: string;
  category: string;
  rows: ScreeningLinkRow[];
}

let cachedFestLogoDataUrl: string | null = null;

async function getFestLogoDataUrl(): Promise<string> {
  if (cachedFestLogoDataUrl) return cachedFestLogoDataUrl;

  if (typeof window !== 'undefined') {
    try {
      const res = await fetch('/images/fest-logo.png');
      if (res.ok) {
        const blob = await res.blob();
        return await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => {
            cachedFestLogoDataUrl = reader.result as string;
            resolve(cachedFestLogoDataUrl);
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
      const logoPath = path.resolve('public/images/fest-logo.png');
      if (fs.existsSync(logoPath)) {
        const b64 = fs.readFileSync(logoPath).toString('base64');
        cachedFestLogoDataUrl = 'data:image/png;base64,' + b64;
        return cachedFestLogoDataUrl;
      }
    } catch {
      // ignore
    }
  }

  return '';
}

function isSubmittedLink(link?: string | null): boolean {
  if (!link) return false;
  const trimmed = link.trim();
  return Boolean(trimmed) && trimmed.toLowerCase() !== 'not submitted';
}

function wrapUnbrokenText(doc: jsPDF, text: string, maxWidth: number): string[] {
  if (!text) return [''];
  if (doc.getTextWidth(text) <= maxWidth) return [text];

  const lines: string[] = [];
  let current = '';
  for (const ch of text) {
    const candidate = current + ch;
    if (doc.getTextWidth(candidate) <= maxWidth || current.length === 0) {
      current = candidate;
    } else {
      lines.push(current);
      current = ch;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function renderLabeledValue(
  doc: jsPDF,
  x: number,
  yCenter: number,
  maxWidth: number,
  label: string,
  value: string
) {
  let fontSize = 10;
  doc.setFontSize(fontSize);

  const measureTotal = (size: number) => {
    doc.setFontSize(size);
    doc.setFont('helvetica', 'bold');
    const lw = doc.getTextWidth(label);
    doc.setFont('helvetica', 'normal');
    const vw = doc.getTextWidth(value);
    return lw + vw;
  };

  while (fontSize > 7.5 && measureTotal(fontSize) > maxWidth) {
    fontSize -= 0.5;
  }

  doc.setFontSize(fontSize);
  doc.setTextColor(0, 0, 0);

  doc.setFont('helvetica', 'bold');
  const labelW = doc.getTextWidth(label);
  doc.text(label, x, yCenter, { baseline: 'middle' });

  doc.setFont('helvetica', 'normal');
  let displayVal = value;
  const availW = Math.max(10, maxWidth - labelW);
  if (doc.getTextWidth(displayVal) > availW) {
    while (displayVal.length > 3 && doc.getTextWidth(displayVal + '...') > availW) {
      displayVal = displayVal.slice(0, -1);
    }
    displayVal += '...';
  }
  doc.text(displayVal, x + labelW, yCenter, { baseline: 'middle' });
}

function renderScreeningEventPages(
  doc: jsPDF,
  eventData: ScreeningLinksEventData,
  logoDataUrl: string,
  isFirstPageOfDoc: boolean
) {
  if (!isFirstPageOfDoc) {
    doc.addPage();
  }

  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
  const marginX = 22;
  const topMargin = 16;
  const bottomMargin = 16;
  const contentWidth = pageWidth - marginX * 2; // 166mm
  const maxY = pageHeight - bottomMargin;

  // 1. Top Logo (public/images/fest-logo.png is 1024 x 241)
  let currentY = topMargin;
  if (logoDataUrl) {
    const logoW = 92;
    const logoH = logoW * (241 / 1024); // ~21.65mm
    try {
      doc.addImage(logoDataUrl, 'PNG', marginX, currentY, logoW, logoH);
    } catch {
      // ignore
    }
    currentY += logoH + 2.5;
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(0, 0, 0);
    doc.text('Wafy Wafiyya State Arts Fest 2026', marginX, currentY + 8);
    currentY += 16;
  }

  // 2. Header Info Box ("SCREENING LINKS" | "Item & Code" / "Category")
  const infoBoxH = 17.6;
  const infoRowH = infoBoxH / 2;
  const leftBoxW = 68;
  const rightBoxX = marginX + leftBoxW;
  const rightBoxW = contentWidth - leftBoxW;

  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.35);
  doc.rect(marginX, currentY, contentWidth, infoBoxH, 'S');
  doc.line(rightBoxX, currentY, rightBoxX, currentY + infoBoxH);
  doc.line(rightBoxX, currentY + infoRowH, marginX + contentWidth, currentY + infoRowH);

  // Left cell: SCREENING LINKS
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(0, 0, 0);
  doc.text('SCREENING LINKS', marginX + leftBoxW / 2, currentY + infoBoxH / 2, {
    align: 'center',
    baseline: 'middle',
  });

  // Right top cell: Item & Code
  const itemLabel = `${eventData.eventName} - ${eventData.itemCode}`;
  renderLabeledValue(
    doc,
    rightBoxX + 3,
    currentY + infoRowH / 2,
    rightBoxW - 6,
    'Item & Code: ',
    itemLabel
  );

  // Right bottom cell: Category
  renderLabeledValue(
    doc,
    rightBoxX + 3,
    currentY + infoRowH + infoRowH / 2,
    rightBoxW - 6,
    'Category: ',
    eventData.category || 'General'
  );

  currentY += infoBoxH + 7.5;

  // 3. Main Table: Chest No | Link
  const chestColW = 24;
  const linkColW = contentWidth - chestColW; // 142mm
  const linkPadX = 3.5;
  const tableHeaderH = 11;

  const drawTableHeader = (yPos: number): number => {
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.35);
    // Single header box matching the model (no vertical divider in header row)
    doc.rect(marginX, yPos, contentWidth, tableHeaderH, 'S');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(0, 0, 0);
    doc.text('Chest No', marginX + chestColW / 2, yPos + tableHeaderH / 2, {
      align: 'center',
      baseline: 'middle',
    });
    doc.text('Link', marginX + chestColW + 14, yPos + tableHeaderH / 2, {
      baseline: 'middle',
    });

    return yPos + tableHeaderH;
  };

  currentY = drawTableHeader(currentY);

  if (eventData.rows.length === 0) {
    const emptyH = 11;
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.35);
    doc.rect(marginX, currentY, contentWidth, emptyH, 'S');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(0, 0, 0);
    doc.text('No participants registered', marginX + contentWidth / 2, currentY + emptyH / 2, {
      align: 'center',
      baseline: 'middle',
    });
    return;
  }

  for (const row of eventData.rows) {
    const hasLink = isSubmittedLink(row.link);
    const displayLink = hasLink ? row.link.trim() : 'Not Submitted';

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(hasLink ? 9.5 : 10);

    const maxTextW = linkColW - linkPadX * 2;
    const lines = hasLink ? wrapUnbrokenText(doc, displayLink, maxTextW) : [displayLink];
    const lineH = 4.4;
    const rowH = lines.length === 1 ? 10 : Math.max(10, 4.5 + lines.length * lineH);

    if (currentY + rowH > maxY) {
      doc.addPage();
      currentY = drawTableHeader(topMargin);
    }

    // Draw row borders & vertical column divider
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.35);
    doc.rect(marginX, currentY, contentWidth, rowH, 'S');
    doc.line(marginX + chestColW, currentY, marginX + chestColW, currentY + rowH);

    // Chest No
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(0, 0, 0);
    doc.text(String(row.chestNo || '—'), marginX + chestColW / 2, currentY + rowH / 2, {
      align: 'center',
      baseline: 'middle',
    });

    // Link or Not Submitted
    const textX = marginX + chestColW + linkPadX;
    if (hasLink) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(17, 85, 204); // #1155CC link blue

      const totalTextH = lines.length * lineH;
      const firstLineY = currentY + (rowH - totalTextH) / 2 + lineH / 2;
      let maxLineW = 0;

      lines.forEach((line, idx) => {
        const ly = firstLineY + idx * lineH;
        const lw = doc.getTextWidth(line);
        if (lw > maxLineW) maxLineW = lw;
        doc.text(line, textX, ly, { baseline: 'middle' });
        doc.setDrawColor(17, 85, 204);
        doc.setLineWidth(0.22);
        doc.line(textX, ly + 1.15, textX + lw, ly + 1.15);
      });

      if (/^https?:\/\//i.test(displayLink)) {
        doc.link(textX, currentY + 1, Math.max(10, maxLineW), Math.max(4, rowH - 2), {
          url: displayLink,
        });
      }
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(0, 0, 0);
      doc.text('Not Submitted', textX, currentY + rowH / 2, { baseline: 'middle' });
    }

    currentY += rowH;
  }
}

/**
 * Generates a single-event Screening Links PDF matching the official Wafy Wafiyya template.
 */
export async function generateScreeningLinksPdf(eventData: ScreeningLinksEventData): Promise<jsPDF> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const logoDataUrl = await getFestLogoDataUrl();
  renderScreeningEventPages(doc, eventData, logoDataUrl, true);
  return doc;
}

/**
 * Generates a combined multi-page Screening Links PDF with each screening event starting on a new page.
 */
export async function generateMultiScreeningLinksPdf(
  eventsData: ScreeningLinksEventData[]
): Promise<jsPDF> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const logoDataUrl = await getFestLogoDataUrl();
  eventsData.forEach((evt, idx) => {
    renderScreeningEventPages(doc, evt, logoDataUrl, idx === 0);
  });

  return doc;
}
