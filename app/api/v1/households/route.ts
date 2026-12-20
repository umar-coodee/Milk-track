import { parse, vendorRoute, must } from '@/lib/api';
import { householdCreate } from '@/lib/schemas';
import { nowIn } from '@/lib/dates';
import { selectAll } from '@/lib/db';

export async function GET(req: Request) {
  return vendorRoute(req, async ({ sb, vendor }) => {
    const rows = await selectAll<any>((a, b) => sb.from('households').select('id, display_name, address_label, whatsapp_phone, stop_order, opening_balance, share_token_hash, share_token_revoked, route_id, routes(name), subscriptions(id, product_id, default_qty, shift, is_active, products(name, unit_label))').eq('vendor_id', vendor.id).eq('status', 'active').order('stop_order').order('id').range(a, b));
    const { data: pauses } = await sb.from('pause_rules').select('household_id, start_date, end_date, status').eq('vendor_id', vendor.id).in('status', ['approved', 'pending_approval']).gte('end_date', nowIn(vendor.timezone).date);
    return {
      households: rows.map((h: any) => ({
        id: h.id, name: h.display_name, address: h.address_label, phone: h.whatsapp_phone, route_name: h.routes?.name ?? null, opening_balance: Number(h.opening_balance),
        has_link: !!h.share_token_hash && !h.share_token_revoked,
        subs: (h.subscriptions ?? []).filter((s: any) => s.is_active).map((s: any) => ({ product_id: s.product_id, qty: Number(s.default_qty), name: s.products?.name, unit: s.products?.unit_label })),
        pauses: (pauses ?? []).filter((p: any) => p.household_id === h.id),
      })),
    };
  });
}

export async function POST(req: Request) {
  return vendorRoute(req, async ({ sb, vendor }) => {
    const b = await parse(req, householdCreate);
    let routeId: string | null = null;
    if (b.route_name) {
      const { data: r } = await sb.from('routes').select('id').eq('vendor_id', vendor.id).eq('name', b.route_name).maybeSingle();
      routeId = r?.id ?? must(await sb.from('routes').insert({ vendor_id: vendor.id, name: b.route_name }).select('id').single()).id;
    }
    const { data: last } = await sb.from('households').select('stop_order').eq('vendor_id', vendor.id).order('stop_order', { ascending: false }).limit(1).maybeSingle();
    const h = must(await sb.from('households').insert({
      vendor_id: vendor.id, route_id: routeId, display_name: b.display_name, address_label: b.address_label, whatsapp_phone: b.whatsapp_phone,
      opening_balance: b.opening_balance, stop_order: (last?.stop_order ?? 0) + 1,
    }).select('id').single());
    const today = nowIn(vendor.timezone).date;
    if (b.subscriptions.length) {
      const { error } = await sb.from('subscriptions').insert(b.subscriptions.map((s) => ({
        vendor_id: vendor.id, household_id: h.id, product_id: s.product_id, shift: s.shift, default_qty: s.default_qty,
        opening_bottle_balance: s.opening_bottle_balance, custom_unit_price: s.custom_unit_price ?? null, active_from: today,
      })));
      if (error) throw new Error(error.message);
    }
    return { id: h.id };
  });
}
