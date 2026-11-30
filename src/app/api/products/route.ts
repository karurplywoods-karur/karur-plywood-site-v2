// src/app/api/products/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { supabase, supabaseAdmin } from '@/lib/db';
import { getAdminSession } from '@/lib/auth';
import { PRODUCT_SELECT } from '@/lib/products';
import { normalizeKeyPoints } from '@/lib/pricing';

function toNullableNumber(value: unknown) {
  if (value === '' || value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

// GET /api/products?type=project&category=slug
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const type     = searchParams.get('type');
  const category = searchParams.get('category');
  const search   = searchParams.get('search');
  const limit    = parseInt(searchParams.get('limit') || '100', 10);
  const all      = searchParams.get('all'); // admin only

  if (all) {
    const session = await getAdminSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { data, error } = await supabaseAdmin
      .from('products')
      .select(PRODUCT_SELECT)
      .order('created_at', { ascending: false });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json(data);
  }

  let query = supabase
    .from('products')
    .select(PRODUCT_SELECT)
    .eq('in_stock', true)
    .order('sort_order', { ascending: true });

  if (type) query = query.eq('type', type);

  if (category) {
    const { data: cat } = await supabase.from('categories').select('id').eq('slug', category).single();
    if (cat) query = query.eq('category_id', cat.id);
  }

  if (search) query = query.ilike('name', `%${search}%`);

  query = (query as any).limit(limit);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

// POST /api/products — admin only

// key_points column may not exist yet (migration 20261201_product_key_points.sql).
// Empty list → silently skip it; real points → tell the admin to run the migration.
const KP_HINT = 'The products.key_points column is missing. Run supabase/migrations/20261201_product_key_points.sql in the Supabase SQL Editor, then try again.';
const isKeyPointsColumnError = (m?: string) => /key_points/i.test(m || '');

export async function POST(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json();
  const { name, category_id, description, image_url, type, price, mrp, unit, in_stock, sort_order } = body;

  if (!name || !type) return NextResponse.json({ error: 'Name and type are required.' }, { status: 400 });

  // Auto-generate slug from name — required NOT NULL in DB
  // e.g. "Century Marine Plywood 19mm" → "century-marine-plywood-19mm"
  // Append a short timestamp suffix to guarantee uniqueness
  const baseSlug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80);
  const slug = `${baseSlug}-${Date.now().toString(36)}`;

  const keyPoints = normalizeKeyPoints(body.key_points);
  const row: Record<string, any> = {
      slug,
      name,
      category_id: category_id || null,
      description: description || '',
      image_url: image_url || '',
      type,
      price: toNullableNumber(price),
      mrp: toNullableNumber(mrp),
      unit: unit || '',
      in_stock: in_stock ?? true,
      is_active: in_stock ?? true,   // keep legacy column in sync
      sort_order: toNullableNumber(sort_order) ?? 0,
      key_points: keyPoints,
  };

  let res = await supabaseAdmin.from('products').insert([row]).select().single();
  if (res.error && isKeyPointsColumnError(res.error.message)) {
    if (keyPoints.length > 0) return NextResponse.json({ error: res.error.message, hint: KP_HINT }, { status: 500 });
    delete row.key_points;
    res = await supabaseAdmin.from('products').insert([row]).select().single();
  }
  const { data, error } = res;

  if (error) {
    return NextResponse.json({
      error: error.message,
      hint: error.message.includes('slug')
        ? 'Slug generation failed. Try a different product name.'
        : error.message.toLowerCase().includes('mrp')
          ? 'The products.mrp column is missing. Run PRODUCTS_SCHEMA_FIX.sql and reload.'
          : undefined,
    }, { status: 500 });
  }
  return NextResponse.json(data, { status: 201 });
}