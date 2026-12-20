import { NextRequest, NextResponse } from 'next/server';
import { requireServerRole } from '@/lib/serverAuth';
import {
  FEST_DAY_1,
  FEST_DAY_2,
  FestFoodDate,
  MealType,
  getMealsForDate,
} from '@/lib/foodUtils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface BulkServeItem {
  cic_no: string;
  student_id?: string | null;
  student_name: string;
}

export async function POST(req: NextRequest) {
  const auth = await requireServerRole(['food', 'food_admin', 'admin']);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const rawDate = String(body?.fest_date || FEST_DAY_1);
    const festDate: FestFoodDate = rawDate === FEST_DAY_2 ? FEST_DAY_2 : FEST_DAY_1;
    const validMeals = getMealsForDate(festDate);
    const mealType = String(body?.meal_type || validMeals[0]) as MealType;

    if (!validMeals.includes(mealType)) {
      return NextResponse.json(
        { error: `Meal "${mealType}" is not valid for ${festDate}.` },
        { status: 400 }
      );
    }

    const collegeAfflNo = Number(body?.college_affl_no || 0);
    const served = body?.served !== false;
    const items: BulkServeItem[] = Array.isArray(body?.items) ? body.items : [];

    if (!collegeAfflNo || items.length === 0) {
      return NextResponse.json(
        { error: 'college_affl_no and non-empty items array are required.' },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    const rows = items
      .filter((item) => String(item?.cic_no || '').trim())
      .map((item) => ({
        fest_date: festDate,
        meal_type: mealType,
        cic_no: String(item.cic_no).trim().toUpperCase(),
        student_id: item.student_id ? String(item.student_id) : null,
        student_name: String(item.student_name || 'Member').trim(),
        college_affl_no: collegeAfflNo,
        served,
        served_by: auth.role,
        served_at: nowIso,
      }));

    if (rows.length === 0) {
      return NextResponse.json({ error: 'No valid items to update.' }, { status: 400 });
    }

    const { error } = await auth.db
      .from('food_servings')
      .upsert(rows, { onConflict: 'fest_date,meal_type,cic_no' });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, updatedCount: rows.length });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Failed to update college serving status';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
