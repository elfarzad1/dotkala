-- Phase 8: Mobile OTP Authentication Infrastructure & Anti-SMS-Bombing Challenge Store
-- Idempotent migration: safe to run on Supabase SQL Editor and standard PostgreSQL.

-- 1. Allow phone-only users (empty/nullable email) and track verified mobile numbers on public.users
alter table if exists public.users alter column email drop not null;
alter table if exists public.users add column if not exists phone_verified boolean not null default false;
alter table if exists public.users add column if not exists phone_verified_at bigint;

-- Normalize blank phone numbers to NULL before adding partial unique index
update public.users
set phone_number = null
where phone_number is not null and btrim(phone_number) = '';

create unique index if not exists idx_users_phone_number_unique
  on public.users(phone_number)
  where phone_number is not null and btrim(phone_number) <> '';

-- 2. Strictly server-only OTP challenges table (stores salted SHA-256 hash, never plaintext code)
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

create index if not exists idx_otp_challenges_phone_created
  on public.otp_challenges(phone_e164, created_at desc);

create index if not exists idx_otp_challenges_expires
  on public.otp_challenges(expires_at);

alter table public.otp_challenges enable row level security;

-- Lock down otp_challenges completely from browser anon/authenticated roles (backend service_role only)
drop policy if exists "Deny all client access to otp_challenges" on public.otp_challenges;
revoke all on public.otp_challenges from anon, authenticated;

-- 3. Update auth.users -> public.users sync trigger so phone-registered accounts never fail on null email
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
