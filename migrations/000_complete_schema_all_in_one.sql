-- ============================================================================
-- NPV Decor — Complete All-in-One Idempotent Database Schema & Security Script
-- ============================================================================
-- Includes ALL 18 tables, 2 non-PII public views, security-definer helpers,
-- privilege-escalation triggers, strict Phase 7 RLS policies, Phase 8 OTP
-- infrastructure (Mobile & Email OTP), Storage bucket/policies, Auth sync
-- trigger, and core seed data.
--
-- Safe & idempotent: can be executed in a single run on a fresh Supabase /
-- PostgreSQL project OR an existing partially-migrated database via SQL Editor.
-- ============================================================================

-- ============================================================================
-- 1. USERS & PARTNER STORE PROFILES
-- ============================================================================
create table if not exists public.users (
  uid text primary key,
  email text default '',
  display_name text,
  display_name_en text,
  role text not null default 'visitor',
  favorites text[] not null default '{}',
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  upload_limit integer not null default 10,
  membership_expires_at bigint,
  is_suspended boolean not null default false,
  phone_number text,
  phone_verified boolean not null default false,
  phone_verified_at bigint,
  location text,
  company_logo text,
  company_slogan text,
  company_description text,
  allowed_categories text[] not null default '{}',
  max_image_size_mb numeric not null default 2.5,
  custom_menu_config jsonb not null default '{}'::jsonb,
  default_language text not null default 'fa',
  max_collections integer not null default 5,
  allow_direct_chat boolean not null default false,
  ban_reason text
);

alter table if exists public.users alter column email drop not null;
alter table if exists public.users alter column upload_limit set default 10;
alter table if exists public.users add column if not exists display_name_en text;
alter table if exists public.users add column if not exists phone_number text;
alter table if exists public.users add column if not exists phone_verified boolean not null default false;
alter table if exists public.users add column if not exists phone_verified_at bigint;
alter table if exists public.users add column if not exists location text;
alter table if exists public.users add column if not exists company_logo text;
alter table if exists public.users add column if not exists company_slogan text;
alter table if exists public.users add column if not exists company_description text;
alter table if exists public.users add column if not exists allowed_categories text[] default '{}';
alter table if exists public.users add column if not exists max_image_size_mb numeric default 2.5;
alter table if exists public.users add column if not exists custom_menu_config jsonb default '{}'::jsonb;
alter table if exists public.users add column if not exists default_language text default 'fa';
alter table if exists public.users add column if not exists max_collections integer not null default 5;
alter table if exists public.users add column if not exists allow_direct_chat boolean not null default false;
alter table if exists public.users add column if not exists ban_reason text;

-- Normalize blank phone numbers to NULL before partial unique index
update public.users
set phone_number = null
where phone_number is not null and btrim(phone_number) = '';

create index if not exists idx_users_role on public.users(role);
create index if not exists idx_users_email on public.users(email);
create unique index if not exists idx_users_phone_number_unique
  on public.users(phone_number)
  where phone_number is not null and btrim(phone_number) <> '';

-- ============================================================================
-- 2. SECURITY DEFINER ROLE HELPERS & NON-PII STOREFRONT VIEW
-- ============================================================================
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.users
    where uid = auth.uid()::text
      and role = 'admin'
      and coalesce(is_suspended, false) = false
  );
$$;

create or replace function public.is_active_seller()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.users
    where uid = auth.uid()::text
      and role = 'seller'
      and coalesce(is_suspended, false) = false
  );
$$;

create or replace view public.public_store_profiles as
select
  uid,
  display_name,
  display_name_en,
  role,
  is_suspended,
  allow_direct_chat,
  company_logo,
  company_slogan,
  company_description,
  location,
  created_at
from public.users
where role = 'seller';

alter view public.public_store_profiles set (security_invoker = false);
grant select on public.public_store_profiles to anon, authenticated;

-- Privilege escalation guard on public.users
create or replace function public.prevent_user_privilege_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() = 'service_role'

     or public.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.role := case when new.role = 'seller' then 'seller' else 'visitor' end;
    new.is_suspended := false;
    new.ban_reason := null;
    new.upload_limit := 10;
    new.max_collections := 5;
    new.allow_direct_chat := false;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    new.role := old.role;
    new.is_suspended := old.is_suspended;
    new.ban_reason := old.ban_reason;
    new.upload_limit := old.upload_limit;
    new.max_collections := old.max_collections;
    new.membership_expires_at := old.membership_expires_at;
    new.allow_direct_chat := old.allow_direct_chat;
    return new;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_prevent_user_privilege_escalation on public.users;
