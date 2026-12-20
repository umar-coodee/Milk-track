import { addDays, daysBetween, eachDate, monthEnd, monthStart } from './dates';

export type PendingSub = {
  household_id: string;
  product_id: string;
  shift: string;
  active_from: string;
  cadence: string;
};
export type PendingLog = { household_id: string; product_id: string; delivery_date: string; shift: string; status: string };
export type PendingPause = { household_id: string; product_id: string | null; start_date: string; end_date: string };

/**
 * Dates (up to `today`) in the month that still need a decision: either a `pending` row, or a scheduled
 * delivery with no row at all. The bill must not be issued while this list is non-empty (memory.md #7).
 */
export function findPendingDates(opts: {
  householdId: string; month: string; today: string; subs: PendingSub[]; logs: PendingLog[]; pauses: PendingPause[];
}): string[] {
  const start = monthStart(opts.month);
  const end = monthEnd(opts.month) < opts.today ? monthEnd(opts.month) : opts.today;
  const out = new Set<string>();
  if (end < start) return [];
  for (const l of opts.logs) {
    if (l.household_id === opts.householdId && l.status === 'pending' && l.delivery_date >= start && l.delivery_date <= end) out.add(l.delivery_date);
  }
  const have = new Set(opts.logs.filter((l) => l.household_id === opts.householdId).map((l) => `${l.product_id}|${l.delivery_date}|${l.shift}`));
  for (const s of opts.subs.filter((x) => x.household_id === opts.householdId)) {
    if (s.cadence === 'on_demand') continue;
    const shifts = s.cadence === 'twice_daily' ? ['morning', 'evening'] : [s.shift === 'any' ? 'morning' : s.shift];
    const from = s.active_from > start ? s.active_from : start;
    for (const d of eachDate(from, end)) {
      if (s.cadence === 'alternate_days' && daysBetween(s.active_from, d) % 2 !== 0) continue;
      const paused = opts.pauses.some((p) => p.household_id === s.household_id && (!p.product_id || p.product_id === s.product_id) && p.start_date <= d && d <= p.end_date);
      if (paused) continue;
      for (const sh of shifts) if (!have.has(`${s.product_id}|${d}|${sh}`)) out.add(d);
    }
  }
  return [...out].sort();
}
export { addDays };
