import { ApiError, audit, parse, vendorRoute } from '@/lib/api';
import { assertMonthOpen } from '@/lib/db';
import { disputeResolve } from '@/lib/schemas';

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return vendorRoute(req, async ({ sb, vendor }) => {
    const b = await parse(req, disputeResolve);
    const { data: d } = await sb.from('disputes').select('id, status, delivery_log_id, household_id, delivery_logs(id, delivery_date, status, qty_delivered, qty_ordered)').eq('id', id).eq('vendor_id', vendor.id).maybeSingle();
    if (!d) throw new ApiError('NOT_FOUND', 'Dispute not found', 404);
    if (d.status !== 'open') throw new ApiError('ALREADY_RESOLVED', 'This dispute is already resolved', 409);
    const log: any = Array.isArray(d.delivery_logs) ? d.delivery_logs[0] : d.delivery_logs;

    if (b.status === 'approved_adjusted' && b.new_qty != null && log) {
      await assertMonthOpen(sb, vendor.id, d.household_id, log.delivery_date);
      const status = b.new_qty === 0 ? 'skipped_vendor' : Number(log.qty_ordered) > 0 && b.new_qty > Number(log.qty_ordered) ? 'adjusted_extra' : 'delivered';
      await sb.from('delivery_logs').update({ qty_delivered: b.new_qty, status, updated_at: new Date().toISOString() }).eq('id', log.id);
      await audit(sb, vendor.id, { entity: 'delivery_logs', entity_id: log.id, action: 'dispute_adjust', before: { status: log.status, qty: log.qty_delivered }, after: { status, qty: b.new_qty }, reason: b.resolution_note });
    }
    await sb.from('disputes').update({ status: b.status, resolution_note: b.resolution_note ?? null, resolved_at: new Date().toISOString() }).eq('id', id);
    await audit(sb, vendor.id, { entity: 'disputes', entity_id: id, action: b.status, reason: b.resolution_note });
    return { id, status: b.status };
  });
}
