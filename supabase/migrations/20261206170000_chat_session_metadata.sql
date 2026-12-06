alter table public.chats_v2
  add column if not exists session_metadata jsonb not null default '{}'::jsonb;

comment on column public.chats_v2.session_metadata is
  'Account-owned structured chat context such as the canonical project binding; never store provider secrets here.';
