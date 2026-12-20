import { useEffect, useState } from 'react';
export {
  STARTING_SOON_WINDOW_MS,
  computeAutoScheduleStatus,
  getEffectiveScheduleStatus,
} from './scheduleStatusCore';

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
