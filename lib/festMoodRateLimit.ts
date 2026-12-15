/**
 * Lightweight in-memory cooldown rate limiter to protect Secondary Supabase
 * from rapid-fire spam bursts on Fest Mood write endpoints.
 */
const cooldownMap = new Map<string, number>();

export function checkCooldown(
  key: string,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const prev = cooldownMap.get(key) ?? 0;

  if (now - prev < windowMs) {
    const retryAfterSec = Math.ceil((windowMs - (now - prev)) / 1000);
    return { allowed: false, retryAfterSec };
  }

  cooldownMap.set(key, now);

  if (cooldownMap.size > 5000) {
    for (const [k, ts] of cooldownMap.entries()) {
      if (now - ts > 120_000) cooldownMap.delete(k);
    }
  }

  return { allowed: true, retryAfterSec: 0 };
}
