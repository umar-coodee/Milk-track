import { parse, vendorRoute, must, audit } from '@/lib/api';
import { productCreate } from '@/lib/schemas';
import { nowIn } from '@/lib/dates';

export async function GET(req: Request) {
  return vendorRoute(req, async ({ sb, vendor }) => {
    const [{ data: products }, { data: prices }] = await Promise.all([
      sb.from('products').select('*').eq('vendor_id', vendor.id).eq('is_active', true).order('sort_order').order('created_at'),
      sb.from('product_prices').select('id, product_id, unit_price, effective_from').eq('vendor_id', vendor.id).order('effective_from', { ascending: false }),
    ]);
    const today = nowIn(vendor.timezone).date;
    return {
      today,
      products: (products ?? []).map((p: any) => {
        const history = (prices ?? []).filter((x: any) => x.product_id === p.id).map((x: any) => ({ ...x, unit_price: Number(x.unit_price) }));
        const current = history.find((x: any) => x.effective_from <= today) ?? null;
        return { ...p, qty_step: Number(p.qty_step), current_price: current?.unit_price ?? 0, current_from: current?.effective_from ?? null, history };
      }),
    };
  });
}

export async function POST(req: Request) {
  return vendorRoute(req, async ({ sb, vendor }) => {
    const b = await parse(req, productCreate);
    const product = must(await sb.from('products').insert({
      vendor_id: vendor.id, name: b.name, category: b.category, unit_label: b.unit_label, qty_step: b.qty_step, cadence: b.cadence, is_returnable: b.is_returnable,
    }).select('*').single());
    must(await sb.from('product_prices').insert({ vendor_id: vendor.id, product_id: product.id, unit_price: b.unit_price, effective_from: b.effective_from }).select('id').single());
    await audit(sb, vendor.id, { entity: 'products', entity_id: product.id, action: 'create', after: { name: b.name, price: b.unit_price } });
    return { product };
  });
}
