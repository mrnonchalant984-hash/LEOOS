import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('unlaunched footer destinations stay commented out while live Explore links remain visible', async () => {
  const footer = await read('components/Footer.tsx');
  for (const path of ['/research', '/community', '/store']) assert.match(footer, new RegExp('Re-enable[^\\n]*' + path));
  for (const path of ['/about', '/academy', '/pricing', '/services', '/resources', '/blog']) assert.match(footer, new RegExp('href="' + path + '"'));
  assert.doesNotMatch(footer, /Coming soon/);
});

test('public navigation hides unlaunched Research, Community and Store destinations', async () => {
  const header = await read('components/Header.tsx');
  assert.match(header, /Re-enable this dropdown when Research and Community launch/);
  assert.match(header, /Re-enable when the store launches/);
  assert.doesNotMatch(header, /Coming soon/);
});

test('homepage ecosystem only renders the live AI, Academy and Developer cards', async () => {
  const ecosystem = await read('components/BravertonEcosystemOverview.tsx');
  assert.match(ecosystem, /name: 'Braverton AI'/);
  assert.match(ecosystem, /name: 'Braverton Academy'/);
  assert.match(ecosystem, /name: 'Braverton Developers'/);
  assert.match(ecosystem, /Re-enable when the divisions launch/);
  assert.doesNotMatch(ecosystem, /Coming soon/);
  assert.match(ecosystem, /lg:grid-cols-3/);
});

test('status page does not infer provider health from configured credentials', async () => {
  const [page, liveness] = await Promise.all([
    read('app/status/page.tsx'),
    read('components/ServiceLiveness.tsx'),
  ]);
  assert.match(page, /ServiceLiveness/);
  assert.doesNotMatch(page, /Google Gemini|Paystack|Vercel API|Sentry|services\.map/);
  assert.match(liveness, /'Operational'/);
  assert.match(liveness, /'Down'/);
  assert.match(liveness, /fetch\('\/api\/health'/);
});

test('contact categories include account billing and partnership', async () => {
  const form = await read('lib/contact-form.ts');
  assert.match(form, /"Account or billing"/);
  assert.match(form, /"Partnership"/);
});

test('Bram chat uses the new mobile layout and keeps location opt-in in settings', async () => {
  const [widget, styles] = await Promise.all([
    read('components/LEOWidget.tsx'),
    read('app/globals.css'),
  ]);
  assert.match(widget, /braverton-chat-ui/);
  assert.doesNotMatch(widget, /no-scrollbar flex gap-2 overflow-x-auto border-b border-white\/10 px-3 pr-4 py-2 md:hidden/);
  assert.match(widget, /bg-\[#2A2A2A\]/);
  assert.match(widget, /aria-label="Copy Bram response"/);
  assert.match(widget, /aria-label="Read Bram response aloud"/);
  assert.match(widget, /aria-label="Retry response"/);
  assert.match(widget, /const localContextSettings =/);
  assert.match(widget, /const \[localContextEnabled, setLocalContextEnabled\] = useState\(false\)/);
  assert.match(widget, /setSettingsOpen\(true\)/);
  assert.ok(widget.includes('modelOptions.find(item => item.id === selectedModel)?.name'));
  assert.ok(widget.includes('Response speed'));
  assert.match(widget, /Response speed/);
  for (const token of ['#121212', '#1E1E1E', '#333333', '#F2F2F0', '#A8A8A8', '#3FD0A8', 'Space Grotesk']) {
    assert.ok(styles.includes(token), 'missing chat design token ' + token);
  }
});

test('Bram uses the requested conversational style', async () => {
  const prompt = await read('lib/leo-system-prompt.ts');
  assert.match(prompt, /Talk like a natural, friendly person\./);
  assert.match(prompt, /Don't end replies with offers to build\./);
  assert.match(prompt, /Match the user's tone and length\./);
});
