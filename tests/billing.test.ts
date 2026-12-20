import { describe, it, expect } from 'vitest';
import { computeBill, computeBottlesDue, carryForward, billStatusAfterPayment, type BillableLog } from '@/lib/billing';

const MILK = { product_id: 'milk', product_name: 'Fresh Buffalo Milk', unit_label: 'L' };
const WATER = { product_id: 'water', product_name: '19L Water', unit_label: 'bottle' };

function day(d: number) {
  return `2026-12-${String(d).padStart(2, '0')}`;
}

/** House 14-B, December 2026 golden fixture from memory.md */
function houseFixture(): BillableLog[] {
  const logs: BillableLog[] = [];
  for (let d = 1; d <= 31; d++) {
    const price = d < 15 ? 220 : 240;
    let status = 'delivered';
    let qty = 1.5;
    if (d === 7) { status = 'paused_vacation'; qty = 0; }
    if (d === 25) { status = 'skipped_customer'; qty = 0; }
    if (d === 20) { status = 'adjusted_extra'; qty = 2.0; }
    logs.push({ ...MILK, status, qty_delivered: qty, unit_price_snapshot: price, delivery_date: day(d) });
  }
  [3, 9, 16, 23].forEach((d) =>
    logs.push({ ...WATER, status: 'delivered', qty_delivered: 1, unit_price_snapshot: 150, delivery_date: day(d) }),
  );
  return logs;
}

describe('billing engine — golden tests', () => {
  it('U-01 mid-month hike + water + arrears + credit = 11,170', () => {
    const bill = computeBill({
      logs: houseFixture(),
      previousBalance: 500,
      adjustments: [{ type: 'credit', amount: -100, reason: 'spilled milk' }],
    });
    const milk = bill.lines.filter((l) => l.product_id === 'milk');
    expect(milk).toHaveLength(2);
    expect(milk[0]).toMatchObject({ qty: 19.5, unit_price: 220, line_total: 4290 });
    expect(milk[1]).toMatchObject({ qty: 24.5, unit_price: 240, line_total: 5880 });
    expect(bill.consumption_total).toBe(10770);
    expect(bill.exact_total).toBe(11170);
    expect(bill.rounded_total).toBe(11170);
    expect(bill.rounding_delta).toBe(0);
  });

  it('U-02 fractional milk half-up rounding', () => {
    const bill = computeBill({
      logs: [{ ...MILK, status: 'delivered', qty_delivered: 0.75, unit_price_snapshot: 225.5, delivery_date: day(1) }],
    });
    expect(bill.lines[0].line_total).toBe(169.13);
    expect(bill.rounded_total).toBe(169);
    expect(bill.rounding_delta).toBe(-0.13);
  });

  it('U-03 zero deliveries still shows arrears', () => {
    const logs: BillableLog[] = [];
    for (let d = 1; d <= 31; d++) logs.push({ ...MILK, status: 'paused_vacation', qty_delivered: 0, unit_price_snapshot: 220, delivery_date: day(d) });
    const bill = computeBill({ logs, previousBalance: 500 });
    expect(bill.consumption_total).toBe(0);
    expect(bill.rounded_total).toBe(500);
  });

  it('U-04 advance overpayment carries as negative balance', () => {
    expect(carryForward(4000, 5000)).toBe(-1000);
    expect(billStatusAfterPayment(4000, 5000)).toBe('paid');
    const next = computeBill({ logs: [], previousBalance: carryForward(4000, 5000) });
    expect(next.previous_balance).toBe(-1000);
  });

  it('U-05 price snapshot keeps override household at its own rate', () => {
    const bill = computeBill({
      logs: [
        { ...MILK, status: 'delivered', qty_delivered: 2, unit_price_snapshot: 200, delivery_date: day(14) },
        { ...MILK, status: 'delivered', qty_delivered: 2, unit_price_snapshot: 200, delivery_date: day(16) },
      ],
    });
    expect(bill.lines).toHaveLength(1);
    expect(bill.lines[0].unit_price).toBe(200);
    expect(bill.consumption_total).toBe(800);
  });

  it('U-06 empty bottle derived maths', () => {
    const logs = [
      { status: 'delivered', qty_delivered: 1, empties_returned: 1 },
      { status: 'delivered', qty_delivered: 1, empties_returned: 1 },
      { status: 'delivered', qty_delivered: 1, empties_returned: 1 },
      { status: 'delivered', qty_delivered: 1, empties_returned: 0 },
      { status: 'skipped_vendor', qty_delivered: 0, empties_returned: 0 },
    ];
    expect(computeBottlesDue(2, logs)).toBe(3);
  });

  it('U-07 skipped / paused days bill 0', () => {
    const bill = computeBill({
      logs: ['skipped_customer', 'skipped_vendor', 'paused_vacation', 'pending'].map((status, i) => ({
        ...MILK, status, qty_delivered: 1.5, unit_price_snapshot: 220, delivery_date: day(i + 1),
      })),
    });
    expect(bill.consumption_total).toBe(0);
    expect(bill.lines).toHaveLength(0);
  });

  it('U-08 one-off extra is a separate line', () => {
    const bill = computeBill({
      logs: [
        { ...MILK, status: 'delivered', qty_delivered: 1, unit_price_snapshot: 220, delivery_date: day(1) },
        { product_id: 'yogurt', product_name: 'Yogurt', unit_label: 'pack', status: 'delivered', qty_delivered: 1, unit_price_snapshot: 180, delivery_date: day(2), is_one_off: true },
      ],
    });
    expect(bill.lines.find((l) => l.product_id === 'yogurt')).toMatchObject({ line_total: 180, is_one_off: true });
    expect(bill.consumption_total).toBe(400);
  });

  it('QA: 10 days @200 + 10 days @220, 2 L/day = exactly 8,400', () => {
    const logs: BillableLog[] = [];
    for (let d = 1; d <= 20; d++) logs.push({ ...MILK, status: 'delivered', qty_delivered: 2, unit_price_snapshot: d <= 10 ? 200 : 220, delivery_date: day(d) });
    expect(computeBill({ logs }).rounded_total).toBe(8400);
  });

  it('QA: bill 5,000 paid 4,000 -> next month starts with +1,000', () => {
    expect(carryForward(5000, 4000)).toBe(1000);
    expect(billStatusAfterPayment(5000, 4000)).toBe('partially_paid');
  });

  it('QA: skipping 3 days excludes them from total quantity', () => {
    const logs: BillableLog[] = [];
    for (let d = 1; d <= 10; d++) logs.push({ ...MILK, status: d <= 3 ? 'skipped_vendor' : 'delivered', qty_delivered: d <= 3 ? 0 : 2, unit_price_snapshot: 220, delivery_date: day(d) });
    expect(computeBill({ logs }).lines[0].qty).toBe(14);
  });
});
