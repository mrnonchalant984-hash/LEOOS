export const MAX_CLOUDFLARE_PREVIEW_FILES = 250;
export const MAX_CLOUDFLARE_PREVIEW_FILE_BYTES = 256_000;
export const MAX_CLOUDFLARE_PREVIEW_TOTAL_BYTES = 2_000_000;
export const MAX_CLOUDFLARE_PREVIEWS_PER_USER_PER_DAY = 3;
export const MAX_CLOUDFLARE_PREVIEWS_PER_ACCOUNT_PER_30_DAYS = 400;

const STATIC_EXTENSIONS = new Set([
  '.css', '.html', '.js', '.json', '.mjs', '.svg', '.txt',
  '.webmanifest', '.xml',
]);

export type StaticPreviewValidation =
  | { ok: true; files: Record<string, string>; totalBytes: number }
  | { ok: false; code: 'invalid_files' | 'unsupported_file' | 'missing_index' | 'too_many_files' | 'file_too_large' | 'sensitive_credential' };

const SECRET_PATTERNS = [
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/,
  /\b(?:sk|rk)_(?:live|prod)_[A-Za-z0-9_-]{16,}\b/,
  /\bsk-proj-[A-Za-z0-9_-]{20,}\b/,
  /\bAIza[0-9A-Za-z_-]{30,}\b/,
  /\b(?:SUPABASE_SERVICE_ROLE_KEY|GEMINI_API_KEY|GOOGLE_API_KEY|OPENAI_API_KEY|ANTHROPIC_API_KEY|CLOUDFLARE_API_TOKEN)\s*[:=]\s*["']?[^"' \r\n]{12,}/i,
];

export function validateStaticPreviewFiles(value: unknown): StaticPreviewValidation {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, code: 'invalid_files' };
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return { ok: false, code: 'invalid_files' };
  const entries = Object.entries(value);
  if (entries.length > MAX_CLOUDFLARE_PREVIEW_FILES) return { ok: false, code: 'too_many_files' };

  const files: Record<string, string> = {};
  let totalBytes = 0;
  const normalizedPaths = new Set<string>();
  for (const [filePath, content] of entries) {
    const parts = filePath.split('/');
    if (!filePath || filePath.length > 240 || filePath.replaceAll('\\', '/').replace(/^\.\//, '') !== filePath
      || filePath.startsWith('/') || /^[a-zA-Z]:/.test(filePath)
      || parts.some(part => !part || part === '.' || part === '..' || part.startsWith('.')
        || part === '__proto__' || part === 'constructor' || part === 'prototype')
      || /[\u0000-\u001f]/.test(filePath) || typeof content !== 'string') {
      return { ok: false, code: 'invalid_files' };
    }

    const fileName = filePath.slice(filePath.lastIndexOf('/') + 1);
    const extension = fileName.toLowerCase().match(/\.[^.]+$/)?.[0] || '';
    if (!STATIC_EXTENSIONS.has(extension)) return { ok: false, code: 'unsupported_file' };

    const normalizedKey = filePath.toLowerCase();
    if (normalizedPaths.has(normalizedKey)) return { ok: false, code: 'invalid_files' };
    normalizedPaths.add(normalizedKey);
    files[filePath] = content;

    const bytes = new TextEncoder().encode(content).byteLength;
    if (bytes > MAX_CLOUDFLARE_PREVIEW_FILE_BYTES) return { ok: false, code: 'file_too_large' };
    if (SECRET_PATTERNS.some(pattern => pattern.test(content))) return { ok: false, code: 'sensitive_credential' };
    totalBytes += bytes;
    if (totalBytes > MAX_CLOUDFLARE_PREVIEW_TOTAL_BYTES) return { ok: false, code: 'file_too_large' };
  }

  if (!Object.hasOwn(value, 'index.html')) return { ok: false, code: 'missing_index' };
  return { ok: true, files, totalBytes };
}

export function isCloudflarePagesProjectName(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9](?:[a-z0-9-]{0,56}[a-z0-9])?$/.test(value);
}

