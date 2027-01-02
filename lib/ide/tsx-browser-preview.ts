import { BRAM_ESBUILD_LOADER_BY_EXTENSION } from './esbuild-loader-map.ts';

const MAX_SOURCE_FILES = 120;
const MAX_SOURCE_BYTES = 2_500_000;
const ESBUILD_VERSION = '0.25.12';
const ESBUILD_MODULE = 'https://cdn.jsdelivr.net/npm/esbuild-wasm@' + ESBUILD_VERSION + '/esm/browser.min.js';
const ESBUILD_WASM = 'https://cdn.jsdelivr.net/npm/esbuild-wasm@' + ESBUILD_VERSION + '/esbuild.wasm';

function jsonForScript(value: unknown) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

function findTsxEntry(files: Record<string, string>) {
  return [
    'app/page.tsx', 'app/page.jsx', 'app/page.js',
    'src/app/page.tsx', 'src/app/page.jsx', 'src/app/page.js',
    'pages/index.tsx', 'pages/index.jsx', 'pages/index.js',
    'src/pages/index.tsx', 'src/pages/index.jsx', 'src/pages/index.js',
    'src/App.tsx', 'src/App.jsx', 'src/App.js', 'App.tsx', 'App.jsx', 'App.js',
  ].find(path => typeof files[path] === 'string');
}

