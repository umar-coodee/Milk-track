import { ApiError, audit, parse, vendorRoute, must } from '@/lib/api';
import { adjustmentCreate } from '@/lib/schemas';
import { monthStart } from '@/lib/dates';

/** Signed ledger lines (credit / surcharge / discount ...). Frozen months must use the next month or Reopen. */
export async function POST(req: Request) {
  return vendorRoute(req, async ({ sb, vendor }) => {
    const b = await parse(req, adjustmentCreate);
    const start = monthStart(b.billing_month);
    const { data: live } = await sb.from('monthly_bills').select('bill_code').eq('vendor_id', vendor.id).eq('household_id', b.household_id).eq('billing_month', start).neq('status', 'void_superseded').limit(1);
    if (live?.length) throw new ApiError('MONTH_LOCKED', `Bill ${live[0].bill_code} is already issued. Add the adjustment to next month, or reopen the bill.`, 409);
    const amount = b.type === 'credit' || b.type === 'discount' ? -Math.abs(b.amount) : b.type === 'surcharge' ? Math.abs(b.amount) : b.amount;
    const row = must(await sb.from('bill_adjustments').insert({ vendor_id: vendor.id, household_id: b.household_id, billing_month: start, type: b.type, amount, reason: b.reason }).select('*').single());
    await audit(sb, vendor.id, { entity: 'bill_adjustments', entity_id: row.id, action: 'create', after: { type: b.type, amount }, reason: b.reason });
    return { adjustment: row };
  });
}
