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
  const showRuntimeError = (value) => {
    const message = String(value && value.message || value || 'Unknown application error').slice(0, 220);
    if (document.getElementById('braverton-preview-runtime-error')) return;
    const panel = document.createElement('aside');
    panel.id = 'braverton-preview-runtime-error';
    panel.dataset.bravertonPreviewBridge = 'true';
    panel.setAttribute('role', 'alert');
    panel.style.cssText = 'position:fixed;z-index:2147483647;left:12px;right:12px;bottom:12px;max-width:680px;margin:0 auto;padding:14px 16px;border:1px solid #fca5a5;border-radius:12px;background:#fff7f7;color:#7f1d1d;box-shadow:0 12px 40px #0003;font:13px/1.45 system-ui,sans-serif';
    const heading = document.createElement('strong');
    heading.textContent = 'Preview runtime error';
    const detail = document.createElement('p');
    detail.textContent = message;
    detail.style.cssText = 'margin:6px 0 0;overflow-wrap:anywhere';
    panel.append(heading, detail);
    document.body.appendChild(panel);
    window.parent.postMessage({ type: 'braverton-preview-error', message }, '*');
  };
  window.addEventListener('error', (event) => showRuntimeError(event.error || event.message));
  window.addEventListener('unhandledrejection', (event) => showRuntimeError(event.reason));
  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || !event.data || event.data.type !== 'braverton:preview-data-capability') return;
    if (typeof event.data.token !== 'string' || event.data.token.length > 2048
      || typeof event.data.projectId !== 'string' || !/^[0-9a-f-]{36}$/i.test(event.data.projectId)
      || typeof event.data.apiBase !== 'string') return;
    let apiUrl;
    try { apiUrl = new URL(event.data.apiBase); } catch { return; }
    if (apiUrl.protocol !== 'https:' || apiUrl.origin !== event.origin
      || apiUrl.pathname !== '/api/workspaces/' + encodeURIComponent(event.data.projectId) + '/preview/data'
      || apiUrl.search || apiUrl.hash || apiUrl.username || apiUrl.password) return;
    Object.defineProperty(window, '__BRAVERTON_PREVIEW_CAPABILITY__', {
      configurable: true, writable: false, enumerable: false,
      value: Object.freeze({ token: event.data.token, projectId: event.data.projectId, apiBase: apiUrl.toString(), receivedAt: Date.now() }),
    });
    window.dispatchEvent(new CustomEvent('braverton:preview-data-ready'));
  });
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
  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || !event.data || event.data.type !== 'braverton:preview-style' || !selected) return;
    const styles = event.data.styles;
    if (!styles || typeof styles !== 'object' || Array.isArray(styles)) return;
    const allowed = new Set(['color','background-color','font-size','font-family','font-weight','line-height','letter-spacing','margin','padding','width','height','min-width','max-width','min-height','max-height','gap','opacity','display','align-items','justify-content','object-fit','text-decoration','text-transform','border-radius','border-color','border-width','border-style','text-align']);
    for (const [property, value] of Object.entries(styles)) {
      if (!allowed.has(property) || typeof value !== 'string' || value.length > 120 || /[;{}<>\u0000-\u001f\\]/.test(value)) continue;
      selected.style.setProperty(property, value);
    }
  });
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
      fontFamily: style.fontFamily, margin: style.margin, padding: style.padding,
      width: style.width, height: style.height, textAlign: style.textAlign, borderRadius: style.borderRadius,
      display: style.display, alignItems: style.alignItems, justifyContent: style.justifyContent,
      gap: style.gap, opacity: style.opacity, objectFit: style.objectFit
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
      const source = files[appLayout];
      const bodyIndex = source.toLowerCase().lastIndexOf('</body');
      if (bodyIndex < 0) return false;
      files[appLayout] = source.slice(0, bodyIndex) + scriptTag + source.slice(bodyIndex);
    }
  } else {
    const documentPath = ['pages/_document.tsx', 'pages/_document.jsx', 'pages/_document.js', 'src/pages/_document.tsx', 'src/pages/_document.jsx', 'src/pages/_document.js']
      .find(path => Object.hasOwn(files, path));
    if (documentPath) {
      if (!files[documentPath].includes(scriptTag)) {
        const source = files[documentPath];
        const bodyIndex = source.toLowerCase().lastIndexOf('</body');
        if (bodyIndex < 0) return false;
        files[documentPath] = source.slice(0, bodyIndex) + scriptTag + source.slice(bodyIndex);
      }
    } else {
      const root = Object.hasOwn(files, 'src/pages/index.tsx') || Object.hasOwn(files, 'src/pages/index.jsx') || Object.hasOwn(files, 'src/pages/index.js') ? 'src/pages' : 'pages';
      files[`${root}/_document.js`] = "import { Html, Head, Main, NextScript } from 'next/document';\nexport default function Document() { return <Html><Head /><body><Main /><NextScript /><script src='/braverton-preview-bridge.js' defer /></body></Html>; }\n";
    }
  }
  return true;
}

