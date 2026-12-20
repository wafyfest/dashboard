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

    const cicNo = String(body?.cic_no || '').trim().toUpperCase();
    const studentName = String(body?.student_name || 'Student').trim();
    const studentId = body?.student_id ? String(body.student_id) : null;
    const collegeAfflNo = Number(body?.college_affl_no || 0);
    const served = Boolean(body?.served);

    if (auth.role === 'food' && !served) {
      return NextResponse.json(
        { error: 'Once marked as served, volunteers cannot revert to not served.' },
        { status: 403 }
      );
    }

    if (!cicNo) {
      return NextResponse.json({ error: 'cic_no is required.' }, { status: 400 });
    }

    const { data, error } = await auth.db
      .from('food_servings')
      .upsert(
        {
          fest_date: festDate,
          meal_type: mealType,
          cic_no: cicNo,
          student_id: studentId,
          student_name: studentName,
          college_affl_no: collegeAfflNo,
          served,
          served_by: auth.role,
          served_at: new Date().toISOString(),
        },
        { onConflict: 'fest_date,meal_type,cic_no' }
      )
      .select('cic_no, served, served_at')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, record: data });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to update serving status';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