function getAppRoutes(files: Record<string, string>) {
  const paths = Object.keys(files).filter(path =>
    /^(?:src\/)?app\/(?:.*\/)?page\.(?:tsx|ts|jsx|js)$/i.test(path),
  );
  const routes = paths.map(path => {
    const withoutRoot = path.replace(/^(?:src\/)?app\//, '');
    const route = withoutRoot.replace(/\/?page\.(?:tsx|ts|jsx|js)$/i, '');
    const segments = route.split('/').filter(segment => segment && !/^\(.+\)$/.test(segment));
    return { path, route: segments.length ? '/' + segments.join('/') : '/' };
  }).sort((a, b) => a.route.length - b.route.length);
  if (!routes.length) {
    const entry = findTsxEntry(files);
    return entry ? [{ path: entry, route: '/' }] : [];
  }
  return routes;
}

export function buildInstantTsxPreview(files: Record<string, string>) {
  const entries = Object.entries(files);
  const routes = getAppRoutes(files);
  if (!routes.length) return { supported: false as const, reason: 'No supported React TSX entry file was found.' };
  if (entries.length > MAX_SOURCE_FILES) return { supported: false as const, reason: 'The project has too many files for instant browser compilation.' };
  const bytes = entries.reduce((sum, [path, source]) => sum + path.length + (typeof source === 'string' ? new TextEncoder().encode(source).byteLength : 0), 0);
  if (bytes > MAX_SOURCE_BYTES || entries.some(([, source]) => typeof source !== 'string')) {
    return { supported: false as const, reason: 'The saved source exceeds the instant preview size limit or contains non-text files.' };
  }

  const compilerFiles = { ...files };
  const layoutPath = ['app/layout.tsx', 'app/layout.jsx', 'app/layout.js', 'src/app/layout.tsx', 'src/app/layout.jsx', 'src/app/layout.js']
    .find(path => typeof compilerFiles[path] === 'string');
  if (layoutPath) {
    // Root layouts are React wrappers in this iframe. Never nest document-level
    // html/body elements inside the iframe's already-existing document body.
    compilerFiles[layoutPath] = compilerFiles[layoutPath]
      .replace(/<html\b[^>]*>/gi, '<div data-braverton-document-root>')
      .replace(/<\/html\s*>/gi, '</div>')
      .replace(/<body\b([^>]*)>/gi, '<div$1 data-braverton-document-body>')
      .replace(/<\/body\s*>/gi, '</div>');
  }

  const packageJson = (() => {
    try { return JSON.parse(compilerFiles['package.json'] || '{}') as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> }; }
    catch { return {}; }
  })();
  const dependencies = { ...(packageJson.dependencies || {}), ...(packageJson.devDependencies || {}) };
  const importMap: Record<string, string> = {
    react: 'https://esm.sh/react@19.1.0',
    'react/jsx-runtime': 'https://esm.sh/react@19.1.0/jsx-runtime',
    'react-dom/client': 'https://esm.sh/react-dom@19.1.0/client?external=react',
  };
  const packages = Object.keys(dependencies).filter(name => /^[a-zA-Z0-9@._/-]+$/.test(name));
  for (const name of packages) {
    if (name === 'react' || name === 'react-dom') continue;
    const version = String(dependencies[name] || 'latest').replace(/[^0-9a-zA-Z.^~*-]/g, '') || 'latest';
    importMap[name] = 'https://esm.sh/' + name + '@' + version + '?external=react,react-dom';
    importMap[name + '/'] = 'https://esm.sh/' + name + '@' + version + '/?external=react,react-dom';
  }
  const external = [...new Set(['react', 'react/jsx-runtime', 'react-dom/client', ...packages])];
  const fontNames = new Set<string>();
  for (const source of Object.values(compilerFiles)) {
    const imports = source.matchAll(/import\s*\{([^}]+)\}\s*from\s*['"]next\/font\/google['"]/g);
    for (const match of imports) {
      for (const part of match[1].split(',')) {
        const name = part.trim().split(/\s+as\s+/)[0].trim();
        if (/^[A-Za-z_$][\w$]*$/.test(name)) fontNames.add(name);
      }
    }
  }
  const fontShim = [...fontNames].map(name =>
    'export const ' + name + '=(options={})=>({className:"font-google-' + name.toLowerCase() + '",style:{fontFamily:"' + name + '"},variable:options.variable||""});'
  ).join('');
  const cssText = Object.entries(compilerFiles)
    .filter(([path, source]) => path.toLowerCase().endsWith('.css') && !path.toLowerCase().endsWith('.module.css') && typeof source === 'string')
    .map(([path, source]) => {
      const browserCss = source
        .replace(/^\s*@tailwind\s+(?:base|components|utilities)\s*;?\s*$/gm, '')
        .replace(/^\s*@import\s+["']tailwindcss["']\s*;?\s*$/gm, '')
        .replace(/^\s*@config\s+["'][^"']+["']\s*;?\s*$/gm, '')
        .replace(/^\s*@import\s+url\(["'][^"']*fonts\.googleapis\.com[^"']*["']\)\s*;?\s*$/gm, '')
        .replace(/@theme\s*\{([^{}]*)\}/g, ':root {$1}');
      return '/* ' + path.replace(/\*\//g, '* /') + ' */\n' + browserCss;
    })
    .join('\n');
  const projectCss = cssText
    ? '<style id="braverton-preview-project-css">' + cssText.replace(/<\/style/gi, '<\\/style') + '</style>'
    : '';
  const fileJson = jsonForScript(compilerFiles).replace(/<\/script/gi, '<\\/script');
  const routeJson = jsonForScript(routes);
  const importMapJson = jsonForScript(importMap).replace(/<\/script/gi, '<\\/script');
  const csp = "default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob: https://cdn.jsdelivr.net https://esm.sh https://cdn.tailwindcss.com; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src data: https://fonts.gstatic.com; img-src data: blob: https://images.unsplash.com https://images.pexels.com https://plus.unsplash.com; connect-src https://cdn.jsdelivr.net https://esm.sh; form-action 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'";
  const layoutImport = layoutPath ? 'import RootLayout from ' + JSON.stringify('./' + layoutPath) + ';' : '';
  const routeImports = routes.map((route, index) => 'import Route' + index + ' from ' + JSON.stringify('./' + route.path) + ';').join('\n');
  const routeTable = routes.map((route, index) => ({ path: route.route, component: 'Route' + index }));
  const globalCss = !layoutPath
    ? ['app/globals.css', 'src/app/globals.css', 'styles/globals.css'].find(path => typeof compilerFiles[path] === 'string')
    : null;
  const globalCssImport = globalCss ? 'import ' + JSON.stringify('./' + globalCss) + ';' : '';
  const routeBindings = routeTable.map(route => '{path:' + JSON.stringify(route.path) + ',component:' + route.component + '}').join(',');
  const loaderByExtension = JSON.stringify(BRAM_ESBUILD_LOADER_BY_EXTENSION);
  const virtual = [
    'import React from "react";',
    'import {createRoot} from "react-dom/client";',
    layoutImport,
    routeImports,
    globalCssImport,
    'const routes=[' + routeBindings + '];',
    'const subscribe=callback=>{window.addEventListener("popstate",callback);window.addEventListener("braverton:navigate",callback);return()=>{window.removeEventListener("popstate",callback);window.removeEventListener("braverton:navigate",callback)}};',
    'const usePathname=()=>React.useSyncExternalStore(subscribe,()=>String(window.__bravertonPreviewPath||"/").split("?")[0].split("#")[0],()=>"/");',
    'const matches=(pattern,path)=>{const a=pattern.split("/").filter(Boolean),b=path.split("/").filter(Boolean);if(a.length!==b.length)return false;return a.every((part,index)=>part.startsWith("[")&&part.endsWith("]")||part===b[index])};',
    'function PreviewApp(){const pathname=usePathname();const route=routes.find(item=>matches(item.path,pathname))||routes.find(item=>item.path==="/")||routes[0];const page=React.createElement(route.component);return ' + (layoutPath ? 'React.createElement(RootLayout,null,page)' : 'page') + ';}',
    'class PreviewErrorBoundary extends React.Component{constructor(props){super(props);this.state={error:null}}static getDerivedStateFromError(error){return{error}}componentDidCatch(error){window.parent.postMessage({type:"braverton-preview-error",message:String(error&&error.message||error).slice(0,240)},"*")}render(){if(this.state.error)return React.createElement("div",{style:{margin:24,padding:20,border:"1px solid #ef4444",borderRadius:14,color:"#991b1b",background:"#fff7f7",fontFamily:"system-ui"}},React.createElement("h2",null,"Instant preview runtime error"),React.createElement("p",null,String(this.state.error.message||this.state.error)),React.createElement("button",{onClick:()=>this.setState({error:null}),style:{padding:"9px 14px",borderRadius:8,background:"#6d28d9",color:"#fff",border:0}},"Retry instant preview"));return this.props.children}}',
    'window.__bravertonMountPreview=()=>createRoot(document.getElementById("root")).render(React.createElement(PreviewErrorBoundary,null,React.createElement(PreviewApp)));',
  ].join('\n');

  const fontLinks = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">';
  const html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="' + csp + '">' + fontLinks +
    '<script type="importmap">' + importMapJson + '</script><script src="https://cdn.tailwindcss.com"></script>' + projectCss + '<style>html,body,#root{min-height:100%;margin:0}body{font-family:Inter,"Plus Jakarta Sans",system-ui,sans-serif}#root{min-height:100vh}</style></head><body><div id="root" style="padding:24px;color:#64748b;font:14px system-ui">Compiling saved project…</div>' +
    '<script type="module">const files=' + fileJson + ';const routes=' + routeJson + ';const entry=' + jsonForScript(routes[0].path) + ';const external=' + jsonForScript(external) + ';' +
    'const root=document.getElementById("root");let run=0;const report=m=>{run++;const message=String(m&&m.message||m||"Unknown instant preview error").slice(0,240);window.parent.postMessage({type:"braverton-preview-error",message},"*");const card=document.createElement("section");card.style.cssText="max-width:560px;margin:28px auto;padding:22px;border:1px solid #fecaca;border-radius:16px;background:#fff7f7;color:#7f1d1d;font:14px/1.5 system-ui";const title=document.createElement("h2");title.textContent="Instant preview could not start";title.style.cssText="font-size:16px;font-weight:700;margin:0 0 8px";const detail=document.createElement("p");detail.textContent=message;detail.style.cssText="white-space:pre-wrap;overflow-wrap:anywhere;margin:0 0 16px";const button=document.createElement("button");button.textContent="Retry instant preview";button.style.cssText="border:0;border-radius:9px;padding:10px 14px;background:#6d28d9;color:white;font-weight:600;cursor:pointer";button.onclick=()=>start();card.append(title,detail,button);root.replaceChildren(card)};' +
    'addEventListener("error",event=>report(event.error||event.message||"Preview runtime error"));addEventListener("unhandledrejection",event=>report(event.reason||"Unhandled preview promise rejection"));' +
    'const norm=p=>{const out=[];for(const part of p.split(String.fromCharCode(92)).join("/").split("/")){if(!part||part===".")continue;if(part===".."){if(!out.length)throw Error("Import escapes project root");out.pop()}else out.push(part)}return out.join("/")};' +
    'const resolve=(request,importer)=>{let base;if(request.startsWith("@/"))base=request.slice(2);else if(request.startsWith("/"))base=request.slice(1);else base=norm((importer.includes("/")?importer.slice(0,importer.lastIndexOf("/")+1):"")+request);const extensions=[".tsx",".ts",".jsx",".js",".json",".css"];const candidates=[base,...extensions.map(ext=>base.endsWith(ext)?base:base+ext),...["index.tsx","index.ts","index.jsx","index.js"].map(name=>(base.endsWith("/")?base.slice(0,-1):base)+"/"+name)];return candidates.find(path=>Object.prototype.hasOwnProperty.call(files,path))||null};' +
    'let routeHistory=["/"];let routeIndex=0;window.__bravertonPreviewPath="/";const navigate=(target,replace)=>{if(typeof target==="number"){routeIndex=Math.max(0,Math.min(routeHistory.length-1,routeIndex+target));window.__bravertonPreviewPath=routeHistory[routeIndex]}else{const url=new URL(target,"https://braverton-preview.local"+(window.__bravertonPreviewPath||"/"));if(url.origin!=="https://braverton-preview.local")return;const next=url.pathname+url.search+url.hash;if(replace){routeHistory[routeIndex]=next}else{routeHistory=routeHistory.slice(0,routeIndex+1);routeHistory.push(next);routeIndex++}window.__bravertonPreviewPath=next}window.dispatchEvent(new Event("braverton:navigate"))};window.__bravertonNavigate=navigate;' +
    'document.addEventListener("click",event=>{const anchor=event.target&&event.target.closest?event.target.closest("a[href]"):null;if(!anchor||anchor.target==="_blank"||anchor.hasAttribute("download"))return;const href=anchor.getAttribute("href")||"";if(!href||href.startsWith("#")||href.startsWith("//")||href.includes("://")||href.startsWith("mailto:")||href.startsWith("tel:"))return;event.preventDefault();navigate(href,false)},true);' +
    'const navigationShim="import React from \\"react\\";const subscribe=callback=>{window.addEventListener(\\"braverton:navigate\\",callback);return()=>window.removeEventListener(\\"braverton:navigate\\",callback)};export function usePathname(){return React.useSyncExternalStore(subscribe,()=>String(window.__bravertonPreviewPath||\\"/\\").split(\\"?\\")[0].split(\\"#\\")[0],()=>\\"/\\")}export function useSearchParams(){const value=React.useSyncExternalStore(subscribe,()=>String(window.__bravertonPreviewPath||\\"/\\"),()=>\\"/\\");return new URLSearchParams(value.split(\\"?\\")[1]?.split(\\"#\\")[0]||\\"\\")}export function useRouter(){return{push:url=>window.__bravertonNavigate?.(url,false),replace:url=>window.__bravertonNavigate?.(url,true),back:()=>window.__bravertonNavigate?.(-1,false),forward:()=>window.__bravertonNavigate?.(1,false),refresh:()=>window.dispatchEvent(new Event(\\"braverton:navigate\\")),prefetch:async()=>{}}}export function redirect(url){window.__bravertonNavigate?.(url,false)}export function notFound(){throw new Error(\\"Route not found in instant preview\\")};";' +
    'const linkShim="import React from \\"react\\";export default function Link({href,replace,children,onClick,...props}){const target=typeof href===\\"string\\"?href:href&&typeof href===\\"object\\"?(href.pathname||\\"/\\")+(href.search||\\"\\")+(href.hash||\\"\\"):\\"#\\";return React.createElement(\\"a\\",{...props,href:target,onClick:event=>{onClick&&onClick(event);if(!event.defaultPrevented&&event.button===0&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey&&!target.startsWith(\\"//\\")&&!target.includes(\\"://\\")&&!target.startsWith(\\"mailto:\\")&&!target.startsWith(\\"tel:\\")){event.preventDefault();window.__bravertonNavigate?.(target,Boolean(replace))}}},children)}";' +
    'const imageShim="import React from \\"react\\";export default function Image({src,alt=\\"\\",fill,priority,...props}){const value=typeof src===\\"string\\"?src:src&&typeof src===\\"object\\"?src.src:\\"\\";return React.createElement(\\"img\\",{...props,src:value,alt,loading:priority?\\"eager\\":\\"lazy\\",style:fill?{...props.style,width:\\"100%\\",height:\\"100%\\",objectFit:props.style&&props.style.objectFit||\\"cover\\"}:props.style})}";' +
    'const fontShim=' + JSON.stringify(fontShim) + ';' +
    'const loaderByExtension=' + loaderByExtension + ';const plugin={name:"braverton-saved-source",setup(build){build.onResolve({filter:/.*/},args=>{if(args.path==="next/link"||args.path==="next/navigation"||args.path==="next/image"||args.path==="next/font/google")return{path:args.path,namespace:"braverton-next-shim"};if(args.path.startsWith(".")||args.path.startsWith("/")||args.path.startsWith("@/")){const path=resolve(args.path,args.importer||entry);return path?{path,namespace:"braverton-workspace"}:{errors:[{text:"Saved project import not found: "+args.path+" from "+args.importer}]}}if(external.includes(args.path)||external.some(name=>args.path.startsWith(name+"/")))return{path:args.path,external:true};return{errors:[{text:"Package is not declared in package.json: "+args.path}]}});build.onLoad({filter:/.*/,namespace:"braverton-next-shim"},args=>({contents:args.path==="next/link"?linkShim:args.path==="next/image"?imageShim:args.path==="next/font/google"?fontShim:navigationShim,loader:"js"}));build.onLoad({filter:/.*/,namespace:"braverton-workspace"},args=>{const source=files[args.path];if(typeof source!=="string")return{errors:[{text:"Saved source file is missing: "+args.path}]};const ext="."+args.path.slice(args.path.lastIndexOf(".")+1).toLowerCase();const loader=loaderByExtension[ext]||"js";return{contents:source,loader,resolveDir:args.path.includes("/")?args.path.slice(0,args.path.lastIndexOf("/")):"."}})}};' +
    'async function compileAndMount(current){const esbuild=await import(' + JSON.stringify(ESBUILD_MODULE) + ');await esbuild.initialize({wasmURL:' + JSON.stringify(ESBUILD_WASM) + ',worker:false});const result=await esbuild.build({stdin:{contents:' + JSON.stringify(virtual) + ',sourcefile:"braverton-entry.tsx",resolveDir:".",loader:"tsx"},bundle:true,write:false,format:"esm",platform:"browser",target:["es2020"],jsx:"automatic",external,plugins:[plugin],logLevel:"silent"});const js=result.outputFiles.find(file=>file.path.endsWith(".js"));const css=result.outputFiles.find(file=>file.path.endsWith(".css"));if(!js)throw Error("The browser compiler produced no JavaScript bundle.");if(css){const style=document.createElement("style");style.dataset.bravertonPreview="true";style.textContent=css.text;document.head.appendChild(style)}const blob=URL.createObjectURL(new Blob([js.text],{type:"text/javascript"}));try{await import(blob);if(current===run&&typeof window.__bravertonMountPreview==="function")window.__bravertonMountPreview()}finally{URL.revokeObjectURL(blob)}}' +
    'async function start(){const current=++run;root.textContent="Compiling saved project…";const compilation=compileAndMount(current);let timeout;try{await Promise.race([compilation,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(new Error("Instant preview compilation exceeded the 4-second limit. Check external package availability or use Retry instant preview.")),4000)})]);if(current!==run)return}catch(error){if(current===run)report(error)}finally{clearTimeout(timeout)}}start();</script></body></html>';
  return { supported: true as const, document: html, source: 'esbuild-wasm-next-app-router' as const };
}
