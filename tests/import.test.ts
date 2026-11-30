// Run: NEXT_PUBLIC_SUPABASE_URL=http://x NEXT_PUBLIC_SUPABASE_ANON_KEY=a SUPABASE_SERVICE_ROLE_KEY=b npx tsx tests/import.test.ts
// Runs the REAL bulk-import execute route against an in-memory database, using the
// adhesive CSV, and checks products / variants / default / ordering / integer prices.
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const root = path.resolve(__dirname, '..');
const req = createRequire(__filename);
const mock = (p: string, exports: any) => { const f = path.join(root, p); (req.cache as any)[f] = { id: f, filename: f, loaded: true, exports, children: [], paths: [] }; };

let seq = 100;
const db: any = {
  categories: [{ id: 'c1', name: 'Adhesives', slug: 'adhesives' }],
  brands: [{ id: 'b1', name: 'Pidilite', slug: 'pidilite' }],
  products: [] as any[], product_variants: [] as any[], integerPrices: false, noKeyPointsColumn: false,
};
function table(name: string) {
  const q: any = { op: 'select', filters: [] as any[], rows: null, single: false };
  const exec = () => {
    const t = db[name];
    if (q.op === 'insert') {
      if (db.noKeyPointsColumn && name === 'products' && q.rows.some((r: any) => 'key_points' in r)) {
        return { data: null, error: { message: "Could not find the 'key_points' column of 'products' in the schema cache" } };
      }
      if (db.integerPrices && name === 'products' && q.rows.some((r: any) => r.price != null && !Number.isInteger(r.price))) {
        return { data: null, error: { message: 'invalid input syntax for type integer: "228.74"' } };
      }
      const ins = q.rows.map((r: any) => ({ id: ++seq, ...r })); t.push(...ins);
      return { data: q.single ? ins[0] : ins, error: null };
    }
    if (q.op === 'delete') { db[name] = t.filter((r: any) => !q.filters.every((f: any) => f(r))); return { data: null, error: null }; }
    const rows = t.filter((r: any) => q.filters.every((f: any) => f(r)));
    return { data: q.single ? rows[0] ?? null : rows, error: null };
  };
  const api: any = {
    select: () => api, limit: () => api, order: () => api,
    in: (c: string, v: any[]) => { q.filters.push((r: any) => v.includes(r[c])); return api; },
    eq: (c: string, v: any) => { q.filters.push((r: any) => r[c] === v); return api; },
    insert: (rows: any) => { q.op = 'insert'; q.rows = Array.isArray(rows) ? rows : [rows]; return api; },
    delete: () => { q.op = 'delete'; return api; },
    single: () => { q.single = true; return Promise.resolve(exec()); },
    then: (res: any) => res(exec()),
  };
  return api;
}
mock('src/lib/db.ts', { supabaseAdmin: { from: table }, supabase: { from: table } });
mock('src/lib/auth.ts', { getAdminSession: async () => ({ email: 'care@kpc' }) });

const { NextRequest } = req('next/server');
const exec = req(path.join(root, 'src/app/api/import/execute/route.ts'));
const templates = req(path.join(root, 'src/app/api/import/templates/route.ts'));
const { parseCsv } = req(path.join(root, 'src/lib/catalogImport.ts'));
const csv = fs.readFileSync('/mnt/user-data/uploads/KPC_HiPer_Latest_OneCSV_Import_Test_1.csv', 'utf8');

const run = async (content: string = csv) => {
  const fd = new FormData();
  fd.append('file', new File([content], 'test.csv', { type: 'text/csv' }));
  fd.append('create_missing', '1');
  const res = await exec.POST(new NextRequest('http://localhost/api/import/execute', { method: 'POST', body: fd }));
  return { status: res.status, body: await res.json() };
};

let passed = 0;
const t = async (n: string, fn: () => Promise<void>) => { await fn(); passed++; console.log('  ✓', n); };
const origErr = console.error; console.error = () => {};