/** Complete minimal App Router projects before persistence or preview validation. */
export function ensureNextJsPreviewScaffold(value: unknown): { files: Record<string, string>; addedFiles: Record<string, string> } {
  const files: Record<string, string> = value && typeof value === 'object' && !Array.isArray(value) ? { ...(value as Record<string, string>) } : {};
  const addedFiles: Record<string, string> = {};
  const appRoot = ['app/page.tsx','app/page.jsx','app/page.js'].some(path => Object.hasOwn(files, path)) ? 'app' :
    ['src/app/page.tsx','src/app/page.jsx','src/app/page.js'].some(path => Object.hasOwn(files, path)) ? 'src/app' : '';
  if (!appRoot) return { files, addedFiles };
  const setFile = (path: string, content: string) => {
    if (typeof files[path] === 'string' && files[path] === content) return;
    files[path] = content;
    addedFiles[path] = content;
  };
  const addFile = (path: string, content: string) => {
    if (typeof files[path] === 'string' && files[path].trim()) return;
    setFile(path, content);
  };
  let existing: Record<string, any> = {};
  try {
    const parsed = JSON.parse(files['package.json'] || '');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) existing = parsed;
  } catch { /* Replace malformed manifests with a valid preview manifest. */ }
  const existingDependencies = existing.dependencies && typeof existing.dependencies === 'object' ? existing.dependencies : {};
  const existingDevDependencies = existing.devDependencies && typeof existing.devDependencies === 'object' ? existing.devDependencies : {};
  const declaredTailwind = String(existingDependencies.tailwindcss || existingDevDependencies.tailwindcss || '^4.1.13');
  const tailwindMajor = Number(declaredTailwind.match(/\d+/)?.[0] || 4);
  const isTailwindV4 = tailwindMajor >= 4;
  const required = { next: '^16.3.6', react: '^19.1.0', 'react-dom': '^19.1.0', 'lucide-react': '^0.468.0', 'framer-motion': '^11.18.2', tailwindcss: declaredTailwind };
  const dependencies = { ...existingDependencies };
  for (const [name, version] of Object.entries(required)) {
    if (!dependencies[name] && !existingDevDependencies[name]) dependencies[name] = version;
  }
  const devDependencies = { ...existingDevDependencies };
  if (isTailwindV4) {
    devDependencies['@tailwindcss/postcss'] = devDependencies['@tailwindcss/postcss'] || existingDependencies['@tailwindcss/postcss'] || declaredTailwind;
    devDependencies.postcss = devDependencies.postcss || existingDependencies.postcss || '^8.5.6';
  } else {
    devDependencies.postcss = devDependencies.postcss || existingDependencies.postcss || '^8.5.6';
    devDependencies.autoprefixer = devDependencies.autoprefixer || existingDependencies.autoprefixer || '^10.4.21';
  }
  setFile('package.json', JSON.stringify({ ...existing, name: existing.name || 'braverton-preview', private: true,
    scripts: { dev: 'next dev', build: 'next build', start: 'next start', ...(existing.scripts || {}) },
    dependencies, devDependencies }, null, 2) + '\n');

  addFile('tailwind.config.ts', `import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: { extend: { fontFamily: { sans: ['Inter', 'Plus Jakarta Sans', 'ui-sans-serif', 'system-ui'] } } },
  plugins: [],
};

export default config;
`);
  const postcssPath = ['postcss.config.mjs', 'postcss.config.js', 'postcss.config.cjs'].find(path => typeof files[path] === 'string') || 'postcss.config.mjs';
  const useEsmPostcss = postcssPath.endsWith('.mjs') || (postcssPath.endsWith('.js') && existing.type === 'module');
  const postcssContent = useEsmPostcss
    ? (isTailwindV4 ? "export default { plugins: { '@tailwindcss/postcss': {} } };\\n" : "export default { plugins: { tailwindcss: { config: './tailwind.config.ts' }, autoprefixer: {} } };\\n")
    : (isTailwindV4 ? "module.exports = { plugins: { '@tailwindcss/postcss': {} } };\\n" : "module.exports = { plugins: { tailwindcss: { config: './tailwind.config.ts' }, autoprefixer: {} } };\\n");
  const currentPostcss = typeof files[postcssPath] === 'string' ? files[postcssPath] : '';
  const hasExpectedPostcssPlugin = isTailwindV4
    ? currentPostcss.includes('@tailwindcss/postcss')
    : currentPostcss.includes('tailwindcss') && !currentPostcss.includes('@tailwindcss/postcss');
  if (!hasExpectedPostcssPlugin) setFile(postcssPath, postcssContent);

  const globalCssPath = appRoot + '/globals.css';
  const configRelativePath = appRoot === 'app' ? '../tailwind.config.ts' : '../../tailwind.config.ts';
  const v4Import = '@import "tailwindcss";';
  const fontImport = '@import url("https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap");';
  const v3Directives = '@tailwind base;\n@tailwind components;\n@tailwind utilities;';
  let globalCss = typeof files[globalCssPath] === 'string' ? files[globalCssPath] : '';
  if (!globalCss.trim()) {
    globalCss = isTailwindV4
      ? fontImport + '\n' + v4Import + '\n@config "' + configRelativePath + '";\n@theme { --font-sans: "Inter", "Plus Jakarta Sans", ui-sans-serif, system-ui; }\n:root { color-scheme: light; }\nhtml, body { min-height: 100%; }\nbody { font-family: Inter, "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif; }\n'
      : fontImport + '\n' + v3Directives + '\nhtml, body { min-height: 100%; }\nbody { font-family: Inter, "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif; }\n';
  } else if (isTailwindV4) {
    globalCss = globalCss.replace(/^\s*@tailwind\s+(?:base|components|utilities)\s*;?\s*$/gm, '');
    globalCss = globalCss.replace(/^\s*@import\s+["']tailwindcss["']\s*;?\s*$/gm, '');
    if (!globalCss.includes(fontImport)) globalCss = fontImport + '\n' + globalCss;
    if (!globalCss.includes(v4Import)) {
      const fontImportIndex = globalCss.indexOf(fontImport);
      globalCss = fontImportIndex === 0
        ? fontImport + '\n' + v4Import + globalCss.slice(fontImport.length)
        : v4Import + '\n' + globalCss;
    }
    const configDirective = '@config "' + configRelativePath + '";';
    if (!globalCss.includes(configDirective)) {
      globalCss = globalCss.replace(/^\s*@config\s+["'][^"']+["']\s*;?\s*$/gm, '');
      globalCss = globalCss.replace(v4Import, v4Import + '\n' + configDirective);
    }
    if (!globalCss.includes('--font-sans')) globalCss += '\n@theme { --font-sans: "Inter", "Plus Jakarta Sans", ui-sans-serif, system-ui; }\n';
  } else {
    globalCss = globalCss
      .replace(/^\s*@import\s+["']tailwindcss["']\s*;?\s*$/gm, '')
      .replace(/^\s*@tailwind\s+(?:base|components|utilities)\s*;?\s*$/gm, '');
    if (!globalCss.includes(fontImport)) globalCss = fontImport + '\n' + globalCss;
    globalCss = globalCss.replace(fontImport + '\n', '');
    globalCss = fontImport + '\n' + v3Directives + '\n' + globalCss;
  }
  setFile(globalCssPath, globalCss);

  const layoutPath = [appRoot + '/layout.tsx', appRoot + '/layout.jsx', appRoot + '/layout.js'].find(path => typeof files[path] === 'string') || appRoot + '/layout.tsx';
  addFile(layoutPath, "import type { ReactNode } from 'react';\nimport './globals.css';\n\nexport const metadata = { title: 'Braverton Project', description: 'A project preview built with Braverton.' };\n\nexport default function RootLayout({ children }: { children: ReactNode }) {\n  return <html lang=\"en\"><body>{children}</body></html>;\n}\n");
  let layout = files[layoutPath];
  if (!/import\s+["'][^"']*globals\.css["']/.test(layout)) {
    const directive = layout.match(/^\s*(["'])use client\1\s*;?/);
    layout = directive
      ? layout.slice(0, directive[0].length) + "\nimport './globals.css';" + layout.slice(directive[0].length)
      : "import './globals.css';\n" + layout;
    setFile(layoutPath, layout);
  }
  addFile('tsconfig.json', '{\n  "compilerOptions": { "target": "ES2017", "lib": ["dom", "dom.iterable", "esnext"], "allowJs": true, "skipLibCheck": true, "strict": false, "noEmit": true, "esModuleInterop": true, "module": "esnext", "moduleResolution": "bundler", "resolveJsonModule": true, "isolatedModules": true, "jsx": "preserve", "incremental": true, "plugins": [{ "name": "next" }] },\n  "include": ["next-env.d.ts", ".next/types/**/*.ts", "**/*.ts", "**/*.tsx"],\n  "exclude": ["node_modules"]\n}\n');
  addFile('next.config.mjs', "/** @type {import('next').NextConfig} */\nconst nextConfig = {};\nexport default nextConfig;\n");
  return { files, addedFiles };
}
/**
 * Recover legacy Bram saves that stored a complete HTML document in a .tsx/.ts
 * artifact. This only creates a preview input; it never rewrites workspace source.
 */
export function recoverHtmlPreviewEntry(value: unknown): Record<string, string> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const files = Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
  if (Object.hasOwn(files, 'index.html')) return files;
  const candidates = Object.entries(files)
    .filter(([path, content]) => /\.(?:tsx?|jsx?)$/i.test(path)
      && /^(?:\uFEFF?\s*<!doctype\s+html\b|\uFEFF?\s*<html\b)/i.test(content.trim()))
    .sort(([left], [right]) => {
      const revision = (path: string) => Number(path.match(/bram-response-(\d+)/i)?.[1] || 0);
      return revision(right) - revision(left);
    });
  if (!candidates.length) return files;
  files['index.html'] = candidates[0][1];
  return files;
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

  // Prefer a valid Next.js app over a leftover root index.html from an older
  // static export. Otherwise the static fallback can silently publish stale HTML.
  let packageJson: Record<string, unknown> | null = null;
  try {
    const parsed: unknown = JSON.parse(files['package.json'] || '');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) packageJson = parsed as Record<string, unknown>;
  } catch {
    packageJson = null;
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

  if (Object.hasOwn(files, 'index.html')) {
    const scriptPath = 'braverton-preview-bridge.js';
    const scriptTag = '<script src="/braverton-preview-bridge.js" defer></script>';
    files[scriptPath] = PREVIEW_BRIDGE_SCRIPT;
    let html = files['index.html'];
    if (!html.includes(scriptTag)) {
      const bodyIndex = html.toLowerCase().lastIndexOf('</body');
      html = bodyIndex >= 0 ? html.slice(0, bodyIndex) + scriptTag + html.slice(bodyIndex) : html + scriptTag;
    }
    files['index.html'] = html;
    const injectedTotal = Object.values(files).reduce((sum, content) => sum + new TextEncoder().encode(content).byteLength, 0);
    if (Object.keys(files).length > MAX_CLOUDFLARE_PREVIEW_FILES || injectedTotal > MAX_CLOUDFLARE_PREVIEW_TOTAL_BYTES
      || new TextEncoder().encode(html).byteLength > MAX_CLOUDFLARE_PREVIEW_FILE_BYTES) {
      return { ok: false, code: 'file_too_large' };
    }
    return { ok: true, files, totalBytes: injectedTotal, framework: 'static' };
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
