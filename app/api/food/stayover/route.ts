import { NextRequest, NextResponse } from 'next/server';
import { requireServerRole } from '@/lib/serverAuth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const auth = await requireServerRole(['food_admin', 'admin']);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const afflNo = Number(body?.affl_no);
    const includeDay1 = Boolean(body?.include_day1_students);

    if (!afflNo || Number.isNaN(afflNo)) {
      return NextResponse.json({ error: 'Valid affl_no is required.' }, { status: 400 });
    }

    const { error } = await auth.db
      .from('food_day2_stayover_colleges')
      .upsert(
        {
          affl_no: afflNo,
          include_day1_students: includeDay1,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'affl_no' }
      );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, affl_no: afflNo, include_day1_students: includeDay1 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to update stay-over status';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
