-- Phase 2 Migration: Mandatory Map Coordinates & Postal Code on Addresses,
-- Order Address Snapshot, Card-to-Card Payment Verification, Order Invoice Sequence,
-- Coupon Max Total Uses, SEO Overrides, and Online Payment Transactions Table.

ALTER TABLE IF EXISTS public.user_addresses
  ADD COLUMN IF NOT EXISTS latitude double precision,
  ADD COLUMN IF NOT EXISTS longitude double precision;

ALTER TABLE IF EXISTS public.orders
  ADD COLUMN IF NOT EXISTS address_id text,
  ADD COLUMN IF NOT EXISTS shipping_latitude double precision,
  ADD COLUMN IF NOT EXISTS shipping_longitude double precision,
  ADD COLUMN IF NOT EXISTS shipping_postal_code text,
  ADD COLUMN IF NOT EXISTS shipping_snapshot jsonb,
  ADD COLUMN IF NOT EXISTS payment_method text,
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'cod_pending',
  ADD COLUMN IF NOT EXISTS receipt_number text,
  ADD COLUMN IF NOT EXISTS payment_reviewed_by text,
  ADD COLUMN IF NOT EXISTS payment_reviewed_at bigint,
  ADD COLUMN IF NOT EXISTS payment_admin_note text;

CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_receipt_number_unique
  ON public.orders ((upper(trim(receipt_number))))
  WHERE receipt_number IS NOT NULL
    AND trim(receipt_number) <> ''
    AND status <> 'cancelled'
    AND payment_status <> 'rejected';

CREATE SEQUENCE IF NOT EXISTS public.order_invoice_seq START WITH 1001 INCREMENT BY 1;

ALTER TABLE IF EXISTS public.coupons
  ADD COLUMN IF NOT EXISTS max_total_uses integer CHECK (max_total_uses IS NULL OR max_total_uses > 0);

CREATE TABLE IF NOT EXISTS public.seo_overrides (
  id text PRIMARY KEY,
  entity_type text NOT NULL CHECK (entity_type IN ('product', 'article', 'category', 'store', 'page')),
  entity_key text NOT NULL,
  title_fa text,
  description_fa text,
  title_en text,
  description_en text,
  focus_keywords text[] NOT NULL DEFAULT '{}'::text[],
  canonical_url text,
  og_image text,
  no_index boolean NOT NULL DEFAULT false,
  updated_by text,
  updated_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint,
  UNIQUE (entity_type, entity_key)
);

CREATE INDEX IF NOT EXISTS idx_seo_overrides_lookup
  ON public.seo_overrides (entity_type, entity_key);

CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id text PRIMARY KEY,
  order_id text NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  gateway text NOT NULL,
  authority text,
  ref_id text,
  amount numeric NOT NULL CHECK (amount >= 0),
  status text NOT NULL DEFAULT 'initiated' CHECK (status IN ('initiated', 'verified', 'failed', 'cancelled')),
  raw_metadata jsonb,
  created_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint,
  verified_at bigint
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_transactions_authority
  ON public.payment_transactions (gateway, authority)
  WHERE authority IS NOT NULL;
