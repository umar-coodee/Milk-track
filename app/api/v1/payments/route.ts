import { ApiError, audit, parse, vendorRoute, must } from '@/lib/api';
import { paymentCreate } from '@/lib/schemas';
import { billStatusAfterPayment } from '@/lib/billing';
import { nowIn } from '@/lib/dates';

/** Records a payment against an issued bill (partial, full, or overpaid = advance) and recalculates status. */
export async function POST(req: Request) {
  return vendorRoute(req, async ({ sb, vendor }) => {
    const b = await parse(req, paymentCreate);
    const { data: bill } = await sb.from('monthly_bills').select('id, household_id, rounded_total, status').eq('id', b.bill_id).eq('vendor_id', vendor.id).maybeSingle();
    if (!bill) throw new ApiError('NOT_FOUND', 'Bill not found', 404);
    if (bill.status === 'void_superseded') throw new ApiError('BILL_VOID', 'This bill was superseded. Pay the latest version.', 409);
    const pay = must(await sb.from('payments').insert({
      vendor_id: vendor.id, household_id: bill.household_id, bill_id: bill.id, amount: b.amount, method: b.method,
      reference_no: b.reference_no ?? null, paid_at: b.paid_at ?? nowIn(vendor.timezone).date, note: b.note ?? null,
    }).select('*').single());
    const { data: all } = await sb.from('payments').select('amount').eq('bill_id', bill.id);
    const paid = (all ?? []).reduce((n: number, p: any) => n + Number(p.amount), 0);
    const status = billStatusAfterPayment(Number(bill.rounded_total), paid);
    await sb.from('monthly_bills').update({ amount_paid: paid, status }).eq('id', bill.id);
    await audit(sb, vendor.id, { entity: 'payments', entity_id: pay.id, action: 'payment', after: { amount: b.amount, method: b.method, status } });
    return { payment: pay, amount_paid: paid, status, balance: Number(bill.rounded_total) - paid };
  });
}
