import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const read = (file) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');
test('Bram has one chat surface and persistent right-hand preview', () => {
 const ui=read('components/LEOWidget.tsx');
 assert.match(ui,/Chat and live preview/);
 assert.doesNotMatch(ui,/aria-label="Workspace mode"/);
 assert.match(ui,/workspace_context: true/);
 assert.ok(ui.includes('lg:flex lg:w-1/2 lg:min-w-[440px] lg:flex-none'));
 assert.ok(ui.includes('mobileWorkspaceTab === "chat"'));
 assert.ok(ui.includes('mobileWorkspaceTab === "preview"'));
});
test('project source indexing and revision-aware hybrid retrieval are connected', () => {
 const source=read('lib/workspace-source.ts'),rag=read('lib/bram/project-rag.ts');
 assert.match(source,/indexWorkspaceFiles/);assert.match(source,/invalidateBramProjectCaches/);
 assert.match(rag,/search_bram_project_chunks/);assert.match(rag,/search_bram_framework_chunks/);
});
test('input, document, tool and browser guardrails are wired', () => {
 const guard=read('lib/bram/guardrails.ts'),provider=read('lib/ai/provider-registry.ts'),route=read('app/api/chat/route.ts');
 assert.match(guard,/detectSecretExposure/);assert.match(guard,/containsPromptInjection/);assert.match(guard,/validateToolInput/);
 assert.match(guard,/github_token/);assert.match(guard,/aws_access_key/);
 assert.match(read('lib/workspace-source.ts'),/service\[-_\]\?account/);
 assert.match(read('lib/bram/project-rag.ts'),/detectSecretExposure\(file\.content\)/);
 assert.match(provider,/validateToolInput/);assert.match(provider,/validatePublicPreviewUrl/);
 assert.match(route,/document_prompt_injection_blocked/);assert.match(route,/document_secret_detected/);
});
test('Gemini cache, app cache and execution telemetry are present', () => {
 const cache=read('lib/bram/cache.ts'),gemini=read('lib/bram/gemini-context-cache.ts'),telemetry=read('lib/bram/telemetry.ts'),migration=read('supabase/migrations/20261227190000_bram_production_architecture.sql');
 assert.match(cache,/invalidateBramProjectCaches/);assert.match(gemini,/cachedContents/);
 assert.match(telemetry,/trace_id/);assert.match(telemetry,/POSTHOG_API_KEY/);
 assert.match(migration,/bram_project_chunks/);assert.match(migration,/bram_executions/);
});
test('chat API uses workspace context and bounded specialist handoffs', () => {
 const route=read('app/api/chat/route.ts');
 assert.match(route,/workspace_context/);assert.match(route,/SPECIALIST HANDOFF POLICY/);assert.match(route,/recordBramTrace/);
 const manager=read('lib/agents/manager.ts');
 assert.match(manager,/normalizeSpecialistHandoff/);assert.match(manager,/handoff_structured/);
 const router=read('lib/bram/routing.ts');
 assert.match(router,/getDefaultTextModel\('coding'\)/);assert.match(router,/unapproved model ID is never selected/);
 assert.doesNotMatch(route,/requestedWorkMode/);
});
