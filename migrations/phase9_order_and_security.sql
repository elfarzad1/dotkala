-- Apply after the existing schema. Review existing custom policies before deployment.
begin;
create or replace function public.prevent_user_privilege_escalation() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.role() = 'service_role' or public.is_admin() then return new; end if;
  if tg_op = 'INSERT' then
    new.role := case when new.role = 'seller' then 'seller' else 'visitor' end;
    new.is_suspended := false; new.ban_reason := null; new.upload_limit := 10;
    new.max_collections := 5; new.allow_direct_chat := false;
  else
    new.role := old.role; new.is_suspended := old.is_suspended; new.ban_reason := old.ban_reason;
    new.upload_limit := old.upload_limit; new.max_collections := old.max_collections;
    new.membership_expires_at := old.membership_expires_at; new.allow_direct_chat := old.allow_direct_chat;
  end if;
  return new;
end; $$;
create or replace function public.prevent_seller_self_approval() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.role() = 'service_role' or public.is_admin() then return new; end if;
  if tg_op = 'INSERT' then new.approved := false;
  elsif new.image_url is distinct from old.image_url then new.approved := false;
  else new.approved := old.approved; end if;
  return new;
end; $$;

drop policy if exists "Authenticated Update Products Bucket" on storage.objects;
create policy "Authenticated Update Products Bucket" on storage.objects for update
using (bucket_id = 'products' and (public.is_admin() or owner = auth.uid()))
with check (bucket_id = 'products' and (public.is_admin() or owner = auth.uid()));

drop policy if exists "Scoped insert chat_messages" on public.chat_messages;
create policy "Scoped insert chat_messages" on public.chat_messages for insert with check (
  public.is_admin() or (user_id = auth.uid()::text and sender_role = 'user' and broadcast_scope is null)
);
drop policy if exists "Scoped read chat_messages" on public.chat_messages;
create policy "Scoped read chat_messages" on public.chat_messages for select using (
  public.is_admin() or (broadcast_scope is null and (user_id = auth.uid()::text or seller_id = auth.uid()::text))
  or broadcast_scope = 'all'
  or (broadcast_scope = 'sellers' and public.is_active_seller())
  or (broadcast_scope = 'customers' and not public.is_active_seller())
);

create sequence if not exists public.order_invoice_seq;
create or replace function public.place_order(p_customer_name text, p_customer_phone text, p_shipping_address text, p_notes text, p_items jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id text := 'ord-' || gen_random_uuid()::text;
  v_invoice text := 'NPV-ORD-' || nextval('public.order_invoice_seq')::text;
  v_item jsonb; v_product public.products%rowtype; v_quantity integer; v_total numeric := 0;
  v_user text := auth.uid()::text;
begin
  if length(trim(coalesce(p_customer_name,''))) not between 1 and 200 or length(trim(coalesce(p_customer_phone,''))) not between 1 and 50 or length(trim(coalesce(p_shipping_address,''))) not between 1 and 2000 then
    raise exception 'اطلاعات ارسال نامعتبر است';
  end if;
  if v_user is not null and exists (select 1 from public.users where uid = v_user and is_suspended) then raise exception 'حساب کاربری مسدود است'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 100 then raise exception 'سبد خرید نامعتبر است'; end if;
  insert into public.orders(id,invoice_number,user_id,customer_name,customer_phone,shipping_address,notes,total_amount,status)
  values(v_id,v_invoice,v_user,trim(p_customer_name),trim(p_customer_phone),trim(p_shipping_address),left(coalesce(p_notes,''),1000),0,'submitted');
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_quantity := (v_item->>'quantity')::integer;
    if v_quantity is null or v_quantity not between 1 and 99 then raise exception '??سبد خرید نامعتبر است'; end if;
    select * into v_product from public.products where id = v_item->>'product_id' for share;
    if not found or not v_product.approved or v_product.stock_status <> 'in_stock' or v_product.price is null or v_product.price < 0
      or exists(select 1 from public.users where uid = v_product.seller_id and coalesce(is_suspended,false)) then
      raise exception 'کالا در دسترس نیست یا قیمت معتبر ندارد';
    end if;
    if v_item->>'expected_price' is null or (v_item->>'expected_price')::numeric <> v_product.price then
      raise exception 'قیمت کالا تغییر کرده است؛ سبد خرید را دوباره بررسی کنید';
    end if;
    v_total := v_total + v_product.price * v_quantity;
    insert into public.order_items(id,order_id,product_id,seller_id,product_title,quantity,unit_price)
    values ('item-' || gen_random_uuid()::text,v_id,v_product.id,v_product.seller_id,v_product.title_fa,v_quantity,v_product.price);
  end loop;
  update public.orders set total_amount = v_total where id = v_id;
  return jsonb_build_object('invoice_number',v_invoice,'total_amount',v_total);
end; $$;
revoke all on function public.place_order(text,text,text,text,jsonb) from public;
grant execute on function public.place_order(text,text,text,text,jsonb) to anon, authenticated;
drop policy if exists "Authenticated or guest create own orders" on public.orders;
drop policy if exists "Insert order_items for own order" on public.order_items;
commit;
