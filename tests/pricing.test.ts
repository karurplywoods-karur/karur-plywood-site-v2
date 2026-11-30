// Run: npx tsx tests/pricing.test.ts
import assert from 'node:assert/strict';
import { getDiscountInfo, discountLabel, normalizeKeyPoints, pickBulletPoints } from '../src/lib/pricing';

let n = 0; const t = (name: string, fn: () => void) => { fn(); n++; console.log('  ✓', name); };

// Fevicol Hi-Per D3 as in your screenshots: 500GM = 24% off, 30KG/60KG = 18% off
const d3 = { price: 228.74, mrp: 300, product_variants: [
  { price: 228.74, mrp: 300 },        // 500GM  → 24%
  { price: 10716.18, mrp: 13030 },    // 30KG   → 18%
  { price: 21213.59, mrp: 25790 },    // 60KG   → 18%
] };

console.log('Discount badge');
t('variants with different discounts → "Up to 24% OFF" (never claims 24% for the 18% packs)', () => {
  const d = getDiscountInfo(d3);
  assert.equal(d.pct, 24); assert.equal(d.upTo, true);
  assert.equal(discountLabel(d), 'Up to 24% OFF');
});
t('variants with the SAME discount → exact "20% OFF", no "Up to"', () => {
  const d = getDiscountInfo({ product_variants: [{ price: 80, mrp: 100 }, { price: 160, mrp: 200 }] });
  assert.equal(discountLabel(d), '20% OFF'); assert.equal(d.upTo, false);
});
t('single variant → exact discount', () => {
  assert.equal(discountLabel(getDiscountInfo({ product_variants: [{ price: 90, mrp: 100 }] })), '10% OFF');
});
t('no variants → falls back to product price / MRP (unchanged behaviour)', () => {
  assert.equal(discountLabel(getDiscountInfo({ price: 3200, mrp: 4000 })), '20% OFF');
  assert.equal(discountLabel(getDiscountInfo({ price: 3200, mrp: null })), '');
});
t('some variants without MRP → "Up to" the best one (the others have no discount)', () => {
  assert.equal(discountLabel(getDiscountInfo({ product_variants: [{ price: 80, mrp: 100 }, { price: 150, mrp: null }] })), 'Up to 20% OFF');
});
t('no discount anywhere → no badge', () => {
  assert.equal(discountLabel(getDiscountInfo({ product_variants: [{ price: 100, mrp: 100 }, { price: 200 }] })), '');
});

console.log('"From" price');
t('different variant prices → hasRange, from = cheapest, MRP of the cheapest', () => {
  const d = getDiscountInfo(d3);
  assert.equal(d.hasRange, true); assert.equal(d.fromPrice, 228.74); assert.equal(d.fromMrp, 300);
});
t('all variants same price → no "From"', () => {
  assert.equal(getDiscountInfo({ product_variants: [{ price: 50, mrp: 60 }, { price: 50, mrp: 60 }] }).hasRange, false);
});

console.log('Key points');
t('pipe-separated string (CSV) and newline-separated (admin box) both work', () => {
  assert.deepEqual(normalizeKeyPoints('Anti-bubble formula|Waterproof bond|For laminate'), ['Anti-bubble formula', 'Waterproof bond', 'For laminate']);
  assert.deepEqual(normalizeKeyPoints('One\nTwo\r\nThree'), ['One', 'Two', 'Three']);
});
t('bullets/dashes stripped, blanks and duplicates removed', () => {
  assert.deepEqual(normalizeKeyPoints(['• Strong bond', '- strong bond', '  ', '◈ Easy to apply']), ['Strong bond', 'Easy to apply']);
});
t('capped at 6 points, 140 characters each', () => {
  assert.equal(normalizeKeyPoints('a1|b2|c3|d4|e5|f6|g7|h8').length, 6);
  assert.equal(normalizeKeyPoints('x'.repeat(300))[0].length, 140);
});
t('junk input → empty list', () => {
  assert.deepEqual(normalizeKeyPoints(null), []); assert.deepEqual(normalizeKeyPoints(undefined), []); assert.deepEqual(normalizeKeyPoints(42), []);
});
t('page bullets: key points win; otherwise first sentences of the description', () => {
  const desc = 'Anti-bubble adhesive. Strong bond for laminate. Suitable for wardrobes.';
  assert.deepEqual(pickBulletPoints(['Custom point'], desc), ['Custom point']);
  assert.deepEqual(pickBulletPoints([], desc), ['Anti-bubble adhesive.', 'Strong bond for laminate.', 'Suitable for wardrobes.']);
  assert.deepEqual(pickBulletPoints(null, ''), []);
});
console.log(`\n${n} pricing checks passed`);