create trigger trg_prevent_user_privilege_escalation
  before insert or update on public.users
  for each row execute procedure public.prevent_user_privilege_escalation();

alter table public.users enable row level security;
drop policy if exists "Allow public read users" on public.users;
drop policy if exists "Allow all operations for everyone" on public.users;
drop policy if exists "Users read own profile or admin" on public.users;
drop policy if exists "Users insert own profile or admin" on public.users;
drop policy if exists "Users update own profile or admin" on public.users;
drop policy if exists "Only admin can delete users" on public.users;
create policy "Users read own profile or admin" on public.users
  for select using (uid = auth.uid()::text or public.is_admin());
create policy "Users insert own profile or admin" on public.users
  for insert with check (uid = auth.uid()::text or public.is_admin());
create policy "Users update own profile or admin" on public.users
  for update using (uid = auth.uid()::text or public.is_admin())
  with check (uid = auth.uid()::text or public.is_admin());
create policy "Only admin can delete users" on public.users
  for delete using (public.is_admin());

-- ============================================================================
-- 3. DYNAMIC CATEGORIES & PER-CATEGORY FILTERS / HASHTAGS / MATERIALS
-- ============================================================================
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
drop policy if exists "Public read categories" on public.categories;
drop policy if exists "Admin manage categories" on public.categories;
create policy "Public read categories" on public.categories for select using (true);
create policy "Admin manage categories" on public.categories for all using (public.is_admin()) with check (public.is_admin());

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

-- ============================================================================
-- 4. STORE COLLECTIONS (DEFAULT MAX 5 PER SELLER)
-- ============================================================================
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
drop policy if exists "Public read store_collections" on public.store_collections;
drop policy if exists "Seller or admin manage store_collections" on public.store_collections;
create policy "Public read store_collections" on public.store_collections for select using (true);
create policy "Seller or admin manage store_collections" on public.store_collections
  for all
  using (public.is_admin() or (public.is_active_seller() and seller_id = auth.uid()::text))
  with check (public.is_admin() or (public.is_active_seller() and seller_id = auth.uid()::text));

-- ============================================================================
-- 5. PRODUCTS CATALOG
-- ============================================================================
create table if not exists public.products (
  id text primary key,
  seller_id text references public.users(uid) on delete set null,
  seller_name text,
  seller_name_en text,
  title_fa text not null,
  title_en text not null,
  description_fa text,
  description_en text,
  image_url text not null,
  category text not null,
  category_slug text,
  collection_id text,
  collection_name text,
  tags text[] not null default '{}',
  color text not null,
  material text not null,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  approved boolean not null default true,
  has_nudity boolean not null default false,
  width numeric,
  height numeric,
  price numeric,
  stock_status text not null default 'in_stock'
    check (stock_status in ('in_stock', 'out_of_stock_renewable', 'out_of_stock_permanent')),
  out_of_stock_at bigint,
  renewal_deadline_at bigint
);

alter table if exists public.products add column if not exists seller_name_en text;
alter table if exists public.products add column if not exists category_slug text;
alter table if exists public.products add column if not exists collection_id text;
alter table if exists public.products add column if not exists collection_name text;
alter table if exists public.products add column if not exists width numeric;
alter table if exists public.products add column if not exists height numeric;
alter table if exists public.products add column if not exists price numeric;
alter table if exists public.products add column if not exists has_nudity boolean default false;
alter table if exists public.products add column if not exists stock_status text not null default 'in_stock';
alter table if exists public.products add column if not exists out_of_stock_at bigint;
alter table if exists public.products add column if not exists renewal_deadline_at bigint;

alter table if exists public.products drop constraint if exists products_stock_status_check;
alter table if exists public.products
  add constraint products_stock_status_check
  check (stock_status in ('in_stock', 'out_of_stock_renewable', 'out_of_stock_permanent'));

update public.products
set category_slug = category
where category_slug is null;

update public.products
set stock_status = 'in_stock'
where stock_status is null;

