-- Phase 4: Composite indexes for high-throughput public bootstrap & catalog queries
CREATE INDEX IF NOT EXISTS idx_store_collections_seller_sort
  ON public.store_collections (seller_id, sort_order, id);

CREATE INDEX IF NOT EXISTS idx_hero_slides_active_sort
  ON public.hero_slides (sort_order, created_at)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_users_sellers_public_sort
  ON public.users ((COALESCE(store_sort_order, 1000)), created_at)
  WHERE role = 'seller' AND NOT is_suspended;
