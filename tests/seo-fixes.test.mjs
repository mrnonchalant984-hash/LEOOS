import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSafeSeoFixPlan, applyApprovedSeoFixes } from '../lib/agents/seo-fixes.ts';

const report = {
  title: '',
  description: '',
  h1: ['Fresh Bakery'],
};

test('plans missing metadata for the exact static HTML route without changing existing tags', () => {
  const files = {
    'index.html': '<!doctype html><html><head></head><body><h1>Fresh Bakery</h1><p>Fresh bread, cakes and pastries baked daily for our local community and nearby customers.</p></body></html>',
  };
  const plan = buildSafeSeoFixPlan(files, { ...report, description: 'Fresh bread and pastries baked daily for customers in the local community.' }, 'https://example.com/', 'Fresh Bakery');
  assert.equal(plan.length, 1);
  assert.equal(plan[0].id, 'html-head:index.html');
  assert.match(plan[0].after, /<title>Fresh Bakery<\/title>/);
  assert.match(plan[0].after, /name="description"/);
  assert.match(plan[0].after, /rel="canonical" href="https:\/\/example.com\/"/);
  assert.match(plan[0].after, /property="og:title"/);
  assert.match(plan[0].after, /name="twitter:card"/);
});

test('does not guess alt text, alter indexing directives, or patch ambiguous static routes', () => {
  const files = {
    'about.html': '<html><head><title>About</title></head><body><img src="/team.png"><p>We help local teams build reliable services and grow their businesses with practical digital tools.</p></body></html>',
    'about/index.html': '<html><head></head><body><p>Another page with enough descriptive copy to avoid guessing content from a different route.</p></body></html>',
  };
  assert.deepEqual(buildSafeSeoFixPlan(files, report, 'https://example.com/about', 'Example'), []);
});

test('plans page-level Next metadata only for a server homepage without existing metadata exports', () => {
  const files = {
    'app/page.tsx': 'export default function Page() { return <main><h1>Example</h1></main>; }',
  };
  const plan = buildSafeSeoFixPlan(files, {
    title: 'Example',
    description: 'A useful description of the example service, its features and how customers can get started today.',
    h1: ['Example'],
  }, 'https://example.com/', 'Example');
  assert.equal(plan.length, 1);
  assert.match(plan[0].after, /export const metadata =/);
  assert.match(plan[0].after, /alternates: \{ canonical:/);
  assert.match(plan[0].after, /openGraph:/);
  assert.match(plan[0].after, /twitter:/);
});

test('does not add duplicate Next metadata or export metadata from a client component', () => {
  const files = {
    'app/page.tsx': '"use client"; export default function Page() { return <main />; }',
  };
  assert.deepEqual(buildSafeSeoFixPlan(files, {
    title: 'Example',
    description: 'A useful description of the example service, its features and how customers can get started today.',
    h1: [],
  }, 'https://example.com/', 'Example'), []);
});

test('applies only exact approved fix IDs and skips stale source files', () => {
  const files = { 'index.html': '<html><head></head><body>Original</body></html>' };
  const eligibleReport = {
    ...report,
    description: 'Fresh bread, cakes and pastries baked daily for customers in the local community.',
  };
  const plan = buildSafeSeoFixPlan(files, eligibleReport, 'https://example.com/', 'Fresh Bakery');
  assert.equal(plan.length, 1, 'the fixture must contain enough verified content to produce a safe metadata fix');
  const result = applyApprovedSeoFixes(files, plan, [plan[0].id, 'unknown']);
  assert.deepEqual(result.applied, [plan[0].id]);
  assert.deepEqual(result.skipped, ['unknown']);
  const stale = applyApprovedSeoFixes({ 'index.html': '<html>changed</html>' }, plan, [plan[0].id]);
  assert.deepEqual(stale.applied, []);
  assert.deepEqual(stale.skipped, [plan[0].id]);
});
