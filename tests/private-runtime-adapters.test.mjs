import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = process.cwd();
const read = (p) => readFileSync(join(root, p), 'utf8');
test('LeoCode sandbox queues private GitHub Actions jobs', () => { const s=read('app/api/leocode/sandbox/route.ts'); assert.match(s,/queueGitHubRuntimeJob/); assert.match(s,/kind:'leocode'/); });
test('Skill execution packages its script metadata and uses private runtime queue', () => { const s=read('app/api/skills/run/route.ts'); assert.match(s,/runtime-metadata\.json/); assert.match(s,/queueGitHubRuntimeJob/); });
test('Repository operations use private runtime queue', () => { const s=read('app/api/workforce/repository-runner/route.ts'); assert.match(s,/queueGitHubRuntimeJob/); assert.match(s,/kind:'repository'/); });
test('Runtime dispatch signs a bounded job ticket for the private Actions workflow', () => { const s=read('lib/runtime/github-actions.ts'); assert.match(s,/actions\/workflows\/\$\{encodeURIComponent\(workflow\)\}\/dispatches/); assert.match(s,/kind:input\.kind/); assert.match(s,/operation:input\.operation/); assert.match(s,/ticket_signature:signature/); assert.match(s,/expires_at:expiresAt/); });
test('Runtime result callback verifies HMAC and job ownership', () => { const s=read('app/api/internal/runtime/result/route.ts'); assert.match(s,/timingSafeEqual/); assert.match(s,/eq\('owner_id', body.user_id\)/); });

test('private runtime repository naming matches the active application adapter and env example', () => {
  const runtime = read('lib/runtime/github-actions.ts');
  const env = read('.env.example');
  const docs = read('docs/private-runtime-adapters.md') + read('docs/private-runtime-provider.md');
  assert.match(runtime, /LEO_WORKSPACE_GITHUB_REPOSITORY\|\|'LEOOSRUNTIME'/);
  assert.match(env, /LEO_WORKSPACE_GITHUB_REPOSITORY=LEOOSRUNTIME/);
  assert.match(docs, /LEO_WORKSPACE_GITHUB_REPOSITORY=LEOOSRUNTIME/);
  assert.doesNotMatch(docs, /LEOOS-RUNTIME/);
});
