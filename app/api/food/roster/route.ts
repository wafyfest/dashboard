import { NextRequest, NextResponse } from 'next/server';
import { requireServerRole } from '@/lib/serverAuth';
import {
  FEST_DAY_1,
  FEST_DAY_2,
  FestFoodDate,
  MealType,
  getMealsForDate,
} from '@/lib/foodUtils';
import { getFoodDayRoster } from '@/lib/foodServerData';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = await requireServerRole(['food', 'food_admin', 'admin']);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const rawDate = searchParams.get('date') || FEST_DAY_1;
    const date: FestFoodDate = rawDate === FEST_DAY_2 ? FEST_DAY_2 : FEST_DAY_1;

    const validMeals = getMealsForDate(date);
    const rawMeal = (searchParams.get('meal') || validMeals[0]) as MealType;
    const meal: MealType = validMeals.includes(rawMeal) ? rawMeal : validMeals[0];

    const data = await getFoodDayRoster(auth.db, date, meal);
    return NextResponse.json(data, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load food roster';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
