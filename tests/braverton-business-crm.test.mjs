import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('business CRM creates pipeline records for sales and enterprise enquiries', async () => {
  const sql = await read('supabase/migrations/20261222190000_braverton_ecosystem_foundations.sql');
  assert.match(sql, /create table if not exists public\.business_leads/);
  assert.match(sql, /create_business_lead_from_enquiry/);
  assert.match(sql, /new\.category in \('sales','enterprise'\)/);
  assert.match(sql, /alter table public\.business_leads enable row level security/);
  assert.match(sql, /revoke all on public\.business_leads from anon, authenticated/);
});

test('CRM API is owner-only and validates pipeline, currency, value and probability', async () => {
  const route = await read('app/api/company/crm/route.ts');
  assert.match(route, /requireOwner\(req\)/);
  assert.match(route, /'new','qualified','proposal','negotiation','won','lost'/);
  assert.match(route, /estimated_value/);
  assert.match(route, /currency ~|\[A-Z\]\{3\}/);
  assert.match(route, /probability < 0 \|\| probability > 100/);
});

test('CRM workspace exposes pipeline filtering and editable lead records', async () => {
  const [page, operations] = await Promise.all([
    read('app/company/crm/page.tsx'),
    read('app/company/reviews/page.tsx'),
  ]);
  assert.match(page, /Sales and enterprise pipeline/);
  assert.match(page, /Save lead/);
  assert.match(page, /expected_close_date/);
  assert.match(operations, /href="\/company\/crm"/);
});
