import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read=(path)=>readFile(new URL('../'+path,import.meta.url),'utf8');
test('public documentation has article routes, a search layout, a contents list and previous/next navigation',async()=>{
 const [home,layout,content,route,sitemap,config,notFound]=await Promise.all([
  read('app/docs/page.tsx'),read('components/DocsLayout.tsx'),read('lib/docs-content.ts'),read('app/docs/[slug]/page.tsx'),read('app/sitemap.ts'),read('next.config.js'),read('app/not-found.tsx')
 ]);
 for(const slug of ['getting-started','working-with-bram','projects-and-builds','preview-deployment-verification','developer-api-v1','integrations-and-mcp','deployments','billing-and-plans','security-and-permissions','teams']) assert.ok(content.includes('slug:"'+slug+'"'), 'missing docs article '+slug);
 assert.match(layout,/Search docs/);assert.match(layout,/On this page/);assert.match(layout,/Previous/);assert.match(layout,/Next/);
 assert.match(route,/generateMetadata/);assert.match(route,/generateStaticParams/);
 assert.match(sitemap,/security-and-permissions/);assert.match(sitemap,/integrations-and-mcp/);
 assert.ok(config.includes("source: '/documentation'"));assert.ok(config.includes("source: '/integration'"));
 assert.match(notFound,/Documentation/);assert.match(notFound,/Pricing/);
});
test('customer docs explain preview versus deployment and do not claim preview is production',async()=>{
 const content=await read('lib/docs-content.ts');
 assert.match(content,/A working preview does not mean the project is live for production users/);
 assert.match(content,/does not automatically grant access/);
 assert.match(content,/\[PLACEHOLDER:/);
});

test('public customer pages and plan descriptions contain no unfinished media or content placeholders',async()=>{
 const files=await Promise.all([read('app/page.tsx'),read('components/BravertonLandingExperience.tsx'),read('app/about/page.tsx'),read('app/pricing/page.tsx'),read('lib/pricing.ts'),read('lib/docs-content.ts')]);
 const publicContent=files.join('\\n');
 assert.doesNotMatch(publicContent,/\\[(?:PLACEHOLDER|ADD REAL|ADD VERIFIED|ADD APPROVED|UPLOAD|INSERT|REPLACE WITH)/i);
});
