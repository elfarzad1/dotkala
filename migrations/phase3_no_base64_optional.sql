-- ==============================================================================
-- Phase 3 Optional SQL Migration: Block Base64 (`data:`) Storage at DB Level
-- NOTE: Only run this script AFTER verifying no legacy `data:` rows remain in
-- `public.products.image_url` or `public.users.company_logo`!
-- ==============================================================================

-- Check existing rows first (uncomment to inspect):
-- select id, title_fa from public.products where image_url like 'data:%';
-- select uid, display_name from public.users where company_logo like 'data:%';

alter table if exists public.products
  drop constraint if exists chk_products_no_base64;

alter table if exists public.products
  add constraint chk_products_no_base64
  check (image_url is null or image_url not like 'data:%');

alter table if exists public.users
  drop constraint if exists chk_users_logo_no_base64;

alter table if exists public.users
  add constraint chk_users_logo_no_base64
  check (company_logo is null or company_logo not like 'data:%');
