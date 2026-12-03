import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

const root = new URL('../', import.meta.url);

test('all built-in Bram skills satisfy the native registry frontmatter contract', async () => {
  const skillsRoot = new URL('../skills/', import.meta.url);
  const entries = await readdir(skillsRoot, { withFileTypes: true });
  const builtins = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const path = new URL(`../skills/${entry.name}/SKILL.md`, import.meta.url);
    const markdown = await readFile(path, 'utf8').catch(() => null);
    if (markdown === null) continue;
    const match = /^---\\s*\\r?\\n([\\s\\S]*?)\\r?\\n---\\s*\\r?\\n([\\s\\S]*)$/m.exec(markdown);
    assert.ok(match, `${entry.name} must have YAML frontmatter`);
    const fields = Object.fromEntries(match[1].split(/\\r?\\n/).map(line => {
      const i = line.indexOf(':');
      return i < 1 ? ['', ''] : [line.slice(0, i).trim(), line.slice(i + 1).trim()];
    }));
    assert.equal(fields.name, entry.name, `${entry.name} frontmatter name must match its directory`);
    assert.match(fields.description || '', /^.{1,500}$/s);
    assert.match(fields.version || '', /^\\d+\\.\\d+\\.\\d+(?:[-+][0-9A-Za-z.-]+)?$/);
    assert.ok(match[2].trim().length > 0, `${entry.name} must contain instructions`);
    assert.ok(Buffer.byteLength(markdown, 'utf8') <= 256 * 1024, `${entry.name} exceeds the registry size limit`);
    assert.ok(markdown.split(/\\r?\\n/).length <= 500, `${entry.name} exceeds the registry line limit`);
    builtins.push(entry.name);
  }
  assert.ok(builtins.length >= 17, `Expected the expanded built-in skill set; found ${builtins.length}`);
  assert.equal(new Set(builtins).size, builtins.length, 'Built-in skill names must be unique');
});

test('private runtime database constraint accepts every runtime adapter kind', async () => {
  const migration = await readFile(new URL('../supabase/migrations/20261203100000_private_runtime_browser_jobs.sql', import.meta.url), 'utf8');
  for (const kind of ['workspace', 'leocode', 'skill', 'repository', 'browser']) {
    assert.match(migration, new RegExp(`'${kind}'`));
  }
  const adapter = await readFile(new URL('../lib/runtime/github-actions.ts', import.meta.url), 'utf8');
  assert.match(adapter, /browser:new Set\\(\\['computer_use','healthcheck'\\]\\)/);
});

test('stale runtime reconciliation is CRON_SECRET protected and never overwrites terminal jobs', async () => {
  const route = await readFile(new URL('../app/api/cron/runtime-jobs/route.ts', import.meta.url), 'utf8');
  assert.match(route, /authorization.*Bearer/);
  assert.match(route, /CRON_SECRET/);
  assert.match(route, /in\\('status', \\['queued', 'running'\\]\\)/);
  assert.match(route, /30 \\* 60 \\* 1000/);
  assert.match(route, /storage\\.from\\('leo-files'\\)\\.remove/);
});

test('Gemini-only provider registry rejects non-Google model providers', async () => {
  const catalog = await readFile(new URL('../lib/ai/model-catalog.ts', import.meta.url), 'utf8');
  assert.match(catalog, /export type ModelProvider = 'google'/);
  assert.match(catalog, /Only Gemini models in the approved free tier are enabled/);
  assert.doesNotMatch(catalog, /provider: 'openai'|provider: 'anthropic'/);
});