create index if not exists idx_products_seller_id on public.products(seller_id);
create index if not exists idx_products_category on public.products(category);
create index if not exists idx_products_category_slug on public.products(category_slug);
create index if not exists idx_products_collection_id on public.products(collection_id);
create index if not exists idx_products_stock_status on public.products(stock_status);
create index if not exists idx_products_created_at on public.products(created_at desc);

create or replace function public.prevent_seller_self_approval()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() = 'service_role'

     or public.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.approved := false;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.image_url is distinct from old.image_url then
      new.approved := false;
    else
      new.approved := old.approved;
    end if;
    return new;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_prevent_seller_self_approval on public.products;
create trigger trg_prevent_seller_self_approval
  before insert or update on public.products
  for each row execute procedure public.prevent_seller_self_approval();

alter table public.products enable row level security;
drop policy if exists "Allow public read products" on public.products;
drop policy if exists "Allow all operations for products" on public.products;
drop policy if exists "Public read approved products or owner or admin" on public.products;
drop policy if exists "Seller or admin insert products" on public.products;
drop policy if exists "Seller or admin update products" on public.products;
drop policy if exists "Seller or admin delete products" on public.products;
create policy "Public read approved products or owner or admin" on public.products
  for select using (approved = true or seller_id = auth.uid()::text or public.is_admin());
create policy "Seller or admin insert products" on public.products
  for insert with check (public.is_admin() or (public.is_active_seller() and seller_id = auth.uid()::text));
create policy "Seller or admin update products" on public.products
  for update using (public.is_admin() or (public.is_active_seller() and seller_id = auth.uid()::text))
  with check (public.is_admin() or (public.is_active_seller() and seller_id = auth.uid()::text));
create policy "Seller or admin delete products" on public.products
  for delete using (public.is_admin() or (public.is_active_seller() and seller_id = auth.uid()::text));

-- ============================================================================
-- 6. DYNAMIC HERO SLIDES
-- ============================================================================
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
drop policy if exists "Public read hero_slides" on public.hero_slides;
drop policy if exists "Admin manage hero_slides" on public.hero_slides;
create policy "Public read hero_slides" on public.hero_slides for select using (true);
create policy "Admin manage hero_slides" on public.hero_slides for all using (public.is_admin()) with check (public.is_admin());

