export type InstantTsxPreviewResult =
  | { supported: true; document: string }
  | { supported: false; reason: string };

const MAX_FILES = 80;
const MAX_FILE_BYTES = 500_000;
const MAX_TOTAL_BYTES = 2_000_000;

function safeJson(value: unknown) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

/** Builds an opaque-origin iframe shell; generated TSX executes only inside it. */
export function buildInstantTsxPreview(files: Record<string, string>): InstantTsxPreviewResult {
  const entries = Object.entries(files);
  if (!entries.length || entries.length > MAX_FILES) {
    return { supported: false, reason: 'The saved project has no source files or exceeds the instant preview file limit.' };
  }
  let total = 0;
  const normalized: Record<string, string> = {};
  for (const [rawPath, content] of entries) {
    const path = rawPath.replace(/^\.\//, '').replace(/^\//, '');
    if (!path || path.split('/').some(part => part === '..' || part === '.')) continue;
    if (typeof content !== 'string') continue;
    const bytes = new TextEncoder().encode(content).byteLength;
    if (bytes > MAX_FILE_BYTES) return { supported: false, reason: 'A project source file is too large for instant preview.' };
    total += bytes;
    if (total > MAX_TOTAL_BYTES) return { supported: false, reason: 'Project source exceeds the instant preview size limit.' };
    normalized[path] = content;
  }
  const mountEntry = ['src/main.tsx', 'src/main.jsx', 'src/index.tsx', 'src/index.jsx']
    .find(path => typeof normalized[path] === 'string');
  const appEntry = mountEntry || ['src/App.tsx', 'src/App.jsx']
    .find(path => typeof normalized[path] === 'string');
  if (!appEntry) return { supported: false, reason: 'Instant React preview needs src/App.tsx, src/main.tsx, or src/index.tsx.' };

  const payload = safeJson(normalized);
  const app = safeJson(appEntry);
  const html = `<!doctype html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' https://cdn.jsdelivr.net https://cdn.tailwindcss.com https://esm.sh; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com data:; img-src https://images.unsplash.com https://plus.unsplash.com https://images.pexels.com data: blob:; connect-src https://cdn.jsdelivr.net https://esm.sh; media-src https: data: blob:; object-src 'none'; base-uri 'none'; form-action 'none'"/>
<script src="https://cdn.tailwindcss.com"></script><style>html,body,#root{min-height:100%;margin:0}body{font-family:Inter,ui-sans-serif,system-ui,sans-serif}</style></head><body><div id="root"><div style="padding:24px;color:#64748b;font:14px system-ui">Preparing instant preview…</div></div>
<script type="importmap">{"imports":{"react":"https://esm.sh/react@19.1.0","react/jsx-runtime":"https://esm.sh/react@19.1.0/jsx-runtime","react-dom":"https://esm.sh/react-dom@19.1.0","react-dom/client":"https://esm.sh/react-dom@19.1.0/client","lucide-react":"https://esm.sh/lucide-react@0.468.0?external=react","framer-motion":"https://esm.sh/framer-motion@11.18.2?external=react"}}</script>
<script type="module">
const files = ${payload};
const entry = ${app};
const report = message => parent.postMessage({type:'braverton:instant-preview-error',message:String(message).slice(0,300)},'*');
try {
  const module = await import('https://cdn.jsdelivr.net/npm/esbuild-wasm@0.25.4/esm/browser.min.js');
  const esbuild = module.default || module;
  await esbuild.initialize({wasmURL:'https://cdn.jsdelivr.net/npm/esbuild-wasm@0.25.4/esbuild.wasm',worker:false});
  const normalize = path => path.replace(/^\\.\\//,'').replace(/^\\//,'');
  const resolve = (specifier, importer) => {
    let candidate = specifier;
    if (specifier.startsWith('@/')) candidate = 'src/' + specifier.slice(2);
    else if (specifier.startsWith('./') || specifier.startsWith('../')) {
      const parts = normalize(importer).split('/'); parts.pop();
      for (const part of specifier.split('/')) {
        if (!part || part === '.') continue;
        if (part === '..') parts.pop(); else parts.push(part);
      }
      candidate = parts.join('/');
    } else return null;
    candidate = normalize(candidate);
    const candidates = /\\.[a-z0-9]+$/i.test(candidate) ? [candidate] :
      [candidate+'.tsx',candidate+'.ts',candidate+'.jsx',candidate+'.js',candidate+'.css',candidate+'.svg',candidate+'.png',candidate+'.jpg',candidate+'.jpeg',candidate+'.webp',candidate+'.gif',candidate+'/index.tsx',candidate+'/index.ts',candidate+'/index.jsx',candidate+'/index.js'];
    return candidates.find(path => Object.prototype.hasOwnProperty.call(files,path)) || null;
  };
  const entryPath = entry.startsWith('src/main.') || entry.startsWith('src/index.')
    ? entry : '__braverton_preview_entry.tsx';
  if (entryPath !== entry) {
    files[entryPath] = 'import React from "react"; import {createRoot} from "react-dom/client"; import App from "./'+entry+'"; createRoot(document.getElementById("root")).render(React.createElement(React.StrictMode,null,React.createElement(App)));';
  }
  const plugin = {name:'braverton-saved-files',setup(build) {
    build.onResolve({filter:/.*/}, args => {
      if (args.kind === 'entry-point') return {path:args.path,namespace:'braverton'};
      const path = resolve(args.path,args.importer);
      if (path) return {path,namespace:'braverton'};
      if (/^(react|react-dom|react-dom\\/client|lucide-react|framer-motion)(\\/.*)?$/.test(args.path)) return {path:args.path,external:true};
      return {errors:[{text:'Preview could not resolve import "'+args.path+'" from '+args.importer}]};
    });
    build.onLoad({filter:/.*/,namespace:'braverton'}, args => {
      const content = files[args.path];
      if (typeof content !== 'string') return {errors:[{text:'Missing saved source file: '+args.path}]};
      const ext = args.path.split('.').pop().toLowerCase();
      const loader = ext === 'tsx' ? 'tsx' : ext === 'ts' ? 'ts' : ext === 'jsx' ? 'jsx' : ext === 'css' ? 'css' : ['svg','png','jpg','jpeg','webp','gif'].includes(ext) ? 'dataurl' : 'js';
      return {contents:content,loader,resolveDir:args.path.split('/').slice(0,-1).join('/')};
    });
  }};
  const result = await esbuild.build({entryPoints:[entryPath],bundle:true,write:false,format:'esm',platform:'browser',target:['es2020'],jsx:'automatic',plugins:[plugin],external:['react','react/jsx-runtime','react-dom','react-dom/client','lucide-react','framer-motion'],logLevel:'silent'});
  const js = result.outputFiles.find(file => file.path.endsWith('.js'))?.text || '';
  const css = result.outputFiles.filter(file => file.path.endsWith('.css')).map(file=>file.text).join('\\n');
  if (css) { const style=document.createElement('style'); style.textContent=css; document.head.append(style); }
  const script=document.createElement('script'); script.type='module'; script.textContent=js; document.body.append(script);
  parent.postMessage({type:'braverton:instant-preview-ready'},'*');
} catch (error) {
  document.getElementById('root').innerHTML='<div style="padding:24px;color:#991b1b;font:14px system-ui">Instant preview could not compile this project. The hosted preview will continue separately.</div>';
  report(error instanceof Error ? error.message : error);
}
window.addEventListener('error',event=>report(event.message||'Runtime error'));
window.addEventListener('unhandledrejection',event=>report(event.reason||'Unhandled promise rejection'));
</script></body></html>`;
  return { supported: true, document: html };
}
