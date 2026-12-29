import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getMissingGeneratedSiteFiles } from '../lib/builders/site-validation.ts';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('website deployment validator requires only real Next.js application entry points', async () => {
  const [build, chat, validator] = await Promise.all([
    read('../app/api/build-deploy/route.ts'),
    read('../app/api/chat/route.ts'),
    read('../lib/builders/site-validation.ts'),
  ]);
  assert.match(build, /getMissingGeneratedSiteFiles\(site\.files \|\| \[\], chatbot\)/);
  assert.match(build, /@\/lib\/builders\/site-validation/);
  assert.match(validator, /if \(chatbot\) required\.push\('app\/api\/chat\/route\.ts'\)/);
  assert.match(validator, /const required = \['package\.json', 'app\/layout\.tsx', 'app\/page\.tsx'\]/);
  assert.match(validator, /if \(chatbot\) required\.push\('app\/api\/chat\/route\.ts'\)/);
});

test('URL-only Bram requests use the read-only website research workflow', async () => {
  const [chat, research, safeFetch] = await Promise.all([
    read('../app/api/chat/route.ts'),
    read('../app/api/research/route.ts'),
    read('../lib/public-site-fetch.ts'),
  ]);
  assert.match(chat, /if \(url\) return true/);
  assert.match(chat, /webResearchWorkflow = Boolean/);
  assert.match(chat, /requiredToolName: selectedTool\?\.name \|\|/);
  assert.ok(chat.includes("webResearchWorkflow ? 'web_research'"));
  assert.match(research, /fetchPublicHtml/);
  assert.match(research, /fetchPublicText/);
  assert.match(research, /validatePublicSiteUrl/);
  assert.match(safeFetch, /resolvePublicAddress/);
  assert.match(safeFetch, /requestPinned/);
  assert.match(safeFetch, /MAX_REDIRECTS/);
});

test('ordinary research requests do not run workspace file validation', async () => {
  const [chat, tools] = await Promise.all([
    read('../app/api/chat/route.ts'),
    read('../lib/ai/tool-orchestrator.ts'),
  ]);
  assert.doesNotMatch(chat, /validateIdeFiles/);
  assert.match(tools, /if \(!validateIdeFiles\(files\)\) return \{ text: 'Files were not saved/);
  assert.match(tools, /reference\.kind === 'web_research'/);
  assert.match(tools, /reference\.kind === 'save_project_files'/);
});

test('minimal valid Next.js websites pass Vercel preflight without optional admin, sitemap or robots routes', () => {
  const eketStyleSite = [
    { path: 'package.json' },
    { path: 'app/layout.tsx' },
    { path: 'app/page.tsx' },
    { path: 'app/globals.css' },
    { path: 'components/Header.tsx' },
  ];
  assert.deepEqual(getMissingGeneratedSiteFiles(eketStyleSite, false), []);
  assert.deepEqual(getMissingGeneratedSiteFiles(eketStyleSite, true), ['app/api/chat/route.ts']);
  assert.deepEqual(getMissingGeneratedSiteFiles([...eketStyleSite, { path: 'app/api/chat/route.ts' }], true), []);
});

test('Bram routes public URL research through the DNS-pinned fetcher before interactive browser use', async () => {
  const [chat, tools] = await Promise.all([
    read('../app/api/chat/route.ts'),
    read('../lib/ai/tool-orchestrator.ts'),
  ]);
  assert.match(tools, /name: 'fetch_public_url'/);
  assert.match(tools, /fetchPublicText\(rawUrl\)/);
  assert.match(tools, /restrictedPublicTopic\.test\(rawUrl\)/);
  assert.match(tools, /restrictedPublicTopic\.test\(title \+ ' ' \+ markdown\)/);
  assert.match(tools, /restrictedResearchTopic\.test\(query\)/);
  assert.match(tools, /urls\.some\(url => restrictedResearchTopic\.test\(url\)\)/);
  assert.match(tools, /publicResourceToMarkdown\(fetched\.html, contentType\)/);
  assert.match(chat, /tool\.name === 'bram_computer_use'/);
  assert.match(chat, /Use fetch_public_url only when the user asks for text-only URL retrieval/);
  assert.doesNotMatch(tools, /r\.jina\.ai/);
});
