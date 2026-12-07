import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const widget = read('../components/LEOWidget.tsx');
const landing = read('../app/page.tsx');
const preview = read('../components/BravertonWorkspacePreview.tsx');
const avatar = read('../components/CodaAvatar.tsx');
const pkg = JSON.parse(read('../package.json'));
const site = read('../data/site.ts');

test('Bram assistant renders Markdown, GFM, highlighted code and copy controls', () => {
  assert.match(widget, /from "react-markdown"/);
  assert.match(widget, /from "remark-gfm"/);
  assert.match(widget, /remarkPlugins=\{\[remarkGfm\]\}/);
  assert.match(widget, /rehypeHighlight/);
  assert.match(widget, /aria-label="Copy code"/);
  assert.match(widget, /overflow-x-auto/);
  assert.match(widget, /bg-white\/10 text-purple-200 px-1\.5 py-0\.5 rounded font-mono text-xs/);
  assert.match(widget, /m\.role === "assistant"[\s\S]*?<BramMarkdown content=\{m\.content\}/);
  assert.equal(pkg.dependencies['react-markdown'], '^10.1.0');
  assert.equal(pkg.dependencies['remark-gfm'], '^4.0.1');
  assert.equal(pkg.dependencies['rehype-highlight'], '^7.0.2');
});

test('Bram mobile chat layout constrains bubbles, feed, header and shortcut strip', () => {
  assert.match(widget, /max-w-\[85%\] ml-auto rounded-2xl break-words/);
  assert.match(widget, /px-4 pt-4 pb-6 md:px-8/);
  assert.match(widget, /max-w-\[140px\] truncate text-sm sm:max-w-\[260px\]/);
  assert.match(widget, /hidden shrink-0 items-center gap-2 rounded-lg[\s\S]*?sm:flex/);
  assert.match(widget, /no-scrollbar flex gap-2 overflow-x-auto[\s\S]*?pr-4/);
});

test('Bram composer uses a stacked expanding textarea with utility and model controls', () => {
  assert.match(widget, /id="bram-message-input"/);
  assert.match(widget, /<textarea[\s\S]*?placeholder=\{workspaceMode/);
  assert.match(widget, /Math\.min\(event\.currentTarget\.scrollHeight, 192\)/);
  assert.match(widget, /aria-label="Open Bram tools"/);
  assert.match(widget, /aria-label="Voice to text"/);
  assert.match(widget, /aria-label="Start Bram voice chat"/);
  assert.match(widget, /<option value="auto">Auto<\/option>/);
  assert.match(widget, /<option value="standard">Fast<\/option>/);
  assert.match(widget, /aria-label="Send message"/);
});

test('landing service links are distinct and the preview count has no inserted whitespace', () => {
  for (const label of ['Explore AI Mockup', 'Start with Builder', 'Request Code Review']) assert.ok(landing.includes(label));
  assert.match(preview, /\$\{done\.length\}\/\$\{checklist\.length\}/);
  assert.doesNotMatch(avatar, />Zz<\/text>/);
});

test('Bram preview stays visible in chat mode even before a project is linked', () => {
  assert.match(widget, /className="flex min-h-0 flex-1 flex-col lg:flex-row"/);
  assert.match(widget, /aria-label="Project preview"/);
  assert.match(widget, /Your preview will appear here/);
  assert.match(widget, /No project is connected yet · Nothing has been deployed/);
  assert.match(widget, /workProject \? <BramWorkspacePreview/);
  assert.match(widget, /h-\[34dvh\] min-h-\[220px\] max-h-\[42dvh\]/);
});

test('real project preview fills its panel without forcing a clipped 380px mobile minimum', () => {
  const preview = read('../components/BramWorkspacePreview.tsx');
  assert.match(preview, /h-full min-h-0 min-w-0 flex-col/);
  assert.match(preview, /flex min-h-0 flex-1 items-center justify-center overflow-auto/);
  assert.match(preview, /h-full min-h-\[180px\]/);
});

test('Markdown tables scroll horizontally on mobile without shrinking columns', () => {
  assert.match(widget, /table: \(\{ children \}\) => <div className="overflow-x-auto w-full my-4 rounded-xl border border-white\/10"><table className="min-w-\[600px\] w-full border-collapse text-left text-sm">/);
});

test('internal Markdown links render as muted non-clickable text', () => {
  assert.match(widget, /href\?\.startsWith\("internal:"\) \? <span className="text-zinc-400">\{children\}<\/span> : <a href=\{href\}/);
});

test('global footer uses the Braverton support email', () => {
  assert.match(site, /email: 'support@braverton\.com'/);
});
