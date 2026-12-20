import { ApiError, audit, parse, vendorRoute, must } from '@/lib/api';
import { priceCreate } from '@/lib/schemas';

/** Appends a new effective-dated price. Old rows are never edited, so old days keep their old rate. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return vendorRoute(req, async ({ sb, vendor }) => {
    const b = await parse(req, priceCreate);
    const { data: product } = await sb.from('products').select('id, name').eq('id', id).eq('vendor_id', vendor.id).maybeSingle();
    if (!product) throw new ApiError('NOT_FOUND', 'Product not found', 404);
    const { data: dup } = await sb.from('product_prices').select('id').eq('product_id', id).eq('effective_from', b.effective_from).maybeSingle();
    if (dup) throw new ApiError('PRICE_EXISTS', 'A price already starts on that date. Pick a different date.', 409);
    const row = must(await sb.from('product_prices').insert({ vendor_id: vendor.id, product_id: id, unit_price: b.unit_price, effective_from: b.effective_from }).select('*').single());
    // pending rows on/after the new date pick the new rate when they are delivered (upsert re-resolves price while pending)
    await audit(sb, vendor.id, { entity: 'product_prices', entity_id: row.id, action: 'price_change', after: { product: product.name, unit_price: b.unit_price, effective_from: b.effective_from } });
    return { price: row };
  });
}
