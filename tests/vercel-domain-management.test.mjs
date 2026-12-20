import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('Vercel domain inspection exposes project domains, DNS guidance and SSL readiness', async () => {
  const route = await read('app/api/integrations/[provider]/[action]/route.ts');
  const tools = await read('lib/ai/tool-orchestrator.ts');
  for (const action of ['project-domains', 'domain-readiness', 'dns-records']) {
    assert.ok(route.includes(`action === '${action}'`), `missing Vercel read action: ${action}`);
  }
  assert.match(route, /isIP\(value\) === 0/);
  assert.match(route, /recommended_cname/);
  assert.match(route, /recommended_ipv4/);
  assert.match(route, /ready_for_automatic_issuance/);
  assert.match(tools, /vercel_domain_readiness/);
  assert.match(tools, /vercel_project_domains/);
  assert.match(tools, /vercel_dns_records/);
});

test('domain attachment, verification and additive DNS writes require exact approval', async () => {
  const route = await read('app/api/integrations/[provider]/[action]/route.ts');
  const tools = await read('lib/ai/tool-orchestrator.ts');
  for (const action of ['add-project-domain', 'verify-project-domain', 'create-dns-record']) {
    assert.ok(route.includes(`action === '${action}'`), `missing Vercel write action: ${action}`);
    assert.ok(route.includes(`'vercel:${action}'`), `missing approval gate: ${action}`);
  }
  assert.match(route, /body\.confirm !== true/);
  assert.match(route, /new Set\(\['A', 'CNAME', 'TXT'\]\)/);
  assert.match(route, /conflicting DNS record already exists/);
  assert.match(tools, /vercel_add_project_domain/);
  assert.match(tools, /vercel_verify_project_domain/);
  assert.match(tools, /vercel_create_dns_record/);
  assert.match(tools, /const writeKinds = \[[^;]*vercel_add_project_domain/);
  assert.match(tools, /Never changes or deletes existing records/);
});

test('Bram routes domain operations through the explicit platform approval workflow', async () => {
  const chat = await read('app/api/chat/route.ts');
  const tools = await read('lib/ai/tool-orchestrator.ts');
  assert.match(chat, /domains\?/);
  assert.match(chat, /dns/);
  assert.match(chat, /platformApprovalFollowUp/);
  assert.match(tools, /vercel_add_project_domain/);
  assert.match(tools, /vercel_create_dns_record/);
  assert.match(tools, /allowPlatformWrites/);
  assert.doesNotMatch(tools, /vercel_buy_domain/);
});
