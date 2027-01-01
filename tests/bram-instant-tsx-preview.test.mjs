import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildInstantTsxPreview } from '../lib/ide/tsx-browser-preview.ts';
test('instant TSX preview emits a sandbox document for saved multi-file React source', () => {
  const result = buildInstantTsxPreview({
    'package.json': JSON.stringify({ dependencies: { react: '19.1.0', 'react-dom': '19.1.0', 'lucide-react': '^0.468.0' } }),
    'src/App.tsx': "import { Navbar } from './components/Navbar'; import './app.css'; export default function App(){ return <Navbar/> }",
    'src/components/Navbar.tsx': "export function Navbar(){ return <nav>Velvet Crumb</nav> }",
    'src/app.css': 'nav { color: brown; }',
  });
  assert.equal(result.supported, true);
  assert.ok(result.document.includes('esbuild-wasm'));
  assert.ok(result.document.includes('src/components/Navbar.tsx'));
  assert.ok(result.document.includes('Content-Security-Policy'));
  assert.ok(result.document.includes('cdn.tailwindcss.com'));
  assert.ok(result.document.includes('images.unsplash.com'));
  const marker = '<script type="module">';
  const start = result.document.indexOf(marker);
  const end = result.document.indexOf('</script>', start + marker.length);
  assert.ok(start >= 0 && end > start, 'iframe module script should exist');
  const moduleScript = result.document.slice(start + marker.length, end);
  assert.doesNotThrow(() => new Function('return (async () => {' + moduleScript + '})()'));
});
test('Next.js instant preview compiles App Router routes, shims Next imports, and excludes the root layout wrapper', () => {
  const result = buildInstantTsxPreview({
    'package.json': JSON.stringify({ dependencies: { react: '19.1.0', 'react-dom': '19.1.0', lucide: '1.0.0' } }),
    'app/layout.tsx': 'export default function Layout({children}) { return <html><body>{children}</body></html> }',
    'app/globals.css': '@tailwind base; @tailwind components; @tailwind utilities;',
    'app/page.tsx': '"use client"; import Link from "next/link"; import { usePathname } from "next/navigation"; import { Inter } from "next/font/google"; const inter=Inter({subsets:["latin"]}); export default function Page(){return <main className={inter.className}><Link href="/tracker">Tracker</Link><p>{usePathname()}</p></main>}',
    'app/tracker/page.tsx': 'import Image from "next/image"; export default function Tracker(){return <Image src="/logo.png" alt="Logo" width={20} height={20}/>} ',
  });
  assert.equal(result.supported, true);
  assert.ok(result.document.includes('next/link'));
  assert.ok(result.document.includes('next/navigation'));
  assert.ok(result.document.includes('next/image'));
  assert.ok(result.document.includes('next/font/google'));
  assert.match(result.document, /window.history.pushState/);
  assert.match(result.document, /TrackerPage/);
  assert.match(result.document, /app\\/globals.css/);
  assert.ok(result.document.includes('Retry instant preview'));
  assert.match(result.document, /4000/);
  const marker = '<script type="module">';
  const scriptStart = result.document.indexOf(marker);
  const scriptEnd = result.document.indexOf('</script>', scriptStart + marker.length);
  const moduleScript = result.document.slice(scriptStart + marker.length, scriptEnd);
  const virtualStart = moduleScript.indexOf(';const virtual=') + ';const virtual='.length;
  const virtualEnd = moduleScript.indexOf(';let timedOut', virtualStart);
  const virtualEntry = JSON.parse(moduleScript.slice(virtualStart, virtualEnd));
  assert.match(virtualEntry, /import Page from "\.\/app\/page\.tsx"/);
  assert.match(virtualEntry, /import TrackerPage from "\.\/app\/tracker\/page\.tsx"/);
  assert.match(virtualEntry, /app\\/globals.css/);
  assert.doesNotMatch(virtualEntry, /app\\/layout\\.tsx|<html|<body/);
  assert.doesNotThrow(() => new Function('return (async () => {' + moduleScript + '})()'));
});
test('instant TSX preview declines projects without a supported React entry', () => {
  assert.equal(buildInstantTsxPreview({ 'index.html': '<h1>Static</h1>' }).supported, false);
});
test('Bram workspace renders saved TSX instantly and refreshes after project saves', () => {
  const source = fs.readFileSync(new URL('../components/BramWorkspacePreview.tsx', import.meta.url), 'utf8');
  assert.ok(source.includes('bram:workspace-saved'));
  assert.ok(source.includes('loadSavedFiles'));
  assert.ok(source.includes('srcDoc={instantPreview.document}'));
  assert.ok(source.includes('sandbox="allow-scripts allow-forms"'));
});
test('hosted Cloudflare preview takes precedence over the instant iframe after deployment', () => {
  const source = fs.readFileSync(new URL('../components/BramWorkspacePreview.tsx', import.meta.url), 'utf8');
  const hostedBranch = source.indexOf('{url ? (');
  const instantBranch = source.indexOf(') : showInstantPreview ? (');
  assert.ok(hostedBranch >= 0 && instantBranch > hostedBranch);
  assert.match(source, /candidate\.hostname\.endsWith\('\.workers\.dev'\)/);
  assert.match(source, /braverton-preview-retry/);
  assert.match(source, /Retry instant preview/);
  assert.match(source, /instantPreviewAttempt/);
});

test('Preview and Code active pills use high-contrast text', () => {
  const source = fs.readFileSync(new URL('../components/LEOWidget.tsx', import.meta.url), 'utf8');
  assert.ok(source.includes('workspacePanelView === "preview" ? "bg-white text-neutral-950 font-semibold"'));
  assert.ok(source.includes('workspacePanelView === "code" ? "bg-white text-neutral-950 font-semibold"'));
});
test('initial website builds target a cohesive 4–5 file implementation', () => {
  const source = fs.readFileSync(new URL('../lib/agents/website-builder.ts', import.meta.url), 'utf8');
  assert.ok(source.includes('INITIAL BUILD — COMPLETE MULTI-FILE WEBSITE'));
  assert.ok(source.includes('4–5 meaningful'));
  assert.ok(source.includes('450–650 lines'));
  assert.ok(source.includes('src/components/OrderDrawer.tsx'));
});
