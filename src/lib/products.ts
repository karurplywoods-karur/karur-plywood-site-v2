// src/lib/products.ts — Supabase product queries
import { supabase, supabaseAdmin } from './db';
import type { Product, Category } from './types';

// PRODUCT_SELECT — columns fetched for every product query.
// brands: logo_url excluded here — added back after PRODUCTS_SCHEMA_FIX.sql runs.
// A missing column in any join causes the entire query to silently return [].
export const PRODUCT_SELECT = `
  *,
  categories(id, name, slug, icon),
  brands(id, name, slug),
  product_variants(*)
`;

// ── PUBLIC QUERIES ──────────────────────────────────────

export interface ProductFilters {
  categorySlug?: string;
  searchQuery?: string;
  brandSlugs?: string[];
  thickness?: string[];
  priceMin?: number;
  priceMax?: number;
  sort?: 'popular' | 'price_asc' | 'price_desc' | 'newest';
}

export async function getProjectProducts(categorySlug?: string, searchQuery?: string, filters?: Omit<ProductFilters, 'categorySlug' | 'searchQuery'>): Promise<Product[]> {
  let query = supabase
    .from('products')
    .select(PRODUCT_SELECT)
    .eq('in_stock', true);

  // Only filter by type if no search — search should span all types
  if (!searchQuery) query = query.eq('type', 'project');

  if (categorySlug) {
    const { data: cat } = await supabase
      .from('categories')
      .select('id')
      .eq('slug', categorySlug)
      .single();
    if (cat) query = query.eq('category_id', cat.id);
  }

  if (searchQuery) query = query.ilike('name', `%${searchQuery}%`);

  if (filters?.brandSlugs?.length) {
    const { data: brandRows } = await supabase.from('brands').select('id').in('slug', filters.brandSlugs);
    const ids = (brandRows || []).map(b => b.id);
    if (ids.length) query = query.in('brand_id', ids);
  }

  if (filters?.thickness?.length) {
    // Thickness can live on the product row itself, OR only on its variants
    // (e.g. "Club Prime - Centuryply" has product.thickness = null but
    // variants at 18mm/12mm) — match either.
    const { data: variantRows } = await supabase
      .from('product_variants')
      .select('product_id')
      .in('thickness', filters.thickness);
    const variantProductIds = [...new Set((variantRows || []).map((r: any) => r.product_id))];

    const thicknessList = filters.thickness.map(t => `"${t}"`).join(',');
    const orParts = [`thickness.in.(${thicknessList})`];
    if (variantProductIds.length) orParts.push(`id.in.(${variantProductIds.join(',')})`);
    query = query.or(orParts.join(','));
  }
  if (filters?.priceMin != null) query = query.gte('price', filters.priceMin);
  if (filters?.priceMax != null) query = query.lte('price', filters.priceMax);

  switch (filters?.sort) {
    case 'price_asc': query = query.order('price', { ascending: true }); break;
    case 'price_desc': query = query.order('price', { ascending: false }); break;
    case 'newest': query = query.order('created_at', { ascending: false }); break;
    default: query = query.order('sort_order', { ascending: true });
  }

  const { data, error } = await query;
  if (error) { console.error(error); return []; }
  return (data as Product[]) || [];
}

export async function getBrands(): Promise<{ id: string | number; name: string; slug: string; logo_url?: string; description?: string; website?: string }[]> {
  const { data, error } = await supabase.from('brands').select('id,name,slug,logo_url,description,website').order('name', { ascending: true });
  if (error) { console.error(error); return []; }
  return data || [];
}

// ── CATEGORY LANDING PAGE HELPERS ───────────────────────
// Products shown on /category/[slug] (the category itself + its sub-categories).
export async function getProductsForCategoryIds(
  categoryIds: (string | number)[],
  limit = 12,
): Promise<{ products: Product[]; total: number }> {
  if (!categoryIds.length) return { products: [], total: 0 };
  const { data, error, count } = await supabase
    .from('products')
    .select(PRODUCT_SELECT, { count: 'exact' })
    .in('category_id', categoryIds)
    .eq('in_stock', true)
    .eq('type', 'project')
    .order('sort_order', { ascending: true })
    .limit(limit);
  if (error) { console.error(error); return { products: [], total: 0 }; }
  return { products: (data as Product[]) || [], total: count ?? (data?.length || 0) };
}

// Only brands that actually have products in these categories (not every brand in the store).
export async function getBrandsForCategoryIds(categoryIds: (string | number)[]) {
  if (!categoryIds.length) return [];
  const { data, error } = await supabase
    .from('products')
    .select('brand_id')
    .in('category_id', categoryIds)
    .eq('in_stock', true)
    .eq('type', 'project')
    .not('brand_id', 'is', null)
    .limit(2000);
  if (error) { console.error(error); return []; }
  const ids = new Set((data || []).map((r: any) => String(r.brand_id)));
  if (!ids.size) return [];
  const brands = await getBrands();
  return brands.filter(b => ids.has(String(b.id)));
}

