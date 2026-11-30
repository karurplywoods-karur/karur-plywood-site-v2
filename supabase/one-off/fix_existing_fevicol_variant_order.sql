-- One-off: tidy the two products you already imported (Fevicol Hi-Per D3 / Star).
-- Makes the CHEAPEST pack the default and lists packs cheapest -> dearest, so the
-- price on the product card matches the price the product page opens with.
-- Safe to run more than once. Only touches products whose name starts with 'Fevicol Hi-Per'.
with ranked as (
  select v.id,
         row_number() over (partition by v.product_id order by v.price asc nulls last, v.id) - 1 as rn
  from public.product_variants v
  join public.products p on p.id = v.product_id
  where p.name ilike 'Fevicol Hi-Per%'
)
update public.product_variants v
set sort_order = r.rn,
    is_default = (r.rn = 0)
from ranked r
where v.id = r.id;
