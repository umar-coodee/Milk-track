import type { SupabaseClient } from '@supabase/supabase-js';
import { eachDate } from './dates';
import { must } from './api';

const MONTH = '2026-12';
const D = (n: number) => `${MONTH}-${String(n).padStart(2, '0')}`;
const priceOn = (product: 'milk' | 'water' | 'paper', date: string) => (product === 'milk' ? (date < D(15) ? 220 : 240) : product === 'water' ? 150 : 40);

/** "Load Demo Vendor": 12 households, Dec 15 milk hike (220 -> 240), 2+ vacations, 1 open dispute, empties, 1 partial payment. */
export async function seedDemo(sb: SupabaseClient, vendor: { id: string }) {
  const { count } = await sb.from('households').select('id', { count: 'exact', head: true }).eq('vendor_id', vendor.id);
  if ((count ?? 0) > 0) return { already_seeded: true };
  const vid = vendor.id;

  // Clean leftovers from an earlier half-finished seed.
  for (const table of ['product_prices', 'products', 'routes']) {
    const { error } = await sb.from(table).delete().eq('vendor_id', vid);
    if (error) throw new Error(`Cleanup of ${table} failed: ${error.message}`);
  }
  const routes = must(await sb.from('routes').insert([
    { vendor_id: vid, name: 'Block A — DHA Route', sort_order: 1 },
    { vendor_id: vid, name: 'Phase 5 — Street 3', sort_order: 2 },
  ]).select('id, name'));
  const routeId = (i: number) => routes[i].id;

  const prods = must(await sb.from('products').insert([
    { vendor_id: vid, name: 'Fresh Buffalo Milk', category: 'milk', unit_label: 'L', qty_step: 0.5, cadence: 'daily',is_returnable: false, sort_order: 1 },
    { vendor_id: vid, name: '19L Filtered Water', category: 'water', unit_label: 'bottle', qty_step: 1, cadence: 'on_demand', is_returnable: true, sort_order: 2 },
    { vendor_id: vid, name: 'Daily Newspaper', category: 'newspaper', unit_label: 'copy', qty_step: 1, cadence: 'daily', is_returnable: false, sort_order: 3 },
  ]).select('id, name'));
  const P = { milk: prods[0].id, water: prods[1].id, paper: prods[2].id };

  must(await sb.from('product_prices').insert([
    { vendor_id: vid, product_id: P.milk, unit_price: 220, effective_from: '2026-01-01' },
    { vendor_id: vid, product_id: P.milk, unit_price: 240, effective_from: D(15) },
    { vendor_id: vid, product_id: P.water, unit_price: 150, effective_from: '2026-01-01' },
    { vendor_id: vid, product_id: P.paper, unit_price: 40, effective_from: '2026-01-01' },
  ]).select('id'));

  type Spec = { name: string; addr: string; route: 0 | 1; milk?: number; water?: boolean; paper?: boolean; opening?: number };
  const specs: Spec[] = [
    { name: 'Tariq Mahmood', addr: '14-B', route: 0, milk: 1.5, water: true, opening: 500 },
    { name: 'Ayesha Siddiqui', addr: '7-A', route: 0, milk: 1, paper: true },
    { name: 'Imran Sheikh', addr: '21', route: 0, milk: 2 },
    { name: 'Sana Malik', addr: '9-C', route: 0, milk: 1.5, water: true, paper: true },
    { name: 'Usman Ghani', addr: '3-B', route: 0, milk: 2.5 },
    { name: 'Farah Naz', addr: '18', route: 0, milk: 1, water: true },
    { name: 'Bilal Ahmad', addr: '12', route: 1, milk: 2, paper: true },
    { name: 'Hina Raza', addr: '5-A', route: 1, milk: 1.5 },
    { name: 'Kashif Iqbal', addr: '30', route: 1, milk: 3, water: true },
    { name: 'Nadia Hussain', addr: '2-D', route: 1, paper: true },
    { name: 'Zubair Khan', addr: '16', route: 1, milk: 1, paper: true },
    { name: 'Maryam Tariq', addr: '25', route: 1, milk: 2 },
  ];

  const hh = must(await sb.from('households').insert(specs.map((s, i) => ({
    vendor_id: vid, route_id: routeId(s.route), display_name: s.name, address_label: s.addr, whatsapp_phone: `+9230010000${String(i + 1).padStart(2, '0')}`,
    stop_order: i + 1, opening_balance: s.opening ?? 0,
  }))).select('id, display_name'));

  const subRows: any[] = [];
  specs.forEach((s, i) => {
    const base = { vendor_id: vid, household_id: hh[i].id, shift: 'morning', active_from: D(1) };
    if (s.milk) subRows.push({ ...base, product_id: P.milk, default_qty: s.milk });
    if (s.water) subRows.push({ ...base, product_id: P.water, default_qty: 1 });
    if (s.paper) subRows.push({ ...base, product_id: P.paper, default_qty: 1 });
  });
  const subs = must(await sb.from('subscriptions').insert(subRows).select('id, household_id, product_id'));
  const subId = (h: string, p: string) => subs.find((s: any) => s.household_id === h && s.product_id === p)?.id ?? null;

  // pauses (vacations)
  must(await sb.from('pause_rules').insert([
    { vendor_id: vid, household_id: hh[0].id, start_date: D(7), end_date: D(7), requested_by: 'vendor', status: 'approved', reason: 'Out of town' },
    { vendor_id: vid, household_id: hh[1].id, start_date: D(10), end_date: D(12), requested_by: 'customer', status: 'approved', reason: 'Family visit' },
    { vendor_id: vid, household_id: hh[2].id, product_id: P.milk, start_date: D(14), end_date: D(16), requested_by: 'customer', status: 'approved', reason: 'Wedding trip' },
  ]).select('id'));
  const paused = (i: number, date: string, p: string) =>
    (i === 0 && date === D(7)) || (i === 1 && date >= D(10) && date <= D(12)) || (i === 2 && p === P.milk && date >= D(14) && date <= D(16));

  const logs: any[] = [];
  specs.forEach((s, i) => {
    const hid = hh[i].id;
    const last = i === 0 ? 31 : 19; // House 14-B has the full golden month from memory.md
    const daily: [string, number, 'milk' | 'paper'][] = [];
    if (s.milk) daily.push([P.milk, s.milk, 'milk']);
    if (s.paper) daily.push([P.paper, 1, 'paper']);
    for (const date of eachDate(D(1), D(last))) {
      const day = Number(date.slice(8));
      for (const [pid, qty, key] of daily) {
        let status = 'delivered'; let q = qty;
        if (paused(i, date, pid)) { status = 'paused_vacation'; q = 0; }
        else if (i === 0 && day === 25) { status = 'skipped_customer'; q = 0; }
        else if (i === 0 && day === 20 && key === 'milk') { status = 'adjusted_extra'; q = qty + 0.5; }
        else if (i !== 0 && (day * 7 + i * 3) % 13 === 0) { status = i % 2 ? 'skipped_customer' : 'skipped_vendor'; q = 0; }
        logs.push({ vendor_id: vid, household_id: hid, product_id: pid, subscription_id: subId(hid, pid), delivery_date: date, shift: 'morning', status, qty_ordered: qty, qty_delivered: q, unit_price_snapshot: priceOn(key, date) , empties_returned: 0 });
      }
    }
  });
  // water deliveries (on demand) with empties returned
  const water: [number, number, number][] = [[0, 3, 1], [0, 9, 1], [0, 16, 1], [0, 23, 0], [3, 5, 1], [3, 18, 1], [5, 12, 1], [8, 4, 1], [8, 19, 1]];
  water.forEach(([i, day, empties]) => logs.push({
    vendor_id: vid, household_id: hh[i].id, product_id: P.water, subscription_id: subId(hh[i].id, P.water), delivery_date: D(day), shift: 'morning',
    status: 'delivered', qty_ordered: 1, qty_delivered: 1, unit_price_snapshot: 150, empties_returned: empties,
  }));

  let inserted: any[] = [];
  for (let i = 0; i < logs.length; i += 500) inserted = inserted.concat(must(await sb.from('delivery_logs').insert(logs.slice(i, i + 500)).select('id, household_id, product_id, delivery_date')));

  // 1 open dispute (Bilal, Dec 18 milk)
  const disputed = inserted.find((l) => l.household_id === hh[6].id && l.product_id === P.milk && l.delivery_date === D(18));
  if (disputed) must(await sb.from('disputes').insert({ vendor_id: vid, household_id: hh[6].id, delivery_log_id: disputed.id, reason: 'wrong_qty', customer_note: 'Only 1 litre came this morning.' }).select('id'));

  // golden fixture: credit for spilled milk
  must(await sb.from('bill_adjustments').insert({ vendor_id: vid, household_id: hh[0].id, billing_month: `${MONTH}-01`, type: 'credit', amount: -100, reason: 'Dec 18 spilled milk' }).select('id'));

  // 1 partial payment: November bill 3,000, paid 1,000 => Dec starts with 2,000 previous balance
  const nov = must(await sb.from('monthly_bills').insert({
    vendor_id: vid, household_id: hh[2].id, bill_code: 'MT-202611-0001', billing_month: '2026-11-01', version: 1, status: 'partially_paid',
    consumption_total: 3000, adjustments_total: 0, previous_balance: 0, exact_total: 3000, rounded_total: 3000, rounding_delta: 0, amount_paid: 1000,
    snapshot_json: { bill: { lines: [], adjustments: [], consumption_total: 3000, adjustments_total: 0, previous_balance: 0, exact_total: 3000, rounded_total: 3000, rounding_delta: 0 }, bottles_due: 0 },
    issued_at: '2026-12-01T05:00:00Z',
  }).select('id'));
  must(await sb.from('payments').insert({ vendor_id: vid, household_id: hh[2].id, bill_id: nov[0]?.id ?? (nov as any).id, amount: 1000, method: 'jazzcash', paid_at: '2026-12-03', note: 'Partial payment' }).select('id'));

  await sb.from('vendors').update({ is_demo: true }).eq('id', vid);
  return { already_seeded: false, households: hh.length, logs: logs.length };
}
