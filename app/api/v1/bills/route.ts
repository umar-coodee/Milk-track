import { z } from 'zod';
import { parseQuery, vendorRoute } from '@/lib/api';
import { buildMonthBills } from '@/lib/billing-data';
import { monthStr } from '@/lib/schemas';
import { nowIn } from '@/lib/dates';

/** Month overview. Issued bills come back frozen; others are live previews from lib/billing.ts. */
export async function GET(req: Request) {
  return vendorRoute(req, async ({ sb, vendor }) => {
    const q = parseQuery(req, z.object({ month: monthStr.optional(), household_id: z.string().uuid().optional() }));
    const month = q.month ?? nowIn(vendor.timezone).date.slice(0, 7);
    const rows = await buildMonthBills(sb, vendor, month, { householdId: q.household_id });
    const expected = rows.reduce((n, r) => n + r.bill.rounded_total, 0);
    const collected = rows.reduce((n, r) => n + r.amount_paid, 0);
    return {
      month, bills: rows,
      kpi: { expected, collected, outstanding: expected - collected, pending_days: [...new Set(rows.flatMap((r) => r.pending_dates))].length },
      vendor: { business_name: vendor.business_name, payment_details: vendor.payment_details, default_bill_lang: vendor.default_bill_lang },
    };
  });
}
