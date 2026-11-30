// Run: npx tsx tests/cards.test.tsx
// Renders the REAL ProductCard and HomeProductCard (cart + wishlist stubbed).
import assert from 'node:assert/strict';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRequire } from 'node:module';
(globalThis as any).React = React;
const root = path.resolve(__dirname, '..');
const req = createRequire(__filename);
const mock = (p: string, exports: any) => { const f = path.join(root, p); (req.cache as any)[f] = { id: f, filename: f, loaded: true, exports, children: [], paths: [] }; };
mock('src/lib/CartContext.tsx', { useCart: () => ({ items: [], add() {}, inc() {}, dec() {} }) });
mock('src/components/WishlistButton.tsx', { __esModule: true, default: () => null });
const ProductCard = req(path.join(root, 'src/components/ProductCard.tsx')).default;
const HomeCard = req(path.join(root, 'src/components/home/HomeProductCard.tsx')).default;

const text = (el: any) => renderToStaticMarkup(el).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const d3 = { id: 1, name: 'Fevicol Hi-Per D3', price: 229, mrp: 300, unit: 'per piece', image_url: '', in_stock: true, categories: { name: 'Adhesives', icon: '📦' }, brands: { name: 'Pidilite' },
  product_variants: [{ price: 229, mrp: 300 }, { price: 10716.18, mrp: 13030 }, { price: 21213.59, mrp: 25790 }] };
const plywood = { id: 2, name: 'Marine Ply', price: 3200, mrp: 4000, unit: 'per sheet', image_url: '', in_stock: true, categories: { name: 'Plywood', icon: '🪵' },
  product_variants: [{ price: 3200, mrp: 4000 }] };
const legacy = { id: 3, name: 'Old Product', price: 1000, mrp: 1250, unit: 'each', image_url: '', in_stock: true, categories: { name: 'Hardware', icon: '🔩' } };

let n = 0; const t = (name: string, fn: () => void) => { fn(); n++; console.log('  ✓', name); };
for (const [label, C] of [['ProductCard', ProductCard], ['HomeProductCard', HomeCard]] as const) {
  console.log(label);
  t('multi-pack product → "Up to 24% OFF" and "From ₹229"', () => {
    const h = text(React.createElement(C, { product: d3 }));
    assert.match(h, /Up to 24% OFF/); assert.match(h, /From/); assert.match(h, /₹229/);
  });
  t('single-variant product → exact "20% OFF", no "Up to", no "From"', () => {
    const h = text(React.createElement(C, { product: plywood }));
    assert.match(h, /20% OFF/); assert.doesNotMatch(h, /Up to/); assert.doesNotMatch(h, /From/);
  });
  t('product with no variants (older products) → unchanged: exact discount from price/MRP', () => {
    const h = text(React.createElement(C, { product: legacy }));
    assert.match(h, /20% OFF/); assert.doesNotMatch(h, /Up to|From/); assert.match(h, /₹1,000/);
  });
}
console.log(`\n${n} card checks passed`);
