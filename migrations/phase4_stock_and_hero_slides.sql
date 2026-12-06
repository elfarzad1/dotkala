-- Phase 4 Migration Script (Stock Lifecycle & Dynamic Hero Slider)
-- Run this idempotent script in Supabase SQL Editor.

-- 1) Stock Lifecycle Columns on Products
alter table if exists public.products
  add column if not exists stock_status text not null default 'in_stock',
  add column if not exists out_of_stock_at bigint,
  add column if not exists renewal_deadline_at bigint;

alter table if exists public.products
  drop constraint if exists products_stock_status_check;

alter table if exists public.products
  add constraint products_stock_status_check
  check (stock_status in ('in_stock', 'out_of_stock_renewable', 'out_of_stock_permanent'));

update public.products
set stock_status = 'in_stock'
where stock_status is null;

create index if not exists idx_products_stock_status on public.products(stock_status);

-- 2) Dynamic Hero Slides Table (DecorHero Slider + Per-Banner Gradient Control)
create table if not exists public.hero_slides (
  id text primary key,
  label text,
  title text not null,
  description text,
  action_label text not null default 'مشاهده',
  target_type text not null default 'category'
    check (target_type in ('category', 'studio', 'premade-decor', 'url')),
  target_value text not null default 'categories',
  image_url text not null,
  overlay_enabled boolean not null default true,
  overlay_color text not null default '#14271e',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

alter table if exists public.hero_slides
  add column if not exists overlay_enabled boolean not null default true,
  add column if not exists overlay_color text not null default '#14271e';

create index if not exists idx_hero_slides_sort_order on public.hero_slides(sort_order asc);

alter table public.hero_slides enable row level security;
drop policy if exists "Allow public read hero_slides" on public.hero_slides;
drop policy if exists "Allow all operations for hero_slides" on public.hero_slides;
create policy "Allow public read hero_slides" on public.hero_slides for select using (true);
create policy "Allow all operations for hero_slides" on public.hero_slides for all using (true) with check (true);
