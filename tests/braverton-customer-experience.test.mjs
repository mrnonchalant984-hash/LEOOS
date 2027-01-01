import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('services page explains customer benefits and routes each action to an existing destination', async () => {
  const page = await read('app/services/page.tsx');
  for (const route of ['/app', '/studio', '/app?intent=projects', '/integrations', '/pricing', '/templates']) {
    assert.ok(page.includes(`href: '${route}'`) || page.includes(`href="${route}"`), `missing customer destination ${route}`);
  }
  assert.match(page, /Tell Bram your idea/);
  assert.match(page, /Preview first\. Publish when you are ready/);
  assert.doesNotMatch(page, /Not available yet|Coming soon|API orchestration|runtime infrastructure|repository synchronization|server-side rendering/i);
});

test('homepage accepts large project briefs and uses plain-language product copy', async () => {
  const landing = await read('components/BravertonLandingExperience.tsx');
  const metadata = await read('app/page.tsx');
  assert.match(landing, /maxLength=\{79990\}/);
  assert.match(landing, /large project briefs welcome/);
  assert.match(landing, /Your AI building partner/);
  assert.doesNotMatch(landing, /5,000\+ builders/);
  assert.doesNotMatch(landing, /Interactive approval and resume are not available yet/);
  assert.match(landing, /sessionStorage\.setItem\("braverton:initial-prompt"/);
  assert.match(landing, /promptHandoffError/);
  assert.match(landing, /Your browser blocked temporary storage/);
  assert.match(landing, /if \(brief.length <= 4000\) router\.push\("\/app\?prompt=/);
  const widget = await read('components/LEOWidget.tsx');
  assert.match(widget, /sessionStorage\.getItem\("braverton:initial-prompt"/);
  assert.match(widget, /initialPrompt\.slice\(0, 80000\)/);
  const alternateHero = await read('components/LeonardXEditorialHero.tsx');
  assert.match(alternateHero, /sessionStorage\.setItem\("braverton:initial-prompt"/);
  assert.match(metadata, /Braverton \| AI Software Workspace/);
  assert.doesNotMatch(metadata, /DeveloperApplication/);
});

test('customer integration errors explain real setup blockers instead of claiming features are coming soon', async () => {
  const integrations = await read('components/CustomerConnectionsManager.tsx');
  assert.doesNotMatch(integrations, /This connection is coming soon/);
  assert.match(integrations, /This connection is not available yet/);
  assert.match(integrations, /GitHub App connection is not available yet/);
});

test('plugin registry distinguishes a listed manifest from an activated plugin', async () => {
  const page = await read('app/plugins/page.tsx');
  assert.match(page, /Manifest listed · metadata only/);
  assert.doesNotMatch(page, /Enabled · metadata only/);
  assert.match(page, /No plugin was activated by this screen/);
});

test('unsupported payment and messaging providers are not advertised as coming soon', async () => {
  const status = await read('components/IntegrationStatusCenter.tsx');
  const registry = await read('lib/integration-status.ts');
  assert.match(status, /not_supported: 'Not supported'/);
  assert.doesNotMatch(status, /coming_soon|Coming soon/);
  assert.match(registry, /state: 'not_supported'/);
  assert.match(registry, /not supported in the current Braverton release/);
});

test('MCP connection errors identify setup blockers without false coming-soon claims', async () => {
  const manager = await read('components/McpConnectionManager.tsx');
  assert.doesNotMatch(manager, /This connection is coming soon/);
  assert.match(manager, /No connection was created/);
  assert.match(manager, /This connection is not available yet/);
});

test('the chat route keeps the complete current instruction and summarizes older conversation', async () => {
  const route = await read('app/api/chat/route.ts');
  assert.ok(route.includes('buildBramConversationContext(providerHistory, message, conversationSummary, { model: selectedModel })'));
  const contextManager = await read('lib/bram/context-manager.ts');
  assert.ok(contextManager.includes('const RECENT_TURNS = 15'));
  assert.ok(route.includes('conversation_summary'));
  assert.match(route, /conversationContext\.currentMessage/);
  assert.match(route, /MAX_BRAM_MESSAGE_CHARS/);
  assert.doesNotMatch(route, /That took a bit too much detail at once/);
});

test('Bram enforces planning before source persistence and resumes the next required tool', async () => {
  const route = await read('app/api/chat/route.ts');
  const provider = await read('lib/ai/provider-registry.ts');
  assert.match(route, /requiredToolSequence: \[/);
  assert.match(route, /'save_project_files', 'get_project_preview_status'/);
  assert.match(route, /report_execution_plan/);
  assert.match(route, /save_project_files/);
  assert.match(provider, /request\.requiredToolSequence/);
  assert.match(provider, /nextRequiredToolName\(\)/);
  assert.match(provider, /missingRequiredTool/);
});

test('Gemini output continuation is bounded and does not replay tools', async () => {
  const provider = await read('lib/ai/provider-registry.ts');
  assert.match(provider, /while \(continuationFinishReason === 'MAX_TOKENS' && continuationCount < 3/);
  assert.match(provider, /Preserve all requirements and finish the remaining work/);
  const continuationStart = provider.indexOf('while (continuationFinishReason');
  const continuationEnd = provider.indexOf('if (!calls.length)', continuationStart);
  assert.ok(continuationStart >= 0 && continuationEnd > continuationStart);
  assert.doesNotMatch(provider.slice(continuationStart, continuationEnd), /functionDeclarations/);
});


test('public pages have no unfinished photo, screenshot, video or copy slots', async () => {
  const [about, pricing, landing, docs] = await Promise.all([
    read('app/about/page.tsx'),
    read('app/pricing/page.tsx'),
    read('components/BravertonLandingExperience.tsx'),
    read('lib/docs-content.ts'),
  ]);
  for (const [name, content] of [['About', about], ['Pricing', pricing], ['Homepage', landing], ['Documentation', docs]]) {
    assert.equal(content.includes('[PLACEHOLDER:'), false, name + ' contains a placeholder');
    assert.equal(content.includes('[ADD REAL'), false, name + ' contains a media placeholder');
    assert.equal(content.includes('[ADD APPROVED'), false, name + ' contains a testimonial placeholder');
  }
  assert.equal(landing.includes('ADD PRODUCT DEMO VIDEO'), false);
  assert.equal(landing.includes('ADD FOUNDER PHOTO'), false);
  assert.equal(landing.includes('ADD REAL WORKSPACE SCREENSHOT'), false);
});

test('public social proof counts registered profiles instead of active users', async () => {
  const metric = await read('app/api/public/metrics/route.ts');
  const social = await read('components/BravertonSocialProof.tsx');
  assert.ok(metric.includes(".from('profiles')"));
  assert.ok(metric.includes("count: 'exact', head: true"));
  assert.ok(metric.includes('registeredUsers: count'));
  assert.ok(social.includes('Registered users'));
  assert.ok(social.includes('data.registeredUsers'));
  assert.equal(social.includes('Active builders'), false);
  assert.equal(social.includes('activeUsers'), false);
  assert.equal(social.includes('last 30 days'), false);
});
