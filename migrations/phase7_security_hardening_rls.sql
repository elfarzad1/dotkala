-- Phase 7 Security Hardening (Phase A): Strict RLS Policies, Non-PII Public Views & Privilege Escalation Protection
-- Safe & idempotent: can be executed directly in Supabase SQL Editor.

-- =====================================================================
-- 1. SECURITY DEFINER ROLE CHECK HELPERS
-- =====================================================================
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

-- =====================================================================
-- 2. NON-PII PUBLIC VIEWS (ZERO EXPOSURE OF EMAIL / PHONE / BAN REASON)
-- =====================================================================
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

-- =====================================================================
-- 3. PRIVILEGE ESCALATION & SELF-APPROVAL PROTECTION TRIGGERS
-- =====================================================================
create or replace function public.prevent_user_privilege_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Allow server service_role, database superusers/migrations, triggers, and verified active admins
  if auth.role() = 'service_role'

     or public.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    -- Prevent any client from registering directly as 'admin'
    new.role := case when new.role = 'seller' then 'seller' else 'visitor' end;
    new.is_suspended := false;
    new.ban_reason := null;
    new.upload_limit := 10;
    new.max_collections := 5;
    new.allow_direct_chat := false;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    -- Prevent non-admin users from altering sensitive governance & quota fields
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
    -- Non-admin sellers cannot self-approve or keep approval when replacing the product image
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

-- =====================================================================
-- 4. STRICT ROW LEVEL SECURITY (RLS) POLICIES ACROSS ALL TABLES
-- =====================================================================

-- 4.1 USERS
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

-- 4.2 PRODUCTS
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

-- 4.3 HERO SLIDES & CATEGORIES & MAGAZINE ARTICLES
alter table public.hero_slides enable row level security;
drop policy if exists "Allow public read hero_slides" on public.hero_slides;
drop policy if exists "Allow all operations for hero_slides" on public.hero_slides;
drop policy if exists "Public read hero_slides" on public.hero_slides;
drop policy if exists "Admin manage hero_slides" on public.hero_slides;
create policy "Public read hero_slides" on public.hero_slides for select using (true);
create policy "Admin manage hero_slides" on public.hero_slides for all using (public.is_admin()) with check (public.is_admin());

alter table public.categories enable row level security;
drop policy if exists "Allow public read categories" on public.categories;
drop policy if exists "Allow all operations for categories" on public.categories;
drop policy if exists "Public read categories" on public.categories;
drop policy if exists "Admin manage categories" on public.categories;
create policy "Public read categories" on public.categories for select using (true);
create policy "Admin manage categories" on public.categories for all using (public.is_admin()) with check (public.is_admin());

alter table public.magazine_articles enable row level security;
drop policy if exists "Allow all operations for magazine_articles" on public.magazine_articles;
drop policy if exists "Public read magazine_articles" on public.magazine_articles;
drop policy if exists "Admin manage magazine_articles" on public.magazine_articles;
create policy "Public read magazine_articles" on public.magazine_articles for select using (true);
create policy "Admin manage magazine_articles" on public.magazine_articles for all using (public.is_admin()) with check (public.is_admin());

-- 4.4 STORE COLLECTIONS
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

-- 4.5 INTERACTIONS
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

-- 4.6 PRODUCT REVIEWS (Public read goes through public_product_reviews view without user_email)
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

-- 4.7 CONTACT MESSAGES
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

-- 4.8 CHAT SETTINGS & CHAT MESSAGES
alter table public.chat_settings enable row level security;
drop policy if exists "Allow all operations for chat_settings" on public.chat_settings;
drop policy if exists "Public read chat_settings" on public.chat_settings;
drop policy if exists "Admin manage chat_settings" on public.chat_settings;
create policy "Public read chat_settings" on public.chat_settings for select using (true);
create policy "Admin manage chat_settings" on public.chat_settings for all using (public.is_admin()) with check (public.is_admin());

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

-- 4.9 CART ITEMS, ORDERS & ORDER ITEMS
alter table public.cart_items enable row level security;
drop policy if exists "Allow all operations for cart_items" on public.cart_items;
drop policy if exists "Owner or admin manage cart_items" on public.cart_items;
create policy "Owner or admin manage cart_items" on public.cart_items
  for all using (public.is_admin() or user_id = auth.uid()::text)
  with check (public.is_admin() or user_id = auth.uid()::text);

alter table public.orders enable row level security;
drop policy if exists "Allow all operations for orders" on public.orders;
drop policy if exists "Owner or admin read orders" on public.orders;
drop policy if exists "Authenticated or guest create own orders" on public.orders;
drop policy if exists "Admin update or delete orders" on public.orders;
create policy "Owner or admin read orders" on public.orders
  for select using (public.is_admin() or user_id = auth.uid()::text);
create policy "Authenticated or guest create own orders" on public.orders
  for insert with check (public.is_admin() or user_id = auth.uid()::text or user_id is null);
create policy "Admin update or delete orders" on public.orders
  for update using (public.is_admin()) with check (public.is_admin());

alter table public.order_items enable row level security;
drop policy if exists "Allow all operations for order_items" on public.order_items;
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

-- 4.10 EXHIBITIONS, DECOR CALIBRATIONS & SERVER LOGS
alter table public.virtual_exhibitions enable row level security;
drop policy if exists "Allow all operations for virtual_exhibitions" on public.virtual_exhibitions;
drop policy if exists "Public read virtual_exhibitions" on public.virtual_exhibitions;
drop policy if exists "Owner or admin manage virtual_exhibitions" on public.virtual_exhibitions;
create policy "Public read virtual_exhibitions" on public.virtual_exhibitions for select using (true);
create policy "Owner or admin manage virtual_exhibitions" on public.virtual_exhibitions
  for all using (public.is_admin() or owner_user_id = auth.uid()::text)
  with check (public.is_admin() or owner_user_id = auth.uid()::text);

alter table public.decor_scene_calibrations enable row level security;
drop policy if exists "Allow all operations for decor_scene_calibrations" on public.decor_scene_calibrations;
drop policy if exists "Public read decor_scene_calibrations" on public.decor_scene_calibrations;
drop policy if exists "Admin manage decor_scene_calibrations" on public.decor_scene_calibrations;
create policy "Public read decor_scene_calibrations" on public.decor_scene_calibrations for select using (true);
create policy "Admin manage decor_scene_calibrations" on public.decor_scene_calibrations
  for all using (public.is_admin()) with check (public.is_admin());

alter table public.server_logs enable row level security;
drop policy if exists "Allow all operations for server_logs" on public.server_logs;
drop policy if exists "Admin only server_logs" on public.server_logs;
create policy "Admin only server_logs" on public.server_logs
  for all using (public.is_admin()) with check (public.is_admin());

-- 4.11 STORAGE BUCKET (PRODUCTS)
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