export async function getBrandBySlug(slug: string) {
  const { data } = await supabase.from('brands').select('*').eq('slug', slug).maybeSingle();
  return data;
}

export async function getBrandProductCount(brandId: string | number) {
  const { count } = await supabase.from('products').select('id', { count: 'exact', head: true }).eq('brand_id', brandId).eq('in_stock', true);
  return count || 0;
}

// Counts for sidebar filter facets, scoped to the current category/search context
// (but not the facet being counted itself — standard faceted-search behavior).
export async function getFacetCounts(categorySlug?: string, searchQuery?: string) {
  let categoryId: string | number | null = null;
  if (categorySlug) {
    const { data: cat } = await supabase.from('categories').select('id').eq('slug', categorySlug).single();
    categoryId = cat?.id ?? null;
  }

  const baseFilter = (q: any) => {
    q = q.eq('in_stock', true);
    if (!searchQuery) q = q.eq('type', 'project');
    if (categoryId) q = q.eq('category_id', categoryId);
    if (searchQuery) q = q.ilike('name', `%${searchQuery}%`);
    return q;
  };

  const [brands, thicknessRows, productIdRows] = await Promise.all([
    getBrands(),
    baseFilter(supabase.from('products').select('id, thickness')).not('thickness', 'is', null),
    baseFilter(supabase.from('products').select('id')),
  ]);

  const brandCounts = await Promise.all(brands.map(async b => {
    const { count } = await baseFilter(supabase.from('products').select('id', { count: 'exact', head: true })).eq('brand_id', b.id);
    return [b.slug, count || 0] as const;
  }));

  // Counted per-product-per-thickness (a Set, not a running total) so a
  // product with both product.thickness set AND a matching variant isn't
  // double-counted, and a product with two variants at the same thickness
  // only counts once.
  const productIdsPerThickness: Record<string, Set<string | number>> = {};
  (thicknessRows.data || []).forEach((r: any) => {
    if (!r.thickness) return;
    productIdsPerThickness[r.thickness] ??= new Set();
    productIdsPerThickness[r.thickness].add(r.id);
  });

  // Variant-level thickness (e.g. Club Prime's 18mm/12mm variants, with
  // product.thickness itself left null) — scoped to products already in
  // this category/search context.
  const contextProductIds = (productIdRows.data || []).map((r: any) => r.id);
  if (contextProductIds.length) {
    const { data: variantRows } = await supabase
      .from('product_variants')
      .select('product_id, thickness')
      .in('product_id', contextProductIds)
      .not('thickness', 'is', null);

    (variantRows || []).forEach((r: any) => {
      if (!r.thickness) return;
      productIdsPerThickness[r.thickness] ??= new Set();
      productIdsPerThickness[r.thickness].add(r.product_id);
    });
  }

  const thicknessCounts: Record<string, number> = {};
  for (const [thickness, ids] of Object.entries(productIdsPerThickness)) {
    thicknessCounts[thickness] = ids.size;
  }

  return { brandCounts: Object.fromEntries(brandCounts), thicknessCounts };
}

export async function getCategories(): Promise<Category[]> {
  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .order('sort_order', { ascending: true });

  if (error) { console.error(error); return []; }
  return (data as Category[]) || [];
}

// ── ADMIN QUERIES (service role) ────────────────────────

export async function adminGetAllProducts(): Promise<Product[]> {
  const { data, error } = await supabaseAdmin
    .from('products')
    .select(PRODUCT_SELECT)
    .order('created_at', { ascending: false });

  if (error) { console.error(error); return []; }
  return (data as Product[]) || [];
}

export async function adminCreateProduct(product: Partial<Product>): Promise<{ data: Product | null; error: string | null }> {
  const { data, error } = await supabaseAdmin
    .from('products')
    .insert([product])
    .select()
    .single();

  if (error) return { data: null, error: error.message };
  return { data: data as Product, error: null };
}

export async function adminUpdateProduct(id: string, updates: Partial<Product>): Promise<{ error: string | null }> {
  const { error } = await supabaseAdmin
    .from('products')
    .update(updates)
    .eq('id', id);

  if (error) return { error: error.message };
  return { error: null };
}

export async function adminDeleteProduct(id: string): Promise<{ error: string | null }> {
  const { error } = await supabaseAdmin
    .from('products')
    .delete()
    .eq('id', id);

  if (error) return { error: error.message };
  return { error: null };
}

export async function adminGetCategories(): Promise<Category[]> {
  const { data, error } = await supabaseAdmin
    .from('categories')
    .select('*')
    .order('sort_order', { ascending: true });

  if (error) return [];
  return (data as Category[]) || [];
}