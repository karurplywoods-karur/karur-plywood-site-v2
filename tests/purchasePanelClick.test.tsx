// Run: npx tsx tests/purchasePanelClick.test.tsx
// Real product-page panel in a simulated browser (jsdom): renders, clicks, checks price + cart.
import assert from 'node:assert/strict';
import path from 'node:path';
import React from 'react';
import { createRequire } from 'node:module';
const root = path.resolve(__dirname, '..');
const req = createRequire(__filename);

const { JSDOM } = req('jsdom');
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost/' });
const g: any = globalThis;
g.window = dom.window; g.document = dom.window.document; g.React = React;
Object.defineProperty(g, 'navigator', { value: dom.window.navigator, configurable: true });
g.IS_REACT_ACT_ENVIRONMENT = true;

const mock = (p: string, exports: any) => { const f = path.join(root, p); (req.cache as any)[f] = { id: f, filename: f, loaded: true, exports, children: [], paths: [] }; };
const cartCalls: any[] = [];
mock('src/lib/CartContext.tsx', { useCart: () => ({ add: (product: any, variant: any) => cartCalls.push({ product, variant }) }) });
const nav = require.resolve('next/navigation', { paths: [root] });
(req.cache as any)[nav] = { id: nav, filename: nav, loaded: true, exports: { useRouter: () => ({ push() {} }) }, children: [], paths: [] };

const { createRoot } = req('react-dom/client');
const { act } = req('react-dom/test-utils');
const Panel = req(path.join(root, 'src/components/product/ProductPurchasePanel.tsx')).default;

const v = (id: string, o: any) => ({ id, sku: id, sort_order: 0, is_default: false, stock_status: 'in_stock', stock_quantity: 0, thickness: '', size: '', grade: '', finish: '', color: '', pack_size: '', ...o });
const kboard = { id: 1, price: 2015.02, mrp: 2156, unit: 'per sheet', in_stock: true, product_variants: [
  v('k6', { is_default: true, sort_order: 0, thickness: '6mm', size: '8×4 ft', grade: 'BWP', pack_size: '1 sheet', price: 2015.02, mrp: 2156 }),
  v('k9', { sort_order: 1, thickness: '9mm', size: '8×4 ft', grade: 'BWP', pack_size: '1 sheet', price: 2810.5, mrp: 3000 }),
] };
const grid = { id: 2, price: 100, in_stock: true, product_variants: [
  v('a', { is_default: true, sort_order: 0, thickness: '12mm', size: '8×4 ft', price: 100 }),
  v('b', { sort_order: 1, thickness: '18mm', size: '8×4 ft', price: 150 }),
  v('c', { sort_order: 2, thickness: '12mm', size: '7×3 ft', price: 80 }),
] };

const container = dom.window.document.getElementById('root')!;
let root_: any;
const mount = (product: any) => { root_ = createRoot(container); act(() => { root_.render(React.createElement(Panel, { product })); }); };
const unmount = () => act(() => { root_.unmount(); });
const text = () => container.textContent || '';
const buttons = () => [...container.querySelectorAll('button[role="radio"]')] as HTMLElement[];
const click = (el: Element) => act(() => { el.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
const btn = (label: string) => buttons().find(b => b.textContent === label)!;

let n = 0; const t = (name: string, fn: () => void) => { fn(); n++; console.log('  ✓', name); };
const origErr = console.error; console.error = () => {};

mount(kboard);
t('K-Board: buttons are just "6mm" and "9mm" — no "6mm / 8×4 ft / BWP / 1 sheet" strings', () => {
  assert.deepEqual(buttons().map(b => b.textContent), ['6mm', '9mm']);
  assert.ok(!buttons().some(b => (b.textContent || '').includes('/')));
});
t('heading shows the current choice; fixed details appear once as plain text', () => {
  assert.match(text(), /Thickness: 6mm/);
  assert.match(text(), /Size: 8×4 ft/); assert.match(text(), /Grade: BWP/); assert.match(text(), /Pack size: 1 sheet/);
});
t('default variant price shown (₹2,015.02) and "6mm" is the active button', () => {
  assert.match(text(), /₹2,015\.02/);
  assert.equal(btn('6mm').getAttribute('aria-checked'), 'true'); assert.equal(btn('9mm').getAttribute('aria-checked'), 'false');
});
t('clicking 9mm updates the price, discount and heading', () => {
  click(btn('9mm'));
  assert.match(text(), /₹2,810\.5/); assert.match(text(), /SAVE 6%/); assert.match(text(), /Thickness: 9mm/);
  assert.equal(btn('9mm').getAttribute('aria-checked'), 'true');
});
t('Add to Cart adds the variant the customer picked (9mm)', () => {
  cartCalls.length = 0;
  click([...container.querySelectorAll('button')].find(b => /Add to Cart/.test(b.textContent || ''))!);
  assert.equal(cartCalls.length, 1); assert.equal(cartCalls[0].variant.id, 'k9');
});
unmount();

// ── sticky buy bar (phones): appears when the inline buttons scroll out of view ──
let ioCallback: any = null;
(dom.window as any).IntersectionObserver = class { constructor(cb: any) { ioCallback = cb; } observe() {} disconnect() {} };
g.IntersectionObserver = (dom.window as any).IntersectionObserver;
mount(kboard);
const bar = () => container.querySelector('.buybar') as HTMLElement;
t('buy bar is hidden while the real Add to Cart buttons are on screen', () => {
  act(() => ioCallback([{ isIntersecting: true }]));
  assert.ok(!bar().className.includes('buybar--on'));
  assert.ok(!document.body.classList.contains('has-buybar'));
});
t('buy bar appears (price + variant + buttons) when they scroll off-screen', () => {
  act(() => ioCallback([{ isIntersecting: false }]));
  assert.ok(bar().className.includes('buybar--on'));
  assert.ok(document.body.classList.contains('has-buybar'));
  assert.match(bar().textContent || '', /₹2,015\.02/); assert.match(bar().textContent || '', /6mm/);
  assert.match(bar().textContent || '', /Add to Cart/); assert.match(bar().textContent || '', /Buy Now/);
});
t('buy bar follows the selected variant and adds exactly that variant', () => {
  click(btn('9mm'));
  assert.match(bar().textContent || '', /₹2,810\.5/); assert.match(bar().textContent || '', /9mm/);
  cartCalls.length = 0;
  click(bar().querySelector('.buybar-add')!);
  assert.equal(cartCalls.length, 1); assert.equal(cartCalls[0].variant.id, 'k9');
});
t('leaving the page removes the body class', () => {
  unmount(); assert.ok(!document.body.classList.contains('has-buybar'));
});

mount(grid);
t('grid product: separate Thickness and Size rows', () => {
  assert.deepEqual(buttons().map(b => b.textContent), ['12mm', '18mm', '8×4 ft', '7×3 ft']);
});
t('picking a size keeps the thickness; picking a missing combination switches to the nearest variant', () => {
  click(btn('7×3 ft'));                       // 12mm stays → variant c (₹80)
  assert.match(text(), /Thickness: 12mm/); assert.match(text(), /Size: 7×3 ft/); assert.match(text(), /₹80/);
  click(btn('18mm'));                         // no 18mm × 7×3 ft → nearest = 18mm × 8×4 ft
  assert.match(text(), /Thickness: 18mm/); assert.match(text(), /Size: 8×4 ft/); assert.match(text(), /₹150/);
});
unmount();
console.error = origErr;
console.log(`\n${n} panel interaction checks passed`);
process.exit(0);
