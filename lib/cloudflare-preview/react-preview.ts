const ENTRY_CANDIDATES = [
  'app/page.tsx', 'app/page.jsx', 'app/page.js',
  'src/app/page.tsx', 'src/app/page.jsx', 'src/app/page.js',
  'page.tsx', 'page.jsx', 'page.js', 'App.tsx', 'App.jsx', 'App.js',
];
const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs']);
const SERVER_ONLY_IMPORT = /(?:from\s*|import\s*(?:\(\s*)?)['"](?:server-only|next\/(?:headers|server|cache|og|font|dynamic|script|router)|node:[^'"]+|fs(?:\/promises)?|child_process|worker_threads)['"]/;
const ASYNC_PAGE = /export\s+default\s+async|\basync\s+function\s+(?:Page|App)\b/;
const CSS_MODULE_IMPORT = /(?:from\s*|import\s*)['"][^'"]+\.module\.css['"]/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}
function safePackageVersion(value: unknown, fallback: string) {
  if (typeof value !== 'string' || !value.trim()) return fallback;
  return value.trim().replace(/^[~^<>=\s]*/, '').replace(/[^0-9A-Za-z.+-].*$/, '') || fallback;
}
function buildImportMap(packageJson: Record<string, unknown>) {
  const dependencies = {
    ...(isRecord(packageJson.dependencies) ? packageJson.dependencies : {}),
    ...(isRecord(packageJson.devDependencies) ? packageJson.devDependencies : {}),
  };
  const versions: Record<string, string> = {
    react: safePackageVersion(dependencies.react, '19.1.0'),
    'react-dom': safePackageVersion(dependencies['react-dom'], '19.1.0'),
    'lucide-react': safePackageVersion(dependencies['lucide-react'], '0.468.0'),
    'framer-motion': safePackageVersion(dependencies['framer-motion'], '11.18.2'),
  };
  for (const [name, version] of Object.entries(dependencies)) {
    if (/^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/i.test(name) && typeof version === 'string') {
      versions[name] = safePackageVersion(version, 'latest');
    }
  }
  const imports: Record<string, string> = {
    react: 'https://esm.sh/react@' + versions.react,
    'react-dom/client': 'https://esm.sh/react-dom@' + versions['react-dom'] + '/client?external=react',
    'react-dom/': 'https://esm.sh/react-dom@' + versions['react-dom'] + '/',
    'react/': 'https://esm.sh/react@' + versions.react + '/',
    'lucide-react': 'https://esm.sh/lucide-react@' + versions['lucide-react'] + '?external=react',
    'framer-motion': 'https://esm.sh/framer-motion@' + versions['framer-motion'] + '?external=react',
  };
  for (const [name, version] of Object.entries(versions)) {
    if (Object.hasOwn(imports, name) || name === 'react' || name === 'react-dom') continue;
    imports[name] = 'https://esm.sh/' + name + '@' + version + '?external=react';
    imports[name + '/'] = 'https://esm.sh/' + name + '@' + version + '/?external=react';
  }
  const linkShim = 'import React from "react"; export default function Link({href,replace,children,...props}) { const target = typeof href === "string" ? href : href && typeof href === "object" ? (href.pathname || "/") + (href.search || "") + (href.hash || "") : "#"; return React.createElement("a", {...props, href: target, onClick: (event) => { if (replace && target) { event.preventDefault(); window.location.replace(target); } if (props.onClick) props.onClick(event); }}, children); }';
  const imageShim = 'import React from "react"; export default function Image({src,alt="",fill,priority,...props}) { const source = typeof src === "string" ? src : src && typeof src === "object" ? src.src : ""; return React.createElement("img", {...props, src: source, alt, loading: priority ? "eager" : "lazy", style: fill ? {...props.style, width:"100%", height:"100%", objectFit: props.style?.objectFit || "cover"} : props.style}); }';
  const navigationShim = 'export function usePathname(){return window.location.pathname} export function useSearchParams(){return new URLSearchParams(window.location.search)} export function useRouter(){return {push:(url)=>window.location.assign(url),replace:(url)=>window.location.replace(url),back:()=>window.history.back(),forward:()=>window.history.forward(),refresh:()=>window.location.reload(),prefetch:async()=>{}}} export function redirect(url){window.location.assign(url)} export function notFound(){throw new Error("This route is not available in the instant browser preview.")}';
  imports['next/link'] = 'data:text/javascript;charset=utf-8,' + encodeURIComponent(linkShim);
  imports['next/image'] = 'data:text/javascript;charset=utf-8,' + encodeURIComponent(imageShim);
  imports['next/navigation'] = 'data:text/javascript;charset=utf-8,' + encodeURIComponent(navigationShim);
  return imports;
}
function createRuntimeScript(files: Record<string, string>, entry: string) {
  const serialized = JSON.stringify(files).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const entryLiteral = JSON.stringify(entry);
  return '<script id="braverton-preview-sources" type="application/json">' + serialized + '</script>\n'
    + '<script async src="https://unpkg.com/@babel/standalone@7.28.5/babel.min.js" crossorigin="anonymous"></script>\n'
    + '<script type="module">\n'
    + '(async () => {\n'
    + ' const root=document.getElementById("root");\n const timeout=setTimeout(()=>showError(new Error("Instant preview exceeded the 4-second runtime budget.")),4000);\n addEventListener("error",event=>showError(event.error||event.message||"Browser runtime error"));\n addEventListener("unhandledrejection",event=>showError(event.reason||"Unhandled browser runtime rejection"));\n'
    + ' const showError=(error)=>{const panel=document.createElement("pre");panel.style.cssText="white-space:pre-wrap;margin:24px;padding:16px;border:1px solid #ef4444;border-radius:12px;color:#991b1b;background:#fff7f7;font:13px/1.5 ui-monospace,monospace";panel.textContent="Instant browser preview could not render this project.\\n\\n"+(error&&error.message?error.message:String(error));root.replaceChildren(panel);console.error("[Braverton preview]",error)};\n'
    + ' try {\n'
    + '  const sources=JSON.parse(document.getElementById("braverton-preview-sources").textContent);\n'
    + '  const babelDeadline=Date.now()+3500;while(!window.Babel&&Date.now()<babelDeadline)await new Promise(resolve=>setTimeout(resolve,50));const babel=window.Babel;\n'
    + '  if(!babel||!babel.packages||!babel.packages.parser)throw new Error("The browser compiler could not be loaded.");\n'
    + '  const parser=babel.packages.parser,compiled=new Map(),compiling=new Set(),extensions=[".tsx",".ts",".jsx",".js",".mjs"];\n'
    + '  const normalize=(value)=>{const parts=[];for(const part of value.split("/")){if(!part||part===".")continue;if(part==="..")parts.pop();else parts.push(part)}return parts.join("/")};\n'
    + '  const resolveLocal=(from,specifier)=>{const base=specifier.startsWith("@/")?specifier.slice(2):normalize(from.split("/").slice(0,-1).join("/")+"/"+specifier);const candidates=[base,...extensions.map(ext=>base.endsWith(ext)?null:base+ext).filter(Boolean),...extensions.map(ext=>base+"/index"+ext)];return candidates.find(candidate=>Object.prototype.hasOwnProperty.call(sources,candidate))||null};\n'
    + '  const walk=(node,visit)=>{if(!node||typeof node!=="object")return;if(Array.isArray(node)){for(const item of node)walk(item,visit);return}visit(node);for(const [key,value] of Object.entries(node)){if(["loc","tokens","comments","errors"].includes(key))continue;if(value&&typeof value==="object")walk(value,visit)}};\n'
    + '  const compile=async(path)=>{if(compiled.has(path))return compiled.get(path);if(compiling.has(path))throw new Error("Circular local imports are not supported: "+path);const source=sources[path];if(typeof source!=="string")throw new Error("Missing local source file: "+path);compiling.add(path);const ast=parser.parse(source,{sourceType:"module",plugins:["jsx","typescript"]}),resolved=new Map();walk(ast,(node)=>{let specifier=null;if(["ImportDeclaration","ExportNamedDeclaration","ExportAllDeclaration"].includes(node.type)&&node.source&&typeof node.source.value==="string")specifier=node.source.value;if(node.type==="ImportExpression"&&node.source&&node.source.type==="StringLiteral")specifier=node.source.value;if(node.type==="CallExpression"&&node.callee&&node.callee.type==="Import"&&node.arguments&&node.arguments[0]&&node.arguments[0].type==="StringLiteral")specifier=node.arguments[0].value;if(!specifier||(!specifier.startsWith(".")&&!specifier.startsWith("@/")))return;if(/\\.module\\.css$/i.test(specifier))throw new Error("CSS Modules require the full Next.js preview runtime.");if(/\\.css$/i.test(specifier)){resolved.set(specifier,"");return}const dependency=resolveLocal(path,specifier);if(!dependency)throw new Error("Could not resolve local import "+specifier+" from "+path+".");resolved.set(specifier,dependency)});for(const [specifier,dependency] of [...resolved.entries()]){if(dependency==="")continue;resolved.set(specifier,await compile(dependency))};const plugin=({types})=>({visitor:{Program(program){program.node.directives=program.node.directives.filter(item=>item.value.value!=="use client")},ImportDeclaration(p){const spec=p.node.source.value;if(resolved.has(spec)&&resolved.get(spec)===""){p.remove();return}if(resolved.has(spec))p.node.source=types.stringLiteral(resolved.get(spec))},ExportNamedDeclaration(p){const spec=p.node.source&&p.node.source.value;if(spec&&resolved.has(spec))p.node.source=types.stringLiteral(resolved.get(spec))},ExportAllDeclaration(p){const spec=p.node.source.value;if(resolved.has(spec))p.node.source=types.stringLiteral(resolved.get(spec))},ImportExpression(p){const spec=p.node.source&&p.node.source.value;if(spec&&resolved.has(spec)&&resolved.get(spec))p.node.source=types.stringLiteral(resolved.get(spec))},CallExpression(p){const n=p.node;if(n.callee&&n.callee.type==="Import"&&n.arguments[0]&&n.arguments[0].type==="StringLiteral"){const spec=n.arguments[0].value;if(resolved.has(spec)&&resolved.get(spec))n.arguments[0]=types.stringLiteral(resolved.get(spec))}}}});const output=babel.transform(source,{filename:path,sourceType:"module",presets:[["typescript",{allExtensions:true,isTSX:true}],["react",{runtime:"automatic"}]],plugins:[plugin],parserOpts:{sourceType:"module",plugins:["jsx","typescript"]},generatorOpts:{comments:false}}).code;const url=URL.createObjectURL(new Blob([output],{type:"text/javascript"}));compiled.set(path,url);compiling.delete(path);return url};\n'
    + '  const entryUrl=await compile(' + entryLiteral + '),app=await import(entryUrl),Component=app.default||app.App||app.Page;if(typeof Component!=="function")throw new Error("The selected entry file must export a default React component.");const React=await import("react"),ReactDOM=await import("react-dom/client");ReactDOM.createRoot(root).render(React.createElement(Component));clearTimeout(timeout);\n'
    + ' }catch(error){clearTimeout(timeout);showError(error)}\n'
    + '})();\n'
    + '</script>';
}
export function createInstantReactPreviewFiles(value: unknown): Record<string, string> | null {
  if (!isRecord(value) || Object.hasOwn(value, 'index.html')) return null;
  const files = Object.fromEntries(Object.entries(value).filter(([path, content]) =>
    typeof content === 'string' && SOURCE_EXTENSIONS.has(path.slice(path.lastIndexOf('.')).toLowerCase())
  )) as Record<string, string>;
  const entry = ENTRY_CANDIDATES.find(path => typeof files[path] === 'string' && files[path].trim());
  if (!entry) return null;
  const layoutPath = ['app/layout.tsx','app/layout.jsx','app/layout.js','src/app/layout.tsx','src/app/layout.jsx','src/app/layout.js'].find(path => typeof files[path] === 'string');
  if (layoutPath && /<\w*(?:Provider|Context|Theme)\b/.test(files[layoutPath])) return null;
  const allSource = Object.values(files).join('\n');
  if (SERVER_ONLY_IMPORT.test(allSource) || ASYNC_PAGE.test(files[entry]) || CSS_MODULE_IMPORT.test(allSource)
    || /\bprocess\.env\b|\basync\b|['\"]use server['\"]/.test(allSource)) return null;
  let packageJson: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(typeof value['package.json'] === 'string' ? value['package.json'] as string : '{}');
    if (isRecord(parsed)) packageJson = parsed;
  } catch { return null; }
  const importMap = buildImportMap(packageJson);
  const cssLinks = Object.keys(value).filter(path => typeof value[path] === 'string' && path.toLowerCase().endsWith('.css'))
    .map(path => '<link rel="stylesheet" href="/' + path.split('/').map(encodeURIComponent).join('/') + '">').join('\n');
  const html = '<!doctype html>\n<html lang="en">\n<head>\n'
    + '<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n'
    + '<title>Braverton Preview</title>\n<script src="https://cdn.tailwindcss.com"></script>\n'
    + '<script type="importmap">' + JSON.stringify({imports:importMap}) + '</script>\n' + cssLinks
    + '\n</head>\n<body>\n<div id="root" style="padding:24px;color:#64748b;font:14px system-ui">Compiling saved project…</div>\n'
    + createRuntimeScript(files, entry) + '\n</body>\n</html>';
  const previewFiles: Record<string, string> = {
    'index.html': html,
    'braverton-preview-runtime.json': JSON.stringify({framework:'react',version:1,entry}),
  };
  for (const [path, content] of Object.entries(value)) {
    if (typeof content === 'string' && path.toLowerCase().endsWith('.css')) previewFiles[path] = content;
  }
  const totalBytes = Object.values(previewFiles).reduce((total, content) => total + new TextEncoder().encode(content).byteLength, 0);
  if (new TextEncoder().encode(html).byteLength > 256_000 || totalBytes > 2_000_000) return null;
  return previewFiles;
}
