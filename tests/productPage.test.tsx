// Run: NEXT_PUBLIC_SUPABASE_URL=http://x NEXT_PUBLIC_SUPABASE_ANON_KEY=a SUPABASE_SERVICE_ROLE_KEY=b npx tsx tests/productPage.test.tsx
// Renders the REAL product page (Fevicol Hi-Per D3 as in your screenshots).
import assert from 'node:assert/strict';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRequire } from 'node:module';
(globalThis as any).React = React;
const root = path.resolve(__dirname, '..');
const req = createRequire(__filename);
const mock = (p: string, exports: any) => { const f = path.join(root, p); (req.cache as any)[f] = { id: f, filename: f, loaded: true, exports, children: [], paths: [] }; };
const stub = (p: string, label: string) => mock(p, { __esModule: true, default: () => React.createElement('i', null, `[${label}]`) });

const variants = [
  { id: 'a', price: 228.74, mrp: 300, pack_size: '500GM', is_default: true, sort_order: 0 },
  { id: 'b', price: 10716.18, mrp: 13030, pack_size: '30KG', is_default: false, sort_order: 1 },
  { id: 'c', price: 21213.59, mrp: 25790, pack_size: '60KG', is_default: false, sort_order: 2 },
];
const base = {
  id: 1, name: 'Fevicol Hi-Per D3', category_id: 1, price: 229, mrp: 300, unit: 'per piece', in_stock: true, image_url: '', type: 'project',
  description: 'Anti-bubble, waterproof adhesive designed for laminate pasting on plywood. Helps create a strong bond. Suitable for furniture and wardrobes.',
  categories: { id: 1, name: 'Adhesives', slug: 'adhesives', icon: '📦' }, brands: { id: 'b1', name: 'Pidilite', slug: 'pidilite' },
  product_variants: variants, key_points: [] as string[],
};
const db: any = { product: { ...base } };
function table() {
  const api: any = {
    select: () => api, eq: () => api, neq: () => api, order: () => api, limit: () => api,
    maybeSingle: async () => ({ data: db.product, error: null }),
    then: (res: any) => res({ data: [], error: null }),
  };
  return api;
}
mock('src/lib/db.ts', { supabase: { from: table }, supabaseAdmin: { from: table } });
stub('src/components/ProductCard.tsx', 'card'); stub('src/components/product/ProductPurchasePanel.tsx', 'panel');
stub('src/components/product/ProductTabs.tsx', 'tabs'); stub('src/components/ProductReviews.tsx', 'reviews');
stub('src/components/ProductImageGallery.tsx', 'gallery'); stub('src/components/WishlistButton.tsx', 'wish');

const Page = req(path.join(root, 'src/app/products/[id]/page.tsx')).default;
const render = async () => renderToStaticMarkup(await Page({ params: { id: '1' } }));
// the visible bullet list under the product name (each bullet = ◈ marker + text)
const bullets = (html: string) => [...html.matchAll(/◈<\/span>([^<]*)</g)].map(m => m[1].replace(/&#x27;/g, "'"));

let n = 0; const t = async (name: string, fn: () => Promise<void>) => { await fn(); n++; console.log('  ✓', name); };
(async () => {
  await t('badge reads "Up to 24% OFF" (not a flat 24%)', async () => {
    const h = await render();
    assert.match(h, />Up to 24% OFF</); assert.doesNotMatch(h, />24% OFF</);
  });
  await t('no key points yet → automatic bullets from the description (nothing changes until you add some)', async () => {
    const h = await render();
    assert.deepEqual(bullets(h), [
      'Anti-bubble, waterproof adhesive designed for laminate pasting on plywood.',
      'Helps create a strong bond.',
      'Suitable for furniture and wardrobes.',
    ]);
  });
  await t('key points set → shown under the name INSTEAD of the description sentences', async () => {
    db.product = { ...base, key_points: ['Anti-bubble formula', 'Waterproof bond', 'For laminate on plywood'] };
    const h = await render();
    assert.deepEqual(bullets(h), ['Anti-bubble formula', 'Waterproof bond', 'For laminate on plywood']);
  });
  await t('single-price product keeps an exact badge', async () => {
    db.product = { ...base, price: 90, mrp: 100, product_variants: [{ id: 'z', price: 90, mrp: 100, is_default: true, sort_order: 0 }] };
    const h = await render();
    assert.match(h, />10% OFF</); assert.doesNotMatch(h, /Up to/);
  });
  console.log(`\n${n} product page checks passed`);
})().catch(e => { console.error('FAILED:', e); process.exit(1); });
