const MAX_SOURCE_FILES = 120;
const MAX_SOURCE_BYTES = 2500000;
const ESBUILD_VERSION = '0.25.12';
const ESBUILD_MODULE = 'https://cdn.jsdelivr.net/npm/esbuild-wasm@' + ESBUILD_VERSION + '/esm/browser.min.js';
const ESBUILD_WASM = 'https://cdn.jsdelivr.net/npm/esbuild-wasm@' + ESBUILD_VERSION + '/esbuild.wasm';
function jsonForScript(value: unknown) { return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026'); }
function findTsxEntry(files: Record<string, string>) { return ['src/App.tsx','src/App.jsx','src/app.tsx','App.tsx','app/page.tsx','app/page.jsx','app/page.js','src/app/page.tsx','src/app/page.jsx','src/app/page.js','pages/index.tsx','pages/index.jsx','pages/index.js','src/pages/index.tsx','src/pages/index.jsx','src/pages/index.js'].find(path => typeof files[path] === 'string'); }
export function buildInstantTsxPreview(files: Record<string, string>) {
  const entries = Object.entries(files), entry = findTsxEntry(files);
  if (!entry) return { supported: false as const, reason: 'No supported React TSX entry file was found.' };
  if (entries.length > MAX_SOURCE_FILES) return { supported: false as const, reason: 'The project has too many files for instant browser compilation.' };
  const bytes = entries.reduce((sum,[path,content]) => sum + path.length + (typeof content === 'string' ? new TextEncoder().encode(content).byteLength : 0),0);
  if (bytes > MAX_SOURCE_BYTES || entries.some(([,content]) => typeof content !== 'string')) return { supported: false as const, reason: 'The saved source exceeds the instant preview size limit or contains non-text files.' };
  const deps = (() => { try { return (JSON.parse(files['package.json'] || '{}') as {dependencies?:Record<string,string>}).dependencies || {}; } catch { return {}; } })();
  const importMap: Record<string,string> = { react:'https://esm.sh/react@19.1.0','react/jsx-runtime':'https://esm.sh/react@19.1.0/jsx-runtime','react-dom/client':'https://esm.sh/react-dom@19.1.0/client?external=react' };
  const packages = Object.keys(deps).filter(name => /^[a-zA-Z0-9@._/-]+$/.test(name));
  for (const name of packages) {
    if (name === 'react' || name === 'react-dom') continue;
    const version = String(deps[name] || 'latest').replace(/[^0-9a-zA-Z.^~*-]/g,'') || 'latest';
    importMap[name] = 'https://esm.sh/' + name + '@' + version + '?external=react,react-dom';
    importMap[name + '/'] = 'https://esm.sh/' + name + '@' + version + '/';
  }
  const external = [...new Set(['react','react/jsx-runtime','react-dom/client',...packages])];
  const fileJson = jsonForScript(files).replace(/<\/script/gi,'<\\/script');
  const mapJson = jsonForScript(importMap).replace(/<\/script/gi,'<\\/script');
  const csp = "default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob: https://cdn.jsdelivr.net https://esm.sh https://cdn.tailwindcss.com; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src data: https://fonts.gstatic.com; img-src data: blob: https://images.unsplash.com https://images.pexels.com https://plus.unsplash.com; connect-src https://cdn.jsdelivr.net https://esm.sh; form-action 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'";
  const html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="' + csp + '">' +
    '<script type="importmap">' + mapJson + '</script><script src="https://cdn.tailwindcss.com"></script><style>html,body,#root{min-height:100%;margin:0}</style></head><body><div id="root" style="padding:24px;color:#64748b;font:14px system-ui">Compiling saved project…</div>' +
    '<script type="module">const files=' + fileJson + ';const entry=' + jsonForScript(entry) + ';const external=' + jsonForScript(external) + ';' +
    'const report=m=>parent.postMessage({type:"braverton-preview-error",message:String(m).slice(0,240)},"*");addEventListener("error",e=>report(e.message||"Preview runtime error"));' +
    'try{const esbuild=await import(' + JSON.stringify(ESBUILD_MODULE) + ');await esbuild.initialize({wasmURL:' + JSON.stringify(ESBUILD_WASM) + ',worker:false});' +
    'const norm=p=>{const out=[];for(const x of p.split(String.fromCharCode(92)).join("/").split("/")){if(!x||x===".")continue;if(x===".."){if(!out.length)throw Error("Import escapes project root");out.pop()}else out.push(x)}return out.join("/")};' +
    'const resolve=(r,i)=>{const base=r.startsWith("@/")?r.slice(2):r.startsWith("/")?r.slice(1):norm((i.includes("/")?i.slice(0,i.lastIndexOf("/")+1):"")+r);const opts=[base,...[".tsx",".ts",".jsx",".js",".json",".css"].map(x=>base+x),...["index.tsx","index.ts","index.jsx","index.js"].map(x=>base.replace(/\\/$/,"")+"/"+x)];return opts.find(x=>Object.prototype.hasOwnProperty.call(files,x))};' +
    'const plugin={name:"saved-workspace",setup(b){b.onResolve({filter:/^next\\/(link|image|navigation)$/},a=>({path:a.path,namespace:"next-shim"}));b.onLoad({filter:/.*/,namespace:"next-shim"},a=>({contents:a.path==="next/link"?"import React from \\"react\\";export default function Link({href,children,...props}){return React.createElement(\\"a\\",{href,...props},children)}":a.path==="next/image"?"import React from \\"react\\";export default function Image(props){return React.createElement(\\"img\\",props)}":"export function useRouter(){return{push:()=>{},replace:()=>{},back:()=>{}}}export function usePathname(){return location.pathname}export function useSearchParams(){return new URLSearchParams(location.search)}",loader:"js"}));b.onResolve({filter:/.*/},a=>{if(a.path.startsWith(".")||a.path.startsWith("/")||a.path.startsWith("@/")){const p=resolve(a.path,a.importer||entry);return p?{path:p,namespace:"workspace"}:{errors:[{text:"Saved project import not found: "+a.path}]}}if(external.includes(a.path)||external.some(x=>a.path.startsWith(x+"/")))return{path:a.path,external:true};return{errors:[{text:"Package is not declared in package.json: "+a.path}]}});b.onLoad({filter:/.*/,namespace:"workspace"},a=>{const c=files[a.path];if(a.path.endsWith(".css"))return{contents:c,loader:"css",resolveDir:a.path.slice(0,a.path.lastIndexOf("/"))};if(a.path.endsWith(".json"))return{contents:c,loader:"json"};const l=/\\\\.tsx$/i.test(a.path)?"tsx":/\\\\.jsx$/i.test(a.path)?"jsx":/\\\\.ts$/i.test(a.path)?"ts":"js";return{contents:c,loader:l,resolveDir:a.path.slice(0,a.path.lastIndexOf("/"))}})}};' +
    'const q=String.fromCharCode(34);const virtual="import React from "+q+"react"+q+";import{createRoot}from"+q+"react-dom/client"+q+";import App from "+JSON.stringify("./"+entry)+";createRoot(document.getElementById("+q+"root"+q+")).render(React.createElement(React.StrictMode,null,React.createElement(App)));";' +
    'const result=await esbuild.build({stdin:{contents:virtual,sourcefile:"braverton-entry.tsx",loader:"tsx"},bundle:true,write:false,format:"esm",platform:"browser",target:["es2020"],jsx:"automatic",external,plugins:[plugin],logLevel:"silent"});' +
    'const js=result.outputFiles.find(x=>x.path.endsWith(".js"));const css=result.outputFiles.find(x=>x.path.endsWith(".css"));if(!js)throw Error("No browser bundle produced");if(css){const style=document.createElement("style");style.textContent=css.text;document.head.appendChild(style)}const blob=URL.createObjectURL(new Blob([js.text],{type:"text/javascript"}));await import(blob);URL.revokeObjectURL(blob)' +
    '}catch(e){report(e?.message||e);document.getElementById("root").textContent="Instant preview could not compile. Use the isolated hosted preview for this project."}</script></body></html>';
  return { supported: true as const, document: html, source: 'esbuild-wasm-tsx' as const };
}
