import { useEffect, useState } from 'react';
import { Schedule, StageStatus } from '@/lib/types/fest';

/** Lead time before `starting` when status automatically becomes `Starting_Soon` (15 minutes). */
export const STARTING_SOON_WINDOW_MS = 15 * 60 * 1000;

/**
 * Computes the automatic schedule status from `starting` and `ending` timestamps.
 *
 * - Before `starting - 15m` -> `'Upcoming'`
 * - Within 15m before `starting` -> `'Starting_Soon'`
 * - Between `starting` and `ending` (or `>= starting` if `ending` is unset) -> `'On_Going'`
 * - At or after `ending` -> `'Ended'`
 */
export function computeAutoScheduleStatus(
  starting?: string | null,
  ending?: string | null,
  nowMs: number = Date.now()
): StageStatus {
  if (!starting) return 'Upcoming';
  const startMs = new Date(starting).getTime();
  if (Number.isNaN(startMs)) return 'Upcoming';

  const endMs = ending ? new Date(ending).getTime() : NaN;
  if (!Number.isNaN(endMs) && nowMs >= endMs) {
    return 'Ended';
  }

  if (nowMs >= startMs) {
    return 'On_Going';
  }

  if (startMs - nowMs <= STARTING_SOON_WINDOW_MS) {
    return 'Starting_Soon';
  }

  return 'Upcoming';
}

/**
 * Returns the effective status for a schedule:
 * - If `status_override` is true, preserves the manually set `status`.
 * - Otherwise, computes the status automatically from `starting` and `ending`.
 */
export function getEffectiveScheduleStatus(
  schedule?: Pick<Schedule, 'starting' | 'ending' | 'status' | 'status_override'> | null,
  nowMs: number = Date.now()
): StageStatus {
  if (!schedule) return 'Upcoming';
  if (schedule.status_override) {
    return schedule.status || 'Upcoming';
  }
  return computeAutoScheduleStatus(schedule.starting, schedule.ending, nowMs);
}

/**
 * React hook that returns the current epoch timestamp in ms and refreshes periodically
 * so time-based schedule statuses transition live in the UI.
 */
export function useCurrentTimeMs(intervalMs: number = 15000): number {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    setNowMs(Date.now());
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);

  return nowMs;
}
