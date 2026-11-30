// Run: npx tsx tests/variantPicker.test.ts
import assert from 'node:assert/strict';
import { buildPicker, selectValue, valueState, displayValue } from '../src/lib/variantPicker';

let n = 0; const t = (name: string, fn: () => void) => { fn(); n++; console.log('  ✓', name); };
const v = (id: string, o: any = {}) => ({ id, sort_order: 0, stock_status: 'in_stock', thickness: '', size: '', grade: '', finish: '', color: '', pack_size: '', ...o });

console.log('K-Board (your screenshot): only thickness differs');
const kboard = [
  v('a', { sort_order: 0, thickness: '6mm', size: '8×4 ft', grade: 'BWP', pack_size: '1 sheet' }),
  v('b', { sort_order: 1, thickness: '9mm', size: '8×4 ft', grade: 'BWP', pack_size: '1 sheet' }),
];
t('ONE picker (Thickness) — size / grade / pack size become plain details, not buttons', () => {
  const p = buildPicker(kboard);
  assert.deepEqual(p.groups, [{ field: 'thickness', label: 'Thickness', values: ['6mm', '9mm'] }]);
  assert.deepEqual(p.fixed.map(f => `${f.label}: ${f.value}`), ['Size: 8×4 ft', 'Grade: BWP', 'Pack size: 1 sheet']);
  assert.equal(p.fallbackList, false);
});

console.log('Adhesive (pack sizes only)');
t('one "Pack size" picker, nothing fixed', () => {
  const p = buildPicker(['500GM', '1KG', '60KG'].map((x, i) => v('p' + i, { sort_order: i, pack_size: x })));
  assert.equal(p.groups.length, 1); assert.equal(p.groups[0].label, 'Pack size');
  assert.deepEqual(p.groups[0].values, ['500GM', '1KG', '60KG']); assert.equal(p.fixed.length, 0);
});

console.log('Several attributes at once (thickness × size grid)');
const grid = [
  v('g1', { sort_order: 0, thickness: '18mm', size: '8×4 ft', grade: 'BWP' }),
  v('g2', { sort_order: 1, thickness: '12mm', size: '8×4 ft', grade: 'BWP' }),
  v('g3', { sort_order: 2, thickness: '12mm', size: '7×3 ft', grade: 'BWP' }),   // note: no 18mm × 7×3 ft
  v('g4', { sort_order: 3, thickness: '6mm', size: '8×4 ft', grade: 'BWP' }),
];
t('separate Thickness and Size rows; thickness sorted 6 → 12 → 18; grade fixed', () => {
  const p = buildPicker(grid);
  assert.deepEqual(p.groups.map(g => g.label), ['Thickness', 'Size']);
  assert.deepEqual(p.groups[0].values, ['6mm', '12mm', '18mm']);
  assert.deepEqual(p.groups[1].values, ['8×4 ft', '7×3 ft']);
  assert.deepEqual(p.fixed.map(f => f.value), ['BWP']);
});
t('choosing a thickness keeps the customer\'s size when that combination exists', () => {
  const current = grid[2]; // 12mm 7×3
  assert.equal(selectValue(grid, current, 'thickness', '12mm')!.id, 'g3');
  assert.equal(selectValue(grid, grid[1], 'size', '7×3 ft')!.id, 'g3');
});
t('combination missing → nearest variant is chosen (never an empty selection) and flagged "switch"', () => {
  const current = grid[2]; // 12mm 7×3; there is no 18mm 7×3
  assert.equal(valueState(grid, current, 'thickness', '18mm'), 'switch');
  assert.equal(selectValue(grid, current, 'thickness', '18mm')!.id, 'g1'); // 18mm × 8×4
  assert.equal(valueState(grid, grid[1], 'thickness', '6mm'), 'ok');
});
t('out-of-stock combinations are flagged and still selectable (the customer sees "Out of stock")', () => {
  const vs = [v('x1', { thickness: '6mm', size: 'A', stock_status: 'out_of_stock' }), v('x2', { thickness: '9mm', size: 'A' })];
  assert.equal(valueState(vs, vs[1], 'thickness', '6mm'), 'out');
  assert.equal(selectValue(vs, vs[1], 'thickness', '6mm')!.id, 'x1');
});
t('when several variants fit equally well, an in-stock one is chosen', () => {
  const vs = [v('a', { thickness: '9mm', size: 'A' }), v('b', { thickness: '6mm', size: 'B', stock_status: 'out_of_stock' }), v('c', { thickness: '6mm', size: 'C' })];
  assert.equal(selectValue(vs, vs[0], 'thickness', '6mm')!.id, 'c');
});

console.log('Edge cases');
t('single variant → no buttons at all, all details shown once', () => {
  const p = buildPicker([v('s', { thickness: '12mm', size: '8×4 ft' })]);
  assert.equal(p.groups.length, 0); assert.equal(p.fallbackList, false); assert.equal(p.fixed.length, 2);
});
t('several variants with nothing to tell them apart → fallback list (old behaviour)', () => {
  assert.equal(buildPicker([v('a'), v('b')]).fallbackList, true);
});
t('a blank value next to a filled one is offered as "Standard"', () => {
  const p = buildPicker([v('a', { finish: 'Matte' }), v('b', { sort_order: 1, finish: '' })]);
  assert.deepEqual(p.groups[0].values, ['Matte', '']); assert.equal(displayValue(''), 'Standard');
});
t('no variants → empty picker', () => {
  const p = buildPicker([]); assert.equal(p.groups.length, 0); assert.equal(p.fallbackList, false);
});
console.log(`\n${n} variant-picker checks passed`);
