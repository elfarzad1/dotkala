-- Phase 1 Supabase Migration: Remove hardcoded admin emails from trigger & standardize upload_limit default to 10
-- Safe & idempotent: can be executed directly in Supabase SQL Editor.

-- 1) Ensure default upload_limit is 10 for all future users/sellers
alter table if exists public.users
  alter column upload_limit set default 10;

-- Optional: check current admin user(s) before/after running trigger update
-- select uid, email, role from public.users where lower(email) = 'elfarzad1@gmail.com';
-- If your admin account does not yet have role = 'admin', uncomment and run:
-- update public.users set role = 'admin' where lower(email) = 'elfarzad1@gmail.com';

-- 2) Update auth signup sync trigger so no email is hardcoded as admin in SQL
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.users (
    uid,
    email,
    display_name,
    role,
    favorites,
    created_at
  )
  values (
    new.id::text,
    new.email,
    coalesce(
      new.raw_user_meta_data->>'display_name',
      new.raw_user_meta_data->>'full_name',
      split_part(new.email, '@', 1)
    ),
    'visitor',
    '{}',
    (extract(epoch from now()) * 1000)::bigint
  )
  on conflict (uid) do update
  set email = excluded.email,
      display_name = coalesce(public.users.display_name, excluded.display_name);

  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
