-- Keep a safe, structured audit summary for real Bram GitHub tool calls.
-- Never store file contents, credentials, tokens, or provider request headers.
alter table public.bram_tool_events
  add column if not exists metadata jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'bram_tool_events_metadata_object'
      and conrelid = 'public.bram_tool_events'::regclass
  ) then
    alter table public.bram_tool_events
      add constraint bram_tool_events_metadata_object
      check (jsonb_typeof(metadata) = 'object') not valid;
  end if;
end $$;

alter table public.bram_tool_events
  validate constraint bram_tool_events_metadata_object;
