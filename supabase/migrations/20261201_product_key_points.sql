-- 20261201_product_key_points.sql
-- Editable "key points" (short bullets) shown under the product name.
-- Safe to run more than once. Existing products get an empty list and keep showing
-- the automatic bullets until you add key points in Admin -> Edit product.
alter table public.products add column if not exists key_points text[] not null default '{}'::text[];
notify pgrst, 'reload schema';
