import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const route = read('app/api/agents/website-insights/route.ts');
const google = read('lib/google.ts');
const orchestrator = read('lib/ai/tool-orchestrator.ts');
const manager = read('lib/agents/manager.ts');
const registry = read('lib/agents/registry.ts');
const chat = read('app/api/chat/route.ts');

test('Bram exposes owned-project SEO, Lighthouse and Search Console insights', () => {
  assert.match(registry, /'website_insights'/);
  assert.match(chat, /websiteInsightsWorkflow/);
  assert.match(chat, /allowWebsiteInsights: websiteInsightsWorkflow/);
  assert.match(manager, /bram_website_insights/);
  assert.match(manager, /allowWebsiteInsights/);
  assert.match(orchestrator, /name: 'bram_website_insights'/);
  assert.match(orchestrator, /seo_audit/);
  assert.match(orchestrator, /lighthouse/);
  assert.match(orchestrator, /search_console/);
  assert.match(orchestrator, /competitor_comparison/);
  assert.match(chat, /competitor/);
  assert.match(manager, /competitor/);
});

test('website insights enforce authentication, ownership, rate limits and safe public targets', () => {
  assert.match(route, /getProfile\(req\)/);
  assert.match(route, /enforceUserRateLimit/);
  assert.match(route, /website_projects/);
  assert.match(route, /owner_user_id/);
  assert.match(route, /isPublicHttpUrl/);
  assert.match(route, /isSearchConsoleProperty/);
  assert.match(route, /private, no-store/);
});

test('Bram supports historical Search Console keyword performance by date', () => {
  const google = read('lib/google.ts');
  assert.match(route, /'keyword_history'/);
  assert.match(route, /getSearchConsoleKeywordHistory\(siteUrl, startDate, endDate, query\)/);
  assert.match(route, /query\.length > 120/);
  assert.match(route, /RESTRICTED_QUERY_TOPIC\.test\(query\)/);
  assert.match(route, /report\.rows\.filter\(row => !RESTRICTED_QUERY_TOPIC\.test\(row\.key\)\)/);
  assert.match(google, /dimensions: \['date', 'query'\]/);
  assert.match(google, /dimension: 'query', operator: 'equals', expression: normalizedQuery/);
  assert.match(google, /historical Search Console performance by date/);
  assert.match(orchestrator, /'keyword_history'/);
});

test('Lighthouse returns real PageSpeed Insights results for explicit mobile or desktop strategy', () => {
  assert.match(route, /runPageSpeedAudit\(url, strategy, process\.env\.PAGESPEED_INSIGHTS_API_KEY\)/);
  assert.match(route, /body\.strategy === 'desktop'/);
  assert.match(route, /body\.strategy === 'mobile'/);
});

test('Search Console reports measured clicks, impressions, CTR and average position', () => {
  assert.match(google, /searchanalytics\.query/);
  assert.match(google, /average_position/);
  assert.match(google, /rowLimit: Math\.min\(25000/);
  assert.match(google, /Average position is an aggregate Search Console metric/);
  assert.match(route, /getSearchConsolePerformance/);
  assert.match(route, /configured Braverton Google service account has access/);
});

test('browser chat capability describes real bounded interactions without claiming sensitive actions', () => {
  assert.match(orchestrator, /Run a read-only browser research task directly from this chat, with bounded real interactions when explicitly requested/);
  assert.match(orchestrator, /type into non-sensitive fields/);
  assert.match(orchestrator, /cannot log in, enter credentials, submit forms/);
});
