import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('homepage uses the colorful, motion-led Braverton landing experience', async () => {
  const [home, experience] = await Promise.all([
    read('../app/page.tsx'),
    read('../components/BravertonLandingExperience.tsx'),
  ]);
  assert.match(home, /BravertonLandingExperience/);
  assert.match(experience, /from-cyan-200 via-blue-300 to-fuchsia-300/);
  assert.match(experience, /One idea\./);
  assert.match(experience, /Every step connected/);
  assert.doesNotMatch(experience, /Illustrative interface/);\n  assert.match(experience, /Product interface preview/);
  assert.match(experience, /Your AI building partner/);
  assert.match(experience, /Browser checks with Bram/);
  assert.match(experience, /Browser checks are limited to public pages/);
});

test('homepage presents specialist roles and evidence-based browser checks', async () => {
  const experience = await read('../components/BravertonLandingExperience.tsx');
  for (const role of ['Bram', 'Project Planner', 'Builder', 'Research', 'Quality Check', 'Testing', 'Safety Checks', 'Publishing Support']) {
    assert.ok(experience.includes(role), role + ' should be represented');
  }
  assert.match(experience, /Check page titles, text and key page elements/);
  assert.match(experience, /Share screenshots and a clear summary/);
  assert.match(experience, /sensitive actions/i);
});

test('framework cards are driven by the real support registry and distinguish source-only stacks', async () => {
  const [experience, frameworkSupport] = await Promise.all([
    read('../components/BravertonLandingExperience.tsx'),
    read('../lib/builders/framework-support.ts'),
  ]);
  assert.match(experience, /FRAMEWORK_SUPPORT\.filter[\s\S]*?\.map/);
  assert.match(experience, /frameworkBadge\(framework\.runtimeMode\)/);
  assert.match(frameworkSupport, /Source generation/);
  assert.match(frameworkSupport, /source_generation_only/);
  assert.match(frameworkSupport, /Python \/ FastAPI/);
  assert.match(frameworkSupport, /PHP \/ Laravel/);
  assert.match(frameworkSupport, /Java \/ Spring Boot/);
});

test('integration cards use provider identity without claiming logos mean connected accounts', async () => {
  const [integrations, experience] = await Promise.all([
    read('../app/integrations/page.tsx'),
    read('../components/BravertonLandingExperience.tsx'),
  ]);
  for (const provider of ['supabase', 'github', 'vercel', 'cloudflare', 'paystack']) {
    assert.ok(integrations.toLowerCase().includes(provider) || experience.toLowerCase().includes(provider), provider + ' should be listed');
  }
  assert.match(integrations, /does not mean your account is already linked/);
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
});