(async () => {
  await t('imports 2 products / 15 variants (decimal prices accepted)', async () => {
    const { status, body } = await run();
    assert.equal(status, 200, JSON.stringify(body));
    assert.equal(body.products_created, 2); assert.equal(body.variants_created, 15);
    assert.deepEqual(body.errors, []);
    assert.equal(body.prices_rounded, false);
  });
  await t('each product has exactly ONE default = its cheapest variant, listed cheapest → dearest', async () => {
    for (const p of db.products) {
      const vs = db.product_variants.filter((v: any) => v.product_id === p.id).sort((a: any, b: any) => a.sort_order - b.sort_order);
      assert.ok(vs.length >= 6);
      assert.equal(vs.filter((v: any) => v.is_default).length, 1);
      assert.equal(vs[0].is_default, true);
      const prices = vs.map((v: any) => v.price);
      assert.deepEqual(prices, [...prices].sort((a: number, b: number) => a - b), 'ascending by price');
      assert.equal(p.price, prices[0], 'product (card) price = default variant price');
    }
  });
  await t('pack sizes are stored on the variants', async () => {
    const packs = db.product_variants.map((v: any) => v.pack_size);
    assert.ok(packs.includes('60KG') && packs.includes('500GM'));
  });
  await t('database with INTEGER price columns → prices rounded, import still succeeds', async () => {
    db.products.length = 0; db.product_variants.length = 0; db.integerPrices = true;
    const { status, body } = await run();
    assert.equal(status, 200, JSON.stringify(body));
    assert.equal(body.products_created, 2); assert.equal(body.prices_rounded, true);
    assert.ok(db.products.every((p: any) => Number.isInteger(p.price)));
  });
  await t('re-uploading the same file adds nothing (duplicates skipped)', async () => {
    db.integerPrices = true;
    const before = db.product_variants.length;
    const { body } = await run();
    assert.equal(body.variants_created, 0); assert.equal(db.product_variants.length, before);
  });
  console.log('Key points + template');
  const kpCsv = [
    'product_name,category,brand,description,key_points,unit,price,mrp,pack_size',
    'Test Glue,Adhesives,Pidilite,Strong glue,"Anti-bubble formula|Waterproof bond|Easy to apply",per piece,100,120,1KG',
    'Test Glue,Adhesives,,,,,180,200,2KG',
  ].join('\r\n');
  await t('key_points column ("|" separated) is saved on the product as a list', async () => {
    db.products.length = 0; db.product_variants.length = 0; db.integerPrices = false;
    const { status, body } = await run(kpCsv);
    assert.equal(status, 200, JSON.stringify(body));
    assert.equal(body.products_created, 1); assert.equal(body.variants_created, 2);
    assert.deepEqual(db.products[0].key_points, ['Anti-bubble formula', 'Waterproof bond', 'Easy to apply']);
    assert.equal(body.key_points_skipped, false);
  });
  await t('CSV without a key_points column still imports (column is optional)', async () => {
    db.products.length = 0; db.product_variants.length = 0;
    const { body } = await run(csv);
    assert.equal(body.products_created, 2);
    assert.ok(db.products.every((p: any) => !('key_points' in p)));
  });
  await t('database WITHOUT the key_points column yet → products still import, user is told', async () => {
    db.products.length = 0; db.product_variants.length = 0; db.noKeyPointsColumn = true;
    const { status, body } = await run(kpCsv);
    assert.equal(status, 200, JSON.stringify(body));
    assert.equal(body.products_created, 1); assert.equal(body.key_points_skipped, true);
    assert.ok(!('key_points' in db.products[0]));
  });
  await t('BOTH problems at once (no key_points column + whole-rupee prices) → still imports', async () => {
    db.products.length = 0; db.product_variants.length = 0; db.noKeyPointsColumn = true; db.integerPrices = true;
    const csvDec = kpCsv.replace(',100,120,', ',99.5,120,');
    const { status, body } = await run(csvDec);
    assert.equal(status, 200, JSON.stringify(body));
    assert.equal(body.products_created, 1); assert.equal(body.prices_rounded, true); assert.equal(body.key_points_skipped, true);
    assert.ok(Number.isInteger(db.products[0].price));
    db.noKeyPointsColumn = false; db.integerPrices = false;
  });
  await t('downloadable template: every example row has the same number of columns as the header', async () => {
    const res = await templates.GET();
    const rows = parseCsv(await res.text());
    const header = rows[0];
    assert.ok(header.includes('key_points'));
    const data = rows.slice(1).filter((r: string[]) => r.some(Boolean));
    assert.ok(data.length >= 3);
    for (const r of data) assert.equal(r.length, header.length, `row has ${r.length} cols, header ${header.length}: ${r.join(',').slice(0, 60)}`);
    assert.match(data[0][header.indexOf('key_points')], /\|/);
  });
  console.error = origErr;
  console.log(`\n${passed} import checks passed`);
})().catch(e => { console.error = origErr; console.error('FAILED:', e); process.exit(1); });
