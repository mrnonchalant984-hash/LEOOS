-- Bram Memory Intelligence: explicit per-account opt-in and account-wide conversation history.
-- Existing memories and chat rows are preserved; no data is deleted or rewritten.
alter table public.profiles
  add column if not exists memory_auto_capture_enabled boolean not null default false;

create index if not exists idx_chats_v2_user_updated
  on public.chats_v2(user_id, updated_at desc);

comment on column public.profiles.memory_auto_capture_enabled is
  'Whether the account has explicitly opted in to durable memory extraction from text and voice conversations.';
