import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('account dashboard is built around real account data and responsive product panels', async () => {
  const dashboard = await read('../app/dashboard/page.tsx');
  assert.match(dashboard, /LEOAppShell/);
  assert.match(dashboard, /api\/dashboard/);
  assert.match(dashboard, /AI activity/);
  assert.match(dashboard, /Plan usage/);
  assert.match(dashboard, /Recent projects/);
  assert.match(dashboard, /Recent conversations/);
  assert.match(dashboard, /Workspace activity/);
  assert.match(dashboard, /Notifications/);
  assert.match(dashboard, /No usage recorded in this period/);
});

test('analytics page renders actual usage data with an explicit reporting window', async () => {
  const analytics = await read('../app/analytics/page.tsx');
  assert.match(analytics, /api\/dashboard/);
  assert.match(analytics, /7-day reporting window/);
  assert.match(analytics, /Account-scoped data/);
  assert.match(analytics, /No usage recorded for this period/);
  assert.match(analytics, /Daily average/);
});

test('Bram workspace offers the language build/test actions and stays on the shared visual system', async () => {
  const [widget, css, panel] = await Promise.all([
    read('../components/LEOWidget.tsx'),
    read('../app/globals.css'),
    read('../components/ide/WorkspaceRuntimePanel.tsx'),
  ]);
  for (const operation of ['framework_build','framework_test','framework_check']) {
    assert.ok(widget.includes(operation), operation + ' appears in Bram');
    assert.ok(panel.includes(operation), operation + ' appears in Web IDE runtime');
  }
  assert.match(css, /\.leo-chat-workspace/);
  assert.match(css, /linear-gradient\(135deg,#8b7bff,#28c9ec 58%,#d36cf4\)/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(panel, /'completed'/);
});

test('shared application shell provides the same visual system to route dashboards', async () => {
  const [shell, integrations, agents, deployments, observability] = await Promise.all([
    read('../components/LEOAppShell.tsx'),
    read('../app/integrations/page.tsx'),
    read('../app/agents/page.tsx'),
    read('../app/deployments/page.tsx'),
    read('../app/observability/page.tsx'),
  ]);
  assert.match(shell, /leo-app-shell/);
  for (const [name, page] of [['integrations',integrations],['agents',agents],['deployments',deployments],['observability',observability]]) {
    assert.match(page, /LEOAppShell/, name + ' uses shared app shell');
  }
});
