import { NextRequest, NextResponse } from 'next/server';
import { requireServerRole } from '@/lib/serverAuth';
import { getClientIp, rateLimitAsync, rateLimitHeaders } from '@/lib/rateLimit';
import {
  SUPERVISOR_TOKEN_COOKIE,
  SUPERVISOR_SESSION_MAX_AGE_SEC,
  signSupervisorToken,
  verifySupervisorToken,
} from '@/lib/supervisorSession';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VERIFY_LIMIT = 20;
const VERIFY_WINDOW_MS = 15 * 60 * 1000;

/**
 * GET /api/supervisor/verify
 * Returns the currently verified supervisor code & assigned college from the signed HTTP-only cookie.
 */
export async function GET(req: NextRequest) {
  const auth = await requireServerRole(['supervisor', 'admin']);
  if (!auth.ok) return auth.response;

  const token = req.cookies.get(SUPERVISOR_TOKEN_COOKIE)?.value;
  const session = verifySupervisorToken(token);

  if (!session) {
    return NextResponse.json({ verified: false });
  }

  return NextResponse.json({
    verified: true,
    code: session.code,
    cicNo: session.cic_no,
    supervisorName: session.supervisor_name,
    collegeAfflNo: session.college_affl_no,
    collegeName: session.college_name,
  });
}

/**
 * POST /api/supervisor/verify
 * Verifies supervisor code + CIC number against public.supervisor_codes and binds the session cookie.
 */
export async function POST(req: NextRequest) {
  const auth = await requireServerRole(['supervisor', 'admin']);
  if (!auth.ok) return auth.response;

  const ip = getClientIp(req);
  const rl = await rateLimitAsync({
    key: `supervisor-verify:${ip}`,
    limit: VERIFY_LIMIT,
    windowMs: VERIFY_WINDOW_MS,
  });

  if (!rl.allowed) {
    const retryMins = Math.ceil(rl.retryAfterMs / 60_000);
    return NextResponse.json(
      {
        error: `Too many verification attempts. Please wait ${retryMins} minute${retryMins !== 1 ? 's' : ''}.`,
      },
      { status: 429, headers: rateLimitHeaders(rl, VERIFY_LIMIT) }
    );
  }

  let code = '';
  let cicNo = '';
  try {
    const body = await req.json();
    code = String(body?.code ?? '').trim().toUpperCase();
    cicNo = String(body?.cicNo ?? body?.cic_no ?? '').trim();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  if (!code || !cicNo) {
    return NextResponse.json(
      { error: 'Both Supervisor Code (e.g. FSV01) and CIC No are required.' },
      { status: 400 }
    );
  }

  const { data: sup, error: supErr } = await auth.db
    .from('supervisor_codes')
    .select('code, cic_no, supervisor_name, college_affl_no, is_active')
    .eq('code', code)
    .maybeSingle();

  if (supErr) {
    return NextResponse.json({ error: supErr.message }, { status: 500 });
  }

  if (!sup || !sup.is_active) {
    return NextResponse.json(
      { error: 'Invalid or inactive Supervisor Code.' },
      { status: 401, headers: rateLimitHeaders(rl, VERIFY_LIMIT) }
    );
  }

  if (String(sup.cic_no).trim() !== cicNo) {
    return NextResponse.json(
      { error: 'CIC No does not match this Supervisor Code.' },
      { status: 401, headers: rateLimitHeaders(rl, VERIFY_LIMIT) }
    );
  }

  const { data: college } = await auth.db
    .from('colleges')
    .select('affl_no, name, short_name')
    .eq('affl_no', sup.college_affl_no)
    .maybeSingle();

  const collegeName =
    college?.short_name || college?.name || `College #${sup.college_affl_no}`;

  const token = signSupervisorToken({
    code: sup.code,
    cic_no: sup.cic_no,
    supervisor_name: sup.supervisor_name,
    college_affl_no: sup.college_affl_no,
    college_name: collegeName,
  });

  const response = NextResponse.json(
    {
      verified: true,
      code: sup.code,
      cicNo: sup.cic_no,
      supervisorName: sup.supervisor_name,
      collegeAfflNo: sup.college_affl_no,
      collegeName,
    },
    { status: 200, headers: rateLimitHeaders(rl, VERIFY_LIMIT) }
  );

  response.cookies.set(SUPERVISOR_TOKEN_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SUPERVISOR_SESSION_MAX_AGE_SEC,
  });

  return response;
}

/**
 * DELETE /api/supervisor/verify
 * Clears the verified supervisor session cookie.
 */
export async function DELETE() {
  const auth = await requireServerRole(['supervisor', 'admin']);
  if (!auth.ok) return auth.response;

  const response = NextResponse.json({ verified: false });
  response.cookies.set(SUPERVISOR_TOKEN_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return response;
}
