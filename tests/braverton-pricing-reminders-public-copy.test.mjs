import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('Team is priced at ₦49,000 and prepaid totals derive from monthly pricing', async () => {
  const [pricing, page] = await Promise.all([
    read('../lib/pricing.ts'),
    read('../app/pricing/page.tsx'),
  ]);
  assert.match(pricing, /monthlyPriceNgn: 49_000/);
  assert.match(pricing, /quarterly: Math\\.round\\(monthly \\* 3 \\* 0\\.95\\)/);
  assert.match(pricing, /yearly: monthly \* 10/);
  assert.match(pricing, /team-projects/);
  assert.match(pricing, /team-roles/);
  assert.match(pricing, /seats: 5/);
  assert.match(page, /const recommended = publicKey === "pro"/);
});

test('prepaid plan expiry emails are scheduled, branded, and idempotent', async () => {
  const [route, migration, vercel] = await Promise.all([
    read('../app/api/cron/subscription-renewal-reminders/route.ts'),
    read('../supabase/migrations/20261210170000_subscription_plan_reminders.sql'),
    read('../vercel.json'),
  ]);
  assert.match(route, /RESEND_API_KEY/);
  assert.match(route, /CONTACT_FROM_EMAIL/);
  assert.match(route, /Idempotency-Key/);
  assert.match(route, /subscription_reminder_deliveries/);
  assert.match(route, /Your Braverton plan expires in 7 days/);
  assert.match(route, /Your Braverton plan expires tomorrow/);
  assert.match(route, /Your Braverton plan access ends today/);
  assert.match(route, /Renew now/);
  assert.match(route, /new URL\('\/pricing'/);
  assert.match(route, /getPlanDisplayName/);
  assert.match(migration, /unique \(subscription_id, expiry_at, reminder_days_before\)/i);
  assert.match(migration, /expiry_at timestamptz not null/i);
  assert.match(migration, /enable row level security/i);
  assert.match(vercel, /\/api\/cron\/subscription-renewal-reminders/);
});

test('dashboard warns paid users within seven days of prepaid expiry', async () => {
  const dashboard = await read('../app/dashboard/page.tsx');
  assert.match(dashboard, /renewalDaysRemaining <= 7/);
  assert.match(dashboard, /Plans are prepaid and do not renew automatically/);
  assert.match(dashboard, /href="\/pricing"/);
  assert.match(dashboard, />Renew now</);
});

test('integration and status pages hide setup diagnostics from non-admin visitors', async () => {
  const [integrations, connections, oauth, github, mcp, status, plugins] = await Promise.all([
    read('../app/integrations/page.tsx'),
    read('../components/CustomerConnectionsManager.tsx'),
    read('../app/api/integrations/oauth/start/route.ts'),
    read('../app/api/integrations/github-app/start/route.ts'),
    read('../components/McpConnectionManager.tsx'),
    read('../app/status/page.tsx'),
    read('../app/plugins/page.tsx'),
  ]);
  assert.match(integrations, /showTechnicalDetails/);
  assert.match(connections, /This connection is not available yet/);
  assert.match(connections, /showTechnicalDetails \|\|/);
  assert.doesNotMatch(connections, /Disconnecting removes LeonardX/);
  assert.match(oauth, /showTechnicalDetails \?/);
  assert.match(github, /showTechnicalDetails \?/);
  assert.match(mcp, /mcpErrorMessage/);
  assert.match(await read('../app/api/integrations/connections/route.ts'), /console\.error\('\[integrations\]/);
  assert.match(await read('../app/api/mcp/servers/route.ts'), /console\.error\('\[mcp\]/);
  assert.match(status, /Service status is monitored by Braverton operations/);
  assert.match(plugins, /Plugin listings could not be loaded/);
});

test('visible product copy uses Braverton and Bram while preserving internal identifiers', async () => {
  const paths = [
    '../components/CustomerConnectionsManager.tsx',
    '../components/IntegrationStudio.tsx',
    '../components/ResourceExplorer.tsx',
    '../components/TutorialExplorer.tsx',
    '../components/WebhooksPanel.tsx',
    '../app/offline/page.tsx',
    '../app/payment/website/page.tsx',
    '../app/payment/hosting-renewal/page.tsx',
    '../app/dashboard/websites/[id]/page.tsx',
    '../app/api/dashboard/route.ts',
    '../app/api/chat/images/route.ts',
    '../app/api/offline/chat/route.ts',
    '../app/api/payment/website/initialize/route.ts',
    '../app/api/build-deploy/route.ts',
    '../app/docs/page.tsx',
    '../app/templates/page.tsx',
    '../app/leocode-early-access/page.tsx',
    '../app/offline/chat/page.tsx',
    '../app/resources/page.tsx',
    '../app/developers/agents/page.tsx',
    '../components/WorkspaceArtifacts.tsx',
    '../components/PricingPlans.tsx',
    '../app/privacy/page.tsx',
    '../app/admin/agents/page.tsx',
    '../app/getting-started/page.tsx',
    '../components/developers/AgentStudio.tsx',
    '../components/WorkspaceCustomize.tsx',
    '../components/BuildProgressVisualizer.tsx',
    '../components/skills/SkillManager.tsx',
    '../app/workforce/monitoring/page.tsx',
    '../app/api/voice/route.ts',
    '../app/api/chat/stream/route.ts',
    '../app/api/realtime/turn/route.ts',
    '../app/api/observability/route.ts',
    '../app/api/chat/documents/route.ts',
    '../app/api/remote/pairings/claim/route.ts',
    '../app/api/realtime/session/route.ts',
    '../app/api/realtime/socket/route.ts',
    '../app/admin/leo/training/page.tsx',
  ];
  const sources = await Promise.all(paths.map(read));
  const combined = sources.join('\n');
  for (const oldCopy of [
    'Disconnecting removes LeonardX',
    'Disconnect this integration from LeonardX',
    'Explore real LeonardX contracts',
    'Back to Leo chat',
    'LEO OS PROJECT BUILDER',
    'Thank you for trusting LEO OS.',
    'Used Leo',
    'Sign in to attach images to Leo Chat.',
    'Leo Local Chat',
    'LeonardX app running locally',
    'Leo Ultra and Agency Leo',
    'Use Leo as the intelligence and execution layer.',
    'Leo can adapt the structure',
    'building with Leo',
    'when Leo runs the agent',
    'saved by Leo',
    'Open Leo',
    'Leo used ${x.feature}',
    'Leo conversation history is temporarily unavailable.',
    'same Leo account',
    'Leo Live Voice',
    'Reconnect to Leo.',
    'Train Leo',
    'Leo Testing Lab',
  ]) assert.ok(!combined.includes(oldCopy), `stale user-facing brand copy: ${oldCopy}`);
  const buildDeploy = sources[paths.indexOf('../app/api/build-deploy/route.ts')];
  assert.match(buildDeploy, /x-leonardx-build-worker/);
});

// Keep the latest public-copy and renewal-reminder changes covered by this PR's CI run.
