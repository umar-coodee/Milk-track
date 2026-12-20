import { ApiError, audit, parse, vendorRoute, must } from '@/lib/api';
import { buildMonthBills } from '@/lib/billing-data';
import { billStatusAfterPayment } from '@/lib/billing';
import { billIssue } from '@/lib/schemas';
import { monthStart } from '@/lib/dates';

/** Freezes an immutable bill snapshot. Refuses while any day is still pending (memory.md #7). Totals are computed here, never taken from the client. */
export async function POST(req: Request) {
  return vendorRoute(req, async ({ sb, vendor }) => {
    const b = await parse(req, billIssue);
    const start = monthStart(b.month);
    const [row] = await buildMonthBills(sb, vendor, b.month, { householdId: b.household_id });
    if (!row) throw new ApiError('NOT_FOUND', 'Household not found', 404);
    if (row.issued) throw new ApiError('ALREADY_ISSUED', `Bill ${row.issued.bill_code} is already issued. Reopen it to correct and re-issue.`, 409);
    if (row.pending_dates.length) {
      throw new ApiError('BILL_HAS_PENDING_DAYS', `Resolve ${row.pending_dates.length} pending date(s) before issuing the bill.`, 409, { pending_dates: row.pending_dates });
    }

    const { data: versions } = await sb.from('monthly_bills').select('id, bill_code, version').eq('vendor_id', vendor.id).eq('household_id', b.household_id).eq('billing_month', start).order('version', { ascending: false });
    let code: string; let version = 1;
    if (versions?.length) { code = versions[0].bill_code; version = versions[0].version + 1; }
    else {
      const { data: codes } = await sb.from('monthly_bills').select('bill_code').eq('vendor_id', vendor.id).eq('billing_month', start);
      const n = new Set((codes ?? []).map((c: any) => c.bill_code)).size + 1;
      code = `MT-${b.month.replace('-', '')}-${String(n).padStart(4, '0')}`;
    }

    // payments already taken against earlier versions of this bill stay counted
    const ids = (versions ?? []).map((v: any) => v.id);
    let paid = 0;
    if (ids.length) {
      const { data: pays } = await sb.from('payments').select('amount').in('bill_id', ids);
      paid = (pays ?? []).reduce((n: number, p: any) => n + Number(p.amount), 0);
    }

    const bill = row.bill;
    const saved = must(await sb.from('monthly_bills').insert({
      vendor_id: vendor.id, household_id: b.household_id, bill_code: code, billing_month: start, version, status: billStatusAfterPayment(bill.rounded_total, paid),
      consumption_total: bill.consumption_total, adjustments_total: bill.adjustments_total, previous_balance: bill.previous_balance,
      exact_total: bill.exact_total, rounded_total: bill.rounded_total, rounding_delta: bill.rounding_delta, amount_paid: paid, empty_bottles_due: Math.max(0, row.bottles_due),
      snapshot_json: { bill, bottles_due: row.bottles_due, household: row.household, vendor: { business_name: vendor.business_name, payment_details: vendor.payment_details } },
      issued_at: new Date().toISOString(),
    }).select('id, bill_code, version, rounded_total, status').single());
    await audit(sb, vendor.id, { entity: 'monthly_bills', entity_id: saved.id, action: version > 1 ? 'reissue' : 'issue', after: { code, version, total: bill.rounded_total } });
    return { bill: saved };
  });
}
