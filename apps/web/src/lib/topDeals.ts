import type { Product, StorePrice } from "./api";

export interface TopDeal {
  product: Product;
  best: StorePrice;
  /** Every store at the lowest price, so a tie never credits just one */
  stores: string[];
  dearest: StorePrice;
  pct: number;
}

const perUnit = (p: StorePrice) => /\/(kg|L)$/.test(p.unit_price_formatted);

/**
 * The week's biggest price gaps, by the same rules as the weekly video
 * (marketing/videos/fetch-week.mjs): a flyer offer, priced per kg or litre,
 * compared with at least one other store.
 */
export function topDeals(products: Product[], max = 5): TopDeal[] {
  const deals: TopDeal[] = [];
  for (const product of products) {
    const prices = product.prices.filter(perUnit); // sorted by unit price
    const best = prices[0];
    const dearest = prices.at(-1);
    if (!best?.is_offer || !dearest || prices.length < 2) continue;
    const pct = Math.round((1 - best.unit_price_cents / dearest.unit_price_cents) * 100);
    if (pct < 1) continue;
    const stores = prices.filter((p) => p.unit_price_cents === best.unit_price_cents).map((p) => p.store_name);
    deals.push({ product, best, stores, dearest, pct });
  }
  return deals.sort((a, b) => b.pct - a.pct).slice(0, max);
}
