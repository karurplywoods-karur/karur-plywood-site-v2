// Run: npx tsx tests/purchasePanel.test.tsx
import assert from 'node:assert/strict';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRequire } from 'node:module';
(globalThis as any).React = React;
const root = path.resolve(__dirname, '..');
const req = createRequire(__filename);
const mock = (p: string, exports: any) => { const f = path.join(root, p); (req.cache as any)[f] = { id: f, filename: f, loaded: true, exports, children: [], paths: [] }; };
mock('src/lib/CartContext.tsx', { useCart: () => ({ add: () => {} }) });
const nav = require.resolve('next/navigation', { paths: [root] });
(req.cache as any)[nav] = { id: nav, filename: nav, loaded: true, exports: { useRouter: () => ({ push() {} }) }, children: [], paths: [] };
const Panel = req(path.join(root, 'src/components/product/ProductPurchasePanel.tsx')).default;
const v = (o: any, i: number) => ({ id: `v${i}`, sku: `S${i}`, is_default: i === 0, sort_order: i, stock_status: 'in_stock', thickness: '', size: '', grade: '', finish: '', color: '', pack_size: '', ...o });
const html = (product: any) => renderToStaticMarkup(React.createElement(Panel, { product }));

const adhesive = html({ id: 1, price: 229, mrp: 300, unit: 'per piece', in_stock: true, product_variants: [
  v({ pack_size: '500GM', price: 228.74, mrp: 300 }, 0), v({ pack_size: '1KG', price: 450, mrp: 560 }, 1), v({ pack_size: '60KG', price: 21213.59, mrp: 25790 }, 2)] });
const plywood = html({ id: 2, price: 3200, in_stock: true, product_variants: [v({ thickness: '12mm', size: '8x4 ft', price: 2200 }, 0), v({ thickness: '19mm', size: '8x4 ft', price: 3200 }, 1)] });

let n = 0; const t = (name: string, fn: () => void) => { fn(); n++; console.log('  ✓', name); };
t('price block comes BEFORE the variant buttons (visible without scrolling)', () => {
  assert.ok(adhesive.indexOf('price-box') > -1 && adhesive.indexOf('price-box') < adhesive.indexOf('variant-block'));
  assert.ok(adhesive.includes('228.74'), 'default (cheapest) variant price shown');
});
t('adhesive: ONE picker called "Pack size" (not "Thickness")', () => {
  assert.match(adhesive, /Pack size/); assert.doesNotMatch(adhesive, /Thickness/);
});
t('plywood where only thickness differs: "Thickness" picker + size shown once as a plain detail (no combined label)', () => {
  assert.match(plywood, /Thickness/); assert.match(plywood, /<b>Size:<\/b> 8x4 ft/);
  assert.doesNotMatch(plywood, /Thickness \/ Size/);
});
console.log(`\n${n} panel checks passed`);
