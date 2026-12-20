import { ApiError, audit, parse, vendorRoute, must } from '@/lib/api';
import { assertMonthOpen } from '@/lib/db';
import { upsertLog } from '@/lib/schemas';
import { resolvePrice } from '@/lib/pricing';

/** Idempotent 1-tap save. UNIQUE(household, product, date, shift) means a double tap can never create 2 rows. */
export async function PUT(req: Request) {
  return vendorRoute(req, async ({ sb, vendor }) => {
    const b = await parse(req, upsertLog);
    await assertMonthOpen(sb, vendor.id, b.household_id, b.delivery_date);

    const [{ data: sub }, { data: existing }, { data: prices }, { data: product }] = await Promise.all([
      sb.from('subscriptions').select('id, default_qty, custom_unit_price, custom_price_from').eq('vendor_id', vendor.id).eq('household_id', b.household_id).eq('product_id', b.product_id).limit(1).maybeSingle(),
      sb.from('delivery_logs').select('*').eq('household_id', b.household_id).eq('product_id', b.product_id).eq('delivery_date', b.delivery_date).eq('shift', b.shift).maybeSingle(),
      sb.from('product_prices').select('product_id, unit_price, effective_from').eq('product_id', b.product_id).lte('effective_from', b.delivery_date),
      sb.from('products').select('id').eq('id', b.product_id).eq('vendor_id', vendor.id).maybeSingle(),
    ]);
    if (!product) throw new ApiError('NOT_FOUND', 'Product not found', 404);

    const ordered = existing ? Number(existing.qty_ordered) : sub ? Number(sub.default_qty) : 0;
    let status: string = b.status;
    let qty = 0;
    if (status === 'delivered' || status === 'adjusted_extra') {
      qty = b.qty_delivered ?? (ordered > 0 ? ordered : 1);
      status = qty === 0 ? 'skipped_vendor' : ordered > 0 && qty > ordered ? 'adjusted_extra' : 'delivered';
    }
    // keep the rate that was locked when it was first delivered; re-resolve only while still pending
    const price = existing && existing.status !== 'pending' ? Number(existing.unit_price_snapshot) : resolvePrice(prices ?? [], b.product_id, b.delivery_date, sub);

    const row = must(await sb.from('delivery_logs').upsert({
      vendor_id: vendor.id, household_id: b.household_id, product_id: b.product_id, subscription_id: sub?.id ?? null,
      delivery_date: b.delivery_date, shift: b.shift, status, qty_ordered: ordered, qty_delivered: qty, unit_price_snapshot: price,
      empties_returned: b.empties_returned ?? existing?.empties_returned ?? 0, is_one_off: b.is_one_off ?? existing?.is_one_off ?? !sub,
      note: b.note ?? existing?.note ?? null, updated_at: new Date().toISOString(),
    }, { onConflict: 'household_id,product_id,delivery_date,shift' }).select('*').single());

    if (existing && existing.status !== 'pending') {
      await audit(sb, vendor.id, { entity: 'delivery_logs', entity_id: row.id, action: 'edit', before: { status: existing.status, qty: existing.qty_delivered }, after: { status: row.status, qty: row.qty_delivered } });
    }
    return { log: row };
  });
}
