import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('division intake schema keeps private submissions owner-scoped and server-written', async () => {
  const sql = await read('supabase/migrations/20261222190000_braverton_ecosystem_foundations.sql');
  for (const table of ['research_submissions', 'venture_applications', 'business_support_requests']) {
    assert.match(sql, new RegExp('create table if not exists public\\.' + table));
    assert.match(sql, new RegExp('alter table public\\.' + table + ' enable row level security'));
  }
  assert.match(sql, /grant select on public\.research_submissions, public\.venture_applications, public\.business_support_requests to authenticated/i);
  assert.match(sql, /grant all on public\.research_submissions, public\.venture_applications, public\.business_support_requests to service_role/i);
});

test('research, venture and business intake endpoints require identity, validate and rate-limit submissions', async () => {
  const routes = await Promise.all([
    read('app/api/research/submissions/route.ts'),
    read('app/api/ventures/applications/route.ts'),
    read('app/api/business/requests/route.ts'),
  ]);
  for (const route of routes) {
    assert.match(route, /getProfile\(req\)/);
    assert.match(route, /enforceUserRateLimit/);
    assert.match(route, /methodology|relationship_type|category/);
    assert.match(route, /}, 201\);/);
  }
});

test('owner review queue is protected and records decisions for all divisions', async () => {
  const route = await read('app/api/company/reviews/route.ts');
  assert.match(route, /requireOwner\(req\)/);
  for (const kind of ['research', 'ventures', 'community', 'business']) assert.ok(route.includes("kind === '" + kind + "'"));
  assert.match(route, /venture_application_id/);
  assert.match(route, /Cache-Control.*private, no-store/);
});

test('division intake UI shows account-owned submission status and is linked from public navigation', async () => {
  const [form, header, research] = await Promise.all([
    read('components/DivisionIntakeForm.tsx'),
    read('components/Header.tsx'),
    read('app/research/page.tsx'),
  ]);
  assert.match(form, /Your recent submissions/);
  assert.match(form, /fetch\(endpoint/);
  assert.match(header, /'\/ventures'/);
  assert.match(header, /'\/business'/);
  assert.match(header, /'\/research\/submit'/);
  assert.match(research, /href="\/research\/submit"/);
});

test('company metrics use major-unit payment amounts and exclude expired keys from active usage', async () => {
  const route = await read('app/api/company/metrics/route.ts');
  assert.match(route, /select\('amount,amount_kobo,currency,status,paid_at'\)/);
  assert.match(route, /currency === 'NGN' \? Number\(payment\.amount_kobo \|\| 0\) \/ 100 : Number\(payment\.amount \|\| 0\)/);
  assert.match(route, /expires_at/);
  assert.match(route, /current_period_end/);
  assert.match(route, /api_plan_payments/);
  assert.ok(route.includes("Number(payment.amount_minor || 0) / 100"));
  assert.match(route, /amount_kobo/);
});

test('community projects enter moderation before public publication', async () => {
  const [migration, route, reviews, board] = await Promise.all([
    read('supabase/migrations/20261222190000_braverton_ecosystem_foundations.sql'),
    read('app/api/community/projects/route.ts'),
    read('app/api/company/reviews/route.ts'),
    read('components/CommunityProjectBoard.tsx'),
  ]);
  assert.match(migration, /'draft','pending_review','published','archived'/);
  assert.match(route, /status: 'pending_review'/);
  assert.match(route, /pending_review/);
  assert.match(reviews, /kind === 'community_projects'/);
  assert.match(board, /Pending review/);
  assert.match(board, /submitted for moderation/);
});

test('owner review decisions persist reviewer identity, timestamps and internal notes', async () => {
  const [migration, route] = await Promise.all([
    read('supabase/migrations/20261222190000_braverton_ecosystem_foundations.sql'),
    read('app/api/company/reviews/route.ts'),
  ]);
  assert.match(migration, /alter table public\.community_contributions[\s\S]*reviewed_by/);
  assert.match(migration, /alter table public\.business_support_requests[\s\S]*reviewed_by/);
  assert.match(route, /reviewed_by: owner\.user\.id/);
  assert.match(route, /review_notes: notes/);
});

test('Braverton has a public AI and technology division page in navigation', async () => {
  const [page, header] = await Promise.all([read('app/ai/page.tsx'), read('components/Header.tsx')]);
  assert.match(page, /Braverton AI & Technology/);
  assert.match(page, /Responsible execution/);
  assert.match(page, /href="\/developers"/);
  assert.match(header, /\['AI & technology', '\/ai'\]/);
});

test('public company divisions are discoverable through the sitemap', async () => {
  const sitemap = await read('app/sitemap.ts');
  for (const path of ['/ai','/academy','/developers','/research','/community','/ventures','/business']) {
    assert.ok(sitemap.includes("path: '" + path + "'"), 'missing sitemap entry for ' + path);
  }
});

test('submitters can read review feedback on their own division records', async () => {
  const [research, ventures, business, form] = await Promise.all([
    read('app/api/research/submissions/route.ts'),
    read('app/api/ventures/applications/route.ts'),
    read('app/api/business/requests/route.ts'),
    read('components/DivisionIntakeForm.tsx'),
  ]);
  for (const route of [research, ventures, business]) assert.match(route, /review_notes/);
  assert.match(form, /Review feedback/);
});
