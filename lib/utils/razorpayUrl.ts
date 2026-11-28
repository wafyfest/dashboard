/**
 * Razorpay Payment Page Deep-Link & URL Generator
 * Integrates with official CIC Razorpay Payment Page:
 * https://rzp.io/rzp/colleges (Payment Link ID: pl_TCxRwpyt39mYrt)
 */

export const RAZORPAY_PAYMENT_PAGE_ID = 'pl_TCxRwpyt39mYrt';
export const RAZORPAY_SHORT_URL = 'https://rzp.io/rzp/colleges';
export const RAZORPAY_VIEW_BASE_URL = `https://pages.razorpay.com/${RAZORPAY_PAYMENT_PAGE_ID}/view`;
export const RAZORPAY_OFFICIAL_PURPOSE = 'Wafy Wafiyya Fest – Payment';

/**
 * Exact Razorpay dropdown labels for all 50 affiliated colleges
 * Extracted directly from the live CIC merchant page schema.
 */
export const RAZORPAY_COLLEGE_ENUM_LIST: string[] = [
  '1 - KKHM, Valanchery',
  '2 - Rasheediyya, Edavannappara',
  '4 - Majma, Kavanoor',
  '11 - PMSA, Kattilangadi',
  '17 - Darul Uloom, Thootha',
  '21 - Bafakhy Wafy, Valavannur',
  '30 - Al Gaith, Valanchery',
  '32 - Assuhada, Mamba',
  '33 - Darussalam, Tirur',
  '35 - MTM, Chokli',
  '38 - MTM Wafiyya, Olavilam',
  '47 - MIC, Athanikkal',
  '48 - Bafakhy Wafiyya, Kalpakancheri',
  '51 - Darul Ihsan, Changaramkulam',
  '54 - Kokkachal Wafy College',
  '58 - WMO, Meenangadi',
  '60 - Beevi Khadeeja, Combara',
  '72 - Anjangadi Wafiyya',
  '76 - Majlis, Puramannur',
  '77 - Wafy Campus, Kalikavu',
  '79 - Darul Anwar, Pallippuram',
  '80 - Al Farooq, Trippanachi',
  '82 - VMHM, Mukkam',
  '85 - Shihab Thangal, Munduparamba',
  '92 - Darul Athfal, Koppam',
  '95 - Fathima Zahra, Uduma',
  '98 - Thanveer, Akalad',
  '101 - Madarijussunna, Kalanthode',
  '106 - Maniyoor Wafiyya',
  '107 - Wadeema, Taliparamba',
  '108 - MIM, Velimukk',
  '115 - Wafy Campus, Thiruvallur',
  '117 - Swahaba, Ettikkullam',
  '122 - Madavoor Wafiyya',
  '123 - Rahmaniyya, Irikkur',
  '124 - VAM, Chappanangadi',
  '126 - Pang Wafy College',
  '127 - Hujjathul Islam Kakkaramukk',
  '129 - Darul Athfal Wafy Arts Koppam',
  '131 - Perumundachery Wafy College',
  '132 - Irshadul Athfal Kodaloor',
  '134 - Riyalussaliheen Koduvally',
  '138 - Muneerul Islam Kunduman',
  '141 - Hope Valley Women’s College',
  '142 - Elite She Campus',
  '144 - PTM Vellila',
  '145 - Lore Academy Muthuvallur',
  '146 - Perumundachery Wafiyya College',
  '147 - Nafeesathul Misriya Mangalad',
  '149 - Soulpath College Erattupetta',
  '150 - Pang Wafiyya College',
];

// Pre-indexed map by numeric affiliation number
const AFFL_TO_ENUM_MAP = new Map<number, string>();
RAZORPAY_COLLEGE_ENUM_LIST.forEach(item => {
  const match = item.match(/^(\d+)\s*[-:]/);
  if (match) {
    AFFL_TO_ENUM_MAP.set(Number(match[1]), item);
  }
});

/**
 * Returns the exact dropdown string Razorpay expects for a college affiliation
 */
