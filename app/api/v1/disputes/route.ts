import { vendorRoute } from '@/lib/api';

export async function GET(req: Request) {
  return vendorRoute(req, async ({ sb, vendor }) => {
    const { data } = await sb.from('disputes').select('id, reason, customer_note, status, resolution_note, created_at, households(display_name, address_label), delivery_logs(id, delivery_date, shift, status, qty_delivered, unit_price_snapshot, products(name, unit_label))').eq('vendor_id', vendor.id).order('created_at', { ascending: false }).limit(50);
    return { disputes: data ?? [] };
  });
}
