-- Attach project workspaces to a Team organization. Membership rows already
-- include the owner, so the five-seat entitlement counts the owner as one seat.
alter table public.projects
  add column if not exists organization_id uuid references public.organizations(id) on delete set null;

create index if not exists projects_organization_created_idx
  on public.projects (organization_id, created_at desc)
  where organization_id is not null;
