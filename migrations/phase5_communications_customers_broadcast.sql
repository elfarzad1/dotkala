-- Phase 5 Migration: Per-Seller Direct Chat Permission, Customer Ban Reason & Admin Broadcasts
-- Idempotent migration script safe to run multiple times in Supabase SQL Editor.

-- 1) Per-seller direct chat permission & optional ban reason on users
alter table if exists public.users
  add column if not exists allow_direct_chat boolean not null default false,
  add column if not exists ban_reason text;

-- 2) Broadcast support on chat_messages
alter table if exists public.chat_messages
  add column if not exists broadcast_scope text,
  add column if not exists broadcast_title text;

alter table if exists public.chat_messages
  drop constraint if exists chat_messages_broadcast_scope_check;

alter table if exists public.chat_messages
  add constraint chat_messages_broadcast_scope_check
  check (broadcast_scope is null or broadcast_scope in ('sellers', 'customers', 'all'));

create index if not exists idx_chat_messages_broadcast_scope on public.chat_messages(broadcast_scope);
