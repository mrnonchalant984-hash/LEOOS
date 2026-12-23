import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('research peer review schema constrains assignments, recommendations and scores', async () => {
  const sql = await read('supabase/migrations/20261222190000_braverton_ecosystem_foundations.sql');
  assert.match(sql, /create table if not exists public\.research_review_assignments/);
  assert.match(sql, /unique \(submission_id, reviewer_id\)/);
  assert.match(sql, /create table if not exists public\.research_peer_reviews/);
  assert.match(sql, /overall_score between 1 and 5/);
  assert.match(sql, /recommendation in \('accept','revise','reject'\)/);
  assert.match(sql, /alter table public\.research_peer_reviews enable row level security/);
});

test('reviewers can only load and submit their own active assignments', async () => {
  const route = await read('app/api/research/reviews/route.ts');
  assert.match(route, /\.eq\('reviewer_id', auth\.user\.id\)/);
  assert.match(route, /\.eq\('status', 'assigned'\)/);
  assert.match(route, /enforceUserRateLimit/);
  assert.match(route, /\.eq\('reviewer_id', auth\.user\.id\)/);
  assert.match(route, /review_text: reviewText/);
});

test('owner peer-review assignment verifies registered reviewer identity', async () => {
  const route = await read('app/api/company/research-reviews/route.ts');
  assert.match(route, /requireOwner\(req\)/);
  assert.match(route, /auth\.admin\.listUsers/);
  assert.match(route, /reviewer\.id === owner\.user\.id/);
  assert.match(route, /research_review_assignments/);
});

test('reviewer and owner workspaces are linked from research and company operations', async () => {
  const [reviewer, owner, research, operations] = await Promise.all([
    read('app/research/review/page.tsx'),
    read('app/company/research-reviews/page.tsx'),
    read('app/research/page.tsx'),
    read('app/company/reviews/page.tsx'),
  ]);
  assert.match(reviewer, /Submit peer review/);
  assert.match(owner, /Assign peer reviewer/);
  assert.match(research, /href="\/research\/review"/);
  assert.match(operations, /href="\/company\/research-reviews"/);
});