export function getRazorpayCollegeEnumString(afflNo: number | string, fallbackName?: string): string {
  const num = Number(afflNo);
  if (AFFL_TO_ENUM_MAP.has(num)) {
    return AFFL_TO_ENUM_MAP.get(num)!;
  }
  // If not found in known enum, format with afflNo
  return fallbackName ? `${num} - ${fallbackName}` : `${num} - College`;
}

export type PaymentReasonCode =
  | 'LATE' // Late Registration Fine
  | 'SUPER' // Super Fine
  | 'REPLACE' // Participant Replacement Fee
  | 'APPEAL' // Jury Contest Appeal Fee
  | 'ADMIN' // Administrative Penalty
  | 'MANUAL' // Manual Penalty (alias)
  | 'FUND' // WSF Working Fund
  | 'ALL'; // Settle all outstanding

export interface RazorpayDeepLinkParams {
  collegeAfflNo: number;
  collegeName?: string;
  amount: number;
  reasonCode: PaymentReasonCode;
  itemCode?: string;
  itemId?: number;
  payerName?: string;
  phone?: string;
  email?: string;
}

/**
 * Generates the deterministic tracking token encoded into the 'any_remarks' field
 * Format: WSF-{affl}-{reasonCode}-{itemCode || 'GEN'}
 * Example: WSF-101-LATE-SE091
 */
export function buildTrackingToken(
  afflNo: number,
  reasonCode: PaymentReasonCode,
  itemCode?: string
): string {
  const cleanItem = itemCode ? itemCode.toUpperCase().replace(/[^A-Z0-9]/g, '') : 'ALL';
  return `WSF-${afflNo}-${reasonCode}-${cleanItem}`;
}

export interface ParsedTrackingToken {
  afflNo: number;
  reasonCode: PaymentReasonCode;
  itemCode?: string;
  isAll: boolean;
}

/**
 * Parses tracking token from any_remarks
 * Matches: WSF-{affl}-{reasonCode}-{itemCode}
 */
export function parseTrackingToken(remarks?: string | null): ParsedTrackingToken | null {
  if (!remarks) return null;
  const match = remarks.trim().match(/^WSF-(\d+)-(LATE|SUPER|REPLACE|APPEAL|ADMIN|FUND|ALL)(?:-([A-Z0-9]+))?/i);
  if (!match) return null;

  const afflNo = Number(match[1]);
  const reasonCode = match[2].toUpperCase() as PaymentReasonCode;
  const rawCode = match[3]?.toUpperCase();
  const isAll = reasonCode === 'ALL' || rawCode === 'ALL';
  const itemCode = isAll ? undefined : rawCode;

  return {
    afflNo,
    reasonCode,
    itemCode,
    isAll,
  };
}

/**
 * Builds the full pre-filled Razorpay view URL
 */
export function buildRazorpayPaymentUrl(params: RazorpayDeepLinkParams): {
  url: string;
  token: string;
  collegeDropdown: string;
} {
  const {
    collegeAfflNo,
    collegeName,
    amount,
    reasonCode,
    itemCode,
    payerName,
    phone,
    email,
  } = params;

  const collegeDropdown = getRazorpayCollegeEnumString(collegeAfflNo, collegeName);
  const token = buildTrackingToken(collegeAfflNo, reasonCode, itemCode);
  const safeAmount = Math.max(100, Math.round(amount));

  const queryParams = new URLSearchParams();
  queryParams.set('amount', String(safeAmount));
  queryParams.set('select_your_college', collegeDropdown);
  queryParams.set('purpose', RAZORPAY_OFFICIAL_PURPOSE);
  queryParams.set('any_remarks', token);

  if (payerName?.trim()) {
    queryParams.set('payer__name', payerName.trim());
  } else if (collegeName?.trim()) {
    queryParams.set('payer__name', collegeName.trim());
  }

  if (phone?.trim()) {
    const cleanPhone = phone.replace(/[^0-9]/g, '');
    if (cleanPhone.length >= 10) {
      queryParams.set('phone', cleanPhone.slice(-10));
    }
  }

  if (email?.trim() && email.includes('@')) {
    queryParams.set('email', email.trim());
  }

  const url = `${RAZORPAY_VIEW_BASE_URL}?${queryParams.toString()}`;

  return {
    url,
    token,
    collegeDropdown,
  };
}
