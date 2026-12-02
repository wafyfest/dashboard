import crypto from 'crypto';

export const SUPERVISOR_TOKEN_COOKIE = 'arts_fest_supervisor_token';
export const SUPERVISOR_SESSION_MAX_AGE_SEC = 86400; // 24 hours

export interface SupervisorTokenPayload {
  code: string;
  cic_no: string;
  supervisor_name: string;
  college_affl_no: number;
  college_name: string;
  exp: number;
}

function getSigningSecret(): string {
  const secret =
    process.env.SUPERVISOR_SESSION_SECRET ||
    process.env.STUDENT_SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) {
    const fallbackSeed =
      process.env.NEXT_PUBLIC_SUPABASE_URL || 'wsf-supervisor-session-fallback-secret';
    return crypto.createHash('sha256').update(fallbackSeed).digest('hex');
  }
  return secret;
}

/**
 * Create an HMAC-SHA256 signed token for a verified supervisor college assignment.
 */
export function signSupervisorToken(data: {
  code: string;
  cic_no: string;
  supervisor_name: string;
  college_affl_no: number;
  college_name: string;
}): string {
  const payload: SupervisorTokenPayload = {
    code: String(data.code).trim().toUpperCase(),
    cic_no: String(data.cic_no).trim(),
    supervisor_name: String(data.supervisor_name),
    college_affl_no: Number(data.college_affl_no),
    college_name: String(data.college_name),
    exp: Math.floor(Date.now() / 1000) + SUPERVISOR_SESSION_MAX_AGE_SEC,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

/**
 * Verify an HMAC-SHA256 signed supervisor session token.
 * Returns null if the signature is invalid, malformed, or expired.
 */
export function verifySupervisorToken(
  token: string | undefined | null
): SupervisorTokenPayload | null {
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
    ) as SupervisorTokenPayload;
    if (
      !parsed ||
      !parsed.code ||
      !parsed.college_affl_no ||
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
