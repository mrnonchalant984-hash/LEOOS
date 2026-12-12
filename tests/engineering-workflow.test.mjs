import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildApplicableStages,
  canRetryStage,
  createEngineeringWorkflow,
  createStageRecords,
  deriveWorkflowStatus,
  overallProgress,
  transitionStage,
  WORKFLOW_STAGE_IDS,
} from '../lib/engineering-workflow.ts';

test('autonomous workflow skips discovery when a repository already exists', () => {
  const stages = buildApplicableStages({
    mode: 'autonomous',
    hasRepository: true,
    needsDatabase: true,
    needsMigrations: false,
    needsDeployment: true,
    needsEnvironmentConfig: true,
    needsIntegrations: true,
    requiresUserApproval: false,
  });
  assert.ok(!stages.includes('REQUIREMENTS_DISCOVERY'));
  assert.ok(stages.includes('REPOSITORY_INSPECTION'));
  assert.ok(stages.includes('DEPLOYMENT'));
  assert.ok(!stages.includes('MIGRATION_EXECUTION'));
});

test('progress percentage is derived only from applicable completed stages', () => {
  const applicable = buildApplicableStages({
    mode: 'discovery',
    hasRepository: false,
    needsDatabase: false,
    needsMigrations: false,
    needsDeployment: false,
    needsEnvironmentConfig: false,
    needsIntegrations: false,
    requiresUserApproval: true,
  });
  let stages = createStageRecords(applicable);
  stages = transitionStage(stages, 'REQUEST_RECEIVED', 'COMPLETED', { progressMessage: 'Received' });
  const progress = overallProgress(stages);
  assert.equal(progress.completed, 1);
  assert.ok(progress.percent > 0);
  assert.ok(progress.percent < 100);
  assert.match(progress.nextAction || '', /Start|Continue|Resolve/);
});

test('destructive stages become non-retryable after a completed execution', () => {
  let stages = createStageRecords(['MIGRATION_EXECUTION', 'DEPLOYMENT', 'COMPLETION_REPORT']);
  stages = transitionStage(stages, 'MIGRATION_EXECUTION', 'COMPLETED', {
    progressMessage: 'Migration applied once.',
  });
  const migration = stages.find((stage) => stage.id === 'MIGRATION_EXECUTION');
  assert.equal(migration?.artifacts.executedOnce, true);
  assert.equal(canRetryStage({ ...migration, status: 'FAILED' }), false);
});

test('createEngineeringWorkflow marks request received and exposes all stage ids in the model', () => {
  const workflow = createEngineeringWorkflow({
    ownerUserId: '00000000-0000-4000-8000-000000000001',
    mode: 'discovery',
    title: 'Demo workflow',
    applicability: {
      mode: 'discovery',
      hasRepository: true,
      needsDatabase: true,
      needsMigrations: true,
      needsDeployment: true,
      needsEnvironmentConfig: true,
      needsIntegrations: true,
      requiresUserApproval: true,
    },
  });
  assert.equal(workflow.stages.length, WORKFLOW_STAGE_IDS.length);
  assert.equal(workflow.stages.find((stage) => stage.id === 'REQUEST_RECEIVED')?.status, 'COMPLETED');
  const derived = deriveWorkflowStatus(workflow.stages);
  assert.ok(['PENDING', 'RUNNING', 'COMPLETED'].includes(derived.status));
});

test('workflow dependency graph allows independent discovery and inspection stages to run together', async () => {
  const {
    getRunnableWorkflowStages,
    getStageDependencies,
    MAX_CONCURRENT_WORKFLOW_STAGES,
  } = await import('../lib/engineering-workflow.ts');
  const applicable = buildApplicableStages({
    mode: 'discovery',
    hasRepository: true,
    needsDatabase: true,
    needsMigrations: true,
    needsDeployment: true,
    needsEnvironmentConfig: true,
    needsIntegrations: true,
    requiresUserApproval: true,
  });
  let stages = createStageRecords(applicable);
  stages = transitionStage(stages, 'REQUEST_RECEIVED', 'COMPLETED', { artifacts: { accepted: true } });
  const ready = getRunnableWorkflowStages(stages).map((stage) => stage.id);
  assert.ok(ready.includes('REQUIREMENTS_DISCOVERY'));
  assert.ok(ready.includes('REPOSITORY_INSPECTION'));
  assert.equal(ready.length, 2);
  assert.deepEqual(getStageDependencies('PROJECT_STRATEGY', stages), ['REQUIREMENTS_DISCOVERY', 'REPOSITORY_INSPECTION']);
  assert.equal(MAX_CONCURRENT_WORKFLOW_STAGES, 3);
});

test('workflow strategy becomes runnable only after both discovery branches complete', async () => {
  const { getRunnableWorkflowStages } = await import('../lib/engineering-workflow.ts');
  let stages = createStageRecords(['REQUEST_RECEIVED', 'REQUIREMENTS_DISCOVERY', 'REPOSITORY_INSPECTION', 'PROJECT_STRATEGY', 'COMPLETION_REPORT']);
  stages = transitionStage(stages, 'REQUEST_RECEIVED', 'COMPLETED', { artifacts: { accepted: true } });
  stages = transitionStage(stages, 'REQUIREMENTS_DISCOVERY', 'COMPLETED', { artifacts: { requirements: true } });
  assert.ok(!getRunnableWorkflowStages(stages).some((stage) => stage.id === 'PROJECT_STRATEGY'));
  stages = transitionStage(stages, 'REPOSITORY_INSPECTION', 'COMPLETED', { artifacts: { inspected: true } });
  assert.ok(getRunnableWorkflowStages(stages).some((stage) => stage.id === 'PROJECT_STRATEGY'));
});

test('workflow scheduler enforces a maximum of three concurrent running stages', async () => {
  const { getRunnableWorkflowStages } = await import('../lib/engineering-workflow.ts');
  let stages = createStageRecords(['REQUEST_RECEIVED', 'REQUIREMENTS_DISCOVERY', 'REPOSITORY_INSPECTION', 'PROJECT_STRATEGY', 'COMPLETION_REPORT']);
  stages = transitionStage(stages, 'REQUEST_RECEIVED', 'COMPLETED', { artifacts: { accepted: true } });
  stages = transitionStage(stages, 'REQUIREMENTS_DISCOVERY', 'RUNNING');
  stages = transitionStage(stages, 'REPOSITORY_INSPECTION', 'RUNNING');
  stages = transitionStage(stages, 'PROJECT_STRATEGY', 'RUNNING');
  assert.deepEqual(getRunnableWorkflowStages(stages), []);
});
