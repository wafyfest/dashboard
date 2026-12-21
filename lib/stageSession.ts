import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import type { ServerAuthResult } from '@/lib/serverAuth';

export const STAGE_TOKEN_COOKIE = 'arts_fest_stage_token';
export const STAGE_SESSION_MAX_AGE_SEC = 86400; // 24 hours
export const MASTER_STAGE_NUMBER = 0;

export interface StageTokenPayload {
  userId: string;
  stageNumber: number;
  stageName: string;
  exp: number;
}

function getSigningSecret(): string {
  const secret =
    process.env.STAGE_SESSION_SECRET ||
    process.env.SUPERVISOR_SESSION_SECRET ||
    process.env.STUDENT_SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) {
    const fallbackSeed =
      process.env.NEXT_PUBLIC_SUPABASE_URL || 'wsf-stage-session-fallback-secret';
    return crypto.createHash('sha256').update(fallbackSeed).digest('hex');
  }
  return secret;
}

/**
 * Deterministic fallback access code for a stage when `stages.access_code`
 * has not yet been populated or migrated.
 */
export function getDefaultStageAccessCode(stageNumber: number): string {
  const digest = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`wsf-stage-code:${stageNumber}`)
    .digest('hex')
    .slice(0, 4)
    .toUpperCase();
  return `STG${stageNumber}-${digest}`;
}

export function getDefaultMasterStageAccessCode(): string {
  const digest = crypto
    .createHmac('sha256', getSigningSecret())
    .update('wsf-master-stage-code')
    .digest('hex')
    .slice(0, 4)
    .toUpperCase();
  return `MASTER-${digest}`;
}

export function signStageToken(data: {
  userId: string;
  stageNumber: number;
  stageName: string;
}): string {
  const payload: StageTokenPayload = {
    userId: String(data.userId),
    stageNumber: Number(data.stageNumber),
    stageName: String(data.stageName),
    exp: Math.floor(Date.now() / 1000) + STAGE_SESSION_MAX_AGE_SEC,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyStageToken(
  token: string | undefined | null
): StageTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as StageTokenPayload;
    if (
      !parsed ||
      !parsed.userId ||
      typeof parsed.stageNumber !== 'number' ||
      Number.isNaN(parsed.stageNumber) ||
      parsed.stageNumber < 0 ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Resolves a stage_controller user's account-level assigned stage_number (if explicitly set
 * on `profiles.stage_number`). Returns null when controllers share a login and select
 * their stage via the Stage Access Code gate.
 */
export async function getAssignedStageForUser(
  auth: ServerAuthResult
): Promise<number | null> {
  if (auth.role !== 'stage_controller') return null;

  const { data, error } = await auth.db
    .from('profiles')
    .select('stage_number')
    .eq('id', auth.userId)
    .maybeSingle();

  if (error || data?.stage_number == null) return null;

  const num = Number(data.stage_number);
  if (num === MASTER_STAGE_NUMBER) return MASTER_STAGE_NUMBER;
  return Number.isFinite(num) && num > 0 ? num : null;
}

/**
 * Server-side guard for stage_controller mutations (code letters, attendance, stage status).
 * Non-stage_controller roles (admin, convenor, result_entry) pass through.
 * For stage_controller, requires a verified stage cookie matching the event's scheduled stage_number
 * (and matching any account-level stage assignment).
 */
export async function assertStageControllerAccess(
  req: NextRequest,
  auth: ServerAuthResult,
  itemId: number
): Promise<NextResponse | null> {
  if (auth.role !== 'stage_controller') return null;

  const token = verifyStageToken(req.cookies.get(STAGE_TOKEN_COOKIE)?.value);

  if (!token || token.userId !== auth.userId) {
    return NextResponse.json(
      { error: 'Stage verification required. Please verify your stage access code.' },
      { status: 403 }
    );
  }

  // Master Stage Controller (stageNumber === 0): only verify account-level restriction, skip schedule lookup
  if (token.stageNumber === MASTER_STAGE_NUMBER) {
    const assignedStage = await getAssignedStageForUser(auth);
    if (assignedStage !== null && assignedStage !== MASTER_STAGE_NUMBER) {
      return NextResponse.json(
        { error: `Forbidden: your account is restricted to Stage ${assignedStage}.` },
        { status: 403 }
      );
    }
    return null;
  }

  const [assignedStage, { data: scheduleRow, error: schErr }] = await Promise.all([
    getAssignedStageForUser(auth),
    auth.db
      .from('schedules')
      .select('stage_number')
      .eq('item_id', itemId)
      .maybeSingle(),
  ]);

  if (assignedStage !== null && token.stageNumber !== assignedStage) {
    return NextResponse.json(
      { error: `Forbidden: your account is restricted to ${assignedStage === MASTER_STAGE_NUMBER ? 'Master Controller' : `Stage ${assignedStage}`}.` },
      { status: 403 }
    );
  }

  if (schErr) {
    return NextResponse.json({ error: schErr.message }, { status: 500 });
  }

  const eventStage = scheduleRow?.stage_number != null ? Number(scheduleRow.stage_number) : null;
  if (eventStage === null || eventStage !== token.stageNumber) {
    return NextResponse.json(
      { error: `Forbidden: this event is not scheduled on your verified Stage ${token.stageNumber}.` },
      { status: 403 }
    );
  }

  return null;
}
