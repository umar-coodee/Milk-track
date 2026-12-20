export type PriceRow = { product_id: string; unit_price: number | string; effective_from: string };
export type PriceOverride = { custom_unit_price: number | string | null; custom_price_from: string | null } | null;

/** Mirror of the SQL function resolve_unit_price(): household override first, then catalog price effective on that date. */
export function resolvePrice(prices: PriceRow[], productId: string, date: string, sub?: PriceOverride): number {
  if (sub && sub.custom_unit_price != null && (!sub.custom_price_from || sub.custom_price_from <= date)) {
    return Number(sub.custom_unit_price);
  }
  let best: PriceRow | undefined;
  for (const p of prices) {
    if (p.product_id !== productId || p.effective_from > date) continue;
    if (!best || p.effective_from > best.effective_from) best = p;
  }
  return best ? Number(best.unit_price) : 0;
}
