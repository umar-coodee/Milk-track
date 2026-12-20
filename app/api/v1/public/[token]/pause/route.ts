import { ApiError, ok, parse, toResponse } from '@/lib/api';
import { applyPauseToPendingLogs } from '@/lib/db';
import { pauseAutoApproved } from '@/lib/cutoff';
import { resolveToken } from '@/lib/public-link';
import { publicPause } from '@/lib/schemas';
import { nowIn } from '@/lib/dates';

/** Customer vacation request. Before the vendor cutoff it applies automatically; after it, the vendor must approve. */
export async function POST(req: Request, ctx: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await ctx.params;
    const { admin, household, vendor } = await resolveToken(req, token, 10);
    const b = await parse(req, publicPause);
    if (b.website) return ok({ received: true });
    if (b.start_date < nowIn(vendor.timezone).date) throw new ApiError('PAST_DATE', 'Start date cannot be in the past.', 400);
    if (b.product_id) {
      const { data: p } = await admin.from('products').select('id').eq('id', b.product_id).eq('vendor_id', vendor.id).maybeSingle();
      if (!p) throw new ApiError('NOT_FOUND', 'Product not found', 404);
    }
    const auto = pauseAutoApproved({ startDate: b.start_date, morningCutoff: vendor.morning_cutoff, timezone: vendor.timezone });
    const { data, error } = await admin.from('pause_rules').insert({
      vendor_id: vendor.id, household_id: household.id, product_id: b.product_id ?? null, start_date: b.start_date, end_date: b.end_date,
      requested_by: 'customer', status: auto ? 'approved' : 'pending_approval', reason: b.reason ?? null,
    }).select('*').single();
    if (error) throw new Error(error.message);
    if (auto) await applyPauseToPendingLogs(admin, data);
    await admin.from('audit_logs').insert({ vendor_id: vendor.id, actor_type: 'customer', actor_ref: household.id, entity: 'pause_rules', entity_id: data.id, action: auto ? 'auto_approved' : 'requested' });
    return ok({ status: data.status });
  } catch (e) { return toResponse(e); }
}
