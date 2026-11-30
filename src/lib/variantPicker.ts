// src/lib/variantPicker.ts
// Turns a product's variants into SEPARATE pickers (Thickness, Size, Grade, Pack size…)
// instead of one long button like "6mm / 8×4 ft / BWP / 1 sheet".
//  • an attribute that differs between variants  → its own row of buttons
//  • an attribute that is identical on all of them → shown once as a plain detail
// Pure functions (unit-tested); the product page component only renders the result.

export type VariantField = 'thickness' | 'size' | 'grade' | 'finish' | 'color' | 'pack_size';

export const VARIANT_FIELDS: [VariantField, string][] = [
  ['thickness', 'Thickness'], ['size', 'Size'], ['grade', 'Grade'],
  ['finish', 'Finish'], ['color', 'Colour'], ['pack_size', 'Pack size'],
];

export interface PickerVariant {
  id: string | number;
  sort_order?: number | null;
  stock_status?: string | null;
  thickness?: string | null; size?: string | null; grade?: string | null;
  finish?: string | null; color?: string | null; pack_size?: string | null;
}

export interface PickerGroup { field: VariantField; label: string; values: string[] }
export interface FixedDetail { field: VariantField; label: string; value: string }
export interface Picker {
  groups: PickerGroup[];
  fixed: FixedDetail[];
  /** several variants but nothing to tell them apart (all attributes blank/equal) → show one button per variant */
  fallbackList: boolean;
}

export const STANDARD = 'Standard';
const val = (v: PickerVariant, f: VariantField) => (v[f] ?? '').toString().trim();

const leadingNumber = (s: string) => { const m = /^\s*(\d+(?:\.\d+)?)/.exec(s); return m ? parseFloat(m[1]) : NaN; };

export function buildPicker(variants: PickerVariant[]): Picker {
  const ordered = [...variants].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const groups: PickerGroup[] = [];
  const fixed: FixedDetail[] = [];

  for (const [field, label] of VARIANT_FIELDS) {
    const seen: string[] = [];
    for (const v of ordered) { const x = val(v, field); if (!seen.includes(x)) seen.push(x); }
    if (seen.length > 1) {
      let values = seen;
      // thicknesses read best in ascending order: 6mm, 9mm, 12mm, 18mm
      if (field === 'thickness' && values.every(x => x !== '' && !Number.isNaN(leadingNumber(x)))) {
        values = [...values].sort((a, b) => leadingNumber(a) - leadingNumber(b));
      }
      groups.push({ field, label, values });
    } else if (seen.length === 1 && seen[0] !== '') {
      fixed.push({ field, label, value: seen[0] });
    }
  }
  return { groups, fixed, fallbackList: variants.length > 1 && groups.length === 0 };
}

const sameOn = (a: PickerVariant, b: PickerVariant, fields: VariantField[]) => fields.every(f => val(a, f) === val(b, f));

/** The variant to select when the customer taps `value` in the `field` row. Keeps their other choices where possible. */
export function selectValue<T extends PickerVariant>(variants: T[], current: T, field: VariantField, value: string): T | undefined {
  const picker = buildPicker(variants);
  const others = picker.groups.map(g => g.field).filter(f => f !== field);
  const candidates = variants.filter(v => val(v, field) === value);
  if (candidates.length === 0) return undefined;
  const score = (v: T) => others.filter(f => val(v, f) === val(current, f)).length;
  const best = Math.max(...candidates.map(score));
  const top = candidates.filter(v => score(v) === best);
  return top.find(v => v.stock_status !== 'out_of_stock') ?? top[0];
}

export type ValueState = 'ok' | 'out' | 'switch';
/** 'switch' = no variant has this value together with the OTHER current choices (tapping it changes them too). */
export function valueState<T extends PickerVariant>(variants: T[], current: T, field: VariantField, value: string): ValueState {
  const picker = buildPicker(variants);
  const others = picker.groups.map(g => g.field).filter(f => f !== field);
  const exact = variants.filter(v => val(v, field) === value && sameOn(v, current, others));
  if (exact.length === 0) return 'switch';
  return exact.every(v => v.stock_status === 'out_of_stock') ? 'out' : 'ok';
}

export const displayValue = (value: string) => value || STANDARD;
