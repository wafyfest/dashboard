import { NextRequest, NextResponse } from 'next/server';
import { requireServerRole } from '@/lib/serverAuth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireServerRole(['admin', 'convenor', 'college']);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(req.url);
    const requestedAffl = searchParams.get('afflNo');

    const query = auth.db
      .from('replacements')
      .select(`
        *,
        registration:registrations (
          id,
          item_id,
          college_affl_no,
          chest_no,
          cic_no,
          created_at
        ),
        original_student:students!original_student_id (
          id,
          name,
          college_affl_no,
          class,
          phase,
          cic_no
        ),
        replacement_student:students!replacement_student_id (
          id,
          name,
          college_affl_no,
          class,
          phase,
          cic_no
        )
      `)
      .order('created_at', { ascending: false });

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Filter by college affiliation if requested or if caller is a college role
    const getRepAffl = (r: any) =>
      Number(
        r.registration?.college_affl_no ??
        r.original_student?.college_affl_no ??
        r.replacement_student?.college_affl_no ??
        r.college_affl_no
      );

    let result = data || [];
    if (auth.role === 'college') {
      if (!auth.collegeAfflNo) {
        return NextResponse.json({ error: 'College affiliation missing on session.' }, { status: 403 });
      }
      result = result.filter(r => getRepAffl(r) === Number(auth.collegeAfflNo));
    } else if (requestedAffl) {
      result = result.filter(r => getRepAffl(r) === Number(requestedAffl));
    }

    return NextResponse.json({ replacements: result });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
