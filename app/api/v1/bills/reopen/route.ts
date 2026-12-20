import { z } from 'zod';
import { ApiError, audit, parse, vendorRoute } from '@/lib/api';
import { monthStr } from '@/lib/schemas';
import { monthStart } from '@/lib/dates';

/** "Reopen & Re-issue v2": supersedes the live bill so that month's logs can be corrected, then the bill can be issued again as v2. */
export async function POST(req: Request) {
  return vendorRoute(req, async ({ sb, vendor }) => {
    const b = await parse(req, z.object({ household_id: z.string().uuid(), month: monthStr, reason: z.string().trim().min(3).max(200) }));
    const { data, error } = await sb.from('monthly_bills').update({ status: 'void_superseded' }).eq('vendor_id', vendor.id).eq('household_id', b.household_id).eq('billing_month', monthStart(b.month)).neq('status', 'void_superseded').select('id, bill_code, version').maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new ApiError('NOT_FOUND', 'No issued bill for that month', 404);
    await audit(sb, vendor.id, { entity: 'monthly_bills', entity_id: data.id, action: 'reopen', reason: b.reason });
    return { reopened: data };
  });
}
