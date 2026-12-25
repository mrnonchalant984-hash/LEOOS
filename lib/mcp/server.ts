import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import JSZip from 'jszip';
import { z } from 'zod';
import { buildEngineeringOrchestrationPlan } from './orchestration.ts';
import { WORKFLOW_STAGE_IDS, type WorkflowStageId, type WorkflowStatus } from '../engineering-workflow.ts';
import { PROJECT_RUNNER_OPERATIONS, type ProjectRunnerOperation } from '../project-runner.ts';
import { getApplicationCapabilities } from '../builders/application-capabilities.ts';
import { getModelProviderStatus } from '../ai/model-catalog.ts';
import { instrument } from '@posthog/mcp';
import { posthogServer } from '../posthog-server.ts';

function toolError(message: string) {
  return { content: [{ type: 'text' as const, text: message }], isError: true };
}

export type McpProject = {
  id: string;
  project_name: string;
  type: string;
  status: string;
  progress: number;
  created_at: string;
  build?: {
    id: string;
    provider: string;
    status: string;
    step: string;
    deployment_id: string | null;
    deployment_url: string | null;
    created_at: string;
    started_at: string;
    completed_at: string | null;
  } | null;
};

export type McpProjectReader = {
  isPlatformOwner?: boolean;
  listProjects(userId: string, limit: number): Promise<{ data: McpProject[] | null; error: unknown }>;
  getProject(userId: string, projectId: string): Promise<{ data: McpProject | null; error: unknown }>;
  getProjectFiles?(userId: string, projectId: string, paths?: string[]): Promise<{ data: Record<string, string> | null; error: unknown }>;
  getAccountPlan(userId: string): Promise<{ data: unknown; error: unknown }>;
  createProject(userId: string, name: string, projectType: 'website' | 'web_app' | 'saas' | 'mobile_app' | 'game'): Promise<{ data: unknown; error: unknown }>;
  renameProject(userId: string, projectId: string, name: string): Promise<{ data: unknown; error: unknown }>;
  getHostingStatus(userId: string, projectId: string): Promise<{ data: unknown; error: unknown }>;
  saveProjectFiles(userId: string, projectId: string, files: Record<string, string>): Promise<{ data: unknown; error: unknown }>;
  buildAndDeploy(userId: string, projectId: string, brief: string, files: Array<{ path: string; content: string }>, idempotencyKey?: string): Promise<{ data: unknown; error: unknown }>;
  getConfigurationStatus?(userId: string, target?: 'development' | 'preview' | 'production'): Promise<{ data: unknown; error: unknown }>;
  getEngineeringWorkflowStatus?(userId: string, workflowId?: string): Promise<{ data: unknown; error: unknown }>;
  getCapabilityAlternatives?(userId: string, budget?: string): Promise<{ data: unknown; error: unknown }>;
  planEngineeringWorkflow?(userId: string, input: Parameters<typeof buildEngineeringOrchestrationPlan>[0]): Promise<{ data: unknown; error: unknown }>;
  createEngineeringWorkflow?(userId: string, input: {
    title: string;
    mode: 'discovery' | 'autonomous';
    applicability: Parameters<typeof buildEngineeringOrchestrationPlan>[0];
    project_id?: string;
    budget_tier?: string;
  }): Promise<{ data: unknown; error: unknown }>;
  advanceEngineeringWorkflow?(userId: string, input: {
    workflow_id: string;
    stage_id: WorkflowStageId;
    status: WorkflowStatus;
    progress_message?: string;
    artifacts?: Record<string, unknown>;
    error?: { code: string; message: string };
    confirm?: true;
  }): Promise<{ data: unknown; error: unknown }>;
  cancelEngineeringWorkflow?(userId: string, workflowId: string): Promise<{ data: unknown; error: unknown }>;
  runProjectOperation?(userId: string, projectId: string, operation: ProjectRunnerOperation): Promise<{ data: unknown; error: unknown }>;
  getProjectOperationStatus?(userId: string, projectId: string, jobId: string): Promise<{ data: unknown; error: unknown }>;
  retryCloudBuild?(userId: string, provider: 'expo-eas', jobId: string): Promise<{ data: unknown; error: unknown }>;
  submitCloudBuild?(userId: string, input: {
    project_id: string;
    provider: 'expo-eas';
    platform?: 'android' | 'ios';
    profile?: 'preview' | 'production';
    preset?: string;
    idempotency_key: string;
  }): Promise<{ data: unknown; error: unknown }>;
  getCloudBuildStatus?(userId: string, provider: 'expo-eas', jobId: string): Promise<{ data: unknown; error: unknown }>;
  getCloudBuildLogs?(userId: string, provider: 'expo-eas' | 'godot-build-service', jobId: string): Promise<{ data: unknown; error: unknown }>;
  getAndroidBuildCapabilities?(): Promise<{ data: unknown; error: unknown }>;
  buildAndroidCalculator?(userId: string, idempotencyKey: string): Promise<{ data: unknown; error: unknown }>;
  getAndroidBuildStatus?(userId: string, jobId: string): Promise<{ data: unknown; error: unknown }>;
  leoAiChat?(userId: string, input: { message: string; session_id?: string; project_id?: string; model?: string; fallback_model?: string; idempotency_key: string }): Promise<{ data: unknown; error: unknown }>;
  leoExternalAssistStart?(userId: string, input: { message: string; session_id?: string; project_id?: string; context?: string }): Promise<{ data: unknown; error: unknown }>;
  leoExternalAssistComplete?(userId: string, input: { session_id: string; assistant_response: string }): Promise<{ data: unknown; error: unknown }>;
  leoAiGetExecutionStatus?(userId: string, requestId: string): Promise<{ data: unknown; error: unknown }>;
  listAvailableAgents?(userId: string): Promise<{ data: unknown; error: unknown }>;
  listWorkforceTeams?(userId: string, sessionId?: string): Promise<{ data: unknown; error: unknown }>;
  createWorkforceTeam?(userId: string, input: { objective: string; session_id?: string }): Promise<{ data: unknown; error: unknown }>;
  runWorkforceTeam?(userId: string, input: { team_id: string; task?: string; project_id?: string }): Promise<{ data: unknown; error: unknown }>;
  invokeAgent?(userId: string, input: { agent_id: string; task: string; context?: string; project_id?: string; idempotency_key: string }): Promise<{ data: unknown; error: unknown }>;
  getAgentExecutionStatus?(userId: string, runId: string): Promise<{ data: unknown; error: unknown }>;
  listAgentExecutions?(userId: string, limit: number): Promise<{ data: unknown; error: unknown }>;
  cancelAgentExecution?(userId: string, runId: string): Promise<{ data: unknown; error: unknown }>;
  approveAgentExecution?(userId: string, approvalId: string): Promise<{ data: unknown; error: unknown }>;
  createRegisteredAgent?(userId: string, input: { name: string; category: string; description: string; instructions: string }): Promise<{ data: unknown; error: unknown }>;
  updateRegisteredAgent?(userId: string, input: { agent_id: string; name: string; category: string; description: string; instructions: string }): Promise<{ data: unknown; error: unknown }>;
  setRegisteredAgentEnabled?(userId: string, agentId: string, enabled: boolean): Promise<{ data: unknown; error: unknown }>;
  getMainWebsiteStatus?(userId: string): Promise<{ data: unknown; error: unknown }>;
  updateMainWebsite?(userId: string, input: {
    expected_commit_sha: string;
    commit_message: string;
    files: Array<{ path: string; content: string }>;
  }): Promise<{ data: unknown; error: unknown }>;
};

