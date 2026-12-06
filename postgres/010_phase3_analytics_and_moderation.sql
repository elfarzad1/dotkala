-- Phase 3 Upgrade Migration:
-- 1. Product moderation workflow (pending / approved / rejected + rejection_reason)
-- 2. Separate internal AR photo aspect ratio from seller real physical dimensions
-- 3. Full Visitor & Traffic Analytics table (public.visitor_logs) + indexes
-- 4. Covering order query indexes for VPS PostgreSQL performance

ALTER TABLE IF EXISTS public.products
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS ar_aspect_ratio double precision;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'moderation_status'
  ) THEN
    ALTER TABLE public.products ADD COLUMN moderation_status text NOT NULL DEFAULT 'pending';
    UPDATE public.products
    SET moderation_status = CASE WHEN approved = true THEN 'approved' ELSE 'pending' END;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_products_moderation_status'
      AND conrelid = 'public.products'::regclass
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT chk_products_moderation_status
      CHECK (moderation_status IN ('pending', 'approved', 'rejected'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_products_moderation_status
  ON public.products (moderation_status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.visitor_logs (
  id text PRIMARY KEY,
  session_id text NOT NULL,
  user_id text,
  user_role text NOT NULL DEFAULT 'guest',
  user_name text,
  path text NOT NULL,
  page_type text NOT NULL DEFAULT 'other',
  entity_id text,
  entity_title text,
  device_type text NOT NULL DEFAULT 'desktop',
  browser_name text NOT NULL DEFAULT 'Other',
  os_name text NOT NULL DEFAULT 'Other',
  referrer_host text NOT NULL DEFAULT 'direct',
  screen_width integer,
  ip_hash text,
  is_bot boolean NOT NULL DEFAULT false,
  created_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint
);

CREATE INDEX IF NOT EXISTS idx_visitor_logs_created_at
  ON public.visitor_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_visitor_logs_session_created
  ON public.visitor_logs (session_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_visitor_logs_page_type_created
  ON public.visitor_logs (page_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_visitor_logs_entity_created
  ON public.visitor_logs (entity_id, created_at DESC)
  WHERE entity_id IS NOT NULL;

-- Order performance indexes for VPS Postgres
CREATE INDEX IF NOT EXISTS idx_orders_created_at_desc
  ON public.orders (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_user_created_desc
  ON public.orders (user_id, created_at DESC)
  WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_order_items_order_seller
  ON public.order_items (order_id, seller_id);

CREATE INDEX IF NOT EXISTS idx_order_items_seller_id
  ON public.order_items (seller_id)
  WHERE seller_id IS NOT NULL;
