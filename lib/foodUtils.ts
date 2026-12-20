export type FestFoodDate = '2026-12-21' | '2026-12-22';
export type MealType = 'breakfast' | 'lunch' | 'evening_tea' | 'dinner';

export const FEST_DAY_1: FestFoodDate = '2026-12-21';
export const FEST_DAY_2: FestFoodDate = '2026-12-22';

export const MEAL_LABELS: Record<MealType, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  evening_tea: 'Evening Tea',
  dinner: 'Dinner',
};

export function getMealsForDate(date: FestFoodDate): MealType[] {
  return date === FEST_DAY_1
    ? ['dinner']
    : ['breakfast', 'lunch', 'evening_tea', 'dinner'];
}

export function getDefaultFestDate(): FestFoodDate {
  const istToday = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  return istToday === FEST_DAY_2 ? FEST_DAY_2 : FEST_DAY_1;
}

export function getDefaultMealForDate(date: FestFoodDate): MealType {
  if (date === FEST_DAY_1) return 'dinner';
  const istHour = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      hour12: false,
    }).format(new Date())
  );
  if (istHour < 11) return 'breakfast';
  if (istHour < 15) return 'lunch';
  if (istHour < 18) return 'evening_tea';
  return 'dinner';
}

/**
 * Extracts a clean CIC No. (or identifier) from a scanned QR string or manual input.
 */
export function extractCicFromScan(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';

  // Try JSON payload (e.g. {"cic":"WF2401"} or {"cic_no":"WF2401"})
  if (trimmed.startsWith('{')) {
    try {
      const obj = JSON.parse(trimmed);
      const val = obj.cic_no || obj.cicno || obj.cic || obj.id;
      if (val) return String(val).trim().toUpperCase();
    } catch {
      // Fall through
    }
  }

  // Try URL query param (?cic=WF2401)
  if (trimmed.includes('cic=')) {
    try {
      const url = new URL(trimmed.startsWith('http') ? trimmed : `https://x.com?${trimmed}`);
      const cicParam = url.searchParams.get('cic') || url.searchParams.get('cic_no');
      if (cicParam) return cicParam.trim().toUpperCase();
    } catch {
      // Fall through
    }
  }

  return trimmed.replace(/^(ST-|CH-)/i, '').trim().toUpperCase();
}

export interface FoodCoordinator {
  staff_key: string;
  role: string;
  name: string;
  phone: string | null;
  college_affl_no: number;
  college_name: string;
  served: boolean;
  served_at: string | null;
}

export interface FoodParticipant {
  student_id: string;
  cic_no: string;
  chest_no: string | null;
  name: string;
  phase: string;
  college_affl_no: number;
  college_name: string;
  served: boolean;
  served_at: string | null;
  is_stayover: boolean;
}

export interface FoodCollegeCard {
  affl_no: number;
  name: string;
  short_name: string;
  coordinators: FoodCoordinator[];
  participants: FoodParticipant[];
  totalCount: number;
  servedCount: number;
  isStayOverEnabled: boolean;
}
