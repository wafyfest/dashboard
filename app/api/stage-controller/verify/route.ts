import { NextRequest, NextResponse } from 'next/server';
import { requireServerRole } from '@/lib/serverAuth';
import {
  STAGE_TOKEN_COOKIE,
  STAGE_SESSION_MAX_AGE_SEC,
  getAssignedStageForUser,
  getDefaultStageAccessCode,
  signStageToken,
  verifyStageToken,
} from '@/lib/stageSession';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function loadStagesWithAccessCodes(db: any): Promise<{
  stages: Array<{ id: string; stage_number: number; name: string; access_code: string }>;
  hasAccessCodeColumn: boolean;
}> {
  const res = await db
    .from('stages')
    .select('id, stage_number, name, access_code')
    .order('stage_number', { ascending: true });

  if (res.error?.message?.includes('access_code')) {
    const fallback = await db
      .from('stages')
      .select('id, stage_number, name')
      .order('stage_number', { ascending: true });
    const rows = (fallback.data || []).map((s: any) => ({
      id: s.id,
      stage_number: Number(s.stage_number),
      name: s.name || `Stage ${s.stage_number}`,
      access_code: getDefaultStageAccessCode(Number(s.stage_number)),
    }));
    return { stages: rows, hasAccessCodeColumn: false };
  }

  const rows = (res.data || []).map((s: any) => ({
    id: s.id,
    stage_number: Number(s.stage_number),
    name: s.name || `Stage ${s.stage_number}`,
    access_code:
      s.access_code && String(s.access_code).trim()
        ? String(s.access_code).trim().toUpperCase()
        : getDefaultStageAccessCode(Number(s.stage_number)),
  }));
  return { stages: rows, hasAccessCodeColumn: true };
}

export async function GET(req: NextRequest) {
  const auth = await requireServerRole(['stage_controller', 'admin', 'result_entry']);
  if (!auth.ok) return auth.response;

  try {
    const assignedStageNumber = await getAssignedStageForUser(auth);
    const token = verifyStageToken(req.cookies.get(STAGE_TOKEN_COOKIE)?.value);
    const isTokenValidForUser = Boolean(token && token.userId === auth.userId);

    const verifiedStageNumber =
      isTokenValidForUser &&
      (assignedStageNumber === null || token!.stageNumber === assignedStageNumber)
        ? token!.stageNumber
        : null;

    const includeCodes = new URL(req.url).searchParams.get('includeCodes') === '1';
    let stageCodes: Array<{ id: string; stage_number: number; name: string; access_code: string }> | undefined;
    let hasAccessCodeColumn = true;

    if (includeCodes && auth.role === 'admin') {
      const loaded = await loadStagesWithAccessCodes(auth.db);
      stageCodes = loaded.stages;
      hasAccessCodeColumn = loaded.hasAccessCodeColumn;
    }

    return NextResponse.json({
      role: auth.role,
      isAdmin: auth.role === 'admin',
      isReadOnly: auth.role === 'result_entry',
      assignedStageNumber,
      verifiedStageNumber,
      verifiedStageName: verifiedStageNumber ? token!.stageName : null,
      ...(stageCodes ? { stageCodes, hasAccessCodeColumn } : {}),
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to check stage verification.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body?.action || 'verify');

    if (action === 'logout') {
      const res = NextResponse.json({ success: true });
      res.cookies.set(STAGE_TOKEN_COOKIE, '', {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 0,
      });
      return res;
    }

    if (action === 'update_code') {
      const auth = await requireServerRole(['admin']);
      if (!auth.ok) return auth.response;

      const stageNumber = Number(body?.stageNumber);
      const newCode = String(body?.accessCode ?? '').trim().toUpperCase();
      if (!stageNumber || Number.isNaN(stageNumber) || newCode.length < 4) {
        return NextResponse.json(
          { error: 'Valid stageNumber and accessCode (min 4 characters) are required.' },
          { status: 400 }
        );
      }

      const { error } = await auth.db
        .from('stages')
        .update({ access_code: newCode })
        .eq('stage_number', stageNumber);

      if (error) {
        if (error.message?.includes('access_code')) {
          return NextResponse.json(
            { error: 'Run migration 20261219010000_stage_controller_verification.sql in Supabase SQL Editor to customize codes.' },
            { status: 400 }
          );
        }
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({ success: true, stageNumber, accessCode: newCode });
    }

    if (action === 'verify') {
      const auth = await requireServerRole(['stage_controller', 'admin']);
      if (!auth.ok) return auth.response;

      const stageNumber = Number(body?.stageNumber);
      const accessCode = String(body?.accessCode ?? '').trim().toUpperCase();

      if (!stageNumber || Number.isNaN(stageNumber) || !accessCode) {
        return NextResponse.json(
          { error: 'Both Stage selection and Stage Access Code are required.' },
          { status: 400 }
        );
      }

      const assignedStageNumber = await getAssignedStageForUser(auth);
      if (assignedStageNumber !== null && stageNumber !== assignedStageNumber) {
        return NextResponse.json(
          { error: `Forbidden: your account is restricted to Stage ${assignedStageNumber}.` },
          { status: 403 }
        );
      }

      const { stages } = await loadStagesWithAccessCodes(auth.db);
      const targetStage = stages.find(s => s.stage_number === stageNumber);
      if (!targetStage) {
        return NextResponse.json({ error: 'Selected stage not found.' }, { status: 404 });
      }

      if (accessCode !== targetStage.access_code.trim().toUpperCase()) {
        return NextResponse.json(
          { error: 'Invalid Stage Access Code. Please verify with the Fest Admin.' },
          { status: 401 }
        );
      }

      const token = signStageToken({
        userId: auth.userId,
        stageNumber: targetStage.stage_number,
        stageName: targetStage.name,
      });

      const res = NextResponse.json({
        success: true,
        verifiedStageNumber: targetStage.stage_number,
        verifiedStageName: targetStage.name,
      });

      res.cookies.set(STAGE_TOKEN_COOKIE, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: STAGE_SESSION_MAX_AGE_SEC,
      });

      return res;
    }

    return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Stage verification failed.' }, { status: 500 });
  }
}
