const MAX_SOURCE_FILES = 120;
const MAX_SOURCE_BYTES = 2500000;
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
    'src/App.tsx', 'src/App.jsx', 'src/app.tsx', 'App.tsx',
    'pages/index.tsx', 'pages/index.jsx', 'pages/index.js',
    'src/pages/index.tsx', 'src/pages/index.jsx', 'src/pages/index.js',
  ].find(path => typeof files[path] === 'string');
}

export function buildInstantTsxPreview(files: Record<string, string>) {
  const entries = Object.entries(files);
  const entry = findTsxEntry(files);
  if (!entry) return { supported: false as const, reason: 'No supported React TSX entry file was found.' };
  if (entries.length > MAX_SOURCE_FILES) return { supported: false as const, reason: 'The project has too many files for instant browser compilation.' };
  const bytes = entries.reduce((sum, [path, content]) => sum + path.length + (typeof content === 'string' ? new TextEncoder().encode(content).byteLength : 0), 0);
  if (bytes > MAX_SOURCE_BYTES || entries.some(([, content]) => typeof content !== 'string')) {
    return { supported: false as const, reason: 'The saved source exceeds the instant preview size limit or contains non-text files.' };
  }

  const deps = (() => {
    try {
      const parsed = JSON.parse(files['package.json'] || '{}') as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
      return { ...(parsed.dependencies || {}), ...(parsed.devDependencies || {}) };
    } catch { return {}; }
  })();
  const importMap: Record<string, string> = {
    react: 'https://esm.sh/react@19.1.0',
    'react/jsx-runtime': 'https://esm.sh/react@19.1.0/jsx-runtime',
    'react-dom/client': 'https://esm.sh/react-dom@19.1.0/client?external=react',
  };
  const packages = Object.keys(deps).filter(name => /^[a-zA-Z0-9@._/-]+$/.test(name));
  for (const name of packages) {
    if (name === 'react' || name === 'react-dom') continue;
    const version = String(deps[name] || 'latest').replace(/[^0-9a-zA-Z.^~*-]/g, '') || 'latest';
    importMap[name] = 'https://esm.sh/' + name + '@' + version + '?external=react,react-dom';
    importMap[name + '/'] = 'https://esm.sh/' + name + '@' + version + '/';
  }
  const external = [...new Set(['react', 'react/jsx-runtime', 'react-dom/client', ...packages])];
  const trackerEntry = ['app/tracker/page.tsx', 'app/tracker/page.jsx', 'app/tracker/page.js',
    'src/app/tracker/page.tsx', 'src/app/tracker/page.jsx', 'src/app/tracker/page.js']
    .find(path => typeof files[path] === 'string');
  const globalCss = ['app/globals.css', 'src/app/globals.css'].find(path => typeof files[path] === 'string');
  const fileJson = jsonForScript(files).replace(/<\/script/gi, '<\\/script');
  const mapJson = jsonForScript(importMap).replace(/<\/script/gi, '<\\/script');
  const csp = "default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob: https://cdn.jsdelivr.net https://esm.sh https://cdn.tailwindcss.com; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src data: https://fonts.gstatic.com; img-src data: blob: https://images.unsplash.com https://images.pexels.com https://plus.unsplash.com; connect-src https://cdn.jsdelivr.net https://esm.sh; form-action 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'";

  const linkShim = [
    'import React from "react";',
    'export default function Link({href,children,onClick,replace,...props}) {',
    ' const target=typeof href==="string"?href:href&&typeof href==="object"?(href.pathname||"/")+(href.search||"")+(href.hash||""):"#";',
    ' return React.createElement("a",{...props,href:target,onClick:event=>{onClick?.(event);if(event.defaultPrevented||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0)return;try{const next=new URL(target,window.location.href);if(next.origin!==window.location.origin||!next.pathname.startsWith("/"))return;event.preventDefault();if(replace)window.history.replaceState({},"",next.pathname+next.search+next.hash);else window.history.pushState({},"",next.pathname+next.search+next.hash);window.dispatchEvent(new PopStateEvent("popstate"))}catch{}}},children);',
    '}',
  ].join('\n');
  const imageShim = [
    'import React from "react";',
    'export default function Image({src,alt="",fill,priority,...props}) {',
    ' const source=typeof src==="string"?src:src&&typeof src==="object"?src.src:"";',
    ' return React.createElement("img",{...props,src:source,alt,loading:priority?"eager":"lazy",style:fill?{...props.style,width:"100%",height:"100%",objectFit:props.style?.objectFit||"cover"}:props.style});',
    '}',
  ].join('\n');
  const navigationShim = [
    'import React from "react";',
    'export function usePathname(){const [path,setPath]=React.useState(window.location.pathname);React.useEffect(()=>{const update=()=>setPath(window.location.pathname);window.addEventListener("popstate",update);return()=>window.removeEventListener("popstate",update)},[]);return path}',
    'export function useSearchParams(){const [search,setSearch]=React.useState(window.location.search);React.useEffect(()=>{const update=()=>setSearch(window.location.search);window.addEventListener("popstate",update);return()=>window.removeEventListener("popstate",update)},[]);return React.useMemo(()=>new URLSearchParams(search),[search])}',
    'export function useRouter(){return React.useMemo(()=>({push:url=>{window.history.pushState({},"",url);window.dispatchEvent(new PopStateEvent("popstate"))},replace:url=>{window.history.replaceState({},"",url);window.dispatchEvent(new PopStateEvent("popstate"))},back:()=>window.history.back(),forward:()=>window.history.forward(),refresh:()=>window.dispatchEvent(new PopStateEvent("popstate")),prefetch:async()=>{}}),[])}',
    'export function redirect(url){window.history.pushState({},"",url);window.dispatchEvent(new PopStateEvent("popstate"))}',
    'export function notFound(){throw new Error("This route is not available in the instant browser preview.")}',
  ].join('\n');
  const fontShim = [
    'const font=()=>({className:"font-sans",style:{fontFamily:"system-ui,sans-serif"}});',
    'export const Inter=font,Geist=font,Geist_Mono=font,Roboto=font,Poppins=font,Montserrat=font,Lato=font,Open_Sans=font,Plus_Jakarta_Sans=font,DM_Sans=font,Space_Grotesk=font,Playfair_Display=font,JetBrains_Mono=font,Manrope=font,Source_Sans_3=font,Merriweather=font,Oswald=font,Nunito=font,Work_Sans=font,Fira_Code=font,Roboto_Mono=font,Source_Code_Pro=font;',
    'export default font;',
  ].join('\n');

  const routeImports = trackerEntry ? 'import TrackerPage from ' + JSON.stringify('./' + trackerEntry) + ';' : 'const TrackerPage=null;';
  const cssImport = globalCss ? 'import ' + JSON.stringify('./' + globalCss) + ';' : '';
  const virtual = [
    'import React from "react";',
    'import {createRoot} from "react-dom/client";',
    'import Page from ' + JSON.stringify('./' + entry) + ';',
    routeImports,
    cssImport,
    'function PreviewRouter(){const [path,setPath]=React.useState(window.location.pathname);React.useEffect(()=>{const update=()=>setPath(window.location.pathname);window.addEventListener("popstate",update);return()=>window.removeEventListener("popstate",update)},[]);const isTracker=Boolean(TrackerPage)&&/^\\/tracker(?:\\/|$)/.test(path);const ActivePage=isTracker?TrackerPage:Page;return React.createElement(ActivePage)}',
    'class PreviewErrorBoundary extends React.Component{constructor(props){super(props);this.state={error:null}}static getDerivedStateFromError(error){return{error}}componentDidCatch(error){parent.postMessage({type:"braverton-preview-error",message:String(error?.message||error).slice(0,240)},"*")}render(){if(this.state.error)return React.createElement("div",{style:{margin:24,padding:20,border:"1px solid #ef4444",borderRadius:14,color:"#991b1b",background:"#fff7f7",fontFamily:"system-ui"}},React.createElement("strong",null,"Instant preview runtime error"),React.createElement("pre",{style:{whiteSpace:"pre-wrap"}},String(this.state.error?.message||this.state.error)),React.createElement("button",{onClick:()=>parent.postMessage({type:"braverton-preview-retry"},"*"),style:{padding:"9px 14px",borderRadius:8,background:"#6d28d9",color:"white"}},"Retry instant preview"));return this.props.children}}',
    'createRoot(document.getElementById("root")).render(React.createElement(PreviewErrorBoundary,null,React.createElement(PreviewRouter)));',
  ].filter(Boolean).join('\n');

  const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta http-equiv="Content-Security-Policy" content="' + csp + '">' +
    '<script type="importmap">' + mapJson + '</script><script src="https://cdn.tailwindcss.com"></script>' +
    '<style>html,body,#root{min-height:100%;margin:0}body{font-family:system-ui,sans-serif}</style></head>' +
    '<body><div id="root" style="padding:24px;color:#64748b;font:14px system-ui">Compiling saved project…</div>' +
    '<script type="module">const files=' + fileJson + ';const entry=' + jsonForScript(entry) + ';const external=' + jsonForScript(external) +
    ';const virtual=' + jsonForScript(virtual).replace(/<\/script/gi, '<\\/script') + ';let timedOut=false;let finished=false;const root=document.getElementById("root");' +
    'const report=m=>parent.postMessage({type:"braverton-preview-error",message:String(m).slice(0,240)},"*");' +
    'const showDiagnostic=m=>{root.replaceChildren();const card=document.createElement("section");card.style.cssText="max-width:640px;margin:24px auto;padding:22px;border:1px solid #fecaca;border-radius:16px;background:#fff7f7;color:#7f1d1d;font:14px/1.5 system-ui";const title=document.createElement("h2");title.textContent="Instant preview could not compile";title.style.cssText="font-size:16px;font-weight:700;margin:0 0 8px";const detail=document.createElement("pre");detail.textContent=String(m||"Unknown preview error");detail.style.cssText="white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.5 ui-monospace,monospace";const button=document.createElement("button");button.textContent="Retry instant preview";button.style.cssText="margin-top:12px;padding:9px 14px;border-radius:9px;background:#6d28d9;color:white;font-weight:600";button.onclick=()=>parent.postMessage({type:"braverton-preview-retry"},"*");card.append(title,detail,button);root.append(card)};' +
    'const timer=setTimeout(()=>{if(finished)return;timedOut=true;const message="Compilation exceeded the 4-second preview budget. Retry, or use the hosted preview while this project builds.";report(message);showDiagnostic(message)},4000);' +
    'addEventListener("error",e=>{const message=e.message||"Preview runtime error";report(message);if(!finished)showDiagnostic(message)});' +
    'addEventListener("unhandledrejection",e=>{const message=e.reason?.message||String(e.reason||"Preview runtime error");report(message);if(!finished)showDiagnostic(message)});' +
    'try{const esbuild=await import(' + JSON.stringify(ESBUILD_MODULE) + ');if(timedOut)return;await esbuild.initialize({wasmURL:' + JSON.stringify(ESBUILD_WASM) + ',worker:false});if(timedOut)return;' +
    'const norm=p=>{const out=[];for(const x of p.split(String.fromCharCode(92)).join("/").split("/")){if(!x||x===".")continue;if(x===".."){if(!out.length)throw Error("Import escapes project root");out.pop()}else out.push(x)}return out.join("/")};' +
    'const resolve=(r,i)=>{const base=r.startsWith("@/")?r.slice(2):r.startsWith("/")?r.slice(1):norm((i.includes("/")?i.slice(0,i.lastIndexOf("/")+1):"")+r);const opts=[base,...[".tsx",".ts",".jsx",".js",".json",".css"].map(x=>base+x),...["index.tsx","index.ts","index.jsx","index.js"].map(x=>base.replace(/\\/$/,"")+"/"+x)];return opts.find(x=>Object.prototype.hasOwnProperty.call(files,x))};' +
    'const plugin={name:"saved-workspace",setup(b){b.onResolve({filter:/^next\\/(link|image|navigation|font\\/google)$/},a=>({path:a.path,namespace:"next-shim"}));b.onLoad({filter:/.*/,namespace:"next-shim"},a=>({contents:a.path==="next/link"?' + JSON.stringify(linkShim) + ':a.path==="next/image"?' + JSON.stringify(imageShim) + ':a.path==="next/font/google"?' + JSON.stringify(fontShim) + ':' + JSON.stringify(navigationShim) + ',loader:"js"}));' +
    'b.onResolve({filter:/.*/},a=>{if(a.path.startsWith(".")||a.path.startsWith("/")||a.path.startsWith("@/")){const p=resolve(a.path,a.importer||entry);return p?{path:p,namespace:"workspace"}:{errors:[{text:"Saved project import not found: "+a.path}]}}if(external.includes(a.path)||external.some(x=>a.path.startsWith(x+"/")))return{path:a.path,external:true};return{errors:[{text:"Package is not declared in package.json: "+a.path}]}});' +
    'b.onLoad({filter:/.*/,namespace:"workspace"},a=>{const c=files[a.path];if(a.path.endsWith(".css"))return{contents:c.replace(/^\\s*@tailwind\\s+(?:base|components|utilities)\\s*;\\s*$/gm,""),loader:"css",resolveDir:a.path.slice(0,a.path.lastIndexOf("/"))};if(a.path.endsWith(".json"))return{contents:c,loader:"json"};const l=/\\.tsx$/i.test(a.path)?"tsx":/\\.jsx$/i.test(a.path)?"jsx":/\\.ts$/i.test(a.path)?"ts":"js";return{contents:c,loader:l,resolveDir:a.path.slice(0,a.path.lastIndexOf("/"))}})}};' +
    'const result=await esbuild.build({stdin:{contents:virtual,sourcefile:"braverton-entry.tsx",loader:"tsx"},bundle:true,write:false,format:"esm",platform:"browser",target:["es2020"],jsx:"automatic",external,plugins:[plugin],logLevel:"silent"});if(timedOut)return;' +
    'const js=result.outputFiles.find(x=>x.path.endsWith(".js"));const css=result.outputFiles.find(x=>x.path.endsWith(".css"));if(!js)throw Error("No browser bundle produced");if(css){const style=document.createElement("style");style.textContent=css.text;document.head.appendChild(style)}' +
    'const blob=URL.createObjectURL(new Blob([js.text],{type:"text/javascript"}));await import(blob);URL.revokeObjectURL(blob);if(timedOut)return;finished=true;clearTimeout(timer);' +
    '}catch(e){if(!timedOut){finished=true;clearTimeout(timer);const message=e?.message||String(e);report(message);showDiagnostic(message)}}' +
    '</script></body></html>';
  return { supported: true as const, document: html, source: 'esbuild-wasm-tsx' as const };
}
