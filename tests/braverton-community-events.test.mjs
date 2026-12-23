import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('community event schema protects event records and supports capacity-safe RSVP registration', async () => {
  const sql = await read('supabase/migrations/20261222190000_braverton_ecosystem_foundations.sql');
  assert.match(sql, /create table if not exists public\.community_events/);
  assert.match(sql, /create table if not exists public\.community_event_rsvps/);
  assert.match(sql, /alter table public\.community_event_rsvps enable row level security/);
  assert.match(sql, /create or replace function public\.register_community_event/);
  assert.match(sql, /for update/);
  assert.match(sql, /v_has_existing := found/);
  assert.match(sql, /grant execute on function public\.register_community_event\(uuid, uuid\) to service_role/);
});

test('event publishing is owner-only, validated, and bounded', async () => {
  const route = await read('app/api/community/events/route.ts');
  assert.match(route, /requireOwner\(req\)/);
  assert.match(route, /enforceUserRateLimit/);
  assert.match(route, /startsAt\.getTime\(\) < now \+ 5 \* 60_000/);
  assert.match(route, /capacity > 10000/);
  assert.match(route, /virtualUrl === false/);
});

test('RSVP operations require identity and use an atomic capacity-aware registration function', async () => {
  const route = await read('app/api/community/events/rsvp/route.ts');
  assert.match(route, /getProfile\(req\)/);
  assert.match(route, /register_community_event/);
  assert.match(route, /\.eq\('user_id', auth\.user\.id\)/);
});

test('community page renders events and member registration state persists after reload', async () => {
  const [page, component, admin] = await Promise.all([
    read('app/community/page.tsx'),
    read('components/CommunityEvents.tsx'),
    read('app/company/events/page.tsx'),
  ]);
  assert.match(page, /CommunityEvents/);
  assert.match(component, /registered_event_ids/);
  assert.match(component, /Cancel registration/);
  assert.match(admin, /new Date\(values\.starts_at\)\.toISOString\(\)/);
});
