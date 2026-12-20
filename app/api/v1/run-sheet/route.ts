import { z } from 'zod';
import { parseQuery, vendorRoute } from '@/lib/api';
import { selectAll } from '@/lib/db';
import { daysBetween } from '@/lib/dates';
import { dateStr, shiftSchema } from '@/lib/schemas';
import { resolvePrice } from '@/lib/pricing';

function scheduledShifts(cadence: string, subShift: string, activeFrom: string, date: string): string[] {
  if (cadence === 'on_demand') return [];
  if (date < activeFrom) return [];
  const base = subShift === 'any' ? 'morning' : subShift;
  if (cadence === 'twice_daily') return ['morning', 'evening'];
  if (cadence === 'alternate_days' && daysBetween(activeFrom, date) % 2 !== 0) return [];
  return [base];
}

/** Generates the missing `pending` rows for that day (respecting pauses + cadence) and returns the stops in route order. */
export async function GET(req: Request) {
  return vendorRoute(req, async ({ sb, vendor }) => {
    const { date, shift } = parseQuery(req, z.object({ date: dateStr, shift: shiftSchema.default('morning') }));

    const [households, prices, pauses, logs, disputes] = await Promise.all([
      selectAll<any>((a, b) => sb.from('households').select('id, display_name, address_label, whatsapp_phone, stop_order, route_id, routes(name, sort_order), subscriptions(id, product_id, shift, default_qty, custom_unit_price, custom_price_from, active_from, is_active, products(id, name, category, unit_label, qty_step, cadence, is_returnable, is_active))').eq('vendor_id', vendor.id).eq('status', 'active').order('stop_order').order('id').range(a, b)),
      selectAll<any>((a, b) => sb.from('product_prices').select('product_id, unit_price, effective_from').eq('vendor_id', vendor.id).lte('effective_from', date).order('id').range(a, b)),
      selectAll<any>((a, b) => sb.from('pause_rules').select('household_id, product_id, start_date, end_date').eq('vendor_id', vendor.id).eq('status', 'approved').lte('start_date', date).gte('end_date', date).order('id').range(a, b)),
      selectAll<any>((a, b) => sb.from('delivery_logs').select('*').eq('vendor_id', vendor.id).eq('delivery_date', date).order('id').range(a, b)),
      selectAll<any>((a, b) => sb.from('disputes').select('household_id').eq('vendor_id', vendor.id).eq('status', 'open').order('id').range(a, b)),
    ]);

    const have = new Set(logs.map((l: any) => `${l.household_id}|${l.product_id}|${l.shift}`));
    const toInsert: any[] = [];
    for (const h of households) {
      for (const s of h.subscriptions ?? []) {
        const p = s.products;
        if (!s.is_active || !p?.is_active) continue;
        for (const sh of scheduledShifts(p.cadence, s.shift, s.active_from, date)) {
          if (have.has(`${h.id}|${s.product_id}|${sh}`)) continue;
          const paused = pauses.some((x: any) => x.household_id === h.id && (!x.product_id || x.product_id === s.product_id));
          toInsert.push({
            vendor_id: vendor.id, household_id: h.id, product_id: s.product_id, subscription_id: s.id, delivery_date: date, shift: sh,
            status: paused ? 'paused_vacation' : 'pending', qty_ordered: s.default_qty, qty_delivered: 0,
            unit_price_snapshot: resolvePrice(prices, s.product_id, date, s),
          });
        }
      }
    }
    let allLogs = logs;
    if (toInsert.length) {
      for (let i = 0; i < toInsert.length; i += 500) {
        const { data, error } = await sb.from('delivery_logs').upsert(toInsert.slice(i, i + 500), { onConflict: 'household_id,product_id,delivery_date,shift', ignoreDuplicates: true }).select('*');
        if (error) throw new Error(error.message);
        allLogs = allLogs.concat(data ?? []);
      }
    }

    const productInfo = new Map<string, any>();
    households.forEach((h: any) => (h.subscriptions ?? []).forEach((s: any) => s.products && productInfo.set(s.product_id, s.products)));
    const missing = [...new Set(allLogs.map((l: any) => l.product_id).filter((id: string) => !productInfo.has(id)))];
    if (missing.length) {
      const { data } = await sb.from('products').select('id, name, category, unit_label, qty_step, cadence, is_returnable, is_active').in('id', missing);
      (data ?? []).forEach((p: any) => productInfo.set(p.id, p));
    }

    const disputed = new Set(disputes.map((d: any) => d.household_id));
    const stops = households.map((h: any) => {
      const items = allLogs.filter((l: any) => l.household_id === h.id && l.shift === shift).map((l: any) => {
        const p = productInfo.get(l.product_id) ?? {};
        return {
          log_id: l.id, product_id: l.product_id, product_name: p.name, unit_label: p.unit_label, qty_step: Number(p.qty_step ?? 1), is_returnable: !!p.is_returnable,
          category: p.category, status: l.status, qty_ordered: Number(l.qty_ordered), qty_delivered: Number(l.qty_delivered), unit_price: Number(l.unit_price_snapshot),
          empties_returned: l.empties_returned, is_one_off: l.is_one_off, note: l.note,
        };
      }).sort((a: any, b: any) => String(a.product_name).localeCompare(String(b.product_name)));
      return {
        household_id: h.id, name: h.display_name, address: h.address_label, phone: h.whatsapp_phone, stop_order: h.stop_order,
        route_id: h.route_id, route_name: h.routes?.name ?? 'No route', route_order: h.routes?.sort_order ?? 999, disputed: disputed.has(h.id), items,
        subs: (h.subscriptions ?? []).filter((s: any) => s.is_active).map((s: any) => ({ product_id: s.product_id, default_qty: Number(s.default_qty), name: s.products?.name })),
      };
    }).filter((s: any) => s.items.length > 0 || s.subs.length > 0)
      .sort((a: any, b: any) => a.route_order - b.route_order || a.stop_order - b.stop_order);

    const withRows = stops.filter((s: any) => s.items.length > 0);
    const logged = withRows.filter((s: any) => s.items.every((i: any) => i.status !== 'pending')).length;
    return {
      date, shift, stops,
      kpi: {
        total: withRows.length, logged,
        pending: withRows.length - logged,
        skipped: withRows.filter((s: any) => s.items.some((i: any) => i.status.startsWith('skipped'))).length,
        disputed: stops.filter((s: any) => s.disputed).length,
      },
    };
  });
}
