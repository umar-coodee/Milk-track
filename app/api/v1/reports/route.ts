import { z } from 'zod';
import { parseQuery, vendorRoute } from '@/lib/api';
import { buildMonthBills } from '@/lib/billing-data';
import { selectAll } from '@/lib/db';
import { monthStr } from '@/lib/schemas';
import { monthEnd, monthStart, nowIn, prettyDate } from '@/lib/dates';

export async function GET(req: Request) {
  return vendorRoute(req, async ({ sb, vendor }) => {
    const q = parseQuery(req, z.object({ month: monthStr.optional() }));
    const month = q.month ?? nowIn(vendor.timezone).date.slice(0, 7);
    const rows = await buildMonthBills(sb, vendor, month);
    const volume = new Map<string, { name: string; unit: string; qty: number; amount: number }>();
    rows.forEach((r) => r.bill.lines.forEach((l) => {
      const v = volume.get(l.product_id) ?? { name: l.product_name, unit: l.unit_label, qty: 0, amount: 0 };
      v.qty += l.qty; v.amount += l.line_total; volume.set(l.product_id, v);
    }));
    const skipped = await selectAll<any>((a, b) => sb.from('delivery_logs').select('delivery_date').eq('vendor_id', vendor.id).in('status', ['skipped_customer', 'skipped_vendor', 'paused_vacation']).gte('delivery_date', monthStart(month)).lte('delivery_date', monthEnd(month)).order('id').range(a, b));
    const byDay = new Map<string, number>();
    skipped.forEach((s: any) => byDay.set(s.delivery_date, (byDay.get(s.delivery_date) ?? 0) + 1));
    const top = [...byDay.entries()].sort((a, b) => b[1] - a[1])[0];
    const { count } = await sb.from('disputes').select('id', { count: 'exact', head: true }).eq('vendor_id', vendor.id).eq('status', 'open');
    const expected = rows.reduce((n, r) => n + r.bill.rounded_total, 0);
    const collected = rows.reduce((n, r) => n + r.amount_paid, 0);
    return {
      month, expected, collected, outstanding: expected - collected,
      volume: [...volume.values()].map((v) => ({ ...v, qty: Math.round(v.qty * 100) / 100 })),
      top_skipped_day: top ? { date: prettyDate(top[0]), count: top[1] } : null,
      open_disputes: count ?? 0,
    };
  });
}