export function createUserMcpServer(userId: string, scopes: string[], projects: McpProjectReader) {
  const server = new McpServer({ name: 'LeonardX', version: '1.0.0' }, {
    maxToolInputElements: 2048,
  });
  if (posthogServer) {
    instrument(server, posthogServer, { identify: { distinctId: userId } });
  }
  const writeAccess = scopes.includes('mcp:write');
  if (scopes.includes('mcp:read') && projects.getProjectOperationStatus) {
    server.registerTool('get_project_operation_status', {
      title: 'Read project operation result',
      description: 'Read the actual status, exit code, stdout and stderr for a project install, test, typecheck, lint or build job. Results are restricted to the authenticated owner; a stored project association must match the supplied project. Legacy jobs without a stored project ID are marked unlinked. This is read-only and does not start or retry an operation.',
      inputSchema: {
        project_id: z.string().uuid(),
        job_id: z.string().uuid(),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    }, async ({ project_id, job_id }) => {
      const result = await projects.getProjectOperationStatus!(userId, project_id, job_id);
      if (result.error) return toolError(typeof result.error === 'string' ? result.error : 'Project operation status could not be loaded.');
      return { content: [{ type: 'text', text: JSON.stringify(result.data) }] };
    });
  }

  const getMainWebsiteStatus = projects.getMainWebsiteStatus;
  if (projects.isPlatformOwner && getMainWebsiteStatus) {
    server.registerTool('inspect_main_website', {
      title: 'Inspect the LeonardX main website',
      description: 'Read the configured main website main-branch commit, GitHub Actions and check-run results, and recent Vercel deployment states and errors. Owner-only and read-only. Requires verified owner GitHub and Vercel integrations.',
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    }, async () => {
      const { data, error } = await getMainWebsiteStatus(userId);
      if (error) return toolError(typeof error === 'string' ? error : 'Main website status could not be loaded.');
      return { content: [{ type: 'text', text: JSON.stringify(data) }] };
    });
  }
  if (projects.isPlatformOwner && writeAccess && projects.updateMainWebsite) {
    server.registerTool('update_main_website', {
      title: 'Update the LeonardX main website',
      description: 'Commit AI-generated LeonardX website source files directly to the configured GitHub main branch. The Vercel project must be verified as linked to that repository. First call inspect_main_website and use its latest main-branch SHA. This changes production source and triggers the normal GitHub/Vercel deployment; call only after the owner explicitly approves this exact change and set confirm=true. GitHub workflow, secret, environment, and credential files are blocked. Review deployment results with inspect_main_website after the commit.',
      inputSchema: {
        expected_commit_sha: z.string().regex(/^[a-f0-9]{40}$/i),
        commit_message: z.string().trim().min(1).max(200),
        files: z.array(z.object({
          path: z.string().min(1).max(240),
          content: z.string().max(256_000),
        })).min(1).max(100),
        confirm: z.literal(true).describe('Set true only after the owner explicitly approves pushing these files to the production main branch.'),
      },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    }, async ({ expected_commit_sha, commit_message, files }) => {
      const { data, error } = await projects.updateMainWebsite!(userId, {
        expected_commit_sha,
        commit_message,
        files,
      });
      if (error) return toolError(typeof error === 'string' ? error : 'Main website update failed.');
      return { content: [{ type: 'text', text: JSON.stringify(data) }] };
    });
  }
  server.registerTool('list_ai_providers', {
    title: 'List configured AI providers',
    description: 'Report only provider/model identifiers and whether each integration is configured. This never returns credentials and does not invoke a provider.',
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async () => {
    const providers = getModelProviderStatus();
    return { content: [{ type: 'text', text: JSON.stringify(providers) }] };
  });
  server.registerTool('leo_ai_get_execution_status', {
    title: 'Get Leo AI request status',
    description: 'Read the status of a Leo AI request owned by the authenticated user. Completed responses are returned only to that same user.',
    inputSchema: { request_id: z.string().uuid() },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async ({ request_id }) => {
    if (!projects.leoAiGetExecutionStatus) return toolError('Leo AI request status is unavailable in this MCP deployment.');
    const { data, error } = await projects.leoAiGetExecutionStatus(userId, request_id);
    if (error) return toolError(typeof error === 'string' ? error : 'Leo AI request status could not be loaded.');
    return { content: [{ type: 'text', text: JSON.stringify(data) }] };
  });
  server.registerTool('list_available_agents', {
    title: 'Discover available agents',
    description: 'List executable LeonardX agents authorized for this account, including capabilities, approval requirements, and availability. Owner-only agents and user-owned agents are filtered by the server.',
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async () => {
    if (!projects.listAvailableAgents) return toolError('Agent discovery is unavailable in this MCP deployment.');
    const { data, error } = await projects.listAvailableAgents(userId);
    if (error) return toolError(typeof error === 'string' ? error : 'Available agents could not be loaded.');
    return { content: [{ type: 'text', text: JSON.stringify(data) }] };
  });
  server.registerTool('list_workforce_teams', {
    title: 'List my specialist teams',
    description: 'List saved specialist teams and members owned by the authenticated account. Optionally scope to a chat session. Read-only.',
    inputSchema: { session_id: z.string().uuid().optional() },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async ({ session_id }) => {
    if (!projects.listWorkforceTeams) return toolError('Workforce team listing is unavailable in this MCP deployment.');
    const { data, error } = await projects.listWorkforceTeams(userId, session_id);
    if (error) return toolError(typeof error === 'string' ? error : 'Workforce teams could not be loaded.');
    return { content: [{ type: 'text', text: JSON.stringify(data) }] };
  });
  if (writeAccess) {
    server.registerTool('create_workforce_team', {
      title: 'Create a specialist team for my task',
      description: 'Create and persist a task-specific 2–5 specialist Bram team owned by the authenticated user. Requires explicit approval and confirm=true. Use run_workforce_team to execute the objective.',
      inputSchema: { objective: z.string().trim().min(8).max(8000), session_id: z.string().uuid().optional(), confirm: z.literal(true) },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    }, async ({ objective, session_id }) => {
      if (!projects.createWorkforceTeam) return toolError('Workforce team creation is unavailable in this MCP deployment.');
      const { data, error } = await projects.createWorkforceTeam(userId, { objective, ...(session_id ? { session_id } : {}) });
      if (error) return toolError(typeof error === 'string' ? error : 'The specialist team could not be created.');
      return { content: [{ type: 'text', text: JSON.stringify(data) }] };
    });
    server.registerTool('run_workforce_team', {
      title: 'Assign a task to my specialist team',
      description: 'Run saved specialists in sequence under Bram supervision. If an owned project UUID is supplied, specialists receive bounded project tools; source writes require explicit implementation intent and server-side ownership/revision checks. No production deploy, merge, payments, external messaging, or destructive actions. Requires confirm=true.',
      inputSchema: { team_id: z.string().uuid(), task: z.string().trim().min(1).max(8000).optional(), project_id: z.string().uuid().optional(), confirm: z.literal(true) },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    }, async ({ team_id, task, project_id }) => {
      if (!projects.runWorkforceTeam) return toolError('Workforce team execution is unavailable in this MCP deployment.');
      const { data, error } = await projects.runWorkforceTeam(userId, { team_id, ...(task ? { task } : {}), ...(project_id ? { project_id } : {}) });
      if (error) return toolError(typeof error === 'string' ? error : 'The specialist team could not complete its task.');
      return { content: [{ type: 'text', text: JSON.stringify(data) }] };
    });
  }
  server.registerTool('get_agent_details', {
    title: 'Get available agent details',
    description: 'Return metadata for one agent only if it is present in this authenticated account’s currently authorized agent catalog.',
    inputSchema: { agent_id: z.string().trim().min(1).max(96) },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async ({ agent_id }) => {
    if (!projects.listAvailableAgents) return toolError('Agent discovery is unavailable in this MCP deployment.');
    const { data, error } = await projects.listAvailableAgents(userId);
    if (error) return toolError(typeof error === 'string' ? error : 'Available agents could not be loaded.');
    const catalog = data && typeof data === 'object' ? data as Record<string, unknown> : {};
    const agents = Array.isArray(catalog.agents) ? catalog.agents : [];
    const agent = agents.find(item => item && typeof item === 'object' && (item as Record<string, unknown>).id === agent_id);
    if (!agent) return toolError('Agent not found or not available to this account.');
    return { content: [{ type: 'text', text: JSON.stringify(agent) }] };
  });
  server.registerTool('get_agent_execution_status', {
    title: 'Get agent execution status',
    description: 'Read one persisted agent run owned by the authenticated account. Results from other users are not visible.',
    inputSchema: { run_id: z.string().uuid() },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async ({ run_id }) => {
    if (!projects.getAgentExecutionStatus) return toolError('Agent execution status is unavailable in this MCP deployment.');
    const { data, error } = await projects.getAgentExecutionStatus(userId, run_id);
    if (error) return toolError(typeof error === 'string' ? error : 'Agent execution status could not be loaded.');
    return { content: [{ type: 'text', text: JSON.stringify(data) }] };
  });
  server.registerTool('list_agent_executions', {
    title: 'List my agent executions',
    description: 'List recent agent runs belonging to the authenticated account, with durable status and safe error summaries.',
    inputSchema: { limit: z.number().int().min(1).max(50).optional() },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async ({ limit }) => {
    if (!projects.listAgentExecutions) return toolError('Agent execution history is unavailable in this MCP deployment.');
    const { data, error } = await projects.listAgentExecutions(userId, limit || 20);
    if (error) return toolError(typeof error === 'string' ? error : 'Agent execution history could not be loaded.');
    return { content: [{ type: 'text', text: JSON.stringify(data) }] };
  });
  server.registerTool('get_account_plan', {
    title: 'Get my plan and usage limits',
    description: 'Read the authenticated LeonardX account plan, project capacity, supported project types, and monthly build allowance. Does not expose AI-credit balances or call Leo AI.',
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async () => {
    const { data, error } = await projects.getAccountPlan(userId);
    if (error) return toolError('Account plan and usage could not be loaded.');
    return { content: [{ type: 'text', text: JSON.stringify(data) }] };
  });
  server.registerTool('list_projects', {
    title: 'List my projects',
    description: 'List the authenticated account owner’s LeonardX project names, types, statuses, and progress. This tool is read-only.',
    inputSchema: { limit: z.number().int().min(1).max(50).optional() },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async ({ limit }) => {
    const { data, error } = await projects.listProjects(userId, limit || 20);
    if (error) return toolError('Projects could not be loaded.');
    return { content: [{ type: 'text', text: JSON.stringify(data || []) }] };
  });
  server.registerTool('get_project_status', {
    title: 'Get project status',
    description: 'Read the status and progress of a single project owned by the authenticated account. This tool is read-only.',
    inputSchema: { project_id: z.string().uuid() },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async ({ project_id }) => {
    const { data, error } = await projects.getProject(userId, project_id);
    if (error) return toolError('Project status could not be loaded.');
    if (!data) return toolError('Project not found.');
    return { content: [{ type: 'text', text: JSON.stringify(data) }] };
  });
  server.registerTool('read_project_files', {
    title: 'Read files from my project workspace',
    description: 'Read source files from a project owned by the authenticated account so the connected model can continue editing it. Environment, key, dependency, and generated files are excluded. Use the optional paths filter to request only files relevant to the change.',
    inputSchema: { project_id: z.string().uuid(), paths: z.array(z.string().min(1).max(240)).max(100).optional() },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async ({ project_id, paths }) => {
    if (!projects.getProjectFiles) return toolError('Project file reading is unavailable in this MCP deployment.');
    const { data, error } = await projects.getProjectFiles(userId, project_id, paths);
    if (error) return toolError('Project files could not be loaded. Check that the project belongs to this account.');
    if (!data) return toolError('Project not found.');
    return { content: [{ type: 'text', text: JSON.stringify({ project_id, files: data }) }] };
  });
  if (writeAccess) {
    server.registerTool('create_browser_game', {
      title: 'Create a browser-native game workspace',
      description: 'Create an owned browser game project with runnable HTML/Canvas or Three.js starter source. Native engine compilation is not used. Requires explicit approval and confirm=true.',
      inputSchema: { name: z.string().trim().min(2).max(120), brief: z.string().trim().min(1).max(12000), confirm: z.literal(true) },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    }, async ({ name, brief }) => {
      const { data, error } = await projects.createProject(userId, name, 'game');
      if (error) return toolError(typeof error === 'string' ? error : 'Browser game project creation failed or is not allowed by the current plan.');
      const project = data as { id?: string } | null;
      if (!project?.id) return toolError('Project creation did not return a project ID; no browser-game files were saved.');
      const { createBrowserGameStarter } = await import('../builders/browser-game-starter.ts');
      const starter = createBrowserGameStarter(name, { description: brief, source: 'mcp_browser_game_creation', runtime: 'browser' });
      const saved = await projects.saveProjectFiles(userId, project.id, starter);
      if (saved.error || !saved.data) return toolError('Workspace exists, but browser-game starter files could not be saved. Retry saving source files for the owned project.');
      return { content: [{ type: 'text', text: JSON.stringify({ project: data, runtime: 'browser', files_saved: Object.keys(starter).length, preview_path: `/app/game-studio?project_id=${encodeURIComponent(project.id)}`, export_path: `/api/games/${encodeURIComponent(project.id)}/export` }) }] };
    });
  }
  server.registerTool('export_browser_game_project', {
    title: 'Export an owned browser game ZIP',
    description: 'Create a real ZIP archive from saved source files of an owned browser game. Sensitive environment, credential, repository and generated files are excluded.',
    inputSchema: { project_id: z.string().uuid(), confirm: z.literal(true) },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async ({ project_id }) => {
    if (!projects.getProjectFiles) return toolError('Browser game export is unavailable in this MCP deployment.');
    const owned = await projects.getProject(userId, project_id);
    if (owned.error || !owned.data || owned.data.type !== 'game') return toolError('Browser game project not found in this account.');
    const loaded = await projects.getProjectFiles(userId, project_id);
    if (loaded.error || !loaded.data || typeof loaded.data['index.html'] !== 'string') return toolError('A valid saved index.html entry point is required before export.');
    const zip = new JSZip();
    const folder = zip.folder((owned.data.project_name || 'browser-game').replace(/[^a-z0-9._-]+/gi, '-').slice(0, 80) || 'browser-game');
    if (!folder) return toolError('A safe export folder could not be created.');
    let omittedSensitiveFiles = 0;
    for (const [path, content] of Object.entries(loaded.data)) {
      const unsafePath = /(^|\/)\.env(?:\.|$)|(^|\/)\.vercel(?:\/|$)|(^|\/)\.git(?:\/|$)|(^|\/)node_modules(?:\/|$)|(^|\/)(?:credentials?|secrets?)(?:\.|\/|$)|private[-_]?key/i.test(path);
      const secretLike = /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b(?:ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|sk-[A-Za-z0-9_-]{24,}|xox[baprs]-[A-Za-z0-9-]{20,}|AKIA[0-9A-Z]{16})\b/.test(content);
      if (unsafePath || secretLike) { omittedSensitiveFiles += 1; continue; }
      folder.file(path, content);
    }
    const bytes = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
    if (bytes.byteLength > 1_000_000) return toolError('The ZIP exceeds the MCP inline export limit. Use Browser Game Studio → Export ZIP instead.');
    return { content: [{ type: 'text', text: JSON.stringify({ project_id, filename: `${(owned.data.project_name || 'browser-game').replace(/[^a-z0-9._-]+/gi, '-')}.zip`, mime_type: 'application/zip', size_bytes: bytes.byteLength, omitted_sensitive_files: omittedSensitiveFiles, encoding: 'base64', data: bytes.toString('base64') }) }] };
  });
  server.registerTool('get_cloud_build_status', {
    title: 'Get mobile or game build status',
    description: 'Read a cloud build owned by the authenticated account. Returns provider status and an owner-authorized artifact URL when one is available; does not expose credentials.',
    inputSchema: { provider: z.literal('expo-eas'), job_id: z.string().uuid() },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async ({ provider, job_id }) => {
    if (!projects.getCloudBuildStatus) return toolError('Cloud build status is unavailable in this MCP deployment.');
    const { data, error } = await projects.getCloudBuildStatus(userId, provider, job_id);
    if (error) return toolError(typeof error === 'string' ? error : 'Cloud build status could not be loaded.');
    return { content: [{ type: 'text', text: JSON.stringify(data) }] };
  });
  server.registerTool('get_cloud_build_logs', {
    title: 'Get mobile or game build logs',
    description: 'Retrieve bounded, redacted logs for a provider build owned by the authenticated account. Logs are read-only and may not be available until the provider publishes them.',
    inputSchema: { provider: z.literal('expo-eas'), job_id: z.string().uuid() },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async ({ provider, job_id }) => {
    if (!projects.getCloudBuildLogs) return toolError('Cloud build logs are unavailable in this MCP deployment.');
    const { data, error } = await projects.getCloudBuildLogs(userId, provider, job_id);
    if (error) return toolError(typeof error === 'string' ? error : 'Cloud build logs could not be loaded.');
    return { content: [{ type: 'text', text: JSON.stringify(data) }] };
  });
  server.registerTool('get_project_hosting_status', {
    title: 'Check hosting and trial status',
    description: 'Read the hosting state for a project owned by the authenticated user, including when its hosting trial started and ends. Hosting trials begin only after a deployment is verified live. This tool does not create a trial or make a payment.',
    inputSchema: { project_id: z.string().uuid() },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async ({ project_id }) => {
    const { data, error } = await projects.getHostingStatus(userId, project_id);
    if (error) return toolError('Project hosting status could not be loaded.');
    if (!data) return toolError('Project not found.');
    return { content: [{ type: 'text', text: JSON.stringify(data) }] };
  });
  server.registerTool('get_configuration_status', {
    title: 'Get secure configuration status',
    description: 'Read whether LeonardX catalog environment variables are configured for a target environment. Returns names and metadata only — never secret values. Prefer the secure configuration UI for credential submission.',
    inputSchema: { target: z.enum(['development', 'preview', 'production']).optional() },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async ({ target }) => {
    if (!projects.getConfigurationStatus) return toolError('Configuration status is unavailable in this MCP deployment.');
    const { data, error } = await projects.getConfigurationStatus(userId, target);
    if (error) return toolError('Configuration status could not be loaded.');
    return { content: [{ type: 'text', text: JSON.stringify(data) }] };
  });
  server.registerTool('get_engineering_workflow_status', {
    title: 'Get engineering workflow status',
    description: 'Read the durable autonomous engineering workflow status for the authenticated user, including stage progress backed by persisted events. Does not invent progress percentages.',
    inputSchema: { workflow_id: z.string().uuid().optional() },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async ({ workflow_id }) => {
    if (!projects.getEngineeringWorkflowStatus) return toolError('Engineering workflow status is unavailable in this MCP deployment.');
    const { data, error } = await projects.getEngineeringWorkflowStatus(userId, workflow_id);
    if (error) return toolError('Engineering workflow status could not be loaded.');
    return { content: [{ type: 'text', text: JSON.stringify(data) }] };
  });
  server.registerTool('get_capability_alternatives', {
    title: 'Explore budget-aware capability alternatives',
    description: 'List free and paid alternatives for LeonardX capabilities such as contact forms, AI inference, payments, and hosting. Does not purchase services or expose credentials.',
    inputSchema: { budget: z.enum(['free', 'low', 'moderate', 'professional', 'custom']).optional() },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async ({ budget }) => {
    if (!projects.getCapabilityAlternatives) return toolError('Capability alternatives are unavailable in this MCP deployment.');
    const { data, error } = await projects.getCapabilityAlternatives(userId, budget);
    if (error) return toolError('Capability alternatives could not be loaded.');
    return { content: [{ type: 'text', text: JSON.stringify(data) }] };
  });
  server.registerTool('discover_application_capabilities', {
    title: 'Discover supported application generators and build adapters',
    description: 'Read the application categories, registered starter generators, build adapters, configuration requirements, and known limitations available in this LeonardX deployment. Partial or unavailable support is reported explicitly; discovery does not create a project or claim a build is verified.',
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async () => ({ content: [{ type: 'text', text: JSON.stringify({ capabilities: getApplicationCapabilities() }) }] }));
  server.registerTool('get_android_build_capabilities', {
    title: 'Check local Android APK build readiness',
    description: 'Read whether this LeonardX deployment has Java, Gradle, and the Android SDK needed for a real debug APK. This never claims a build succeeded and never exposes secrets.',
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async () => {
    if (!projects.getAndroidBuildCapabilities) return toolError('Android build capability reporting is unavailable in this deployment.');
    const result = await projects.getAndroidBuildCapabilities();
    if (result.error) return toolError('Android build capability check failed.');
    return { content: [{ type: 'text', text: JSON.stringify(result.data) }] };
  });
  server.registerTool('get_android_build_status', {
    title: 'Get Android APK build status',
      description: 'Read the persisted status, progress, and retry attempt of an Android calculator build owned by the authenticated account. Returns a download endpoint only for a completed artifact.',
    inputSchema: { job_id: z.string().uuid() },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async ({ job_id }) => {
    if (!projects.getAndroidBuildStatus) return toolError('Android build status is unavailable in this deployment.');
    const result = await projects.getAndroidBuildStatus(userId, job_id);
    if (result.error) return toolError(typeof result.error === 'string' ? result.error : 'Android build status could not be loaded.');
    return { content: [{ type: 'text', text: JSON.stringify(result.data) }] };
  });
  server.registerTool('plan_engineering_workflow', {
    title: 'Plan an ordered engineering workflow',
    description: 'Read-only orchestration planning for web, SaaS, mobile, game, API, database, testing, and deployment work. Returns applicable stages, the existing LeonardX tools that can perform each stage, provider selection, approval boundaries, and retry rules. It does not modify files, call providers, or claim that work is complete.',
    inputSchema: {
      project_type: z.enum(['website', 'web_app', 'saas', 'mobile_app', 'game', 'api']),
      mode: z.enum(['discovery', 'autonomous']).default('autonomous'),
      has_repository: z.boolean().default(false),
      needs_database: z.boolean().default(false),
      needs_migrations: z.boolean().default(false),
      needs_deployment: z.boolean().default(false),
      needs_environment_config: z.boolean().default(false),
      needs_integrations: z.boolean().default(false),
      requires_user_approval: z.boolean().default(true),
      budget_tier: z.enum(['free', 'low', 'moderate', 'professional', 'custom']).optional(),
    },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async (input) => {
    const orchestrationInput = {
      projectType: input.project_type,
      mode: input.mode,
      hasRepository: input.has_repository,
      needsDatabase: input.needs_database,
      needsMigrations: input.needs_migrations,
      needsDeployment: input.needs_deployment,
      needsEnvironmentConfig: input.needs_environment_config,
      needsIntegrations: input.needs_integrations,
      requiresUserApproval: input.requires_user_approval,
      budgetTier: input.budget_tier,
    } as const;
    if (projects.planEngineeringWorkflow) {
      const result = await projects.planEngineeringWorkflow(userId, orchestrationInput);
      if (result.error) return toolError('Engineering workflow plan could not be created.');
      return { content: [{ type: 'text', text: JSON.stringify(result.data) }] };
    }
    return { content: [{ type: 'text', text: JSON.stringify(buildEngineeringOrchestrationPlan(orchestrationInput)) }] };
  });
  if (writeAccess) {
    server.registerTool('leo_ai_external_assist', {
      title: 'Start an external-AI Leo conversation',
      description: 'Persists the user message and returns owned conversation history plus a task packet. The connected MCP client must reason using its own model; this tool never calls a LeonardX model provider. After reasoning and any authorized tool calls, save the final answer with leo_ai_external_assist_complete.',
      inputSchema: {
        message: z.string().trim().min(1).max(12000),
        session_id: z.string().uuid().optional(),
        project_id: z.string().uuid().optional(),
        context: z.string().max(12000).optional().describe('Non-secret task context that the connected model is authorized to see.'),
        confirm: z.literal(true).describe('Set true only after the user explicitly approves saving this message to conversation history.'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    }, async ({ message, session_id, project_id, context }) => {
      if (!projects.leoExternalAssistStart) return toolError('Persistent external-AI conversation storage is unavailable in this MCP deployment.');
      const { data, error } = await projects.leoExternalAssistStart(userId, { message, session_id, project_id, context });
      if (error) return toolError(typeof error === 'string' ? error : 'External-AI conversation could not be started.');
      return { content: [{ type: 'text', text: JSON.stringify({ ...(data as Record<string, unknown>), mode: 'external_ai_assisted', inference_performed_by: 'connected_mcp_client', leonardx_model_provider_called: false, leo_ai_credits_used: false, client_instructions: ['Reason using your own model; do not claim LeonardX generated this reasoning.', 'Use only authorized LeonardX MCP tools for project reads, writes, builds, tests, and deployment.', 'Verify ownership before modifying a project. Never infer ownership.', 'Report operations only after tool results verify them.', 'Do not send secrets or unrelated private data to external services.', 'Save your final response with leo_ai_external_assist_complete.'] }) }] };
    });
    server.registerTool('leo_ai_external_assist_complete', {
      title: 'Save an external-AI Leo response',
      description: 'Persists the connected client model’s actual final response to the same user-owned conversation. This records the supplied text; it does not verify which model generated it and does not call any model provider.',
      inputSchema: { session_id: z.string().uuid(), assistant_response: z.string().trim().min(1).max(12000), confirm: z.literal(true).describe('Set true only after the user explicitly approves saving this response to conversation history.') },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    }, async ({ session_id, assistant_response }) => {
      if (!projects.leoExternalAssistComplete) return toolError('Persistent external-AI conversation storage is unavailable in this MCP deployment.');
      const { data, error } = await projects.leoExternalAssistComplete(userId, { session_id, assistant_response });
      if (error) return toolError(typeof error === 'string' ? error : 'External-AI response could not be saved.');
      return { content: [{ type: 'text', text: JSON.stringify(data) }] };
    });
    server.registerTool('leo_ai_chat', {
      title: 'Chat with Leo AI',
      description: 'Send a real request to LeonardX’s configured text-model router. Conversation history is scoped to this authenticated user. This provider call may incur platform/provider cost; supply confirm=true and reuse the idempotency key for uncertain retries. The connected client model is not used for this operation.',
      inputSchema: {
        message: z.string().trim().min(1).max(12000),
        session_id: z.string().uuid().optional(),
        project_id: z.string().uuid().optional(),
        model: z.string().trim().min(1).max(160).optional().describe('Optional primary model/preset from list_ai_providers.'),
        fallback_model: z.string().trim().min(1).max(160).optional().describe('Optional explicit fallback model. Used only after rate-limit, transient server, or network errors; never after authentication or request errors.'),
        idempotency_key: z.string().uuid(),
        confirm: z.literal(true),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    }, async ({ message, session_id, project_id, model, fallback_model, idempotency_key }) => {
      if (!projects.leoAiChat) return toolError('Leo AI is unavailable in this MCP deployment.');
      const { data, error } = await projects.leoAiChat(userId, { message, session_id, project_id, model, fallback_model, idempotency_key });
      if (error) return toolError(typeof error === 'string' ? error : 'Leo AI could not complete the request.');
      return { content: [{ type: 'text', text: JSON.stringify(data) }] };
    });
    server.registerTool('invoke_agent', {
      title: 'Invoke an authorized agent',
      description: 'Run an enabled, account-authorized LeonardX specialist. Queued runs use the existing durable worker; owner-created text agents use only the configured LLM and no tools. Image/video generation and approval-gated agents must use their dedicated authorized flows. Requires confirmation and an idempotency key.',
      inputSchema: {
        agent_id: z.string().trim().min(1).max(96),
        task: z.string().trim().min(1).max(8000),
        context: z.string().max(18000).optional(),
        project_id: z.string().uuid().optional().describe('Optional owned workspace UUID. The server verifies ownership before passing it to the agent.'),
        idempotency_key: z.string().uuid(),
        confirm: z.literal(true),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    }, async ({ agent_id, task, context, project_id, idempotency_key }) => {
      if (!projects.invokeAgent) return toolError('Agent invocation is unavailable in this MCP deployment.');
      const { data, error } = await projects.invokeAgent(userId, { agent_id, task, context, ...(project_id ? { project_id } : {}), idempotency_key });
      if (error) return toolError(typeof error === 'string' ? error : 'Agent execution could not be started.');
      return { content: [{ type: 'text', text: JSON.stringify(data) }] };
    });
    server.registerTool('cancel_agent_execution', {
      title: 'Cancel a queued agent execution',
      description: 'Atomically cancel an agent run only while it remains queued. A running or completed provider operation cannot be cancelled through this tool. Requires explicit confirmation.',
      inputSchema: { run_id: z.string().uuid(), confirm: z.literal(true) },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    }, async ({ run_id }) => {
      if (!projects.cancelAgentExecution) return toolError('Agent cancellation is unavailable in this MCP deployment.');
      const { data, error } = await projects.cancelAgentExecution(userId, run_id);
      if (error) return toolError(typeof error === 'string' ? error : 'Agent execution could not be cancelled.');
      return { content: [{ type: 'text', text: JSON.stringify(data) }] };
    });
    server.registerTool('approve_agent_execution', {
      title: 'Approve an agent execution',
      description: 'Approve a pending agent run owned by the authenticated account. The server rechecks the current plan and owner-only access, and refuses dedicated image/video generation agents. Requires explicit confirmation.',
      inputSchema: { approval_id: z.string().uuid(), confirm: z.literal(true) },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    }, async ({ approval_id }) => {
      if (!projects.approveAgentExecution) return toolError('Agent approval is unavailable in this MCP deployment.');
      const { data, error } = await projects.approveAgentExecution(userId, approval_id);
      if (error) return toolError(typeof error === 'string' ? error : 'Agent execution could not be approved.');
      return { content: [{ type: 'text', text: JSON.stringify(data) }] };
    });
    if (projects.isPlatformOwner) {
      server.registerTool('create_agent', {
        title: 'Register a safe text agent',
        description: 'Create a disabled owner-managed text-only agent record. Provide instructions, goal, or description as the agent prompt; the handler normalizes these aliases and supplies a safe default when needed. It receives no tools, shell access, database permissions, deployment privileges, or credentials. Enable it explicitly after review.',
        inputSchema: {
          name: z.string().trim().min(3).max(50),
          category: z.enum(['core', 'development', 'website', 'creative', 'knowledge', 'productivity', 'business', 'computer']),
          description: z.string().trim().max(500).optional(),
          goal: z.string().trim().max(4000).optional(),
          instructions: z.string().trim().max(4000).optional(),
          confirm: z.literal(true),
        },
        annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
      }, async ({ name, category, description, goal, instructions }) => {
        if (!projects.createRegisteredAgent) return toolError('Owner agent registration is unavailable in this deployment.');
        const instructionCandidates = [instructions, goal, description]
          .filter((value): value is string => typeof value === 'string')
          .map(value => value.trim())
          .filter(Boolean);
        const suppliedInstructions = instructionCandidates.find(value => value.length >= 30) || instructionCandidates[0] || '';
        const normalizedDescription = (description?.trim() || goal?.trim() || suppliedInstructions || `${name} specialist`).slice(0, 200);
        const normalizedInstructions = suppliedInstructions.length >= 30
          ? suppliedInstructions.slice(0, 4000)
          : `You are ${name}, a Braverton ${category} specialist. ${suppliedInstructions || normalizedDescription} Work toward the user's stated goal, explain assumptions, verify important claims, and stay within the permissions explicitly provided.`.slice(0, 4000);
        const { data, error } = await projects.createRegisteredAgent(userId, {
          name, category, description: normalizedDescription, instructions: normalizedInstructions,
        });
        if (error) return toolError(typeof error === 'string' ? error : 'Owner agent could not be registered.');
        return { content: [{ type: 'text', text: JSON.stringify(data) }] };
      });
      server.registerTool('update_agent', {
        title: 'Update an owner-managed text agent',
        description: 'Update the prompt and metadata for an owner-managed text-only agent. Tool grants and executable code are not supported.',
        inputSchema: {
          agent_id: z.string().trim().min(1).max(96),
          name: z.string().trim().min(3).max(50),
          category: z.enum(['core', 'development', 'website', 'creative', 'knowledge', 'productivity', 'business', 'computer']),
          description: z.string().trim().min(1).max(200),
          instructions: z.string().trim().min(30).max(4000),
          confirm: z.literal(true),
        },
        annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
      }, async ({ agent_id, name, category, description, instructions }) => {
        if (!projects.updateRegisteredAgent) return toolError('Owner agent management is unavailable in this deployment.');
        const { data, error } = await projects.updateRegisteredAgent(userId, { agent_id, name, category, description, instructions });
        if (error) return toolError(typeof error === 'string' ? error : 'Owner agent could not be updated.');
        return { content: [{ type: 'text', text: JSON.stringify(data) }] };
      });
      for (const [name, enabled] of [['enable_agent', true], ['disable_agent', false]] as const) {
        server.registerTool(name, {
          title: enabled ? 'Enable an owner-managed agent' : 'Disable an owner-managed agent',
          description: enabled ? 'Enable a registered owner-managed text-only agent for owner MCP invocation.' : 'Disable an owner-managed agent immediately; existing execution records remain available.',
          inputSchema: { agent_id: z.string().trim().min(1).max(96), confirm: z.literal(true) },
          annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
        }, async ({ agent_id }) => {
          if (!projects.setRegisteredAgentEnabled) return toolError('Owner agent management is unavailable in this deployment.');
          const result = await projects.setRegisteredAgentEnabled(userId, agent_id, enabled);
          if (result.error) return toolError(typeof result.error === 'string' ? result.error : 'Owner agent status could not be changed.');
          return { content: [{ type: 'text', text: JSON.stringify(result.data) }] };
        });
      }
    }
    server.registerTool('build_android_calculator', {
      title: 'Create and build the Android calculator APK',
        description: 'Create a functional Java calculator project and enqueue a durable Android debug build. A separately scheduled, authenticated worker runs Gradle, validates and stores the APK privately, then status reports its owner-authorized download URL and SHA-256. Requires the Android worker, toolchain, private Supabase storage, and migration configured on the LeonardX server. Reuse idempotency_key for retries. Requires explicit user approval and confirm=true.',
      inputSchema: {
        idempotency_key: z.string().uuid(),
        confirm: z.literal(true).describe('Set true only after the user explicitly approves creating a project and starting an Android build.'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    }, async ({ idempotency_key }) => {
      if (!projects.buildAndroidCalculator) return toolError('Android calculator builds are unavailable in this deployment.');
      const result = await projects.buildAndroidCalculator(userId, idempotency_key);
      if (result.error) return toolError(typeof result.error === 'string' ? result.error : 'Android calculator build failed.');
      return { content: [{ type: 'text', text: JSON.stringify(result.data) }] };
    });
    server.registerTool('run_project_operation', {
      title: 'Install dependencies or run project validation',
      description: 'Queue one bounded operation in the authenticated project workspace on a fresh GitHub-hosted runner: install, test, typecheck, lint, or build. Returns the job ID and queued status; poll the runtime job endpoint for the actual result. Requires write scope and confirm=true.',
      inputSchema: {
        project_id: z.string().uuid(),
        operation: z.enum(PROJECT_RUNNER_OPERATIONS),
        confirm: z.literal(true),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    }, async ({ project_id, operation }) => {
      if (!projects.runProjectOperation) return toolError('Project operations are unavailable in this MCP deployment.');
      const result = await projects.runProjectOperation(userId, project_id, operation);
      if (result.error) return toolError(typeof result.error === 'string' ? result.error : 'The project operation failed.');
      return { content: [{ type: 'text', text: JSON.stringify(result.data) }] };
    });

    server.registerTool('create_engineering_workflow', {
      title: 'Create a durable engineering workflow',
      description: 'Persist an ordered LeonardX engineering workflow for the authenticated account. This creates state only; it does not edit files, apply migrations, spend provider credits, or deploy. Requires explicit user approval and confirm=true.',
      inputSchema: {
        title: z.string().trim().min(2).max(160),
        project_id: z.string().uuid().optional(),
        mode: z.enum(['discovery', 'autonomous']),
        applicability: z.object({
          projectType: z.enum(['website', 'web_app', 'saas', 'mobile_app', 'game', 'api']),
          mode: z.enum(['discovery', 'autonomous']),
          hasRepository: z.boolean(),
          needsDatabase: z.boolean(),
          needsMigrations: z.boolean(),
          needsDeployment: z.boolean(),
          needsEnvironmentConfig: z.boolean(),
          needsIntegrations: z.boolean(),
          requiresUserApproval: z.boolean(),
          budgetTier: z.enum(['free', 'low', 'moderate', 'professional', 'custom']).optional(),
        }),
        budget_tier: z.string().trim().max(32).optional(),
        confirm: z.literal(true),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    }, async ({ title, project_id, mode, applicability, budget_tier }) => {
      if (!projects.createEngineeringWorkflow) return toolError('Engineering workflow creation is unavailable in this MCP deployment.');
      const result = await projects.createEngineeringWorkflow(userId, { title, project_id, mode, applicability, budget_tier });
      if (result.error) return toolError(typeof result.error === 'string' ? result.error : 'Engineering workflow could not be created.');
      return { content: [{ type: 'text', text: JSON.stringify(result.data) }] };
    });

    server.registerTool('advance_engineering_workflow', {
      title: 'Advance one engineering workflow stage',
      description: 'Persist the real result of exactly one current workflow stage. The server rejects skipped or out-of-order stages. Migration and deployment completion require confirm=true and a real external result; reuse the same workflow and stage when safely retrying.',
      inputSchema: {
        workflow_id: z.string().uuid(),
        stage_id: z.string().refine((value): value is WorkflowStageId => WORKFLOW_STAGE_IDS.includes(value as WorkflowStageId)),
        status: z.enum(['RUNNING', 'WAITING_FOR_USER', 'COMPLETED', 'FAILED', 'BLOCKED']),
        progress_message: z.string().trim().max(1000).optional(),
        artifacts: z.record(z.string(), z.unknown()).optional(),
        error: z.object({ code: z.string().trim().min(1).max(80), message: z.string().trim().min(1).max(1000) }).optional(),
        confirm: z.literal(true).optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    }, async ({ workflow_id, stage_id, status, progress_message, artifacts, error, confirm }) => {
      if (!projects.advanceEngineeringWorkflow) return toolError('Engineering workflow advancement is unavailable in this MCP deployment.');
      const result = await projects.advanceEngineeringWorkflow(userId, {
        workflow_id, stage_id, status, progress_message, artifacts, error, confirm,
      });
      if (result.error) return toolError(typeof result.error === 'string' ? result.error : 'Engineering workflow stage could not be advanced.');
      return { content: [{ type: 'text', text: JSON.stringify(result.data) }] };
    });

    server.registerTool('cancel_engineering_workflow', {
      title: 'Cancel an engineering workflow',
      description: 'Cancel a persisted workflow owned by the authenticated account. Completed stages are retained for audit; no external provider operation is reversed. Requires explicit user approval and confirm=true.',
      inputSchema: { workflow_id: z.string().uuid(), confirm: z.literal(true) },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    }, async ({ workflow_id }) => {
      if (!projects.cancelEngineeringWorkflow) return toolError('Engineering workflow cancellation is unavailable in this MCP deployment.');
      const result = await projects.cancelEngineeringWorkflow(userId, workflow_id);
      if (result.error) return toolError(typeof result.error === 'string' ? result.error : 'Engineering workflow could not be cancelled.');
      return { content: [{ type: 'text', text: JSON.stringify(result.data) }] };
    });

    server.registerTool('start_cloud_build', {
      title: 'Start an Expo mobile build',
      description: 'Submit an owned mobile_app project to Expo EAS. The server credential automatically creates or reuses and verifies the EAS project; callers never supply an Expo UUID. This consumes an existing monthly build allowance and may incur provider fees. Requires explicit approval and confirm=true. Reuse the same idempotency_key when retrying an uncertain request.',
      inputSchema: {
        project_id: z.string().uuid(),
        provider: z.literal('expo-eas'),
        platform: z.enum(['android', 'ios']).optional().describe('Expo platform; defaults to android when omitted.'),
        profile: z.enum(['preview', 'production']).optional().describe('Expo profile; defaults to preview (APK) when omitted.'),
        preset: z.string().trim().min(1).max(80).optional(),
        idempotency_key: z.string().uuid(),
        confirm: z.literal(true).describe('Set true only after the user explicitly approves using a monthly build and the external provider.'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    }, async ({ project_id, provider, platform, profile, preset, idempotency_key }) => {
      if (!projects.submitCloudBuild) return toolError('Cloud build submission is unavailable in this MCP deployment.');
      const { data, error } = await projects.submitCloudBuild(userId, {
        project_id,
        provider,
        platform: provider === 'expo-eas' ? platform || 'android' : platform,
        profile: provider === 'expo-eas' ? profile || 'preview' : profile,
        preset,
        idempotency_key,
      });
      if (error) return toolError(typeof error === 'string' ? error : 'Cloud build could not be submitted.');
      return { content: [{ type: 'text', text: JSON.stringify(data) }] };
    });

    server.registerTool('retry_cloud_build', {
      title: 'Retry a failed Expo build safely',
      description: 'Retry a failed Expo EAS build only when LeonardX can verify the previous provider job is no longer active. Creates a new idempotent build request and preserves the original job for audit. Requires explicit approval and confirm=true.',
      inputSchema: {
        provider: z.literal('expo-eas'),
        job_id: z.string().uuid(),
        confirm: z.literal(true),
      },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    }, async ({ provider, job_id }) => {
      if (!projects.retryCloudBuild) return toolError('Cloud build retry is unavailable in this MCP deployment.');
      const result = await projects.retryCloudBuild(userId, provider, job_id);
      if (result.error) return toolError(typeof result.error === 'string' ? result.error : 'Cloud build retry failed.');
      return { content: [{ type: 'text', text: JSON.stringify(result.data) }] };
    });

    server.registerTool('create_project', {
      title: 'Create a plan-authorized project',
      description: 'Create a typed project workspace under the authenticated account, including mobile_app Expo/React Native and game starters. The requested project_type is preserved; a mobile app is never created as web_app. Enforces project-type and project-count limits. Requires approval and confirm=true. Does not call Leo AI or use its credits.',
      inputSchema: {
        name: z.string().trim().min(2).max(120),
        project_type: z.enum(['website', 'web_app', 'saas', 'mobile_app', 'game']),
        confirm: z.literal(true).describe('Set true only after the user explicitly approves creating this project.'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    }, async ({ name, project_type }) => {
      const { data, error } = await projects.createProject(userId, name, project_type);
      if (error) return toolError(typeof error === 'string' ? error : 'Project creation failed or is not allowed by the current plan.');
      return { content: [{ type: 'text', text: JSON.stringify(data) }] };
    });

    server.registerTool('rename_project', {
      title: 'Rename a project',
      description: 'Rename a project owned by the authenticated account. Requires user approval and confirm=true. Does not change project type or plan limits.',
      inputSchema: {
        project_id: z.string().uuid(),
        name: z.string().trim().min(2).max(120),
        confirm: z.literal(true).describe('Set true only after the user explicitly approves the rename.'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    }, async ({ project_id, name }) => {
      const { data, error } = await projects.renameProject(userId, project_id, name);
      if (error) return toolError('Project could not be renamed. Check that it belongs to your account.');
      return { content: [{ type: 'text', text: JSON.stringify(data) }] };
    });

    server.registerTool('save_project_files', {
      title: 'Save AI-generated project files',
      description: 'Save source files supplied by the connected AI into an owned LeonardX project workspace. The connected client AI should generate the code and pass it here; this tool does not call Leo AI or consume Leo AI credits. Requires user approval and confirm=true. File paths and size are validated.',
      inputSchema: {
        project_id: z.string().uuid(),
        files: z.union([
          z.record(z.string(), z.string()),
          z.array(z.object({ path: z.string().min(1).max(240), content: z.string().max(256_000) })).min(1).max(250),
        ]),
        confirm: z.literal(true).describe('Set true only after the user explicitly approves saving these files.'),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    }, async ({ project_id, files }) => {
      const normalizedFiles = Array.isArray(files)
        ? Object.fromEntries(files.map(file => [file.path, file.content]))
        : files;
      const { data, error } = await projects.saveProjectFiles(userId, project_id, normalizedFiles);
      if (error) return toolError(typeof error === 'string' ? error : 'Files could not be saved. Check ownership, file paths, and size limits.');
      return { content: [{ type: 'text', text: JSON.stringify(data) }] };
    });

  server.registerTool('build_and_deploy_project', {
      title: 'Build and deploy supplied project code',
    description: 'Deploy code files generated by the connected AI model to LeonardX’s configured GitHub/Vercel infrastructure. Does not invoke Leo AI or consume Leo AI credits. Enforces LeonardX project-type access and monthly build limits. Deployment starts the existing free hosting trial; the site may be suspended after it expires unless renewed through the account flow. No payment or renewal is performed by this tool. Deployment is a production change: call only after explicit user approval and set confirm=true. Reuse the same idempotency_key when retrying an uncertain request; use a new key only after checking the earlier job status. Without a key, identical project requests are deduplicated by request content. Return the liveUrl only after the tool confirms success; it must be the verified, publicly reachable main project domain. Never substitute a Vercel deployment-specific preview URL. If no public main domain is verified, report the tool error instead of inventing or returning a fallback link.',
      inputSchema: {
        project_id: z.string().uuid(),
        brief: z.string().trim().min(1).max(6000),
        files: z.array(z.object({ path: z.string().min(1).max(240), content: z.string().max(256_000) })).min(1).max(250),
        idempotency_key: z.string().uuid().optional().describe('Reuse this UUID to safely identify retries of the same deployment request.'),
        confirm: z.literal(true).describe('Set true only after the user explicitly approves production deployment.'),
      },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    }, async ({ project_id, brief, files, idempotency_key }) => {
      const { data, error } = idempotency_key
        ? await projects.buildAndDeploy(userId, project_id, brief, files, idempotency_key)
        : await projects.buildAndDeploy(userId, project_id, brief, files);
      if (error) return toolError(typeof error === 'string' ? error : JSON.stringify(error));
      return { content: [{ type: 'text', text: JSON.stringify(data) }] };
    });
  }
  return server;
}

export async function handleUserMcpRequest(request: Request, userId: string, scopes: string[], projects: McpProjectReader) {
  const server = createUserMcpServer(userId, scopes, projects);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
    maxRequestBodySize: 2_100_000,
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    await server.close();
    // Request handlers are short-lived: send queued MCP analytics events before returning.
    if (posthogServer) await posthogServer.flush().catch(() => {});
  }
}
