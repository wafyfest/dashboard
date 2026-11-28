import { jsPDF } from 'jspdf';
import { College, CollegePayment, Item } from '../types/fest';
import { formatIstDisplay } from './istDate';

/**
 * Converts Indian currency numbers to words
 */
export function numberToIndianWords(num: number): string {
  const a = [
    '', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ',
    'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '
  ];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const n = Math.floor(Math.abs(num));
  if (n === 0) return 'Rupees Zero Only';

  const convertLessThanOneThousand = (val: number): string => {
    let str = '';
    if (val >= 100) {
      str += a[Math.floor(val / 100)] + 'Hundred ';
      val %= 100;
    }
    if (val >= 20) {
      str += b[Math.floor(val / 10)] + ' ';
      val %= 10;
    }
    if (val > 0) {
      str += a[val];
    }
    return str;
  };

  let result = '';
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const remainder = n % 1000;

  if (crore > 0) result += convertLessThanOneThousand(crore) + 'Crore ';
  if (lakh > 0) result += convertLessThanOneThousand(lakh) + 'Lakh ';
  if (thousand > 0) result += convertLessThanOneThousand(thousand) + 'Thousand ';
  if (remainder > 0) result += convertLessThanOneThousand(remainder);

  return `Rupees ${result.trim()} Only`;
}

export interface PaymentReceiptData {
  payment: CollegePayment;
  college?: College | null;
  item?: Item | null;
  festTitle?: string;
}

/**
 * Builds a professional, print-ready A4/A5 PDF receipt for fee payments
 */
