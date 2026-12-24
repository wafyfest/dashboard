import { NextRequest, NextResponse } from 'next/server';
import { requireServerRole } from '@/lib/serverAuth';
import { isVolunteerEligibleClass } from '@/lib/types/fest';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_ROLES = ['admin', 'convenor', 'college'];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizePhone10(raw: unknown): string {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

export async function GET(req: NextRequest) {
  const auth = await requireServerRole(ALLOWED_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const requestedAffl = req.nextUrl.searchParams.get('college_affl_no');
    const scopedAffl =
      auth.role === 'college'
        ? auth.collegeAfflNo
        : requestedAffl && /^\d+$/.test(requestedAffl)
        ? Number(requestedAffl)
        : null;

    if (auth.role === 'college' && scopedAffl === null) {
      return NextResponse.json({ error: 'College affiliation not found.' }, { status: 403 });
    }

    const categoriesQuery = auth.db
      .from('volunteer_categories')
      .select('id, name, needed_count, requires_tshirt, created_at, updated_at')
      .order('created_at', { ascending: true });

    let quotasQuery = auth.db
      .from('volunteer_college_quotas')
      .select('id, college_affl_no, category_id, assigned_count, created_at, updated_at')
      .order('college_affl_no', { ascending: true });

    let volunteersQuery = auth.db
      .from('volunteers')
      .select(
        'id, college_affl_no, student_id, category_id, duty_preference, phone, place, tshirt_size, status, notes, created_at, updated_at'
      )
      .order('created_at', { ascending: false });

    if (scopedAffl !== null) {
      quotasQuery = quotasQuery.eq('college_affl_no', scopedAffl);
      volunteersQuery = volunteersQuery.eq('college_affl_no', scopedAffl);
    }

    const [catRes, quotaRes, volRes] = await Promise.all([
      categoriesQuery,
      quotasQuery,
      volunteersQuery,
    ]);

    if (catRes.error) {
      return NextResponse.json({ error: catRes.error.message }, { status: 500 });
    }
    if (quotaRes.error) {
      return NextResponse.json({ error: quotaRes.error.message }, { status: 500 });
    }
    if (volRes.error) {
      return NextResponse.json({ error: volRes.error.message }, { status: 500 });
    }

    return NextResponse.json({
      categories: catRes.data || [],
      quotas: quotaRes.data || [],
      volunteers: volRes.data || [],
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireServerRole(ALLOWED_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const action = String(body?.action || '').trim();

    // ------------------------------------------------------------------
    // Admin / Convenor Category & College Quota Management Actions
    // ------------------------------------------------------------------
    if (
      action === 'create_category' ||
      action === 'update_category' ||
      action === 'delete_category' ||
      action === 'upsert_quota' ||
      action === 'delete_quota'
    ) {
      if (auth.role !== 'admin' && auth.role !== 'convenor') {
        return NextResponse.json(
          { error: 'Forbidden: Only fest admin or convenor can manage volunteer settings.' },
          { status: 403 }
        );
      }

      if (action === 'create_category') {
        const name = String(body?.name ?? '').trim();
        const neededCount = Number(body?.needed_count ?? 1);
        const requiresTshirt = Boolean(body?.requires_tshirt ?? true);
        if (!name || !Number.isInteger(neededCount) || neededCount < 1) {
          return NextResponse.json(
            { error: 'Category name and a valid needed count (>= 1) are required.' },
            { status: 400 }
          );
        }
        const { data, error } = await auth.db
          .from('volunteer_categories')
          .insert({
            name,
            needed_count: neededCount,
            requires_tshirt: requiresTshirt,
          })
          .select('id, name, needed_count, requires_tshirt, created_at, updated_at')
          .single();
        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
        return NextResponse.json({ success: true, data });
      }

      if (action === 'update_category') {
        const id = String(body?.id ?? '').trim();
        const name = String(body?.name ?? '').trim();
        const neededCount = Number(body?.needed_count ?? 1);
        const requiresTshirt = Boolean(body?.requires_tshirt ?? true);
        if (!UUID_RE.test(id) || !name || !Number.isInteger(neededCount) || neededCount < 1) {
          return NextResponse.json(
            { error: 'Valid category ID, name, and needed count (>= 1) are required.' },
            { status: 400 }
          );
        }

        const { data: existingQuotas } = await auth.db
          .from('volunteer_college_quotas')
          .select('assigned_count')
          .eq('category_id', id);
        const totalAllocated = (existingQuotas || []).reduce(
          (sum, q) => sum + Number(q.assigned_count || 0),
          0
        );
        if (neededCount < totalAllocated) {
          return NextResponse.json(
            {
              error: `Cannot reduce needed count to ${neededCount}: ${totalAllocated} slots are already assigned to colleges.`,
            },
            { status: 400 }
          );
        }

        const { data, error } = await auth.db
          .from('volunteer_categories')
          .update({
            name,
            needed_count: neededCount,
            requires_tshirt: requiresTshirt,
            updated_at: new Date().toISOString(),
          })
          .eq('id', id)
          .select('id, name, needed_count, requires_tshirt, created_at, updated_at')
          .single();
        if (error) return NextResponse.json({ error: error.message }, { status: 400 });

        await auth.db
          .from('volunteers')
          .update({ duty_preference: name })
          .eq('category_id', id);

        return NextResponse.json({ success: true, data });
      }

      if (action === 'delete_category') {
        const id = String(body?.id ?? '').trim();
        if (!UUID_RE.test(id)) {
          return NextResponse.json({ error: 'Valid category UUID is required.' }, { status: 400 });
        }
        const { error } = await auth.db.from('volunteer_categories').delete().eq('id', id);
        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
        return NextResponse.json({ success: true });
      }

      if (action === 'upsert_quota') {
        const collegeAfflNo = Number(body?.college_affl_no);
        const categoryId = String(body?.category_id ?? '').trim();
        const assignedCount = Number(body?.assigned_count ?? 1);
        if (
          !Number.isInteger(collegeAfflNo) ||
          collegeAfflNo <= 0 ||
          !UUID_RE.test(categoryId) ||
          !Number.isInteger(assignedCount) ||
          assignedCount < 1
        ) {
          return NextResponse.json(
            { error: 'Valid college affiliation, category ID, and count (>= 1) are required.' },
            { status: 400 }
          );
        }

        const [catRes, catQuotasRes, collegeQuotasRes, collegeStudentsRes] = await Promise.all([
          auth.db
            .from('volunteer_categories')
            .select('id, name, needed_count')
            .eq('id', categoryId)
            .maybeSingle(),
          auth.db
            .from('volunteer_college_quotas')
            .select('college_affl_no, assigned_count')
            .eq('category_id', categoryId),
          auth.db
            .from('volunteer_college_quotas')
            .select('category_id, assigned_count')
            .eq('college_affl_no', collegeAfflNo),
          auth.db
            .from('students')
            .select('id, class')
            .eq('college_affl_no', collegeAfflNo),
        ]);

        if (!catRes.data) {
          return NextResponse.json({ error: 'Category not found.' }, { status: 404 });
        }

        const eligibleStudentsCount = (collegeStudentsRes.data || []).filter((s) =>
          isVolunteerEligibleClass(s.class)
        ).length;

        if (eligibleStudentsCount === 0) {
          return NextResponse.json(
            { error: 'This college has no AL-5 or AL-6 students and is not eligible for volunteering.' },
            { status: 400 }
          );
        }

        const otherCatAssigned = (catQuotasRes.data || [])
          .filter((q) => Number(q.college_affl_no) !== collegeAfflNo)
          .reduce((sum, q) => sum + Number(q.assigned_count || 0), 0);

        if (otherCatAssigned + assignedCount > Number(catRes.data.needed_count || 0)) {
          const remaining = Math.max(0, Number(catRes.data.needed_count || 0) - otherCatAssigned);
          return NextResponse.json(
            {
              error: `Category "${catRes.data.name}" only has ${remaining} slot(s) remaining.`,
            },
            { status: 400 }
          );
        }

        const otherCollegeAssigned = (collegeQuotasRes.data || [])
          .filter((q) => q.category_id !== categoryId)
          .reduce((sum, q) => sum + Number(q.assigned_count || 0), 0);

        if (otherCollegeAssigned + assignedCount > eligibleStudentsCount) {
          const remainingCap = Math.max(0, eligibleStudentsCount - otherCollegeAssigned);
          return NextResponse.json(
            {
              error: `This college only has ${remainingCap} eligible AL-5/AL-6 student capacity remaining (total ${eligibleStudentsCount}).`,
            },
            { status: 400 }
          );
        }

        const { data, error } = await auth.db
          .from('volunteer_college_quotas')
          .upsert(
            {
              college_affl_no: collegeAfflNo,
              category_id: categoryId,
              assigned_count: assignedCount,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'college_affl_no,category_id' }
          )
          .select('id, college_affl_no, category_id, assigned_count, created_at, updated_at')
          .single();

        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
        return NextResponse.json({ success: true, data });
      }

      if (action === 'delete_quota') {
        const id = String(body?.id ?? '').trim();
        if (!UUID_RE.test(id)) {
          return NextResponse.json({ error: 'Valid quota UUID is required.' }, { status: 400 });
        }
        const { error } = await auth.db.from('volunteer_college_quotas').delete().eq('id', id);
        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
        return NextResponse.json({ success: true });
      }
    }

    // ------------------------------------------------------------------
    // Global Volunteer Registration Lock Check for Colleges
    // ------------------------------------------------------------------
    if (auth.role === 'college') {
      const { data: festSettings } = await auth.db
        .from('fest_settings')
        .select('volunteer_reg_locked')
        .eq('id', 1)
        .maybeSingle();

      if (festSettings?.volunteer_reg_locked) {
        return NextResponse.json(
          { error: 'Volunteer registration is currently locked for all colleges by fest administration.' },
          { status: 403 }
        );
      }
    }

    // ------------------------------------------------------------------
    // Volunteer Registration / Update / Delete
    // ------------------------------------------------------------------
    if (action === 'register') {
      const payload = body?.payload;
      if (!payload || typeof payload !== 'object') {
        return NextResponse.json({ error: 'Invalid volunteer payload.' }, { status: 400 });
      }
      const targetAffl = Number(payload.college_affl_no);
      if (
        auth.role === 'college' &&
        (auth.collegeAfflNo === null || Number.isNaN(targetAffl) || Number(auth.collegeAfflNo) !== targetAffl)
      ) {
        return NextResponse.json(
          { error: 'Forbidden: you can only register volunteers for your own college.' },
          { status: 403 }
        );
      }

      const studentId = String(payload.student_id || '').trim();
      const categoryId = payload.category_id ? String(payload.category_id).trim() : null;
      const phone = normalizePhone10(payload.phone);
      const place = String(payload.place ?? '').trim();

      if (!UUID_RE.test(studentId)) {
        return NextResponse.json({ error: 'Valid student is required.' }, { status: 400 });
      }
      if (!/^\d{10}$/.test(phone)) {
        return NextResponse.json(
          { error: 'Enter a valid 10-digit phone number without +91.' },
          { status: 400 }
        );
      }
      if (!place) {
        return NextResponse.json(
          { error: 'Exact place and nearby main place are required.' },
          { status: 400 }
        );
      }

      const [studentRes, blockedRes, dupRes] = await Promise.all([
        auth.db
          .from('students')
          .select('id, college_affl_no, class')
          .eq('id', studentId)
          .maybeSingle(),
        auth.db
          .from('blocked_students')
          .select('reason')
          .eq('student_id', studentId)
          .eq('is_active', true)
          .maybeSingle(),
        auth.db
          .from('volunteers')
          .select('id')
          .eq('student_id', studentId)
          .maybeSingle(),
      ]);

      if (!studentRes.data || Number(studentRes.data.college_affl_no) !== targetAffl) {
        return NextResponse.json(
          { error: 'Student does not belong to the selected college.' },
          { status: 400 }
        );
      }
      if (!isVolunteerEligibleClass(studentRes.data.class)) {
        return NextResponse.json(
          { error: 'Only AL-5 and AL-6 students are eligible for volunteering.' },
          { status: 400 }
        );
      }
      if (blockedRes.data) {
        return NextResponse.json(
          {
            error: `Volunteer registration prohibited: Student is blocked from festival participation (${blockedRes.data.reason}).`,
          },
          { status: 403 }
        );
      }
      if (dupRes.data) {
        return NextResponse.json(
          { error: 'This student is already assigned as a volunteer.' },
          { status: 409 }
        );
      }

      let resolvedDutyName = String(payload.duty_preference || '').trim() || 'Volunteer';
      let resolvedTshirt: string | null = payload.tshirt_size ? String(payload.tshirt_size) : null;

      if (categoryId) {
        if (!UUID_RE.test(categoryId)) {
          return NextResponse.json({ error: 'Invalid category ID.' }, { status: 400 });
        }
        const { data: cat } = await auth.db
          .from('volunteer_categories')
          .select('id, name, requires_tshirt')
          .eq('id', categoryId)
          .maybeSingle();
        if (!cat) {
          return NextResponse.json({ error: 'Volunteer category not found.' }, { status: 404 });
        }
        resolvedDutyName = cat.name;
        if (!cat.requires_tshirt) {
          resolvedTshirt = null;
        } else if (!resolvedTshirt) {
          return NextResponse.json(
            { error: 'Please select a T-shirt size for this category.' },
            { status: 400 }
          );
        }

        if (auth.role === 'college') {
          const [quotaRes, countRes] = await Promise.all([
            auth.db
              .from('volunteer_college_quotas')
              .select('assigned_count')
              .eq('college_affl_no', targetAffl)
              .eq('category_id', categoryId)
              .maybeSingle(),
            auth.db
              .from('volunteers')
              .select('id', { count: 'exact', head: true })
              .eq('college_affl_no', targetAffl)
              .eq('category_id', categoryId),
          ]);
          const limit = Number(quotaRes.data?.assigned_count ?? 0);
          const current = Number(countRes.count ?? 0);
          if (limit <= 0) {
            return NextResponse.json(
              { error: 'This category is not assigned to your college.' },
              { status: 403 }
            );
          }
          if (current >= limit) {
            return NextResponse.json(
              { error: `All ${limit} volunteer slot(s) for "${cat.name}" are already filled.` },
              { status: 400 }
            );
          }
        }
      }

      const insertRow = {
        college_affl_no: targetAffl,
        student_id: studentId,
        category_id: categoryId,
        duty_preference: resolvedDutyName,
        phone,
        place,
        tshirt_size: resolvedTshirt,
        status: auth.role === 'college' ? 'Registered' : payload.status || 'Approved',
        notes: payload.notes ? String(payload.notes).trim() : null,
      };

      const { data, error } = await auth.db
        .from('volunteers')
        .insert(insertRow)
        .select(
          'id, college_affl_no, student_id, category_id, duty_preference, phone, place, tshirt_size, status, notes, created_at, updated_at'
        )
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ success: true, data });
    }

    if (action === 'update') {
      const volunteerId = String(body?.volunteerId ?? '').trim();
      const updates = body?.updates;
      if (!volunteerId || !UUID_RE.test(volunteerId) || !updates || typeof updates !== 'object') {
        return NextResponse.json(
          { error: 'Valid volunteer UUID and updates are required.' },
          { status: 400 }
        );
      }

      const { data: existing } = await auth.db
        .from('volunteers')
        .select('id, college_affl_no, student_id, category_id')
        .eq('id', volunteerId)
        .maybeSingle();

      if (!existing) {
        return NextResponse.json({ error: 'Volunteer record not found.' }, { status: 404 });
      }

      if (
        auth.role === 'college' &&
        (auth.collegeAfflNo === null ||
          Number(existing.college_affl_no) !== Number(auth.collegeAfflNo))
      ) {
        return NextResponse.json(
          { error: 'Forbidden: you can only update volunteers for your own college.' },
          { status: 403 }
        );
      }

      const cleanUpdates: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };

      if (updates.student_id !== undefined && updates.student_id !== existing.student_id) {
        const nextStudentId = String(updates.student_id).trim();
        if (!UUID_RE.test(nextStudentId)) {
          return NextResponse.json({ error: 'Invalid student ID.' }, { status: 400 });
        }
        const [stuRes, blockedRes, dupRes] = await Promise.all([
          auth.db
            .from('students')
            .select('id, college_affl_no, class')
            .eq('id', nextStudentId)
            .maybeSingle(),
          auth.db
            .from('blocked_students')
            .select('reason')
            .eq('student_id', nextStudentId)
            .eq('is_active', true)
            .maybeSingle(),
          auth.db
            .from('volunteers')
            .select('id')
            .eq('student_id', nextStudentId)
            .neq('id', volunteerId)
            .maybeSingle(),
        ]);

        if (
          !stuRes.data ||
          Number(stuRes.data.college_affl_no) !== Number(existing.college_affl_no)
        ) {
          return NextResponse.json(
            { error: 'Replacement student must belong to the same college.' },
            { status: 400 }
          );
        }
        if (!isVolunteerEligibleClass(stuRes.data.class)) {
          return NextResponse.json(
            { error: 'Only AL-5 and AL-6 students are eligible for volunteering.' },
            { status: 400 }
          );
        }
        if (blockedRes.data) {
          return NextResponse.json(
            { error: `Student is blocked (${blockedRes.data.reason}).` },
            { status: 403 }
          );
        }
        if (dupRes.data) {
          return NextResponse.json(
            { error: 'Selected student is already assigned as a volunteer.' },
            { status: 409 }
          );
        }
        cleanUpdates.student_id = nextStudentId;
      }

      if (updates.category_id !== undefined) {
        const nextCatId = updates.category_id ? String(updates.category_id).trim() : null;
        if (nextCatId) {
          const { data: cat } = await auth.db
            .from('volunteer_categories')
            .select('id, name, requires_tshirt')
            .eq('id', nextCatId)
            .maybeSingle();
          if (cat) {
            cleanUpdates.category_id = cat.id;
            cleanUpdates.duty_preference = cat.name;
            if (!cat.requires_tshirt) {
              cleanUpdates.tshirt_size = null;
            }
          }
        }
      } else if (updates.duty_preference !== undefined) {
        cleanUpdates.duty_preference = updates.duty_preference;
      }

      if (updates.phone !== undefined) {
        const phone = normalizePhone10(updates.phone);
        if (!/^\d{10}$/.test(phone)) {
          return NextResponse.json(
            { error: 'Enter a valid 10-digit phone number without +91.' },
            { status: 400 }
          );
        }
        cleanUpdates.phone = phone;
      }
      if (updates.place !== undefined) {
        const place = String(updates.place ?? '').trim();
        if (!place) {
          return NextResponse.json(
            { error: 'Exact place and nearby main place are required.' },
            { status: 400 }
          );
        }
        cleanUpdates.place = place;
      }
      if (updates.tshirt_size !== undefined && cleanUpdates.tshirt_size === undefined) {
        cleanUpdates.tshirt_size = updates.tshirt_size || null;
      }
      if (updates.notes !== undefined) cleanUpdates.notes = updates.notes;
      if (updates.status !== undefined && (auth.role === 'admin' || auth.role === 'convenor')) {
        cleanUpdates.status = updates.status;
      }

      const { error } = await auth.db.from('volunteers').update(cleanUpdates).eq('id', volunteerId);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ success: true });
    }

    if (action === 'delete') {
      const idOrStudentId = String(body?.idOrStudentId ?? '').trim();
      if (!idOrStudentId || !UUID_RE.test(idOrStudentId)) {
        return NextResponse.json({ error: 'Valid volunteer UUID is required.' }, { status: 400 });
      }

      if (auth.role === 'college') {
        const { data: existing } = await auth.db
          .from('volunteers')
          .select('college_affl_no')
          .or(`id.eq.${idOrStudentId},student_id.eq.${idOrStudentId}`)
          .maybeSingle();
        if (
          !existing ||
          auth.collegeAfflNo === null ||
          Number(existing.college_affl_no) !== Number(auth.collegeAfflNo)
        ) {
          return NextResponse.json(
            { error: 'Forbidden: you can only delete volunteers for your own college.' },
            { status: 403 }
          );
        }
      }

      const { error } = await auth.db
        .from('volunteers')
        .delete()
        .or(`id.eq.${idOrStudentId},student_id.eq.${idOrStudentId}`);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
