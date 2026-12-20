import type { SupabaseClient } from '@supabase/supabase-js';
import { carryForward, computeBill, computeBottlesDue, type BillResult } from './billing';
import { monthEnd, monthStart, nowIn } from './dates';
import { findPendingDates } from './pending';
import { selectAll } from './db';

export type HouseholdBill = {
  household: { id: string; display_name: string; address_label: string; whatsapp_phone: string; preferred_bill_lang: string; opening_balance: number };
  bill: BillResult;
  issued: { id: string; bill_code: string; version: number; status: string; amount_paid: number; issued_at: string | null } | null;
  pending_dates: string[];
  bottles_due: number;
  status: 'preview' | 'issued' | 'partially_paid' | 'paid';
  amount_paid: number;
  balance: number;
};

/**
 * Loads everything needed for a month and runs the pure billing engine for each household.
 * `vendor` filters every query, so this is also safe with the admin client on the public customer page.
 */
export async function buildMonthBills(
  sb: SupabaseClient,
  vendor: { id: string; timezone: string },
  month: string,
  opts: { householdId?: string; today?: string } = {},
): Promise<HouseholdBill[]> {
  const start = monthStart(month);
  const end = monthEnd(month);
  const today = opts.today ?? nowIn(vendor.timezone).date;
  const hid = opts.householdId;

  let hq = sb.from('households').select('id, display_name, address_label, whatsapp_phone, preferred_bill_lang, opening_balance, status').eq('vendor_id', vendor.id);
  hq = hid ? hq.eq('id', hid) : hq.eq('status', 'active');
  const { data: households, error: he } = await hq.order('stop_order');
  if (he) throw new Error(he.message);
  if (!households?.length) return [];

  const withH = (q: any) => (hid ? q.eq('household_id', hid) : q);

  const [logs, bottleLogs, subs, pauses, adjustments, bills] = await Promise.all([
    selectAll<any>((a, b) => withH(sb.from('delivery_logs').select('household_id, product_id, delivery_date, shift, status, qty_delivered, unit_price_snapshot, empties_returned, is_one_off, products(name, unit_label)').eq('vendor_id', vendor.id).gte('delivery_date', start).lte('delivery_date', end).order('delivery_date').order('id')).range(a, b)),
    selectAll<any>((a, b) => withH(sb.from('delivery_logs').select('household_id, product_id, status, qty_delivered, empties_returned, products!inner(is_returnable)').eq('vendor_id', vendor.id).eq('products.is_returnable', true).lte('delivery_date', end).order('id')).range(a, b)),
    selectAll<any>((a, b) => withH(sb.from('subscriptions').select('household_id, product_id, shift, active_from, opening_bottle_balance, products(cadence, is_returnable)').eq('vendor_id', vendor.id).eq('is_active', true).order('id')).range(a, b)),
    selectAll<any>((a, b) => withH(sb.from('pause_rules').select('household_id, product_id, start_date, end_date').eq('vendor_id', vendor.id).eq('status', 'approved').lte('start_date', end).gte('end_date', start).order('id')).range(a, b)),
    selectAll<any>((a, b) => withH(sb.from('bill_adjustments').select('household_id, type, amount, reason').eq('vendor_id', vendor.id).eq('billing_month', start).order('created_at')).range(a, b)),
    selectAll<any>((a, b) => withH(sb.from('monthly_bills').select('id, household_id, bill_code, billing_month, version, status, rounded_total, amount_paid, snapshot_json, issued_at').eq('vendor_id', vendor.id).lte('billing_month', start).neq('status', 'void_superseded').order('billing_month', { ascending: false }).order('version', { ascending: false })).range(a, b)),
  ]);

  return households.map((h: any) => {
    const mine = bills.filter((b: any) => b.household_id === h.id);
    const current = mine.find((b: any) => b.billing_month === start) ?? null;
    const prior = mine.find((b: any) => b.billing_month < start) ?? null;
    const previousBalance = prior ? carryForward(Number(prior.rounded_total), Number(prior.amount_paid)) : Number(h.opening_balance);

    const hLogs = logs.filter((l: any) => l.household_id === h.id).map((l: any) => ({
      product_id: l.product_id, product_name: l.products?.name ?? 'Item', unit_label: l.products?.unit_label ?? '',
      status: l.status, qty_delivered: Number(l.qty_delivered), unit_price_snapshot: Number(l.unit_price_snapshot), delivery_date: l.delivery_date, is_one_off: l.is_one_off,
    }));
    const hAdj = adjustments.filter((a: any) => a.household_id === h.id).map((a: any) => ({ type: a.type, amount: Number(a.amount), reason: a.reason }));

    let bill = computeBill({ logs: hLogs, previousBalance, adjustments: hAdj });
    const openings = subs.filter((s: any) => s.household_id === h.id && s.products?.is_returnable).reduce((n: number, s: any) => n + (s.opening_bottle_balance || 0), 0);
    let bottlesDue = computeBottlesDue(openings, bottleLogs.filter((l: any) => l.household_id === h.id));

    if (current) {
      const snap = current.snapshot_json as any;
      bill = { ...(snap.bill as BillResult), rounded_total: Number(current.rounded_total) };
      bottlesDue = snap.bottles_due ?? bottlesDue;
    }

    const pending_dates = current ? [] : findPendingDates({
      householdId: h.id, month, today,
      subs: subs.map((s: any) => ({ household_id: s.household_id, product_id: s.product_id, shift: s.shift, active_from: s.active_from, cadence: s.products?.cadence ?? 'daily' })),
      logs: logs.map((l: any) => ({ household_id: l.household_id, product_id: l.product_id, delivery_date: l.delivery_date, shift: l.shift, status: l.status })),
      pauses,
    });

    const paid = current ? Number(current.amount_paid) : 0;
    return {
      household: { id: h.id, display_name: h.display_name, address_label: h.address_label, whatsapp_phone: h.whatsapp_phone, preferred_bill_lang: h.preferred_bill_lang, opening_balance: Number(h.opening_balance) },
      bill,
      issued: current ? { id: current.id, bill_code: current.bill_code, version: current.version, status: current.status, amount_paid: paid, issued_at: current.issued_at } : null,
      pending_dates,
      bottles_due: bottlesDue,
      status: current ? (current.status as HouseholdBill['status']) : 'preview',
      amount_paid: paid,
      balance: bill.rounded_total - paid,
    } satisfies HouseholdBill;
  });
}
