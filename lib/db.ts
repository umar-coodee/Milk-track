import type { SupabaseClient } from '@supabase/supabase-js';
import { ApiError } from './api';
import { monthStart } from './dates';
import { signWebhook } from './security';

/** Supabase returns max 1000 rows per request — fetch everything in pages. */
export async function selectAll<T = any>(build: (from: number, to: number) => PromiseLike<{ data: any; error: any }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

/** Issued / partly paid / paid months are frozen (memory.md #8). */
export async function assertMonthOpen(sb: SupabaseClient, vendorId: string, householdId: string, date: string) {
  const { data, error } = await sb.from('monthly_bills').select('bill_code, status')
    .eq('vendor_id', vendorId).eq('household_id', householdId).eq('billing_month', monthStart(date))
    .in('status', ['issued', 'partially_paid', 'paid']).limit(1);
  if (error) throw new Error(error.message);
  if (data && data.length) throw new ApiError('MONTH_LOCKED', `This month is locked by bill ${data[0].bill_code}. Reopen the bill to edit.`, 409);
}

export async function applyPauseToPendingLogs(sb: SupabaseClient, pause: { vendor_id: string; household_id: string; product_id: string | null; start_date: string; end_date: string }) {
  let q = sb.from('delivery_logs').update({ status: 'paused_vacation', qty_delivered: 0, updated_at: new Date().toISOString() })
    .eq('vendor_id', pause.vendor_id).eq('household_id', pause.household_id).eq('status', 'pending')
    .gte('delivery_date', pause.start_date).lte('delivery_date', pause.end_date);
  if (pause.product_id) q = q.eq('product_id', pause.product_id);
  const { error } = await q;
  if (error) throw new Error(error.message);
}

/** Non-blocking outbox: n8n being down or missing never breaks daily work (memory.md #9). */
export async function queueWebhook(sb: SupabaseClient, vendorId: string, eventType: string, payload: unknown) {
  try {
    const base = process.env.N8N_BASE_URL;
    const { data } = await sb.from('webhook_outbox').insert({
      vendor_id: vendorId, event_type: eventType, payload, status: base ? 'pending' : 'skipped_no_n8n',
    }).select('id, idempotency_key').single();
    if (!base || !data) return;
    const body = JSON.stringify({ event: eventType, payload });
    const secret = process.env.N8N_WEBHOOK_SECRET || '';
    const { timestamp, signature } = signWebhook(body, secret);
    try {
      const res = await fetch(`${base.replace(/\/$/, '')}/webhook/${eventType}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'X-MilkTrack-Timestamp': timestamp, 'X-MilkTrack-Signature': signature, 'X-MilkTrack-Idempotency-Key': data.idempotency_key },
        body, signal: AbortSignal.timeout(4000),
      });
      await sb.from('webhook_outbox').update({ status: res.ok ? 'sent' : 'failed', attempts: 1, sent_at: res.ok ? new Date().toISOString() : null, last_error: res.ok ? null : `HTTP ${res.status}` }).eq('id', data.id);
    } catch (e) {
      await sb.from('webhook_outbox').update({ status: 'failed', attempts: 1, last_error: String(e) }).eq('id', data.id);
    }
  } catch { /* never block the caller */ }
}
