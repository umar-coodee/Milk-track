import { addDays, nowIn } from './dates';

/**
 * A customer pause that starts on `startDate` is applied automatically only if the request is made
 * before the vendor's morning cutoff on the evening before (default 22:00 the previous day).
 * Otherwise it waits for vendor approval (pending_approval).
 */
export function pauseAutoApproved(opts: { startDate: string; morningCutoff: string; timezone: string; now?: Date }): boolean {
  const { date, time } = nowIn(opts.timezone, opts.now);
  const cutoffDate = addDays(opts.startDate, -1);
  const cutoffTime = opts.morningCutoff.slice(0, 5);
  if (date < cutoffDate) return true;
  if (date === cutoffDate) return time < cutoffTime;
  return false;
}
