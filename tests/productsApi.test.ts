// Run: NEXT_PUBLIC_SUPABASE_URL=http://x NEXT_PUBLIC_SUPABASE_ANON_KEY=a SUPABASE_SERVICE_ROLE_KEY=b npx tsx tests/productsApi.test.ts
// Real admin product create / edit routes against an in-memory database: key points.
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = path.resolve(__dirname, '..');
const req = createRequire(__filename);
const mock = (p: string, exports: any) => { const f = path.join(root, p); (req.cache as any)[f] = { id: f, filename: f, loaded: true, exports, children: [], paths: [] }; };

const db: any = { products: [{ id: 1, name: 'Old Product', description: 'd', key_points: [] }], noKeyPointsColumn: false };
const colError = { message: "Could not find the 'key_points' column of 'products' in the schema cache" };
function table() {
  const q: any = { op: 'select', filters: [] as any[], row: null, patch: null };
  const exec = () => {
    if (q.op === 'insert') {
      if (db.noKeyPointsColumn && 'key_points' in q.row) return { data: null, error: colError };
      const r = { id: db.products.length + 1, ...q.row }; db.products.push(r); return { data: r, error: null };
    }
    if (q.op === 'update') {
      if (db.noKeyPointsColumn && 'key_points' in q.patch) return { data: null, error: colError };
      const r = db.products.find((p: any) => q.filters.every((f: any) => f(p))); Object.assign(r, q.patch); return { data: r, error: null };
    }
    return { data: db.products, error: null };
  };
  const api: any = {
    select: () => api, order: () => api, limit: () => api,
    eq: (c: string, v: any) => { q.filters.push((r: any) => String(r[c]) === String(v)); return api; },
    insert: (rows: any[]) => { q.op = 'insert'; q.row = rows[0]; return api; },
    update: (p: any) => { q.op = 'update'; q.patch = p; return api; },
    single: async () => exec(), then: (res: any) => res(exec()),
  };
  return api;
}
let authed = true;
mock('src/lib/db.ts', { supabase: { from: table }, supabaseAdmin: { from: table } });
mock('src/lib/auth.ts', { getAdminSession: async () => (authed ? { email: 'a' } : null) });

const { NextRequest } = req('next/server');
const list = req(path.join(root, 'src/app/api/products/route.ts'));
const one = req(path.join(root, 'src/app/api/products/[id]/route.ts'));
const post = (body: any) => list.POST(new NextRequest('http://l/api/products', { method: 'POST', body: JSON.stringify(body) }));
const patch = (id: number, body: any) => one.PATCH(new Request('http://l/api/products/' + id, { method: 'PATCH', body: JSON.stringify(body) }), { params: { id: String(id) } });

let passed = 0;
const t = async (n: string, fn: () => Promise<void>) => { await fn(); passed++; console.log('  ✓', n); };
(async () => {
  await t('create product with key points → stored as a clean list', async () => {
    const res = await post({ name: 'Fevicol Hi-Per Star', type: 'project', price: 100, key_points: ['  Strong bond ', '', 'Easy to apply', 'strong bond'] });
    assert.equal(res.status, 201);
    assert.deepEqual((await res.json()).key_points, ['Strong bond', 'Easy to apply']);
  });
  await t('edit key points of an existing product; other edits leave them alone', async () => {
    assert.equal((await patch(1, { key_points: ['Anti-bubble formula', 'Waterproof bond'] })).status, 200);
    assert.deepEqual(db.products[0].key_points, ['Anti-bubble formula', 'Waterproof bond']);
    assert.equal((await patch(1, { description: 'new text' })).status, 200);
    assert.deepEqual(db.products[0].key_points, ['Anti-bubble formula', 'Waterproof bond']);
  });
  await t('clearing key points (empty list) is saved', async () => {
    assert.equal((await patch(1, { key_points: [] })).status, 200);
    assert.deepEqual(db.products[0].key_points, []);
  });
  await t('not logged in → 401', async () => {
    authed = false; assert.equal((await patch(1, { key_points: ['x1'] })).status, 401); authed = true;
  });
  console.log('Before the migration has been run');
  db.noKeyPointsColumn = true; const silence = console.error; console.error = () => {};
  await t('normal edits and new products still work when the form sends an EMPTY key point list', async () => {
    assert.equal((await patch(1, { name: 'Renamed', key_points: [] })).status, 200);
    assert.equal(db.products[0].name, 'Renamed');
    assert.equal((await post({ name: 'Another', type: 'project', key_points: [] })).status, 201);
  });
  await t('typing real key points → clear message telling you to run the migration (nothing silently lost)', async () => {
    const r1 = await patch(1, { key_points: ['Strong bond'] });
    const r2 = await post({ name: 'Third', type: 'project', key_points: ['Strong bond'] });
    for (const r of [r1, r2]) { assert.equal(r.status, 500); assert.match((await r.json()).hint, /20261201_product_key_points\.sql/); }
  });
  console.error = silence;
  console.log(`\n${passed} product API checks passed`);
})().catch(e => { console.error('FAILED:', e); process.exit(1); });
