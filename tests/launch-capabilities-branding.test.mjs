import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('homepage presents core Braverton capabilities instead of one-off AI service upsells', async () => {
  const [home, services, siteData] = await Promise.all([
    read('../app/page.tsx'),
    read('../app/services/page.tsx'),
    read('../data/site.ts'),
  ]);
  assert.match(home, /Platform capabilities/);
  assert.match(home, /Voice chat/);
  assert.match(home, /AI images and mockups/);
  assert.match(home, /Code review/);
  assert.match(home, /MCP and integrations/);
  assert.match(home, /Instant browser preview/);
  assert.match(home, /Browser testing/);
  assert.match(home, /Project workspaces and history/);
  assert.match(home, /Automations and agents/);
  assert.match(services, /not separate one-off services to purchase/);
  assert.doesNotMatch(home, /Explore AI Mockup|Request Code Review/);
  assert.doesNotMatch(siteData, /name:'AI Mockup'|name:'Code Review'/);
});

test('landing page distinguishes framework generation from actual preview and execution support', async () => {
  const home = await read('../app/page.tsx');
  assert.match(home, /Frameworks & project types/);
  for (const framework of ['HTML \/ CSS', 'React', 'Next.js', 'Vue', 'Svelte', 'Python', 'Expo']) {
    assert.match(home, new RegExp(framework));
  }
  assert.match(home, /Instant preview, full builds and native execution are different capabilities/);
});

test('integration cards use provider brand marks without claiming logos mean connected accounts', async () => {
  const [integrations, home] = await Promise.all([
    read('../app/integrations/page.tsx'),
    read('../app/page.tsx'),
  ]);
  for (const provider of ['supabase', 'github', 'vercel', 'cloudflare', 'paystack']) {
    assert.ok(integrations.includes(provider) || home.includes(provider), provider + ' brand mark should be listed');
  }
  assert.match(integrations, /cdn\.simpleicons\.org/);
  assert.match(integrations, /do not mean an account is connected/);
  assert.match(integrations, /CustomerConnectionsManager/);
  assert.match(integrations, /McpConnectionManager/);
});

test('public metadata and account-facing copy use Braverton and Bram names', async () => {
  const paths = [
    '../app/tutorials/layout.tsx',
    '../app/resources/layout.tsx',
    '../app/wall-of-love/page.tsx',
    '../app/refund-policy/layout.tsx',
    '../app/donate/page.tsx',
    '../app/leocode-early-access/page.tsx',
    '../app/api/chat/stream/route.ts',
    '../app/api/chat/documents/route.ts',
    '../components/McpConnectionManager.tsx',
    '../app/workforce/page.tsx',
    '../app/workforce/layout.tsx',
    '../app/meeting-room/page.tsx',
    '../app/meeting-room/layout.tsx',
    '../app/auth/mfa/page.tsx',
    '../app/audit/page.tsx',
    '../app/donate/success/page.tsx',
    '../app/api/mcp/oauth/consent/route.ts',
    '../app/api/v1/projects/route.ts',
    '../app/api/v2/projects/route.ts',
    '../app/api/leocode/agent/v1/chat/completions/route.ts',
    '../app/api/leocode/agent/v1/models/route.ts',
    '../app/api/leocode-early-access/redeem/route.ts',
  ];
  const contents = await Promise.all(paths.map(read));
  const publicCopy = contents.join('\n');
  assert.doesNotMatch(publicCopy, /LeonardX Tutorials|LeonardX Client Experiences|Support LeonardX|Sign in to LeonardX|streamed Leo chat|Leo Chat document/);
  assert.match(publicCopy, /Braverton Tutorials/);
  assert.match(publicCopy, /Braverton account/);
  assert.match(publicCopy, /Bram chat/);
  assert.match(publicCopy, /Braverton workspace/);
  assert.match(publicCopy, /BRAVERTON WEBSITE AUDIT/);
  assert.match(publicCopy, /Braverton account/);
});
