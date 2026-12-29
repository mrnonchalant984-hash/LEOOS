import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const widget = read('../components/LEOWidget.tsx');
const landing = read('../components/BravertonLandingExperience.tsx');
const preview = read('../components/BravertonWorkspacePreview.tsx');
const avatar = read('../components/CodaAvatar.tsx');
const pkg = JSON.parse(read('../package.json'));

test('Bram assistant renders Markdown, GFM, highlighted code and copy controls', () => {
  assert.match(widget, /from "react-markdown"/);
  assert.match(widget, /from "remark-gfm"/);
  assert.match(widget, /remarkPlugins=\{\[remarkGfm\]\}/);
  assert.match(widget, /rehypeHighlight/);
  assert.match(widget, /aria-label="Copy code"/);
  assert.match(widget, /overflow-x-auto/);
  assert.match(widget, /code: \(\{ children, className \}\) => <code className=\{className \|\| "rounded bg-white\/10 px-1\.5 py-0\.5 text-violet-200"\}>/);
  assert.match(widget, /m\.role === "assistant"[\s\S]*?<BramMarkdown content=\{m\.content\}/);
  assert.equal(pkg.dependencies['react-markdown'], '^10.1.0');
  assert.equal(pkg.dependencies['remark-gfm'], '^4.0.1');
  assert.equal(pkg.dependencies['rehype-highlight'], '^7.0.2');
});

test('Bram mobile chat layout constrains bubbles, feed, header and shortcut strip', () => {
  assert.match(widget, /w-fit max-w-\[85%\] ml-auto rounded-2xl break-words bg-\[#2A2A2A\]/);
  assert.match(widget, /px-4 pt-2 pb-5 md:px-8/);
  assert.match(widget, /<header className="flex min-h-16 items-center justify-between gap-2 border-b/);
  assert.match(widget, /<span className="hidden sm:inline">New chat<\/span>/);
  assert.match(widget, /role="group" aria-label="Workspace view"/);
  assert.match(widget, /mobileWorkspaceTab === "chat"/);
  assert.match(widget, /mobileWorkspaceTab === "preview"/);
  assert.doesNotMatch(widget, /role="group" aria-label="Workspace mode"/);
  assert.match(widget, /Chat and live preview/);
  assert.match(widget, /aria-label="Open workspace menu"/);
});

test('Bram composer uses a stacked expanding textarea with utility and model controls', () => {
  assert.match(widget, /id="bram-message-input"/);
  assert.match(widget, /<textarea[\s\S]*?placeholder="Message Bram..."/);
  assert.match(widget, /Math\.min\(event\.currentTarget\.scrollHeight, 180\)/);
  assert.match(widget, /aria-label="Open Bram tools"/);
  assert.match(widget, /aria-label=\{dictationActive \? "Finish dictation" : "Voice to text"\}/);\n  assert.match(widget, /aria-label="Cancel dictation"/);\n  assert.match(widget, /aria-label="Finish dictation"/);\n  assert.match(widget, /Recording/);
  assert.match(widget, /aria-label="Voice to text"/);
  assert.ok(widget.includes('modelOptions.find(item => item.id === selectedModel)?.name'));
  assert.ok(widget.includes('Response speed'));
  assert.match(widget, /Response speed/);
  assert.match(widget, /Fast/);
  assert.match(widget, /Deep/);
  assert.match(widget, /aria-label="Send message"/);
  assert.match(widget, /aria-label="Send message"/);
});

test('landing page presents shared platform capabilities instead of one-off AI service links', () => {
  for (const label of ['AI images and mockups', 'Code review', 'Hosting and custom domains']) assert.ok(landing.includes(label));
  for (const label of ['Explore AI Mockup', 'Start with Builder', 'Request Code Review']) assert.equal(landing.includes(label), false);
  assert.match(preview, /\$\{done\.length\}\/\$\{checklist\.length\}/);
  assert.doesNotMatch(avatar, />Zz<\/text>/);
});

test('Bram mobile workspace switches between full-height chat and preview while desktop keeps split panes', () => {
  assert.match(widget, /h-\[100dvh\]/);
  assert.match(widget, /flex min-h-0 flex-1 flex-col lg:flex-row/);
  assert.match(widget, /mobileWorkspaceTab === "chat" \? "flex" : "hidden"/);
  assert.match(widget, /mobileWorkspaceTab === "preview" \? "flex" : "hidden"/);
  assert.match(widget, /lg:flex lg:w-1\/2/);
  assert.match(widget, /role="group" aria-label="Workspace view"/);
  assert.match(widget, /aria-label="Preview updated"/);
  assert.match(widget, /setPreviewUpdateAvailable\(mobileWorkspaceTab !== "preview"\)/);
  assert.match(widget, /aria-label="Project preview"/);
  assert.match(widget, /Your preview will appear here/);
  assert.match(widget, /bg-\[#0E0E12\]/);
  assert.match(widget, /No project is connected yet · Nothing has been deployed/);
  assert.match(widget, /workProject \? <div className=/);
  assert.match(widget, /leo-chat-composer-dock border-t/);
  assert.doesNotMatch(widget, /flex min-h-0 flex-1 flex-col md:flex-row/);
});

test('collapsed TSX source cards show a concise expansion and action hint', () => {
  assert.match(widget, /Source code <span className="ml-2 text-\[10px\] text-zinc-600">TSX/);
  assert.match(widget, /Expand to inspect · Copy \/ Save/);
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

test('official internal Markdown links remain clickable and open in the same tab', () => {
  assert.match(widget, /href\?\.startsWith\("\/"\) \? <a href=\{href\}/);
});