export function buildPaymentReceiptPdf({
  payment,
  college,
  item,
  festTitle = 'Wafy Wafiyya National Arts Fest 2026'
}: PaymentReceiptData): jsPDF {
  // A5 Landscape (210mm x 148mm) - standard professional receipt format
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const margin = 16;
  const contentWidth = pageWidth - margin * 2; // 178mm

  let y = 16;

  // --- 1. OUTER DECORATIVE BORDER ---
  doc.setDrawColor(218, 165, 32); // Gold / Saffron accent
  doc.setLineWidth(0.8);
  doc.rect(margin, margin, contentWidth, 265, 'S');

  doc.setDrawColor(220, 224, 230);
  doc.setLineWidth(0.3);
  doc.rect(margin + 1.5, margin + 1.5, contentWidth - 3, 262, 'S');

  // --- 2. HEADER BANNER ---
  y += 6;
  doc.setFillColor(15, 23, 42); // Deep Navy slate
  doc.roundedRect(margin + 4, y, contentWidth - 8, 30, 2, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('COORDINATION OF ISLAMIC COLLEGES (CIC)', pageWidth / 2, y + 8, { align: 'center' });

  doc.setFontSize(11);
  doc.setTextColor(245, 158, 11); // Amber / Gold
  doc.text(festTitle.toUpperCase(), pageWidth / 2, y + 15, { align: 'center' });

  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225); // Slate 300
  doc.setFont('helvetica', 'normal');
  doc.text('Central Fest Directorate • Accounts & Verification Division • accounts@wafycic.com', pageWidth / 2, y + 22, { align: 'center' });

  y += 36;

  // --- 3. RECEIPT TITLE & STATUS STAMP ---
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('OFFICIAL FEE PAYMENT RECEIPT', margin + 6, y + 4);

  // Status Stamp Box
  const statusText = payment.status === 'verified' ? 'PAID & VERIFIED' : payment.status.toUpperCase();
  const isPaid = payment.status === 'verified' || payment.status === 'pending';
  doc.setFillColor(isPaid ? 236 : 254, isPaid ? 253 : 242, isPaid ? 245 : 242);
  doc.setDrawColor(isPaid ? 16 : 239, isPaid ? 185 : 68, isPaid ? 129 : 68);
  doc.roundedRect(pageWidth - margin - 52, y - 2, 46, 8, 1.5, 1.5, 'FD');
  doc.setTextColor(isPaid ? 4 : 185, isPaid ? 120 : 28, isPaid ? 87 : 28);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text(statusText, pageWidth - margin - 29, y + 3.5, { align: 'center' });

  y += 10;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.4);
  doc.line(margin + 6, y, pageWidth - margin - 6, y);

  y += 6;

  // --- 4. TWO-COLUMN METADATA SECTION ---
  const colW = (contentWidth - 16) / 2;
  const leftX = margin + 6;
  const rightX = leftX + colW + 4;

  // Left Box: Institution / Payer Details
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(leftX, y, colW, 42, 2, 2, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(leftX, y, colW, 42, 2, 2, 'S');

  doc.setTextColor(100, 116, 139);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.text('INSTITUTION & PAYER DETAILS', leftX + 4, y + 6);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  const colName = college?.name || `College #${payment.college_affl_no}`;
  const splitColName = doc.splitTextToSize(colName, colW - 8);
  doc.text(splitColName, leftX + 4, y + 12);

  const colYOffset = y + 12 + splitColName.length * 4.5;
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(51, 65, 85);
  doc.text(`Affiliation Number: #${payment.college_affl_no}`, leftX + 4, colYOffset);
  if (college?.address) {
    const splitAddr = doc.splitTextToSize(`Address: ${college.address}`, colW - 8);
    doc.text(splitAddr, leftX + 4, colYOffset + 4);
  }
  if (payment.payer_name || college?.email) {
    doc.text(`Contact: ${payment.payer_name || college?.email || '—'}`, leftX + 4, colYOffset + 11);
  }

  // Right Box: Transaction & Payment Metadata
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(rightX, y, colW, 42, 2, 2, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(rightX, y, colW, 42, 2, 2, 'S');

  doc.setTextColor(100, 116, 139);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.text('PAYMENT & TRANSACTION DETAILS', rightX + 4, y + 6);

  const receiptNumber = payment.razorpay_payment_id
    ? `RCP-${payment.razorpay_payment_id.slice(-8).toUpperCase()}`
    : `RCP-${payment.id.slice(0, 8).toUpperCase()}`;

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(51, 65, 85);

  doc.text('Receipt Number:', rightX + 4, y + 12);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(receiptNumber, rightX + colW - 4, y + 12, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(51, 65, 85);
  doc.text('Payment Date:', rightX + 4, y + 18);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(payment.created_at ? formatIstDisplay(payment.created_at) : '—', rightX + colW - 4, y + 18, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(51, 65, 85);
  doc.text('Payment Gateway:', rightX + 4, y + 24);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('Razorpay Official (CIC)', rightX + colW - 4, y + 24, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(51, 65, 85);
  doc.text('Razorpay Payment ID:', rightX + 4, y + 30);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 23, 42);
  doc.text(payment.razorpay_payment_id || 'Manual Reference', rightX + colW - 4, y + 30, { align: 'right' });

  if (payment.tracking_token) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text('Tracking Token:', rightX + 4, y + 36);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(payment.tracking_token, rightX + colW - 4, y + 36, { align: 'right' });
  }

  y += 48;

  // --- 5. ITEMIZED FEE PARTICULARS TABLE ---
  doc.setFillColor(15, 23, 42);
  doc.rect(margin + 6, y, contentWidth - 12, 8, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('#', margin + 9, y + 5.5);
  doc.text('FEE DESCRIPTION / PURPOSE', margin + 20, y + 5.5);
  doc.text('EVENT CODE / PARTICULARS', margin + 95, y + 5.5);
  doc.text('AMOUNT (INR)', pageWidth - margin - 9, y + 5.5, { align: 'right' });

  y += 8;

  // Row 1: The Transaction Particulars
  doc.setFillColor(255, 255, 255);
  doc.rect(margin + 6, y, contentWidth - 12, 14, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.line(margin + 6, y + 14, pageWidth - margin - 6, y + 14);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text('1', margin + 9, y + 7);

  const reasonLabel = payment.payment_reason
    ? payment.payment_reason.replace(/_/g, ' ').toUpperCase()
    : 'LATE REGISTRATION FINE';

  doc.setFont('helvetica', 'bold');
  doc.text(reasonLabel, margin + 20, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(payment.notes || 'Arts Fest Registration Compliance Fee', margin + 20, y + 10.5);

  const eventLabel = payment.event_code || (item?.item_code ? item.item_code : (payment.allocated_to_item_id ? `Event #${payment.allocated_to_item_id}` : 'General / Institutional'));
  const itemName = item?.name_eng || item?.name || '';
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text(eventLabel, margin + 95, y + 6);
  if (itemName) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(itemName.slice(0, 32), margin + 95, y + 10.5);
  }

  const numAmt = Number(payment.amount) || 0;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text(`₹${numAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, pageWidth - margin - 9, y + 8, { align: 'right' });

  y += 14;

  // Subtotal / Total Row
  doc.setFillColor(241, 245, 249);
  doc.rect(margin + 6, y, contentWidth - 12, 11, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.line(margin + 6, y + 11, pageWidth - margin - 6, y + 11);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('TOTAL AMOUNT PAID', margin + 20, y + 7);
  doc.setTextColor(5, 150, 105); // Emerald Green
  doc.setFontSize(10.5);
  doc.text(`₹${numAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, pageWidth - margin - 9, y + 7, { align: 'right' });

  y += 16;

  // --- 6. AMOUNT IN WORDS BOX ---
  doc.setFillColor(254, 252, 232); // Light amber
  doc.setDrawColor(253, 224, 71); // Amber border
  doc.roundedRect(margin + 6, y, contentWidth - 12, 10, 1.5, 1.5, 'FD');

  doc.setTextColor(133, 77, 14);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text('Amount in Words: ', margin + 9, y + 6.5);
  doc.setFont('helvetica', 'normal');
  doc.text(numberToIndianWords(numAmt), margin + 35, y + 6.5);

  y += 18;

  // --- 7. OFFICIAL VERIFICATION & AUDIT SECTION ---
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(margin + 6, y, contentWidth - 12, 34, 2, 2, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin + 6, y, contentWidth - 12, 34, 2, 2, 'S');

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text('Digital Signature & Electronic Verification Notice', margin + 10, y + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  const auditText = [
    '• This is an authentic computer-generated official receipt issued by the Coordination of Islamic Colleges (CIC) Fest Directorate.',
    `• Payment was captured and reconciled through the CIC Razorpay merchant gateway under Merchant ID: pl_TCxRwpyt39mYrt.`,
    '• Valid for college festival registration clearance, administrative audits, and institutional finance accounting.',
    `• Generated on: ${formatIstDisplay(new Date())} IST. For fee queries, contact accounts@wafycic.com.`
  ];
  doc.text(auditText, margin + 10, y + 13);

  // Digital Seal / Approved Stamp Badge
  doc.setDrawColor(16, 185, 129);
  doc.setLineWidth(0.8);
  doc.roundedRect(pageWidth - margin - 48, y + 6, 40, 22, 2, 2, 'S');
  doc.setTextColor(5, 150, 105);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('CIC ACCOUNTS', pageWidth - margin - 28, y + 12, { align: 'center' });
  doc.setFontSize(9);
  doc.text('★ VERIFIED ★', pageWidth - margin - 28, y + 17, { align: 'center' });
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'normal');
  doc.text('ELECTRONICALLY SEALED', pageWidth - margin - 28, y + 22, { align: 'center' });

  // --- 8. FOOTER NOTE ---
  const bottomY = margin + 258;
  doc.setTextColor(148, 163, 184);
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.text('Coordination of Islamic Colleges (CIC) • Wafy & Wafiyya Colleges Directorate • https://fest.wafycic.com', pageWidth / 2, bottomY, { align: 'center' });

  return doc;
}

/**
 * Triggers instant browser download of the PDF receipt
 */
export function downloadPaymentReceipt(data: PaymentReceiptData): void {
  const doc = buildPaymentReceiptPdf(data);
  const payId = data.payment.razorpay_payment_id || data.payment.id.slice(0, 8);
  doc.save(`Receipt-WSF-Col${data.payment.college_affl_no}-${payId}.pdf`);
}

/**
 * Opens the PDF receipt in a new tab for native printing / viewing
 */
export function openPaymentReceiptInNewTab(data: PaymentReceiptData): void {
  const doc = buildPaymentReceiptPdf(data);
  const blobUrl = doc.output('bloburl');
  window.open(blobUrl, '_blank');
}
