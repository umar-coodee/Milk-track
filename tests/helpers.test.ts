import { describe, it, expect } from 'vitest';
import { buildBillMessage } from '@/lib/whatsapp';
import { computeBill } from '@/lib/billing';
import { findPendingDates } from '@/lib/pending';
import { pauseAutoApproved } from '@/lib/cutoff';
import { signWebhook, verifyWebhook, hashToken, generateShareToken, rateLimit } from '@/lib/security';
import { resolvePrice } from '@/lib/pricing';

const milk = { product_id: 'm', product_name: 'Milk', unit_label: 'L' };
function fixtureBill() {
  const logs: any[] = [];
  for (let d = 1; d <= 31; d++) {
    const status = d === 7 ? 'paused_vacation' : d === 25 ? 'skipped_customer' : d === 20 ? 'adjusted_extra' : 'delivered';
    const qty = status === 'paused_vacation' || status === 'skipped_customer' ? 0 : d === 20 ? 2 : 1.5;
    logs.push({ ...milk, status, qty_delivered: qty, unit_price_snapshot: d < 15 ? 220 : 240, delivery_date: `2026-12-${String(d).padStart(2, '0')}` });
  }
  [3, 9, 16, 23].forEach((d) => logs.push({ product_id: 'w', product_name: '19L Water', unit_label: 'bottle', status: 'delivered', qty_delivered: 1, unit_price_snapshot: 150, delivery_date: `2026-12-${d}`.replace(/-(\d)$/, '-0$1') }));
  return computeBill({ logs, previousBalance: 500, adjustments: [{ type: 'credit', amount: -100, reason: 'spilled milk' }] });
}

describe('WhatsApp bill text', () => {
  const bill = fixtureBill();
  const input = { vendorName: 'Tariq Dairy & Water', month: '2026-12', billCode: 'MT-202612-0042', houseLabel: '14-B', customerName: 'Tariq Mahmood', lines: bill.lines, adjustments: bill.adjustments, previousBalance: 500, roundedTotal: bill.rounded_total, emptyBottlesDue: 1, paymentDetails: 'JazzCash / EasyPaisa: 0300-XXXXXXX', liveLink: 'https://milktrack.vercel.app/c/abc' };
  it('English shows the two rate tiers and the exact total', () => {
    const t = buildBillMessage(input, 'en');
    expect(t).toContain('*Tariq Dairy & Water — Dec 2026 Bill*');
    expect(t).toContain('• Milk (Dec 1–14): 19.5 L × Rs 220 = Rs 4,290');
    expect(t).toContain('• Milk (Dec 15–31): 24.5 L × Rs 240 = Rs 5,880');
    expect(t).toContain('• 19L Water: 4 bottles × Rs 150 = Rs 600');
    expect(t).toContain('• Prev. Balance: +Rs 500');
    expect(t).toContain('*Total Due: Rs 11,170*');
    expect(t).toContain('Empty Water Bottles Due: 1');
  });
  it('Roman Urdu and Urdu render', () => {
    expect(buildBillMessage(input, 'ur_latn')).toContain('*Kul Raqam: Rs 11,170*');
    const ur = buildBillMessage(input, 'ur');
    expect(ur).toContain('11,170 روپے');
    expect(ur).toContain('دسمبر 2026');
  });
});

describe('pending-day guard', () => {
  const subs = [{ household_id: 'h', product_id: 'p', shift: 'morning', active_from: '2026-12-01', cadence: 'daily' }];
  it('flags days with no row and days still pending', () => {
    const logs = [
      { household_id: 'h', product_id: 'p', delivery_date: '2026-12-01', shift: 'morning', status: 'delivered' },
      { household_id: 'h', product_id: 'p', delivery_date: '2026-12-02', shift: 'morning', status: 'pending' },
    ];
    expect(findPendingDates({ householdId: 'h', month: '2026-12', today: '2026-12-04', subs, logs, pauses: [] })).toEqual(['2026-12-02', '2026-12-03', '2026-12-04']);
  });
  it('ignores paused days and future days', () => {
    const pauses = [{ household_id: 'h', product_id: null, start_date: '2026-12-02', end_date: '2026-12-03' }];
    const logs = [{ household_id: 'h', product_id: 'p', delivery_date: '2026-12-01', shift: 'morning', status: 'delivered' }];
    expect(findPendingDates({ householdId: 'h', month: '2026-12', today: '2026-12-03', subs, logs, pauses })).toEqual([]);
  });
});

describe('S-05 pause cutoff', () => {
  it('request at 23:15 PKT for tomorrow morning needs approval', () => {
    const now = new Date('2026-12-20T18:15:00Z'); // 23:15 in Karachi (UTC+5)
    expect(pauseAutoApproved({ startDate: '2026-12-21', morningCutoff: '22:00:00', timezone: 'Asia/Karachi', now })).toBe(false);
  });
  it('request at 20:00 PKT is applied automatically', () => {
    const now = new Date('2026-12-20T15:00:00Z');
    expect(pauseAutoApproved({ startDate: '2026-12-21', morningCutoff: '22:00:00', timezone: 'Asia/Karachi', now })).toBe(true);
  });
  it('a pause starting in 3 days is automatic', () => {
    expect(pauseAutoApproved({ startDate: '2026-12-23', morningCutoff: '22:00:00', timezone: 'Asia/Karachi', now: new Date('2026-12-20T18:15:00Z') })).toBe(true);
  });
});

describe('security helpers', () => {
  it('tokens are long, unique, and hashed deterministically', () => {
    const a = generateShareToken(), b = generateShareToken();
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThanOrEqual(43);
    expect(hashToken(a)).toBe(hashToken(a));
    expect(hashToken(a)).not.toContain(a);
  });
  it('S-08 webhook HMAC: valid ok, tampered / stale rejected', () => {
    const { timestamp, signature } = signWebhook('{"a":1}', 'secret');
    expect(verifyWebhook('{"a":1}', 'secret', timestamp, signature)).toBe(true);
    expect(verifyWebhook('{"a":2}', 'secret', timestamp, signature)).toBe(false);
    expect(verifyWebhook('{"a":1}', 'wrong', timestamp, signature)).toBe(false);
    expect(verifyWebhook('{"a":1}', 'secret', timestamp, signature, Date.now() + 10 * 60_000)).toBe(false);
  });
  it('S-07 rate limit blocks the 11th request in a minute', () => {
    const r = Array.from({ length: 12 }, () => rateLimit('t-key', 10));
    expect(r.slice(0, 10).every(Boolean)).toBe(true);
    expect(r[10]).toBe(false);
    expect(r[11]).toBe(false);
  });
});

describe('price resolution mirrors SQL', () => {
  const prices = [{ product_id: 'm', unit_price: 220, effective_from: '2026-01-01' }, { product_id: 'm', unit_price: 240, effective_from: '2026-12-15' }];
  it('uses the rate effective on that date', () => {
    expect(resolvePrice(prices, 'm', '2026-12-14')).toBe(220);
    expect(resolvePrice(prices, 'm', '2026-12-15')).toBe(240);
  });
  it('household override wins until its own change', () => {
    expect(resolvePrice(prices, 'm', '2026-12-20', { custom_unit_price: 200, custom_price_from: '2026-12-01' })).toBe(200);
  });
});