-- ============================================================================
-- 7. USER INTERACTIONS & TELEMETRY
-- ============================================================================
create table if not exists public.interactions (
  id text primary key,
  user_id text,
  product_id text,
  product_title text,
  category text,
  tags text[] not null default '{}',
  action text not null,
  timestamp bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create index if not exists idx_interactions_product_id on public.interactions(product_id);
create index if not exists idx_interactions_user_id on public.interactions(user_id);

alter table public.interactions enable row level security;
drop policy if exists "Allow public read interactions" on public.interactions;
drop policy if exists "Allow all operations for interactions" on public.interactions;
drop policy if exists "Read own interactions or admin" on public.interactions;
drop policy if exists "Insert own or guest interactions" on public.interactions;
drop policy if exists "Admin manage interactions" on public.interactions;
create policy "Read own interactions or admin" on public.interactions
  for select using (public.is_admin() or user_id = auth.uid()::text);
create policy "Insert own or guest interactions" on public.interactions
  for insert with check (user_id is null or user_id = auth.uid()::text or user_id like 'guest-%');
create policy "Admin manage interactions" on public.interactions
  for delete using (public.is_admin());

-- ============================================================================
-- 8. PRODUCT REVIEWS & NON-PII PUBLIC VIEW
-- ============================================================================
create table if not exists public.product_reviews (
  id text primary key,
  product_id text not null,
  product_title text,
  seller_id text,
  seller_name text,
  user_id text not null,
  user_name text,
  user_email text,
  rating integer not null check (rating >= 1 and rating <= 5),
  comment text not null,
  is_flagged_by_ai boolean not null default false,
  ai_moderation_reason text,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create index if not exists idx_product_reviews_product_id on public.product_reviews(product_id);
create index if not exists idx_product_reviews_seller_id on public.product_reviews(seller_id);
create index if not exists idx_product_reviews_created_at on public.product_reviews(created_at desc);

create or replace view public.public_product_reviews as
select
  id,
  product_id,
  product_title,
  seller_id,
  seller_name,
  user_id,
  user_name,
  rating,
  comment,
  is_flagged_by_ai,
  ai_moderation_reason,
  created_at
from public.product_reviews;

alter view public.public_product_reviews set (security_invoker = false);
grant select on public.public_product_reviews to anon, authenticated;

alter table public.product_reviews enable row level security;
drop policy if exists "Allow all operations for product_reviews" on public.product_reviews;
drop policy if exists "Read product_reviews for owner, seller or admin" on public.product_reviews;
drop policy if exists "Authenticated users insert own reviews" on public.product_reviews;
drop policy if exists "Admin update reviews" on public.product_reviews;
drop policy if exists "Owner, seller or admin delete reviews" on public.product_reviews;
create policy "Read product_reviews for owner, seller or admin" on public.product_reviews
  for select using (public.is_admin() or user_id = auth.uid()::text or seller_id = auth.uid()::text);
create policy "Authenticated users insert own reviews" on public.product_reviews
  for insert with check (auth.uid() is not null and user_id = auth.uid()::text);
create policy "Admin update reviews" on public.product_reviews
  for update using (public.is_admin()) with check (public.is_admin());
create policy "Owner, seller or admin delete reviews" on public.product_reviews
  for delete using (public.is_admin() or user_id = auth.uid()::text or seller_id = auth.uid()::text);

-- ============================================================================
-- 9. CONTACT MESSAGES & PRICE INQUIRIES
-- ============================================================================
create table if not exists public.contact_messages (
  id text primary key,
  user_id text,
  user_name text,
  user_email text,
  sender_name text not null,
  sender_phone text,
  sender_email text,
  message text not null,
  type text not null default 'contact',
  product_ref jsonb,
  status text not null default 'unread',
  reply text,
  replied_at bigint,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create index if not exists idx_contact_messages_created_at on public.contact_messages(created_at desc);
create index if not exists idx_contact_messages_status on public.contact_messages(status);

alter table public.contact_messages enable row level security;
drop policy if exists "Allow all operations for contact_messages" on public.contact_messages;
drop policy if exists "Admin or owner read contact_messages" on public.contact_messages;
drop policy if exists "Authenticated or visitor submit contact_messages" on public.contact_messages;
drop policy if exists "Admin manage contact_messages" on public.contact_messages;
drop policy if exists "Admin delete contact_messages" on public.contact_messages;
create policy "Admin or owner read contact_messages" on public.contact_messages
  for select using (public.is_admin() or user_id = auth.uid()::text);
create policy "Authenticated or visitor submit contact_messages" on public.contact_messages
  for insert with check (user_id is null or user_id = auth.uid()::text or user_id like 'visitor-%');
create policy "Admin manage contact_messages" on public.contact_messages
  for update using (public.is_admin()) with check (public.is_admin());
create policy "Admin delete contact_messages" on public.contact_messages
  for delete using (public.is_admin());

-- ============================================================================
-- 10. CHAT SETTINGS & LIVE CHAT / BROADCAST MESSAGES
-- ============================================================================
create table if not exists public.chat_settings (
  id text primary key default 'default',
  allow_seller_chat boolean not null default true,
  cc_seller_chats_to_admin boolean not null default true,
  updated_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

insert into public.chat_settings (id, allow_seller_chat, cc_seller_chats_to_admin)
values ('default', true, true)
on conflict (id) do nothing;

alter table public.chat_settings enable row level security;
drop policy if exists "Allow all operations for chat_settings" on public.chat_settings;
drop policy if exists "Public read chat_settings" on public.chat_settings;
drop policy if exists "Admin manage chat_settings" on public.chat_settings;
create policy "Public read chat_settings" on public.chat_settings for select using (true);
create policy "Admin manage chat_settings" on public.chat_settings for all using (public.is_admin()) with check (public.is_admin());

create table if not exists public.chat_messages (
  id text primary key,
  thread_id text not null,
  user_id text not null,
  user_name text,
  user_email text,
  sender_role text not null,
  sender_name text,
  target_role text not null default 'admin',
  seller_id text,
  seller_name text,
  routed_to_admin boolean not null default true,
  text text not null default '',
  type text not null default 'chat',
  product_ref jsonb,
  attachment_url text,
  broadcast_scope text check (broadcast_scope is null or broadcast_scope in ('sellers', 'customers', 'all')),
  broadcast_title text,
  read_by_admin boolean not null default false,
  read_by_user boolean not null default false,
  read_by_seller boolean not null default false,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

alter table if exists public.chat_messages add column if not exists broadcast_scope text;
alter table if exists public.chat_messages add column if not exists broadcast_title text;
alter table if exists public.chat_messages drop constraint if exists chat_messages_broadcast_scope_check;
alter table if exists public.chat_messages
  add constraint chat_messages_broadcast_scope_check
  check (broadcast_scope is null or broadcast_scope in ('sellers', 'customers', 'all'));

create index if not exists idx_chat_messages_thread_id on public.chat_messages(thread_id);
create index if not exists idx_chat_messages_seller_id on public.chat_messages(seller_id);
create index if not exists idx_chat_messages_created_at on public.chat_messages(created_at asc);
create index if not exists idx_chat_messages_broadcast_scope on public.chat_messages(broadcast_scope);

alter table public.chat_messages enable row level security;
drop policy if exists "Allow all operations for chat_messages" on public.chat_messages;
drop policy if exists "Scoped read chat_messages" on public.chat_messages;
drop policy if exists "Scoped insert chat_messages" on public.chat_messages;
drop policy if exists "Admin manage chat_messages" on public.chat_messages;
create policy "Scoped read chat_messages" on public.chat_messages
  for select using (public.is_admin() or user_id = auth.uid()::text or seller_id = auth.uid()::text or broadcast_scope is not null);
create policy "Scoped insert chat_messages" on public.chat_messages
  for insert with check (public.is_admin() or (user_id = auth.uid()::text and sender_role = 'user' and broadcast_scope is null));
create policy "Admin manage chat_messages" on public.chat_messages
  for update using (public.is_admin()) with check (public.is_admin());

-- ============================================================================
-- 11. SHOPPING CART, ORDERS & ORDER ITEMS
-- ============================================================================
create table if not exists public.cart_items (
  id text primary key,
  user_id text not null,
  product_id text not null,
  quantity integer not null default 1 check (quantity > 0 and quantity <= 99),
  updated_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  unique (user_id, product_id)
);

create index if not exists idx_cart_items_user_id on public.cart_items(user_id);

alter table public.cart_items enable row level security;
drop policy if exists "Allow all operations for cart_items" on public.cart_items;
drop policy if exists "Owner or admin manage cart_items" on public.cart_items;
create policy "Owner or admin manage cart_items" on public.cart_items
  for all using (public.is_admin() or user_id = auth.uid()::text)
  with check (public.is_admin() or user_id = auth.uid()::text);

create table if not exists public.orders (
  id text primary key,
  invoice_number text unique not null,
  user_id text,
  customer_name text not null,
  customer_phone text not null,
  shipping_address text not null,
  notes text,
  total_amount numeric not null default 0,
  status text not null default 'submitted',
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create table if not exists public.order_items (
  id text primary key,
  order_id text not null references public.orders(id) on delete cascade,
  product_id text not null,
  seller_id text,
  product_title text,
  quantity integer not null default 1,
  unit_price numeric
);

create index if not exists idx_orders_user_id on public.orders(user_id);
create index if not exists idx_order_items_order_id on public.order_items(order_id);

alter table public.orders enable row level security;
alter table public.order_items enable row level security;
drop policy if exists "Allow all operations for orders" on public.orders;
drop policy if exists "Allow all operations for order_items" on public.order_items;
drop policy if exists "Owner or admin read orders" on public.orders;
drop policy if exists "Authenticated or guest create own orders" on public.orders;
drop policy if exists "Admin update or delete orders" on public.orders;
create policy "Owner or admin read orders" on public.orders
  for select using (public.is_admin() or user_id = auth.uid()::text);
create policy "Authenticated or guest create own orders" on public.orders
  for insert with check (public.is_admin() or user_id = auth.uid()::text or user_id is null);
create policy "Admin update or delete orders" on public.orders
  for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Owner, seller or admin read order_items" on public.order_items;
drop policy if exists "Insert order_items for own order" on public.order_items;
drop policy if exists "Admin update order_items" on public.order_items;
create policy "Owner, seller or admin read order_items" on public.order_items
  for select using (
    public.is_admin()
    or seller_id = auth.uid()::text
    or exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()::text)
  );
create policy "Insert order_items for own order" on public.order_items
  for insert with check (
    public.is_admin()
    or exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid()::text or o.user_id is null))
  );
create policy "Admin update order_items" on public.order_items
  for update using (public.is_admin()) with check (public.is_admin());

-- ============================================================================
-- 12. MAGAZINE ARTICLES & SEO
-- ============================================================================
create table if not exists public.magazine_articles (
  id text primary key,
  slug text unique not null,
  title_fa text not null,
  title_en text,
  category_fa text,
  read_time_fa text,
  target_keywords text[] not null default '{}',
  seo_score integer default 95,
  estimated_monthly_traffic integer default 0,
  summary_fa text,
  content_fa text not null,
  author text,
  cover_image text,
  is_ai_generated boolean not null default false,
  published_at text,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

alter table public.magazine_articles enable row level security;
drop policy if exists "Allow all operations for magazine_articles" on public.magazine_articles;
drop policy if exists "Public read magazine_articles" on public.magazine_articles;
drop policy if exists "Admin manage magazine_articles" on public.magazine_articles;
create policy "Public read magazine_articles" on public.magazine_articles for select using (true);
create policy "Admin manage magazine_articles" on public.magazine_articles for all using (public.is_admin()) with check (public.is_admin());

-- ============================================================================
-- 13. SMART 3D EXHIBITIONS & PREMADE DECOR CALIBRATIONS
-- ============================================================================
create table if not exists public.virtual_exhibitions (
  id text primary key,
  owner_user_id text,
  seller_id text,
  title text not null,
  booth_layout_config jsonb not null default '{}'::jsonb,
  product_ids text[] not null default '{}',
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  updated_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create table if not exists public.decor_scene_calibrations (
  id text primary key,
  scene_id text not null,
  updated_by text,
  quad_points jsonb not null,
  lighting_preset text,
  updated_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

alter table public.virtual_exhibitions enable row level security;
alter table public.decor_scene_calibrations enable row level security;
drop policy if exists "Allow all operations for virtual_exhibitions" on public.virtual_exhibitions;
drop policy if exists "Allow all operations for decor_scene_calibrations" on public.decor_scene_calibrations;
drop policy if exists "Public read virtual_exhibitions" on public.virtual_exhibitions;
drop policy if exists "Owner or admin manage virtual_exhibitions" on public.virtual_exhibitions;
drop policy if exists "Public read decor_scene_calibrations" on public.decor_scene_calibrations;
drop policy if exists "Admin manage decor_scene_calibrations" on public.decor_scene_calibrations;
create policy "Public read virtual_exhibitions" on public.virtual_exhibitions for select using (true);
create policy "Owner or admin manage virtual_exhibitions" on public.virtual_exhibitions
  for all using (public.is_admin() or owner_user_id = auth.uid()::text)
  with check (public.is_admin() or owner_user_id = auth.uid()::text);
create policy "Public read decor_scene_calibrations" on public.decor_scene_calibrations for select using (true);
create policy "Admin manage decor_scene_calibrations" on public.decor_scene_calibrations
  for all using (public.is_admin()) with check (public.is_admin());

-- ============================================================================
-- 14. SERVER AUDIT LOGS
-- ============================================================================
create table if not exists public.server_logs (
  id text primary key,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  iso_timestamp text not null,
  level text not null default 'info',
  category text not null,
  action text not null,
  message text not null,
  actor_id text,
  actor_name text,
  actor_role text,
  target_id text,
  target_type text,
  duration_ms integer,
  ip text,
  metadata jsonb
);

create index if not exists idx_server_logs_created_at on public.server_logs(created_at desc);
create index if not exists idx_server_logs_category on public.server_logs(category);
create index if not exists idx_server_logs_level on public.server_logs(level);

alter table public.server_logs enable row level security;
drop policy if exists "Allow all operations for server_logs" on public.server_logs;
drop policy if exists "Admin only server_logs" on public.server_logs;
create policy "Admin only server_logs" on public.server_logs
  for all using (public.is_admin()) with check (public.is_admin());

-- ============================================================================
-- 15. MOBILE & EMAIL OTP CHALLENGES (SERVER-ONLY VIA SERVICE ROLE)
-- ============================================================================
create table if not exists public.otp_challenges (
  id text primary key,
  phone_e164 text not null,
  code_hash text not null,
  attempts integer not null default 0,
  max_attempts integer not null default 5,
  expires_at bigint not null,
  consumed_at bigint,
  request_ip text,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create index if not exists idx_otp_challenges_phone_created on public.otp_challenges(phone_e164, created_at desc);
create index if not exists idx_otp_challenges_expires on public.otp_challenges(expires_at);

alter table public.otp_challenges enable row level security;
drop policy if exists "Deny all client access to otp_challenges" on public.otp_challenges;
revoke all on public.otp_challenges from anon, authenticated;

-- ============================================================================
-- 16. SUPABASE STORAGE BUCKET FOR PRODUCTS & BRAND LOGOS
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('products', 'products', true)
on conflict (id) do update set public = true;

drop policy if exists "Public Read Products Bucket" on storage.objects;
drop policy if exists "Public Insert Products Bucket" on storage.objects;
drop policy if exists "Public Update Products Bucket" on storage.objects;
drop policy if exists "Public Delete Products Bucket" on storage.objects;
drop policy if exists "Authenticated Insert Products Bucket" on storage.objects;
drop policy if exists "Authenticated Update Products Bucket" on storage.objects;
drop policy if exists "Owner or Admin Delete Products Bucket" on storage.objects;

create policy "Public Read Products Bucket" on storage.objects
  for select using (bucket_id = 'products');
create policy "Authenticated Insert Products Bucket" on storage.objects
  for insert with check (bucket_id = 'products' and auth.role() = 'authenticated');
create policy "Authenticated Update Products Bucket" on storage.objects
  for update using (bucket_id = 'products' and (public.is_admin() or owner = auth.uid()))
  with check (bucket_id = 'products' and (public.is_admin() or owner = auth.uid()));
create policy "Owner or Admin Delete Products Bucket" on storage.objects
  for delete using (bucket_id = 'products' and (public.is_admin() or (auth.role() = 'authenticated' and owner = auth.uid())));

-- ============================================================================
-- 17. AUTH USER SYNC TRIGGER (EMAIL + MOBILE OTP SAFE)
-- ============================================================================
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.users (
    uid,
    email,
    display_name,
    phone_number,
    phone_verified,
    phone_verified_at,
    role,
    favorites,
    created_at
  )
  values (
    new.id::text,
    coalesce(new.email, new.raw_user_meta_data->>'email', ''),
    coalesce(
      nullif(new.raw_user_meta_data->>'display_name', ''),
      nullif(new.raw_user_meta_data->>'full_name', ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      nullif(new.phone, ''),
      'کاربر NPV'
    ),
    coalesce(nullif(new.phone, ''), nullif(new.raw_user_meta_data->>'phone_number', '')),
    (new.phone is not null and new.phone_confirmed_at is not null),
    case
      when new.phone is not null and new.phone_confirmed_at is not null
        then (extract(epoch from now()) * 1000)::bigint
      else null
    end,
    'visitor',
    '{}',
    (extract(epoch from now()) * 1000)::bigint
  )
  on conflict (uid) do update
  set email = case
        when coalesce(excluded.email, '') <> '' then excluded.email
        else public.users.email
      end,
      phone_number = coalesce(excluded.phone_number, public.users.phone_number),
      phone_verified = public.users.phone_verified or excluded.phone_verified,
      phone_verified_at = coalesce(public.users.phone_verified_at, excluded.phone_verified_at),
      display_name = coalesce(nullif(public.users.display_name, ''), excluded.display_name);

  return new;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ============================================================================
-- 18. OPTIONAL HARDENING (ONLY AFTER MIGRATING ANY LEGACY data: BASE64 IMAGES)
-- ============================================================================
-- Uncomment and run ONLY after verifying no legacy `data:` URLs exist in
-- `public.products.image_url` or `public.users.company_logo`:
--
-- alter table if exists public.products drop constraint if exists chk_products_no_base64;
-- alter table if exists public.products add constraint chk_products_no_base64
--   check (image_url is null or image_url not like 'data:%');
-- alter table if exists public.users drop constraint if exists chk_users_logo_no_base64;
-- alter table if exists public.users add constraint chk_users_logo_no_base64
--   check (company_logo is null or company_logo not like 'data:%');
