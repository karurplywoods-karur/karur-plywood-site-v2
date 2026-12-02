// Run: npx tsx tests/navAndFonts.test.tsx
// Static + render checks for: self-hosted fonts, no hydration-breaking <style> blocks, phone bottom bar.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRequire } from 'node:module';
(globalThis as any).React = React;
const root = path.resolve(__dirname, '..');
const req = createRequire(__filename);
const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const src = walk(path.join(root, 'src')).filter(f => /\.(tsx|ts|css)$/.test(f));

let n = 0; const t = (name: string, fn: () => void) => { fn(); n++; console.log('  ✓', name); };

console.log('Fonts');
const css = fs.readFileSync(path.join(root, 'src/styles/globals.css'), 'utf8');
t('globals.css has no Google Fonts import (self-hosted, not render-blocking)', () => {
  assert.doesNotMatch(css, /fonts\.googleapis\.com/); assert.doesNotMatch(css, /@import\s+url/);
});
t('every font file referenced in @font-face exists in public/fonts', () => {
  const urls = [...css.matchAll(/url\('(\/fonts\/[^']+)'\)/g)].map(m => m[1]);
  assert.ok(urls.length >= 5, 'expected at least 5 font files');
  for (const u of urls) assert.ok(fs.existsSync(path.join(root, 'public', u)), `missing ${u}`);
});
t('font stacks include the Tamil fallback and the old fonts are gone from the code', () => {
  assert.match(css, /--f-display:[^;]*Noto Sans Tamil/); assert.match(css, /--f-ui:[^;]*Noto Sans Tamil/);
  for (const f of src) { const s = fs.readFileSync(f, 'utf8'); assert.doesNotMatch(s, /\bSyne\b|Space Grotesk/, f); }
});
t('layout preloads the two main fonts', () => {
  const layout = fs.readFileSync(path.join(root, 'src/app/layout.tsx'), 'utf8');
  assert.match(layout, /rel="preload"[^>]*inter-latin-wght-normal\.woff2/); assert.match(layout, /rel="preload"[^>]*plus-jakarta-sans-latin-wght-normal\.woff2/);
});

console.log('Hydration safety');
t('no plain <style>{`…`}</style> blocks remain (their quotes were escaped by the server and broke hydration)', () => {
  const bad = src.filter(f => f.endsWith('.tsx') && /<style>\{`/.test(fs.readFileSync(f, 'utf8')));
  assert.deepEqual(bad.map(b => path.relative(root, b)), []);
});

console.log('Phone bottom bar');
const mock = (p: string, exports: any) => { const f = path.join(root, p); (req.cache as any)[f] = { id: f, filename: f, loaded: true, exports, children: [], paths: [] }; };
let pathname = '/'; let count = 0;
const nav = require.resolve('next/navigation', { paths: [root] });
(req.cache as any)[nav] = { id: nav, filename: nav, loaded: true, exports: { usePathname: () => pathname }, children: [], paths: [] };
mock('src/lib/CartContext.tsx', { useCart: () => ({ count }) });
const { default: BottomNav, bottomNavHidden } = req(path.join(root, 'src/components/BottomNav.tsx'));
const html = () => renderToStaticMarkup(React.createElement(BottomNav));
t('shows Home · Shop · Search · Cart · Account on browse pages', () => {
  for (const p of ['/', '/products', '/category/adhesives', '/brands/pidilite', '/account']) {
    pathname = p; const h = html(); for (const l of ['Home', 'Shop', 'Search', 'Cart', 'Account']) assert.match(h, new RegExp(`<span>${l}</span>`), `${p}: ${l}`);
  }
});
t('highlights the current section', () => {
  pathname = '/category/adhesives'; assert.match(html(), /bnav-item bnav-item--on"[^>]*href="\/products"/);
  pathname = '/'; assert.match(html(), /bnav-item bnav-item--on"[^>]*href="\/"/);
});
t('hidden on product page, cart, checkout, login and admin (they have their own bars / focused flows)', () => {
  for (const p of ['/products/12', '/cart', '/checkout', '/auth/login', '/admin/orders', '/account/orders/5/invoice']) { pathname = p; assert.equal(html(), '', p); assert.equal(bottomNavHidden(p), true); }
  assert.equal(bottomNavHidden('/products'), false);
});
t('cart badge shows the item count (99+ cap)', () => {
  pathname = "/"; count = 0; assert.doesNotMatch(html(), /<b class="bnav-badge"/);
  count = 5; assert.match(html(), /<b class="bnav-badge">5<\/b>/);
  count = 120; assert.match(html(), /99\+/);
});
console.log(`\n${n} nav / fonts checks passed`);
