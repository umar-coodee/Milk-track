import { z } from 'zod';
import { ok, parseQuery, toResponse } from '@/lib/api';
import { buildMonthBills } from '@/lib/billing-data';
import { resolveToken } from '@/lib/public-link';
import { monthStr } from '@/lib/schemas';
import { monthEnd, monthStart, nowIn } from '@/lib/dates';

/** No-login household view. Whitelisted fields only: never private_note, other houses, or vendor email. */
export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await ctx.params;
    const { admin, household, vendor } = await resolveToken(req, token, 30);
    const q = parseQuery(req, z.object({ month: monthStr.optional() }));
    const month = q.month ?? nowIn(vendor.timezone).date.slice(0, 7);

    const [[row], logsRes, paysRes, openDisputes] = await Promise.all([
      buildMonthBills(admin, vendor, month, { householdId: household.id }),
      admin.from('delivery_logs').select('id, delivery_date, shift, status, qty_delivered, unit_price_snapshot, empties_returned, products(name, unit_label)').eq('vendor_id', vendor.id).eq('household_id', household.id).gte('delivery_date', monthStart(month)).lte('delivery_date', monthEnd(month)).order('delivery_date').limit(1000),
      admin.from('payments').select('amount, method, paid_at').eq('vendor_id', vendor.id).eq('household_id', household.id).order('paid_at', { ascending: false }).limit(20),
      admin.from('disputes').select('delivery_log_id').eq('vendor_id', vendor.id).eq('household_id', household.id).eq('status', 'open'),
    ]);
    const { data: products } = await admin.from('products').select('id, name').eq('vendor_id', vendor.id).eq('is_active', true);
    return ok({
      month,
      household: { name: household.display_name, address: household.address_label },
      vendor: { business_name: vendor.business_name, payment_details: vendor.payment_details },
      products: products ?? [],
      logs: (logsRes.data ?? []).map((l: any) => ({ id: l.id, date: l.delivery_date, shift: l.shift, status: l.status, qty: Number(l.qty_delivered), price: Number(l.unit_price_snapshot), product: l.products?.name, unit: l.products?.unit_label })),
      open_dispute_log_ids: (openDisputes.data ?? []).map((d: any) => d.delivery_log_id),
      bill: row ? { lines: row.bill.lines, adjustments: row.bill.adjustments, previous_balance: row.bill.previous_balance, rounded_total: row.bill.rounded_total, paid: row.amount_paid, balance: row.balance, status: row.status, code: row.issued?.bill_code ?? null, bottles_due: Math.max(0, row.bottles_due) } : null,
      payments: (paysRes.data ?? []).map((p: any) => ({ amount: Number(p.amount), method: p.method, date: p.paid_at })),
    });
  } catch (e) { return toResponse(e); }
}
