import { z } from 'zod';
import { ApiError, audit, parse, vendorRoute } from '@/lib/api';
import { applyPauseToPendingLogs } from '@/lib/db';

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return vendorRoute(req, async ({ sb, vendor }) => {
    const b = await parse(req, z.object({ status: z.enum(['approved', 'rejected', 'cancelled']) }));
    const { data, error } = await sb.from('pause_rules').update({ status: b.status }).eq('id', id).eq('vendor_id', vendor.id).select('*').maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new ApiError('NOT_FOUND', 'Pause not found', 404);
    if (b.status === 'approved') await applyPauseToPendingLogs(sb, data);
    await audit(sb, vendor.id, { entity: 'pause_rules', entity_id: id, action: b.status });
    return { pause: data };
  });
}
