/**
 * MilkTrack billing engine — PURE and deterministic (no DB, no clock).
 * All money maths is done in integer cents so there are no float errors.
 *
 * Rules (see docs/memory.md invariants 3, 4, 7):
 *  - Only `delivered` and `adjusted_extra` rows are billed.
 *    skipped_customer / skipped_vendor / paused_vacation / pending add 0.
 *  - Each row is billed at its OWN unit_price_snapshot (rate-at-date),
 *    so a mid-month price change never touches past days.
 *  - Rows are grouped by (product, price, one-off) so the bill shows
 *    a separate line per rate tier.
 *  - Line total is rounded half-up to 2 decimals; the final bill is
 *    rounded half-up to whole rupees (rounding_delta is shown).
 */

export const BILLABLE_STATUSES = ['delivered', 'adjusted_extra'] as const;

export type BillableLog = {
  product_id: string;
  product_name: string;
  unit_label: string;
  status: string;
  qty_delivered: number;
  unit_price_snapshot: number;
  delivery_date: string; // YYYY-MM-DD
  is_one_off?: boolean;
};

export type BillAdjustmentInput = {
  type: string;
  amount: number; // signed: negative = credit/discount, positive = surcharge
  reason: string;
};

export type BillLine = {
  key: string;
  product_id: string;
  product_name: string;
  unit_label: string;
  unit_price: number;
  qty: number;
  line_total: number;
  from_date: string;
  to_date: string;
  is_one_off: boolean;
};

export type BillResult = {
  lines: BillLine[];
  consumption_total: number;
  adjustments_total: number;
  adjustments: BillAdjustmentInput[];
  previous_balance: number;
  exact_total: number;
  rounded_total: number;
  rounding_delta: number;
};

const toCents = (n: number) => Math.round(n * 100);
const fromCents = (c: number) => c / 100;

/** Half-up rounding of a quantity*price product, in cents. qty/price may have up to 2 decimals. */
export function lineTotalCents(qty: number, unitPrice: number): number {
  const q = Math.round(qty * 100); // hundredths of a unit
  const p = Math.round(unitPrice * 100); // cents
  return Math.floor((q * p + 50) / 100);
}

export function roundHalfUp2(n: number): number {
  return fromCents(Math.floor(n * 100 + 0.5 + 1e-9));
}

export function computeBill(input: {
  logs: BillableLog[];
  previousBalance?: number;
  adjustments?: BillAdjustmentInput[];
}): BillResult {
  const groups = new Map<string, { qtyHundredths: number; priceCents: number; line: Omit<BillLine, 'qty' | 'line_total'> }>();

  for (const log of input.logs) {
    if (!(BILLABLE_STATUSES as readonly string[]).includes(log.status)) continue;
    if (!(log.qty_delivered > 0)) continue;
    const priceCents = toCents(log.unit_price_snapshot);
    const oneOff = !!log.is_one_off;
    const key = `${log.product_id}|${priceCents}|${oneOff ? 1 : 0}`;
    const g = groups.get(key);
    const qh = Math.round(log.qty_delivered * 100);
    if (g) {
      g.qtyHundredths += qh;
      if (log.delivery_date < g.line.from_date) g.line.from_date = log.delivery_date;
      if (log.delivery_date > g.line.to_date) g.line.to_date = log.delivery_date;
    } else {
      groups.set(key, {
        qtyHundredths: qh,
        priceCents,
        line: {
          key,
          product_id: log.product_id,
          product_name: log.product_name,
          unit_label: log.unit_label,
          unit_price: log.unit_price_snapshot,
          from_date: log.delivery_date,
          to_date: log.delivery_date,
          is_one_off: oneOff,
        },
      });
    }
  }

  const lines: BillLine[] = [...groups.values()]
    .map((g) => ({
      ...g.line,
      qty: g.qtyHundredths / 100,
      line_total: fromCents(Math.floor((g.qtyHundredths * g.priceCents + 50) / 100)),
    }))
    .sort((a, b) => a.product_name.localeCompare(b.product_name) || a.from_date.localeCompare(b.from_date));

  const consumptionCents = lines.reduce((s, l) => s + toCents(l.line_total), 0);
  const adjustments = input.adjustments ?? [];
  const adjustmentsCents = adjustments.reduce((s, a) => s + toCents(a.amount), 0);
  const previousCents = toCents(input.previousBalance ?? 0);
  const exactCents = consumptionCents + adjustmentsCents + previousCents;
  const rounded = Math.floor((exactCents + 50) / 100); // half-up to whole rupee

  return {
    lines,
    consumption_total: fromCents(consumptionCents),
    adjustments_total: fromCents(adjustmentsCents),
    adjustments,
    previous_balance: fromCents(previousCents),
    exact_total: fromCents(exactCents),
    rounded_total: rounded,
    rounding_delta: fromCents(rounded * 100 - exactCents),
  };
}

/** Empty returnable bottles still with the household (derived, never stored). */
export function computeBottlesDue(opening: number, logs: { status: string; qty_delivered: number; empties_returned: number }[]): number {
  let delivered = 0;
  let returned = 0;
  for (const l of logs) {
    if ((BILLABLE_STATUSES as readonly string[]).includes(l.status)) delivered += Math.round(l.qty_delivered);
    returned += l.empties_returned || 0;
  }
  return opening + delivered - returned;
}

/** Status of a bill after payments. */
export function billStatusAfterPayment(roundedTotal: number, amountPaid: number): 'issued' | 'partially_paid' | 'paid' {
  if (amountPaid <= 0) return 'issued';
  if (amountPaid >= roundedTotal) return 'paid';
  return 'partially_paid';
}

/** Amount that carries into the next month (negative = advance credit). */
export function carryForward(roundedTotal: number, amountPaid: number): number {
  return fromCents(toCents(roundedTotal) - toCents(amountPaid));
}
