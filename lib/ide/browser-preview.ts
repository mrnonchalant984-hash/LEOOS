const MAX_PREVIEW_HTML_BYTES = 1_500_000;
const MAX_ASSET_BYTES = 500_000;
const MAX_TOTAL_ASSET_BYTES = 2_000_000;
const LOCAL_PREVIEW_ORIGIN = 'https://workspace.invalid';

function normalizeAssetPath(value: string) {
  const path = value.split(/[?#]/, 1)[0].replace(/^\.\//, '').replace(/^\//, '');
  if (!path || path.split('/').some(part => !part || part === '..' || part === '.')) return null;
  return path;
}

function resolveLocalAssetPath(value: string, basePath: string) {
  try {
    if (/^(?:data:|blob:|javascript:|https?:)?\/\//i.test(value) || /^[a-z][a-z0-9+.-]*:/i.test(value)) return null;
    if (value.split(/[?#]/, 1)[0].split('/').includes('..')) return null;
    const resolved = new URL(value, new URL(basePath.replace(/^\//, ''), LOCAL_PREVIEW_ORIGIN + '/'));
    if (resolved.origin !== LOCAL_PREVIEW_ORIGIN) return null;
    return normalizeAssetPath(resolved.pathname);
  } catch {
    return null;
  }
}

function escapeInlineTag(value: string, tag: 'script' | 'style') {
  return value.replace(new RegExp('</' + tag, 'gi'), '<\\/' + tag);
}

/**
 * Builds a same-origin-independent, network-denied preview document for static
 * HTML/CSS/classic-JS workspaces. It does not emulate npm, modules, Node, or SSR.
 */
export function buildInstantBrowserPreview(files: Record<string, string>) {
  const entries = Object.entries(files);
  const htmlEntry = entries.find(([path]) => path.replace(/^\.\//, '') === 'index.html');
  if (!htmlEntry) return { supported: false as const, reason: 'Add a root index.html to use instant browser preview.' };
  const [htmlPath, originalHtml] = htmlEntry;
  if (new TextEncoder().encode(originalHtml).byteLength > MAX_PREVIEW_HTML_BYTES) {
    return { supported: false as const, reason: 'The HTML file is too large for instant preview.' };
  }
  if (/<script\b[^>]*\btype\s*=\s*["']module["']/i.test(originalHtml)) {
    return { supported: false as const, reason: 'JavaScript modules and npm dependencies need the hosted build path.' };
  }

  const assets = new Map<string, string>();
  let totalAssetBytes = 0;
  for (const [path, content] of entries) {
    const normalized = normalizeAssetPath(path);
    const extension = normalized?.slice(normalized.lastIndexOf('.')).toLowerCase();
    if (!normalized || !['.css', '.js'].includes(extension || '') || typeof content !== 'string') continue;
    const bytes = new TextEncoder().encode(content).byteLength;
    if (bytes > MAX_ASSET_BYTES) continue;
    totalAssetBytes += bytes;
    if (totalAssetBytes > MAX_TOTAL_ASSET_BYTES) {
      return { supported: false as const, reason: 'Project assets exceed the instant preview size limit.' };
    }
    assets.set(normalized, content);
  }

  let html = originalHtml
    .replace(/<base\b[^>]*>/gi, '')
    .replace(/<meta\b(?=[^>]*http-equiv\s*=\s*["']?refresh["']?)[^>]*>/gi, '');

  const cssPattern = /<link\b(?=[^>]*\brel\s*=\s*["']?stylesheet["']?)[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/gi;
  html = html.replace(cssPattern, (_tag, href: string) => {
    const path = resolveLocalAssetPath(href, htmlPath);
    const css = path ? assets.get(path) : undefined;
    return css === undefined ? '' : '<style>' + escapeInlineTag(css, 'style') + '</style>';
  });

  const scriptPattern = /<script\b(?=[^>]*\bsrc\s*=\s*["']([^"']+)["'])[^>]*>\s*<\/script>/gi;
  html = html.replace(scriptPattern, (_tag, src: string) => {
    const path = resolveLocalAssetPath(src, htmlPath);
    const script = path ? assets.get(path) : undefined;
    return script === undefined ? '' : '<script>' + escapeInlineTag(script, 'script') + '</script>';
  });

  const csp = "default-src 'none'; img-src data: blob:; media-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; connect-src 'none'; form-action 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; navigate-to 'none'";
  const cspTag = '<meta http-equiv="Content-Security-Policy" content="' + csp + '">';
  const diagnostics = `<script>
    addEventListener('error', event => parent.postMessage({type:'braverton-preview-error', message:String(event.message || 'Preview script error').slice(0,240)}, '*'));
    addEventListener('unhandledrejection', event => parent.postMessage({type:'braverton-preview-error', message:String(event.reason || 'Unhandled preview rejection').slice(0,240)}, '*'));
    const originalError = console.error.bind(console);
    console.error = (...args) => { parent.postMessage({type:'braverton-preview-error', message:args.map(value => String(value)).join(' ').slice(0,240)}, '*'); originalError(...args); };
    document.addEventListener('click', event => {
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (link && link.getAttribute('href') && !link.getAttribute('href').startsWith('#')) event.preventDefault();
    }, true);
  </script>`;
  if (/<head\b[^>]*>/i.test(html)) html = html.replace(/<head\b[^>]*>/i, match => match + cspTag);
  else html = cspTag + html;
  if (/<\/body>/i.test(html)) html = html.replace(/<\/body>/i, diagnostics + '</body>');
  else html += diagnostics;

  if (new TextEncoder().encode(html).byteLength > MAX_PREVIEW_HTML_BYTES * 2) {
    return { supported: false as const, reason: 'The assembled preview document exceeds the safe size limit.' };
  }
  return { supported: true as const, document: html, source: 'static-html-css-classic-js' as const };
}