export function isVerifiedCloudflarePreviewUrl(value: unknown, branch: string, projectName: string): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:'
      && url.hostname === `${branch}.${projectName}.pages.dev`
      && !url.port
      && url.pathname === '/'
      && !url.search
      && !url.hash
      && !url.username
      && !url.password;
  } catch {
    return false;
  }
}


export type CloudflareWorkerPreviewValidation =
  | { ok: true; files: Record<string, string>; totalBytes: number; framework: 'static' | 'nextjs' }
  | { ok: false; code: 'invalid_files' | 'unsupported_file' | 'missing_index' | 'too_many_files' | 'file_too_large' | 'sensitive_credential' };

const WORKER_SOURCE_EXTENSIONS = new Set([
  '.css', '.scss', '.sass', '.html', '.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs',
  '.json', '.md', '.mdx', '.svg', '.txt', '.xml', '.webmanifest', '.yaml', '.yml', '.toml',
]);


const PREVIEW_BRIDGE_SCRIPT = String.raw`(() => {
  let selected = null;
  const describe = (element) => {
    const parts = [];
    let node = element;
    while (node && node.nodeType === 1 && parts.length < 6) {
      let part = node.tagName.toLowerCase();
      if (node.id) { part += '#' + CSS.escape(node.id); parts.unshift(part); break; }
      const siblings = node.parentElement ? Array.from(node.parentElement.children).filter(x => x.tagName === node.tagName) : [];
      if (siblings.length > 1) part += ':nth-of-type(' + (siblings.indexOf(node) + 1) + ')';
      parts.unshift(part); node = node.parentElement;
    }
    return parts.join(' > ');
  };
  document.addEventListener('click', (event) => {
    const element = event.target && event.target.closest ? event.target.closest('body *') : null;
    if (!element || element.closest('[data-braverton-preview-bridge]')) return;
    if (selected) selected.style.outline = selected.dataset.bravertonPreviousOutline || '';
    selected = element;
    selected.dataset.bravertonPreviousOutline = selected.style.outline || '';
    selected.style.outline = '2px solid #8b5cf6';
    const style = getComputedStyle(element);
    window.parent.postMessage({ type: 'braverton:preview-select', payload: {
      selector: describe(element), tag: element.tagName.toLowerCase(),
      id: String(element.id || '').slice(0, 100),
      classes: String(typeof element.className === 'string' ? element.className : '').slice(0, 240),
      text: String(element.innerText || element.textContent || '').trim().slice(0, 500),
      color: style.color, backgroundColor: style.backgroundColor, fontSize: style.fontSize,
      fontFamily: style.fontFamily, margin: style.margin, padding: style.padding
    } }, '*');
  }, true);
})();`;

function injectNextPreviewBridge(files: Record<string, string>) {
  const scriptPath = 'public/braverton-preview-bridge.js';
  const scriptTag = '<script src="/braverton-preview-bridge.js" defer></script>';
  files[scriptPath] = PREVIEW_BRIDGE_SCRIPT;
  const appLayout = ['app/layout.tsx', 'app/layout.jsx', 'app/layout.js', 'src/app/layout.tsx', 'src/app/layout.jsx', 'src/app/layout.js']
    .find(path => Object.hasOwn(files, path));
  if (appLayout) {
    if (!files[appLayout].includes(scriptTag)) {
      if (!/<\\/body\\s*>/i.test(files[appLayout])) return false;
      files[appLayout] = files[appLayout].replace(/<\\/body\\s*>/i, scriptTag + '</body>');
    }
  } else {
    const documentPath = ['pages/_document.tsx', 'pages/_document.jsx', 'pages/_document.js', 'src/pages/_document.tsx', 'src/pages/_document.jsx', 'src/pages/_document.js']
      .find(path => Object.hasOwn(files, path));
    if (documentPath) {
      if (!files[documentPath].includes(scriptTag)) {
        if (!/<\\/body\\s*>/i.test(files[documentPath])) return false;
        files[documentPath] = files[documentPath].replace(/<\\/body\\s*>/i, scriptTag + '</body>');
      }
    } else {
      const root = Object.hasOwn(files, 'src/pages/index.tsx') || Object.hasOwn(files, 'src/pages/index.jsx') || Object.hasOwn(files, 'src/pages/index.js') ? 'src/pages' : 'pages';
      files[`${root}/_document.js`] = "import { Html, Head, Main, NextScript } from 'next/document';\\nexport default function Document() { return <Html><Head /><body><Main /><NextScript /><script src='/braverton-preview-bridge.js' defer /></body></Html>; }\\n";
    }
  }
  return true;
}

