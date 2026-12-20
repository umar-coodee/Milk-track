import { parse, vendorRoute } from '@/lib/api';
import { selectAll } from '@/lib/db';
import { bulkMark } from '@/lib/schemas';
import { monthStart } from '@/lib/dates';
import { resolvePrice } from '@/lib/pricing';

/** "Mark Remaining Delivered" — only touches rows that are still `pending`, so pressing it twice changes nothing. */
export async function POST(req: Request) {
  return vendorRoute(req, async ({ sb, vendor }) => {
    const b = await parse(req, bulkMark);
    let rows = await selectAll<any>((from, to) => sb.from('delivery_logs').select('*, subscriptions(custom_unit_price, custom_price_from)').eq('vendor_id', vendor.id).eq('delivery_date', b.date).eq('shift', b.shift).eq('status', 'pending').order('id').range(from, to));
    if (b.household_ids?.length) rows = rows.filter((r) => b.household_ids!.includes(r.household_id));

    const { data: locked } = await sb.from('monthly_bills').select('household_id').eq('vendor_id', vendor.id).eq('billing_month', monthStart(b.date)).in('status', ['issued', 'partially_paid', 'paid']);
    const lockedIds = new Set((locked ?? []).map((l: any) => l.household_id));
    rows = rows.filter((r) => !lockedIds.has(r.household_id));
    if (!rows.length) return { updated: 0 };

    const { data: prices } = await sb.from('product_prices').select('product_id, unit_price, effective_from').eq('vendor_id', vendor.id).lte('effective_from', b.date);
    const now = new Date().toISOString();
    const payload = rows.map(({ subscriptions: sub, ...r }) => ({
      ...r,
      status: b.status,
      qty_delivered: b.status === 'delivered' ? Number(r.qty_ordered) : 0,
      unit_price_snapshot: resolvePrice(prices ?? [], r.product_id, b.date, sub),
      updated_at: now,
    }));
    for (let i = 0; i < payload.length; i += 200) {
      const { error } = await sb.from('delivery_logs').upsert(payload.slice(i, i + 200), { onConflict: 'id' });
      if (error) throw new Error(error.message);
    }
    return { updated: payload.length };
  });
}
