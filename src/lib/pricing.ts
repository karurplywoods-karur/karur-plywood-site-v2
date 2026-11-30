// src/lib/pricing.ts — honest discount / "from" price labels for products with variants,
// plus helpers for the editable "key points" shown under the product name.

interface PriceVariant { price?: number | null; mrp?: number | null }
interface PriceProduct { price?: number | null; mrp?: number | null; product_variants?: PriceVariant[] | null }

export interface DiscountInfo {
  /** discount % to show (null = no discount) */
  pct: number | null;
  /** true when variants have DIFFERENT discounts → label must read "Up to X% OFF" */
  upTo: boolean;
  /** price to show on cards (cheapest variant when variants differ in price) */
  fromPrice: number | null;
  /** MRP that belongs to fromPrice (for the strike-through) */
  fromMrp: number | null;
  /** true when variants have different prices → card should say "From ₹…" */
  hasRange: boolean;
}

const pct = (price: number, mrp: number) => (mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0);

export function getDiscountInfo(product: PriceProduct): DiscountInfo {
  const variants = (product.product_variants || []).filter(v => typeof v.price === 'number' && (v.price as number) > 0);

  // No (priced) variants → the product's own price / MRP
  if (variants.length === 0) {
    const p = product.price ?? null;
    const m = product.mrp ?? null;
    const d = p && m ? pct(p, m) : 0;
    return { pct: d > 0 ? d : null, upTo: false, fromPrice: p, fromMrp: m, hasRange: false };
  }

  const discounts = variants.map(v => (v.mrp ? pct(v.price as number, v.mrp as number) : 0));
  const maxPct = Math.max(...discounts);
  const allSame = discounts.every(d => d === discounts[0]);

  const prices = variants.map(v => v.price as number);
  const minPrice = Math.min(...prices);
  const hasRange = prices.some(p => p !== minPrice);
  const cheapest = variants.find(v => v.price === minPrice)!;

  return {
    pct: maxPct > 0 ? maxPct : null,
    upTo: !allSame && maxPct > 0,
    fromPrice: minPrice,
    fromMrp: cheapest.mrp && (cheapest.mrp as number) > minPrice ? (cheapest.mrp as number) : null,
    hasRange,
  };
}

export const discountLabel = (d: DiscountInfo) => (d.pct ? `${d.upTo ? 'Up to ' : ''}${d.pct}% OFF` : '');

// ── Key points ─────────────────────────────────────────
export const MAX_KEY_POINTS = 6;
export const MAX_KEY_POINT_LENGTH = 140;

/** Accepts an array, or a string separated by "|" or new lines. Returns clean, de-duplicated points. */
export function normalizeKeyPoints(input: unknown): string[] {
  let raw: string[] = [];
  if (Array.isArray(input)) raw = input.map(x => String(x ?? ''));
  else if (typeof input === 'string') raw = input.split(/\r?\n|\|/);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const t = item.replace(/^[\s•◈\-–*]+/, '').trim().slice(0, MAX_KEY_POINT_LENGTH);
    const k = t.toLowerCase();
    if (t.length > 1 && !seen.has(k)) { seen.add(k); out.push(t); }
    if (out.length >= MAX_KEY_POINTS) break;
  }
  return out;
}

/** Bullets shown under the product name: the editable key points, else the first sentences of the description. */
export function pickBulletPoints(keyPoints: unknown, description: string | null | undefined, max = 5): string[] {
  const kp = normalizeKeyPoints(keyPoints);
  if (kp.length > 0) return kp;
  return (description || '')
    .split(/(?<=[.!?])\s+/)
    .map(s => s.trim())
    .filter(s => s.length > 3)
    .slice(0, max);
}
