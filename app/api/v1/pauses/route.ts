import { vendorRoute } from '@/lib/api';

export async function GET(req: Request) {
  return vendorRoute(req, async ({ sb, vendor }) => {
    const { data } = await sb.from('pause_rules').select('id, household_id, product_id, start_date, end_date, reason, status, requested_by, households(display_name, address_label), products(name)').eq('vendor_id', vendor.id).eq('status', 'pending_approval').order('created_at', { ascending: false });
    return { pauses: data ?? [] };
  });
}
