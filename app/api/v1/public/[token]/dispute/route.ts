import { ApiError, ok, parse, toResponse } from '@/lib/api';
import { queueWebhook } from '@/lib/db';
import { resolveToken } from '@/lib/public-link';
import { disputeCreate } from '@/lib/schemas';

export async function POST(req: Request, ctx: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await ctx.params;
    const { admin, household, vendor } = await resolveToken(req, token, 10); // 10 requests / minute
    const b = await parse(req, disputeCreate);
    if (b.website) return ok({ received: true }); // honeypot filled in => silently drop bots

    const { data: log } = await admin.from('delivery_logs').select('id').eq('id', b.delivery_log_id).eq('household_id', household.id).eq('vendor_id', vendor.id).maybeSingle();
    if (!log) throw new ApiError('NOT_FOUND', 'That delivery was not found', 404);
    const { count } = await admin.from('disputes').select('id', { count: 'exact', head: true }).eq('household_id', household.id).eq('status', 'open');
    if ((count ?? 0) >= 5) throw new ApiError('TOO_MANY_OPEN', 'You already have 5 open reports. Please wait for the vendor to reply.', 429);
    const { data: dup } = await admin.from('disputes').select('id').eq('delivery_log_id', log.id).eq('status', 'open').maybeSingle();
    if (dup) throw new ApiError('ALREADY_REPORTED', 'This day is already reported.', 409);

    const { data: d, error } = await admin.from('disputes').insert({ vendor_id: vendor.id, household_id: household.id, delivery_log_id: log.id, reason: b.reason, customer_note: b.note ?? null }).select('id').single();
    if (error) throw new Error(error.message);
    await admin.from('audit_logs').insert({ vendor_id: vendor.id, actor_type: 'customer', actor_ref: household.id, entity: 'disputes', entity_id: d.id, action: 'create', after_json: { reason: b.reason } });
    await queueWebhook(admin, vendor.id, 'dispute_created', { dispute_id: d.id, household: household.display_name, reason: b.reason });
    return ok({ id: d.id });
  } catch (e) { return toResponse(e); }
}