export function validateCloudflareWorkerPreviewFiles(value: unknown): CloudflareWorkerPreviewValidation {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, code: 'invalid_files' };
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return { ok: false, code: 'invalid_files' };
  const entries = Object.entries(value);
  if (entries.length === 0) return { ok: false, code: 'invalid_files' };
  if (entries.length > MAX_CLOUDFLARE_PREVIEW_FILES) return { ok: false, code: 'too_many_files' };

  const files: Record<string, string> = {};
  let totalBytes = 0;
  const normalizedPaths = new Set<string>();
  for (const [filePath, content] of entries) {
    const parts = filePath.split('/');
    if (!filePath || filePath.length > 240 || filePath.replaceAll('\\', '/').replace(/^\.\//, '') !== filePath
      || filePath.startsWith('/') || /^[a-zA-Z]:/.test(filePath)
      || parts.some(part => !part || part === '.' || part === '..' || part.startsWith('.')
        || part === '__proto__' || part === 'constructor' || part === 'prototype')
      || /[\u0000-\u001f]/.test(filePath) || typeof content !== 'string') {
      return { ok: false, code: 'invalid_files' };
    }
    const extension = filePath.slice(filePath.lastIndexOf('/') + 1).toLowerCase().match(/\.[^.]+$/)?.[0] || '';
    if (!WORKER_SOURCE_EXTENSIONS.has(extension)) return { ok: false, code: 'unsupported_file' };
    const normalizedKey = filePath.toLowerCase();
    if (normalizedPaths.has(normalizedKey)) return { ok: false, code: 'invalid_files' };
    normalizedPaths.add(normalizedKey);
    const bytes = new TextEncoder().encode(content).byteLength;
    if (bytes > MAX_CLOUDFLARE_PREVIEW_FILE_BYTES) return { ok: false, code: 'file_too_large' };
    if (SECRET_PATTERNS.some(pattern => pattern.test(content))) return { ok: false, code: 'sensitive_credential' };
    totalBytes += bytes;
    if (totalBytes > MAX_CLOUDFLARE_PREVIEW_TOTAL_BYTES) return { ok: false, code: 'file_too_large' };
    files[filePath] = content;
  }

  if (Object.hasOwn(files, 'index.html')) {
    // The preview is hosted on a separate origin. This tiny, sandbox-safe bridge
    // reports the clicked element to the parent chat; it never grants same-origin
    // access or exposes cookies, storage, form values, or network APIs.
    const bridge = `<script data-braverton-preview-bridge>
(() => {
  let selected = null;
  const describe = (element) => {
    const parts = [];
    let node = element;
    while (node && node.nodeType === 1 && parts.length < 6) {
      let part = node.tagName.toLowerCase();
      if (node.id) { part += '#' + CSS.escape(node.id); parts.unshift(part); break; }
      const siblings = node.parentElement ? Array.from(node.parentElement.children).filter(x => x.tagName === node.tagName) : [];
      if (siblings.length > 1) part += ':nth-of-type(' + (siblings.indexOf(node) + 1) + ')';
      parts.unshift(part);
      node = node.parentElement;
    }
    return parts.join(' > ');
  };
  document.addEventListener('click', (event) => {
    const element = event.target && event.target.closest ? event.target.closest('body *') : null;
    if (!element || element.closest('[data-braverton-preview-bridge]')) return;
    if (selected) selected.style.outline = selected.dataset.bravertonPreviousOutline || '';
    selected = element;
    selected.dataset.bravertonPreviousOutline = selected.style.outline || '';
    selected.style.outline = '2px solid #8b5cf6';
    const style = getComputedStyle(element);
    const payload = {
      selector: describe(element),
      tag: element.tagName.toLowerCase(),
      id: String(element.id || '').slice(0, 100),
      classes: String(element.className && typeof element.className === 'string' ? element.className : '').slice(0, 240),
      text: String(element.innerText || element.textContent || '').trim().slice(0, 500),
      color: style.color,
      backgroundColor: style.backgroundColor,
      fontSize: style.fontSize,
      fontFamily: style.fontFamily,
      margin: style.margin,
      padding: style.padding
    };
    window.parent.postMessage({ type: 'braverton:preview-select', payload }, '*');
  }, true);
})();
</script>`;
    let html = files['index.html'];
    if (!html.includes('data-braverton-preview-bridge')) {
      html = /<\\/body\\s*>/i.test(html) ? html.replace(/<\\/body\\s*>/i, bridge + '</body>') : html + bridge;
      const bytes = new TextEncoder().encode(html).byteLength;
      if (bytes > MAX_CLOUDFLARE_PREVIEW_FILE_BYTES) return { ok: false, code: 'file_too_large' };
      files['index.html'] = html;
      totalBytes += bytes - new TextEncoder().encode(value['index.html'] as string).byteLength;
      if (totalBytes > MAX_CLOUDFLARE_PREVIEW_TOTAL_BYTES) return { ok: false, code: 'file_too_large' };
    }
    return { ok: true, files, totalBytes, framework: 'static' };
  }

  let packageJson: Record<string, unknown> | null = null;
  try {
    const parsed: unknown = JSON.parse(files['package.json'] || '');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) packageJson = parsed as Record<string, unknown>;
  } catch {
    return { ok: false, code: 'invalid_files' };
  }
  const dependencies = {
    ...(packageJson?.dependencies && typeof packageJson.dependencies === 'object' ? packageJson.dependencies as Record<string, unknown> : {}),
    ...(packageJson?.devDependencies && typeof packageJson.devDependencies === 'object' ? packageJson.devDependencies as Record<string, unknown> : {}),
  };
  const hasNext = typeof dependencies.next === 'string' && dependencies.next.length > 0;
  const hasAppPage = ['app/page.tsx', 'app/page.jsx', 'app/page.js', 'src/app/page.tsx', 'src/app/page.jsx', 'src/app/page.js'].some(path => Object.hasOwn(files, path));
  const hasAppLayout = ['app/layout.tsx', 'app/layout.jsx', 'app/layout.js', 'src/app/layout.tsx', 'src/app/layout.jsx', 'src/app/layout.js'].some(path => Object.hasOwn(files, path));
  const hasPagesIndex = ['pages/index.tsx', 'pages/index.jsx', 'pages/index.js', 'src/pages/index.tsx', 'src/pages/index.jsx', 'src/pages/index.js'].some(path => Object.hasOwn(files, path));
  if (hasNext && ((hasAppPage && hasAppLayout) || hasPagesIndex)) {
    if (!injectNextPreviewBridge(files)) return { ok: false, code: 'invalid_files' };
    const injectedTotal = Object.values(files).reduce((sum, content) => sum + new TextEncoder().encode(content).byteLength, 0);
    if (Object.keys(files).length > MAX_CLOUDFLARE_PREVIEW_FILES || injectedTotal > MAX_CLOUDFLARE_PREVIEW_TOTAL_BYTES) {
      return { ok: false, code: 'file_too_large' };
    }
    return { ok: true, files, totalBytes: injectedTotal, framework: 'nextjs' };
  }
  return { ok: false, code: 'missing_index' };
}

export function getCloudflarePreviewWorkerName(prefix: string, projectId: string) {
  const safePrefix = prefix.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'braverton-preview';
  const suffix = projectId.replaceAll('-', '').toLowerCase().slice(0, 16);
  return (safePrefix + '-' + suffix).slice(0, 63);
}

export function isVerifiedCloudflareWorkerPreviewUrl(value: unknown, workerName: string): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    const labels = url.hostname.toLowerCase().split('.');
    return url.protocol === 'https:'
      && labels.length === 4
      && labels[0] === workerName.toLowerCase()
      && /^[a-z0-9-]{1,63}$/.test(labels[1])
      && labels[2] === 'workers'
      && labels[3] === 'dev'
      && !url.port
      && url.pathname === '/'
      && !url.search
      && !url.hash
      && !url.username
      && !url.password;
  } catch {
    return false;
  }
}
