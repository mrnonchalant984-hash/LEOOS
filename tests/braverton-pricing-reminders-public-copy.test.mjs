import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('Team is priced at ₦49,000 and prepaid totals derive from monthly pricing', async () => {
  const [pricing, page] = await Promise.all([
    read('../lib/pricing.ts'),
    read('../app/pricing/page.tsx'),
  ]);
  assert.match(pricing, /team: 49_000/);
  assert.match(pricing, /quarterly: Math\.round\(\(monthly \* 285\) \/ 10_000\) \* 100/);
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
  assert.match(migration, /unique \(subscription_id, reminder_days_before\)/i);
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
  assert.match(connections, /This connection is coming soon\. Contact support to enable it\./);
  assert.match(connections, /showTechnicalDetails \?/);
  assert.doesNotMatch(connections, /Disconnecting removes LeonardX/);
  assert.match(oauth, /showTechnicalDetails \?/);
  assert.match(github, /showTechnicalDetails \?/);
  assert.match(mcp, /mcpErrorMessage/);
  assert.match(status, /Service availability is monitored separately/);
  assert.match(plugins, /plugin registry is temporarily unavailable/);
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
  ]) assert.ok(!combined.includes(oldCopy), `stale user-facing brand copy: ${oldCopy}`);
  const buildDeploy = sources.at(-1);
  assert.match(buildDeploy, /x-leonardx-build-worker/);
});
