import { ApiError, audit, parse, vendorRoute, must } from '@/lib/api';
import { applyPauseToPendingLogs } from '@/lib/db';
import { pauseCreate } from '@/lib/schemas';

/** Vendor-side vacation scheduler: approved immediately, existing pending rows become paused_vacation. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return vendorRoute(req, async ({ sb, vendor }) => {
    const b = await parse(req, pauseCreate);
    const { data: h } = await sb.from('households').select('id').eq('id', id).eq('vendor_id', vendor.id).maybeSingle();
    if (!h) throw new ApiError('NOT_FOUND', 'Household not found', 404);
    const row = must(await sb.from('pause_rules').insert({ vendor_id: vendor.id, household_id: id, product_id: b.product_id ?? null, start_date: b.start_date, end_date: b.end_date, requested_by: 'vendor', status: 'approved', reason: b.reason ?? null }).select('*').single());
    await applyPauseToPendingLogs(sb, row);
    await audit(sb, vendor.id, { entity: 'pause_rules', entity_id: row.id, action: 'create', after: b });
    return { pause: row };
  });
}
