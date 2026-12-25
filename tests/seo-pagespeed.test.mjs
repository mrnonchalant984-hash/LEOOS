import test from 'node:test';
import assert from 'node:assert/strict';
import { runSeoAudit } from '../lib/agents/seo-audit.ts';

test('SEO audit includes measured mobile PageSpeed data when supplied by its performance provider', async () => {
  const html = '<html><head><title>Example</title><meta name="description" content="A useful page description that is long enough to be meaningful for search previews."><link rel="canonical" href="https://example.com/"></head><body><h1>Example</h1></body></html>';
  const report = await runSeoAudit('Audit https://example.com/', {
    fetchHtml: async url => ({ status: 200, headers: {}, html, url }),
    fetchText: async url => ({ status: 200, headers: {}, html: url.endsWith('robots.txt') ? 'Sitemap: https://example.com/sitemap.xml' : '<urlset><loc>https://example.com/</loc></urlset>', url }),
    measurePageSpeed: async () => ({
      status: 'measured',
      strategy: 'mobile',
      scores: { performance: 88, seo: 96, accessibility: 92, best_practices: 100 },
      metrics: { lcp_ms: 2100, cls: 0.02, inp_ms: 110, fcp_ms: 900, speed_index_ms: 1200, total_blocking_time_ms: 40 },
    }),
  });
  assert.equal(report.status, 'completed');
  if (report.status !== 'completed') return;
  assert.equal(report.performance.status, 'measured');
  assert.equal(report.performance.scores.performance, 88);
});
