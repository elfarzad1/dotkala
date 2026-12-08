-- Phase 5 Upgrade Migration:
-- 1. Hero banner CTA button toggle (action_enabled)
-- 2. Category URL slug aliases for backward compatibility on admin slug rename
-- 3. Persistent Admin CMS configuration table (public.site_settings)

ALTER TABLE IF EXISTS public.hero_slides
  ADD COLUMN IF NOT EXISTS action_enabled boolean NOT NULL DEFAULT true;

ALTER TABLE IF EXISTS public.categories
  ADD COLUMN IF NOT EXISTS slug_aliases jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE IF NOT EXISTS public.site_settings (
  id text PRIMARY KEY,
  settings_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by text,
  updated_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint
);
