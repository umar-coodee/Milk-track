import { z } from 'zod';
import { ApiError, audit, parse, vendorRoute } from '@/lib/api';

/** Soft delete only: history, bills and audit trail must survive (memory.md #10). */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return vendorRoute(req, async ({ sb, vendor }) => {
    const b = await parse(req, z.object({ status: z.enum(['active', 'inactive']) }));
    const { data, error } = await sb.from('households').update({ status: b.status, archived_at: b.status === 'inactive' ? new Date().toISOString() : null }).eq('id', id).eq('vendor_id', vendor.id).select('id').maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new ApiError('NOT_FOUND', 'Household not found', 404);
    await audit(sb, vendor.id, { entity: 'households', entity_id: id, action: b.status === 'inactive' ? 'archive' : 'restore' });
    return { id, status: b.status };
  });
}
