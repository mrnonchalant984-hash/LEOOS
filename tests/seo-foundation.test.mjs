import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=(file)=>fs.readFileSync(new URL(file,import.meta.url),'utf8');
test('global and homepage metadata support the production origin, social cards and structured data',()=>{
 const layout=read('../app/layout.tsx'),home=read('../app/page.tsx'),seo=read('../lib/seo.ts');
 assert.ok(seo.includes('NEXT_PUBLIC_SITE_URL'));
 assert.ok(layout.includes('metadataBase: new URL(SITE_ORIGIN)'));
 assert.ok(home.includes("Braverton | AI Software Workspace"));
 assert.ok(home.includes("canonical: '/'"));
 assert.ok(layout.includes('openGraph:'));assert.ok(layout.includes('summary_large_image'));
 assert.ok(layout.includes('Organization'));assert.ok(layout.includes('WebSite'));
 assert.ok(home.includes('SoftwareApplication'));assert.ok(home.includes('FAQPage'));
 assert.ok(read('../app/about/page.tsx').includes("jobTitle: 'Founder of Braverton'"));
 assert.ok(read('../app/about/layout.tsx').includes('About Braverton'));
 assert.ok(fs.existsSync(new URL('../public/leonardx-og.png',import.meta.url)));
});
test('sitemap lists public routes and excludes private app surfaces',()=>{
 const sitemap=read('../app/sitemap.ts');
 const paths=[...sitemap.matchAll(/path: '([^']+)'/g)].map(m=>m[1]);
 for(const path of ['/','/pricing','/blog','/projects','/docs','/integrations'])assert.ok(paths.includes(path));
 assert.ok(!paths.includes('/portfolio'));
 for(const forbidden of ['/admin','/dashboard','/account','/auth','/api-keys','/app','/workflows'])assert.ok(!paths.includes(forbidden));
 for(const route of paths){const page=route==='/'?'../app/page.tsx':'../app'+route+'/page.tsx';assert.ok(fs.existsSync(new URL(page,import.meta.url)),'sitemap route missing: '+route);}
 assert.ok(sitemap.includes('getting-started'));assert.ok(sitemap.includes('security-and-permissions'));
 assert.ok(sitemap.includes('LEO_TEMPLATES.map'));assert.ok(sitemap.includes('big12Projects.map'));
 assert.ok(read('../app/templates/[id]/page.tsx').includes('generateStaticParams'));
 assert.ok(read('../app/projects/[slug]/page.tsx').includes('generateStaticParams'));
});
test('robots exposes canonical sitemap and private surfaces stay out of the index',()=>{
 const robots=read('../app/robots.ts');assert.ok(robots.includes('sitemap:'));assert.ok(robots.includes("'\/api\/'"));assert.ok(!robots.includes("'\/dashboard'"));
 assert.ok(read('../app/dashboard/layout.tsx').includes('index: false'));
 assert.ok(read('../app/workflows/layout.tsx').includes('createNoIndexMetadata'));
 assert.ok(read('../lib/seo.ts').includes('index: false, follow: false'));
});
test('homepage has visible product positioning, founder and FAQ content',()=>{
 const home=read('../components/BravertonLandingExperience.tsx');
 assert.ok(home.includes('COMMON QUESTIONS'));assert.ok(home.includes('What is Braverton?'));
 assert.ok(home.includes('What does Bram do?'));
 const about=read('../app/about/page.tsx');
 assert.ok(about.includes('I’m Leonard Udoh'));
 assert.ok(home.includes('Hands-on help when needed'));assert.ok(read('../app/page.tsx').includes('FAQPage'));
});
