import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('venture mentorship schema records founders, assigned mentors and sessions with RLS', async () => {
 const sql=await read('supabase/migrations/20261222190000_braverton_ecosystem_foundations.sql');
 assert.match(sql,/create table if not exists public\.venture_mentorship_requests/);
 assert.match(sql,/create table if not exists public\.venture_mentorship_sessions/);
 assert.match(sql,/alter table public\.venture_mentorship_requests enable row level security/);
 assert.match(sql,/auth\.uid\(\) = founder_id or auth\.uid\(\) = mentor_id/);
});

test('founders can request mentorship and only owners can assign mentors or schedule sessions', async()=>{
 const [founder,owner]=await Promise.all([read('app/api/ventures/mentorship/route.ts'),read('app/api/company/mentorship/route.ts')]);
 assert.match(founder,/getProfile\(req\)/);assert.match(founder,/enforceUserRateLimit/);assert.match(founder,/desired_outcome/);
 assert.match(owner,/requireOwner\(req\)/);assert.match(owner,/auth\.admin\.listUsers/);assert.match(owner,/action === 'schedule'/);
 assert.match(owner,/duration < 15 \|\| duration > 240/);
});

test('founder and company mentorship workspaces are linked from division pages',async()=>{
 const [founder,owner,venture,operations]=await Promise.all([read('app/ventures/mentorship/page.tsx'),read('app/company/mentorship/page.tsx'),read('app/ventures/page.tsx'),read('app/company/reviews/page.tsx')]);
 assert.match(founder,/Submit mentorship request/);assert.match(founder,/Scheduled sessions/);
 assert.match(owner,/Assign mentor/);assert.match(owner,/Schedule session/);
 assert.match(venture,/ventures\/mentorship/);assert.match(operations,/company\/mentorship/);
});

test('founders can cancel sessions while only assigned mentors can complete them',async()=>{
 const route=await read('app/api/ventures/mentorship/sessions/route.ts');
 const page=await read('app/ventures/mentorship/page.tsx');
 assert.match(route,/request\.founder_id !== auth\.user\.id && request\.mentor_id !== auth\.user\.id/);
 assert.match(route,/status === 'completed' && !isMentor/);
 assert.match(route,/mentor_notes/);
 assert.match(page,/Complete session/);
 assert.match(page,/Cancel session/);
});
