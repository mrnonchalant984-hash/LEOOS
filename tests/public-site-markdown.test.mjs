import test from 'node:test';
import assert from 'node:assert/strict';
import { extractHtmlTitle, htmlToReadableMarkdown, publicResourceToMarkdown } from '../lib/public-site-markdown.ts';

test('public HTML is converted into bounded readable markdown without executable content', () => {
  const html = `<!doctype html><html><head><title>Research &amp; Design</title><script>window.secret = 1</script><style>.hidden{display:none}</style></head><body><main><h1>Product overview</h1><p>Build <strong>useful software</strong> with <a href="https://example.com/docs">the documentation</a>.</p><ul><li>First capability</li><li>Second capability</li></ul><form><input value="private"></form><script>alert(1)</script></main></body></html>`;
  assert.equal(extractHtmlTitle(html), 'Research & Design');
  const markdown = htmlToReadableMarkdown(html);
  assert.match(markdown, /# Product overview/);
  assert.match(markdown, /\*\*useful software\*\*/);
  assert.match(markdown, /\[the documentation\]\(https:\/\/example\.com\/docs\)/);
  assert.match(markdown, /- First capability/);
  assert.doesNotMatch(markdown, /window\.secret|alert\(1\)|<form|private/);
});

test('unsafe extracted link schemes are rendered as plain labels', () => {
  const markdown = htmlToReadableMarkdown('<p><a href="javascript:alert(1)">do not run</a></p><p><a href="https://safe.example/path">safe</a></p>');
  assert.match(markdown, /do not run/);
  assert.doesNotMatch(markdown, /javascript:/);
  assert.match(markdown, /\[safe\]\(https:\/\/safe\.example\/path\)/);
});

test('plain text resources remain bounded and readable', () => {
  assert.equal(publicResourceToMarkdown('Plain research text', 'text/plain'), 'Plain research text');
  assert.ok(publicResourceToMarkdown('x'.repeat(20_000), 'text/plain').length <= 14_000);
});
