import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const prompt = read('../lib/leo-system-prompt.ts');
const manager = read('../lib/agents/manager.ts');
const intake = read('../app/api/bram/website-intake/route.ts');
const chat = read('../app/api/chat/route.ts');
const widget = read('../components/LEOWidget.tsx');
const entry = read('../components/AppWorkspaceEntry.tsx');
const landing = read('../components/BravertonLandingExperience.tsx');
const hero = read('../components/BravertonLandingHero.tsx');

test('Bram prompt supports inferred intake defaults and bypasses intake for direct engineering help', () => {
  assert.match(prompt, /An architecture or plan is not a substitute for execution/i);
  assert.match(prompt, /Do not make the user fill out a form or repeat information already supplied/i);
  assert.match(prompt, /For a direct technical, coding, debugging, API, webhook, database, or infrastructure question, bypass project intake entirely/i);
  assert.match(prompt, /Never expose internal tool\/function names/i);
  assert.match(prompt, /CREATE TABLE/i);
  assert.match(manager, /Never reveal internal tool\/function identifiers/i);
});

test('intake creation returns an ownership-verified canonical source project context', () => {
  assert.match(intake, /from\('website_projects'\)\.select\('id,source_project_id,business_name'\)/);
  assert.match(intake, /from\('projects'\)\.select\('id,project_name'\)/);
  assert.match(intake, /projectContext:\{projectId:sourceProject\.id/);
  assert.match(intake, /project_id:sourceProject\.id,website_project_id:projectId/);
});

test('chat response forwards created project context and removes unverified Braverton/Vercel app links', () => {
  assert.match(chat, /createdProjectContext/);
  assert.match(chat, /verifiedToolUrls/);
  assert.match(chat, /sanitizeBramOutput/);
  assert.match(chat, /projectContext: createdProjectContext/);
  assert.match(chat, /sanitizeBramLinks/);
  assert.match(read('../lib/bram/guardrails.ts'), /replace\(\/\\\[Unverified link removed/);
});

test('workspace client binds created project into state and URL, and persists the initial checklist', () => {
  assert.match(widget, /setWorkProject\(boundProject\)/);
  assert.match(widget, /setWorkspaceMode\("work"\)/);
  assert.match(widget, /searchParams\.set\("project_id"/);
  assert.match(widget, /fetch\("\/api\/bram\/workspace"/);
  assert.match(widget, /Saved to \{workProject\.name\}/);
  assert.doesNotMatch(widget, /Open Workspace/);
  assert.match(widget, /Project linked/);
  assert.match(widget, /friendlyToolActivityLabel\(latest\.tool_name\)/);
  assert.equal(widget.includes('{event.tool_name}</span>'), false);
  assert.match(entry, /initialProjectId=\{params\.get\("project_id"\)/);
});

test('landing page has clear product positioning, interactive starter prompts and six consolidated sections', () => {
  assert.match(read('../app/page.tsx'), /Braverton \| AI Software Workspace/);
  assert.match(landing, /From your first idea to a project you can shape, review and share/);
  assert.match(landing, /Product interface preview/);
  assert.match(landing, /Hands-on help when needed/);
  assert.match(landing, /Hands-on help when needed/);
  assert.doesNotMatch(landing, /A note from the founder|founder photo|founder portrait/i);
  assert.match(hero, /Describe what you want to build/);
  assert.match(hero, /SaaS booking app with Paystack/);
  assert.match(hero, /Client portal with Supabase Auth/);
  assert.match(hero, /Next\.js marketing site/);
  assert.doesNotMatch(landing + hero, /BUILD WITH BRAM|Build with Bram/i);
});

test('website intake only reports project success after an owner-scoped projects row is read back', () => {
  assert.match(intake, /expected_user_id!==auth\.user\.id/);
  assert.match(intake, /create_project!==true/);
  assert.match(intake, /from\('projects'\)\.select\('id,project_name'\)/);
  assert.match(intake, /\.eq\('id',linked\.source_project_id\)\.eq\('user_id',auth\.user\.id\)/);
  assert.match(intake, /success:true,projectId:sourceProject\.id,projectName/);
  assert.match(intake, /updatedIntake\.project_id!==sourceProject\.id/);
  assert.match(intake, /success:false,error:/);
});

test('intake project creation is idempotent for an already-linked verified project', () => {
  assert.match(intake, /data\.project_id/);
  assert.match(intake, /alreadyCreated:true/);
  assert.match(intake, /verified\?\.id/);
});

test('tool output requires signed-in user and verified projectId before returning success', () => {
  assert.match(read('../lib/ai/tool-orchestrator.ts'), /User is not signed in\. Please sign in to save your project\./);
  assert.match(intake, /if\(!auth\)return json\(\{success:false,error:'You must be signed in to save a project\.'\},401\)/);
  assert.match(read('../lib/ai/tool-orchestrator.ts'), /create_project: true/);
  assert.match(read('../lib/ai/tool-orchestrator.ts'), /result\.success !== true/);
  assert.match(read('../lib/ai/tool-orchestrator.ts'), /success: true, projectId, projectName/);
});

test('website project setup creates and links the canonical projects row before returning success', () => {
  const setup = read('../app/api/setup/projects/route.ts');
  assert.match(setup, /rpc\('create_project_with_limit_v2'/);
  assert.match(setup, /from\('projects'\)[\s\S]*select\('id,project_name,type'\)/);
  assert.ok(setup.includes(".eq('id', sourceProject.id).eq('user_id', ctx.user.id)"));
  assert.match(setup, /source_project_id: verifiedSource\.id/);
  assert.match(setup, /linked\.source_project_id !== verifiedSource\.id/);
  assert.match(setup, /projectContext: \{ projectId: verifiedSource\.id/);
});

test('authenticated internal dispatcher actually invokes the Bram website-intake route', () => {
  const tools = read('../lib/ai/tool-orchestrator.ts');
  assert.match(tools, /url\.pathname === '\/api\/bram\/website-intake'/);
  assert.match(tools, /import\('@\/app\/api\/bram\/website-intake\/route'\)/);
  assert.match(tools, /response = await POST\(internalRequest\)/);
});


test('every template opens Bram with a production-ready prompt prefilled for review', () => {
  const templates = read('../data/website-templates.ts');
  const listing = read('../app/templates/page.tsx');
  const detail = read('../app/templates/[id]/page.tsx');
  assert.ok(templates.includes('export function buildTemplateBuildPrompt'));
  assert.ok(templates.includes('ENGINEERING AND QUALITY BAR'));
  assert.ok(templates.includes('EXECUTION INSTRUCTIONS'));
  assert.ok(templates.includes('Do not deploy unless explicitly requested'));
  assert.ok(entry.includes('buildTemplateBuildPrompt(template)'));
  assert.ok(entry.includes('params.get("template")'));
  assert.ok(listing.includes('/app?template='));
  assert.ok(detail.includes('/app?template='));
  assert.ok(!listing.includes('Create from setup'));
  assert.ok(read('../app/setup/page.tsx').includes("redirect('/templates')"));
  assert.ok(!entry.includes('create-project'));
});

test('template prompts include category-specific production requirements', () => {
  const templates = read('../data/website-templates.ts');
  for (const category of ['portfolio','company','agency','restaurant','real_estate','ecommerce','digital_products','booking','membership','saas','blog','magazine','forum','event','school','course','church_ngo','government','landing','cv']) {
    assert.ok(templates.includes(category + ':'), 'missing prompt guidance for ' + category);
  }
});


test('Bram chat exposes persisted engineering workflow management tied to canonical projects', () => {
  const tools = read('../lib/ai/tool-orchestrator.ts');
  const workflowRoute = read('../app/api/engineering/workflows/route.ts');
  const systemPrompt = read('../lib/leo-system-prompt.ts');
  assert.ok(tools.includes("name: 'create_engineering_workflow'"));
  assert.ok(tools.includes("name: 'list_engineering_workflows'"));
  assert.ok(tools.includes("name: 'get_engineering_workflow'"));
  assert.ok(tools.includes("name: 'advance_engineering_workflow'"));
  assert.ok(tools.includes("reference.kind === 'create_engineering_workflow'"));
  assert.ok(tools.includes("reference.kind === 'advance_engineering_workflow'"));
  assert.ok(workflowRoute.includes("body.projectId"));
  assert.ok(workflowRoute.includes("source_project_id"));
  assert.ok(systemPrompt.includes('SINGLE BRAM WORKSPACE AND TEMPLATE-FIRST PROJECT RULES'));
  assert.ok(systemPrompt.includes('Never mark a stage COMPLETED based on a proposed plan'));
});


test('engineering workflow API blocks completed stages without evidence through both update endpoints', () => {
  const advance = read('../app/api/engineering/workflows/[id]/advance/route.ts');
  const legacyPatch = read('../app/api/engineering/workflows/[id]/route.ts');
  const store = read('../lib/engineering-workflow-store.ts');
  assert.match(advance, /status === 'COMPLETED' && Object\.keys\(artifacts\)\.length === 0/);
  assert.match(legacyPatch, /status === 'COMPLETED' && Object\.keys\(artifacts\)\.length === 0/);
  assert.match(advance, /evidence artifacts from the actual backend action/);
  assert.match(legacyPatch, /evidence artifacts from the actual backend action/);
  assert.match(store, /status === 'COMPLETED' && \(!details\.artifacts \|\| Object\.keys\(details\.artifacts\)\.length === 0\)/);
  assert.match(legacyPatch, /advanceEngineeringWorkflowStage\(auth\.user\.id/);
});
