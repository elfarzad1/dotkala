-- Phase 2 SQL Migration: Dynamic Categories, Per-Category Filters/Hashtags/Materials & 5-Collection Storefront System
-- Run this script in the Supabase SQL Editor.

-- 1) Dynamic Categories Table
create table if not exists public.categories (
  id text primary key,
  slug text unique not null,
  name_fa text not null,
  name_en text not null,
  description_fa text,
  description_en text,
  base_type text not null check (base_type in ('rug', 'table-rug', 'floor-covering', 'wall-covering')),
  filters_config jsonb not null default '["color","material","weave","size","price","collection","hashtags"]'::jsonb,
  hashtags jsonb not null default '[]'::jsonb,
  materials_config jsonb not null default '[]'::jsonb,
  cover_image text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create index if not exists idx_categories_slug on public.categories(slug);
create index if not exists idx_categories_base_type on public.categories(base_type);

alter table public.categories enable row level security;
drop policy if exists "Allow public read categories" on public.categories;
drop policy if exists "Allow all operations for categories" on public.categories;
create policy "Allow public read categories" on public.categories for select using (true);
create policy "Allow all operations for categories" on public.categories for all using (true) with check (true);

-- Seed 4 core categories so existing products keep working seamlessly
insert into public.categories (
  id,
  slug,
  name_fa,
  name_en,
  description_fa,
  description_en,
  base_type,
  filters_config,
  hashtags,
  materials_config,
  sort_order,
  is_active
)
values
  (
    'rug',
    'rug',
    'فرش و قالیچه (کف‌پوش تکرارنشدنی)',
    'Rugs & Non-Repeating Floors',
    'فرش‌های دستباف، ماشینی، گلیم و گبه‌های اصیل برای تست ابعاد واقعی در فضا',
    'Hand-knotted, woven rugs, kilims and gabbehs visualized at real floor scale.',
    'rug',
    '["color","material","weave","size","price","collection","hashtags"]'::jsonb,
    '[{"fa":"فرش_دستباف","en":"HandKnotted"},{"fa":"کلاسیک","en":"Classic"},{"fa":"مدرن","en":"Modern"},{"fa":"وینتیج","en":"Vintage"},{"fa":"مینیمال","en":"Minimalist"},{"fa":"تراکم_بالا","en":"HighDensity"},{"fa":"پرز_ابریشمی","en":"SilkPile"},{"fa":"پذیرایی_لوکس","en":"LuxuryLiving"}]'::jsonb,
    '[{"value":"silk","labelFa":"ابریشم خالص","labelEn":"Pure Silk"},{"value":"wool","labelFa":"پشم دستریس","labelEn":"Handspun Wool"},{"value":"bamboo-silk","labelFa":"ابریشم بامبو","labelEn":"Bamboo Silk"},{"value":"acrylic","labelFa":"اکریلیک هیت‌ست","labelEn":"Heat-set Acrylic"},{"value":"vintage-cotton","labelFa":"پتینه و کتان","labelEn":"Vintage & Cotton"}]'::jsonb,
    1,
    true
  ),
  (
    'table-rug',
    'table-rug',
    'تابلوفرش و دیوارکوب (دیوارپوش تکرارنشدنی)',
    'Wall Rugs & Framed Tapestries',
    'تابلوفرش‌های نفیس ابریشمی، مینیاتور و آثار دیواری یکپارچه بدون تکرار',
    'Pictorial woven tapestries and framed wall art positioned at true wall scale.',
    'table-rug',
    '["color","material","weave","size","price","collection","hashtags"]'::jsonb,
    '[{"fa":"تابلو_فرش","en":"PictorialRug"},{"fa":"ابریشم_تبریز","en":"TabrizSilk"},{"fa":"استاد_فرشچیان","en":"Masterpieces"},{"fa":"قاب_چوبی","en":"WoodFrame"},{"fa":"چهره‌بافی","en":"Portrait"},{"fa":"مینیاتور","en":"Miniature"},{"fa":"طبیعت","en":"Landscape"},{"fa":"کادویی_نفیس","en":"LuxuryGift"}]'::jsonb,
    '[{"value":"silk-tablo","labelFa":"ابریشم خالص (تابلوفرش)","labelEn":"Pure Silk Tapestry"},{"value":"wool-silk-tablo","labelFa":"کرک و ابریشم","labelEn":"Wool & Silk Blend"},{"value":"canvas","labelFa":"بوم مخمل و مخملی","labelEn":"Velvet Canvas"}]'::jsonb,
    2,
    true
  ),
  (
    'floor-covering',
    'floor-covering',
    'کف‌پوش تکرارپذیر (پارکت و سرامیک)',
    'Repeating Floor Coverings',
    'پارکت چوب، لمینت، سرامیک اسلب و سنگ‌های ساختمانی با چیدمان تکرارشونده',
    'Architectural parquet, hardwood planks, and porcelain/marble tiles with repeat layouts.',
    'floor-covering',
    '["color","material","size","price","collection","hashtags"]'::jsonb,
    '[{"fa":"کفپوش_لوکس","en":"LuxuryFloor"},{"fa":"اسلب_بزرگ","en":"LargeSlab"},{"fa":"ضدآب","en":"Waterproof"},{"fa":"ضدخش","en":"ScratchResistant"},{"fa":"مدرن_مینیمال","en":"ModernMinimal"},{"fa":"براق_سوپرپولیش","en":"SuperPolished"},{"fa":"مات_سنگ","en":"MatteStone"},{"fa":"معماری_داخلی","en":"InteriorDesign"}]'::jsonb,
    '[{"value":"wood","labelFa":"پارکت چوب طبیعی و لمینت","labelEn":"Natural Wood Parquet"},{"value":"marble","labelFa":"سنگ مرمر و گرانیت اسلب","labelEn":"Marble & Granite Slab"},{"value":"ceramic","labelFa":"سرامیک پرسلان و تایل","labelEn":"Porcelain Ceramic Tile"},{"value":"pvc","labelFa":"کفپوش PVC و میکروسمنت","labelEn":"PVC & Microcement"}]'::jsonb,
    3,
    true
  ),
  (
    'wall-covering',
    'wall-covering',
    'دیوارپوش تکرارپذیر (کاغذدیواری و آجرنما)',
    'Repeating Wall Coverings',
    'کاغذ دیواری‌های طرح‌دار، پنل سه‌بعدی، سنگ دیواری و دیوارکوب‌های رولی یا تایلی',
    'Seamless wallpapers, fluted wall panels, and decorative stone/brick claddings.',
    'wall-covering',
    '["color","material","size","price","collection","hashtags"]'::jsonb,
    '[{"fa":"دیوارپوش_مدرن","en":"ModernWall"},{"fa":"قابل_شستشو","en":"Washable"},{"fa":"ضد_رطوبت","en":"MoistureResistant"},{"fa":"پوستر_سه‌بعدی","en":"3DMural"},{"fa":"دیوار_تلویزیون","en":"TVWall"},{"fa":"نمای_مدرن","en":"Contemporary"},{"fa":"سنگ_نما","en":"CladdingStone"},{"fa":"بدون_درز","en":"Seamless"}]'::jsonb,
    '[{"value":"wallpaper","labelFa":"کاغذ دیواری و پوستر دیواری","labelEn":"Luxury Wallpaper"},{"value":"stone-wall","labelFa":"سنگ دیواری و آجر دکوراتیو","labelEn":"Decorative Stone & Brick"},{"value":"wood-wall","labelFa":"ترمووال و لمبه‌کوبی چوب","labelEn":"Thermowood & Wood Panel"},{"value":"3d-panel","labelFa":"پنل دیواری سه‌بعدی و بتن اکسپوز","labelEn":"3D Wall Panel & Concrete"}]'::jsonb,
    4,
    true
  )
on conflict (slug) do nothing;

-- 2) Store Collections Table (Default Max 5 per Seller)
create table if not exists public.store_collections (
  id text primary key,
  seller_id text not null references public.users(uid) on delete cascade,
  name_fa text not null,
  name_en text,
  slug text not null,
  description text,
  sort_order integer not null default 0,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  unique (seller_id, slug)
);

create index if not exists idx_store_collections_seller_id on public.store_collections(seller_id);

alter table public.store_collections enable row level security;
drop policy if exists "Allow public read store_collections" on public.store_collections;
drop policy if exists "Allow all operations for store_collections" on public.store_collections;
create policy "Allow public read store_collections" on public.store_collections for select using (true);
create policy "Allow all operations for store_collections" on public.store_collections for all using (true) with check (true);

-- 3) Extend users & products columns for Phase 2
alter table if exists public.users
  add column if not exists max_collections integer not null default 5;

alter table if exists public.products
  add column if not exists category_slug text,
  add column if not exists collection_id text;

update public.products
set category_slug = category
where category_slug is null;

create index if not exists idx_products_category_slug on public.products(category_slug);
create index if not exists idx_products_collection_id on public.products(collection_id);
