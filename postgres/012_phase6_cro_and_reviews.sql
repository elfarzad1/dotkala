-- Phase 6 CRO & Reviews Upgrade Migration:
-- 1. Customer-uploaded review photos (moderated by admin before public visibility)
-- 2. Verified buyer badge computed server-side from non-cancelled orders

ALTER TABLE IF EXISTS public.product_reviews
  ADD COLUMN IF NOT EXISTS photos jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS is_verified_buyer boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_product_reviews_product_approved_rating
  ON public.product_reviews (product_id, rating, created_at DESC)
  WHERE COALESCE(moderation_status, 'approved') = 'approved';

CREATE INDEX IF NOT EXISTS idx_order_items_product_id
  ON public.order_items (product_id, order_id);
