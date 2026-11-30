// Run: NEXT_PUBLIC_SUPABASE_URL=http://x NEXT_PUBLIC_SUPABASE_ANON_KEY=a SUPABASE_SERVICE_ROLE_KEY=b npx tsx tests/categoryPage.test.tsx
// Renders the REAL /category/[slug] page against an in-memory database that mirrors the
// screenshots: Adhesives (has products), Flush Door (none), Plywood (sub-categories).
import assert from 'node:assert/strict';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRequire } from 'node:module';
(globalThis as any).React = React;

const root = path.resolve(__dirname, '..');
const req = createRequire(__filename);
const mock = (p: string, exports: any) => { const f = path.join(root, p); (req.cache as any)[f] = { id: f, filename: f, loaded: true, exports, children: [], paths: [] }; };

const db: any = {
  categories: [
    { id: 1, name: 'Adhesives', slug: 'adhesives', parent_id: null, sort_order: 1 },
    { id: 2, name: 'Flush Door', slug: 'flush-door', parent_id: null, sort_order: 2 },
    { id: 3, name: 'Plywood', slug: 'plywood', parent_id: null, sort_order: 3 },
    { id: 4, name: 'Waterproof Plywood', slug: 'waterproof-plywood', parent_id: 3, sort_order: 1 },
    { id: 5, name: 'Commercial Plywood', slug: 'commercial-plywood', parent_id: 3, sort_order: 2 },
  ],
  brands: [{ id: 'b1', name: 'Pidilite', slug: 'pidilite' }, { id: 'b2', name: 'Century', slug: 'century' }],
  products: [
    { id: 11, name: 'Fevicol Hi-Per D3', category_id: 1, brand_id: 'b1', in_stock: true, type: 'project', sort_order: 0 },
    { id: 12, name: 'Fevicol Hi-Per Star', category_id: 1, brand_id: 'b1', in_stock: true, type: 'project', sort_order: 0 },
    { id: 13, name: 'Commercial Plywood - Okuma Face', category_id: 5, brand_id: 'b2', in_stock: true, type: 'project', sort_order: 0 },
    { id: 14, name: 'Hidden Out Of Stock Item', category_id: 1, brand_id: 'b2', in_stock: false, type: 'project', sort_order: 0 },
  ],
};
function table(name: string) {
  const q: any = { filters: [] as any[], limit: Infinity, head: false, single: false };
  const exec = () => {
    let rows = db[name].filter((r: any) => q.filters.every((f: any) => f(r)));
    const total = rows.length;
    if (q.single) return { data: rows[0] ?? null, error: null };
    rows = rows.slice(0, q.limit);
    return { data: q.head ? null : rows, count: total, error: null };
  };
  const api: any = {
    select: (_c?: string, opts?: any) => { if (opts?.head) q.head = true; return api; },
    eq: (c: string, v: any) => { q.filters.push((r: any) => r[c] === v); return api; },
    in: (c: string, v: any[]) => { q.filters.push((r: any) => v.includes(r[c])); return api; },
    not: (c: string, _op: string, _v: any) => { q.filters.push((r: any) => r[c] !== null && r[c] !== undefined); return api; },
    order: () => api, limit: (n: number) => { q.limit = n; return api; },
    maybeSingle: async () => { q.single = true; return exec(); },
    single: async () => { q.single = true; return exec(); },
    then: (res: any) => res(exec()),
  };
  return api;
}
mock('src/lib/db.ts', { supabase: { from: table }, supabaseAdmin: { from: table } });
mock('src/components/ProductCard.tsx', { __esModule: true, default: ({ product }: any) => React.createElement('div', { className: 'PRODUCT-CARD' }, product.name) });

const Page = req(path.join(root, 'src/app/category/[slug]/page.tsx')).default;
const render = async (slug: string) => renderToStaticMarkup(await Page({ params: { slug } }));

let passed = 0;
const t = async (n: string, fn: () => Promise<void>) => { await fn(); passed++; console.log('  ✓', n); };

(async () => {
  await t('Adhesives: shows its 2 products (image 1 problem)', async () => {
    const html = await render('adhesives');
    assert.match(html, /ADHESIVES PRODUCTS/);
    assert.match(html, /Fevicol Hi-Per D3/); assert.match(html, /Fevicol Hi-Per Star/);
    assert.equal((html.match(/PRODUCT-CARD/g) || []).length, 2, 'out-of-stock item must not be listed');
    assert.doesNotMatch(html, /Hidden Out Of Stock Item/);
  });
  await t('Adhesives: brand = Pidilite only (Century has no in-stock adhesive)', async () => {
    const html = await render('adhesives');
    assert.match(html, /TOP ADHESIVES BRANDS/);
    assert.match(html, /href="\/brands\/pidilite"/);
    assert.doesNotMatch(html, /Century/);
  });
  await t('Flush Door: no products → no fake Pidilite brand (image 2 problem), friendly message', async () => {
    const html = await render('flush-door');
    assert.doesNotMatch(html, /Pidilite/); assert.doesNotMatch(html, /TOP FLUSH DOOR BRANDS/);
    assert.match(html, /No flush door listed online yet/);
  });
  await t('Plywood (parent): includes sub-category products and only ITS brand', async () => {
    const html = await render('plywood');
    assert.match(html, /Commercial Plywood - Okuma Face/);
    assert.match(html, /href="\/brands\/century"/); assert.doesNotMatch(html, /Pidilite/);
    assert.match(html, /Waterproof Plywood/); // sub-category grid still there
  });
  console.log(`\n${passed} category-page checks passed`);
})().catch(e => { console.error('FAILED:', e); process.exit(1); });
