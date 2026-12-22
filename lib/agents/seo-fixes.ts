export type SeoFix = {
  id: string;
  file: string;
  summary: string;
  before: string;
  after: string;
};

type SeoPage = { title: string; description: string; h1: string[]; canonical?: string | null; og_title?: string | null; og_description?: string | null; twitter_card?: string | null };

function escapeHtml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function plainText(value: string) {
  return value.replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ').trim();
}

function deriveDescription(html: string) {
  const paragraph = html.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1] || '';
  const text = plainText(paragraph);
  if (text.length >= 70) return text.slice(0, 157).replace(/\s+\S*$/, '') + '…';
  return '';
}

function htmlRouteCandidates(url: URL) {
  let decodedPath: string;
  try { decodedPath = decodeURIComponent(url.pathname); } catch { return []; }
  const path = decodedPath.replace(/^\/+|\/+$/g, '');
  if (!path) return ['index.html'];
  return [path + '.html', path + '/index.html'];
}

function addHtmlHeadTags(html: string, title: string, description: string, canonical: string) {
  if (!/<head\b[^>]*>/i.test(html) || !/<\/head\s*>/i.test(html)) return null;
  const additions: string[] = [];
  if (!/<title\b[^>]*>[\s\S]*?<\/title>/i.test(html)) additions.push('<title>' + escapeHtml(title) + '</title>');
  if (!/<meta\b(?=[^>]*\bname\s*=\s*["']description["'])[^>]*>/i.test(html)) {
    additions.push('<meta name="description" content="' + escapeHtml(description) + '">');
  }
  if (!/<link\b(?=[^>]*\brel\s*=\s*["'][^"']*canonical[^"']*["'])[^>]*>/i.test(html)) {
    additions.push('<link rel="canonical" href="' + escapeHtml(canonical) + '">');
  }
  if (!/<meta\b(?=[^>]*\bproperty\s*=\s*["']og:title["'])[^>]*>/i.test(html)) additions.push('<meta property="og:title" content="' + escapeHtml(title) + '">');
  if (!/<meta\b(?=[^>]*\bproperty\s*=\s*["']og:description["'])[^>]*>/i.test(html)) additions.push('<meta property="og:description" content="' + escapeHtml(description) + '">');
  if (!/<meta\b(?=[^>]*\bname\s*=\s*["']twitter:card["'])[^>]*>/i.test(html)) additions.push('<meta name="twitter:card" content="summary_large_image">');
  if (!additions.length) return null;
  return html.replace(/<\/head\s*>/i, '  ' + additions.join('\n  ') + '\n</head>');
}

function buildNextMetadata(title: string, description: string, canonical: string) {
  return '\n\n// Added by Bram approved SEO fix workflow.\nexport const metadata = {\n' +
    '  title: ' + JSON.stringify(title) + ',\n' +
    '  description: ' + JSON.stringify(description) + ',\n' +
    '  alternates: { canonical: ' + JSON.stringify(canonical) + ' },\n' +
    '  openGraph: { title: ' + JSON.stringify(title) + ', description: ' + JSON.stringify(description) + ', url: ' + JSON.stringify(canonical) + ', type: "website" },\n' +
    '  twitter: { card: "summary_large_image", title: ' + JSON.stringify(title) + ', description: ' + JSON.stringify(description) + ' },\n' +
    '};\n';
}

/** Conservative deterministic patches; never invent image alt text or change robots directives. */
export function buildSafeSeoFixPlan(files: Record<string, string>, report: SeoPage, target: string, projectName: string): SeoFix[] {
  let url: URL;
  try { url = new URL(target); } catch { return []; }
  if (!['http:', 'https:'].includes(url.protocol)) return [];
  const canonicalUrl = new URL(url.toString());
  canonicalUrl.search = '';
  canonicalUrl.hash = '';
  const canonical = canonicalUrl.toString();
  const title = (report.title || report.h1?.[0] || projectName).replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!title) return [];
  const fixes: SeoFix[] = [];
  const candidates = htmlRouteCandidates(url).filter(path => typeof files[path] === 'string');
  if (candidates.length === 1) {
    const file = candidates[0];
    const before = files[file];
    const description = report.description || deriveDescription(before);
    if (description) {
      const after = addHtmlHeadTags(before, title, description, canonical);
      if (after && after !== before) fixes.push({
        id: 'html-head:' + file,
        file,
        summary: 'Add only missing title, description, canonical, Open Graph and Twitter metadata to the matching HTML page.',
        before,
        after,
      });
    }
  }

  const routeSegments = url.pathname.split('/').filter(Boolean);
  const safeStaticRoute = routeSegments.every(segment => /^[a-z0-9_-]+$/i.test(segment));
  if (!fixes.length && safeStaticRoute) {
    const routePath = routeSegments.length ? routeSegments.join('/') + '/page.tsx' : 'page.tsx';
    const pagePath = ['app/' + routePath, 'src/app/' + routePath].find(path => typeof files[path] === 'string');
    if (pagePath && (!report.title || !report.description || !report.canonical || !report.og_title || !report.og_description || !report.twitter_card) &&
        !/\bexport\s+(?:const|let|var)\s+metadata\b|\bexport\s+(?:async\s+)?function\s+generateMetadata\b/.test(files[pagePath]) &&
        !/^\s*["']use client["']/.test(files[pagePath])) {
      const pageSource = files[pagePath];
      const description = report.description || '';
      if (description.length >= 50) fixes.push({
        id: 'next-metadata:' + pagePath,
        file: pagePath,
        summary: 'Add page-level static Next.js metadata because this server page currently exports neither metadata nor generateMetadata.',
        before: pageSource,
        after: pageSource.trimEnd() + buildNextMetadata(title, description, canonical),
      });
    }
  }
  return fixes;
}

export function applyApprovedSeoFixes(files: Record<string, string>, plan: SeoFix[], approvedIds: unknown) {
  const approved = new Set(Array.isArray(approvedIds) ? approvedIds.filter((value): value is string => typeof value === 'string') : []);
  const next = { ...files };
  const applied: string[] = [];
  const skipped: string[] = [];
  for (const fix of plan) {
    if (!approved.has(fix.id)) continue;
    if (next[fix.file] !== fix.before) { skipped.push(fix.id); continue; }
    next[fix.file] = fix.after;
    applied.push(fix.id);
  }
  for (const id of approved) if (!plan.some(fix => fix.id === id)) skipped.push(id);
  return { files: next, applied, skipped: [...new Set(skipped)] };
}
