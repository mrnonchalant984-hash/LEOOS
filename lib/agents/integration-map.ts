import type { AgentDefinition } from './types';

export type IntegrationKey =
  | 'internal_platform' | 'supabase' | 'tavily' | 'gemini'
  | 'github_app' | 'github_actions_runtime' | 'vercel'
  | 'support_storage' | 'web3forms' | 'paystack'
  | 'google_veo' | 'external_email' | 'external_calendar'
  | 'external_crm' | 'external_analytics' | 'unmapped';

type CapabilityBinding = {
  integration: IntegrationKey;
  executor: string;
  access: 'read' | 'write' | 'approval_gated' | 'internal';
  probe: IntegrationKey | null;
};

const CAPABILITY_BINDINGS: Record<string, CapabilityBinding> = {
  crm_read: { integration: 'external_crm', executor: 'customer-authorized CRM connector', access: 'read', probe: null },
  document_read: { integration: 'supabase', executor: 'authorized private document storage', access: 'read', probe: 'supabase' },
  form_submit: { integration: 'unmapped', executor: 'Not implemented; external form submission remains blocked.', access: 'approval_gated', probe: null },
  shopping: { integration: 'unmapped', executor: 'Not implemented; purchases remain blocked.', access: 'approval_gated', probe: null },
  web_automation: { integration: 'unmapped', executor: 'Not implemented; generic web automation remains disabled.', access: 'approval_gated', probe: null },
  devops: { integration: 'unmapped', executor: 'No standalone DevOps executor is registered yet.', access: 'approval_gated', probe: null },
  account_read: { integration: 'supabase', executor: 'account-scoped server tools', access: 'read', probe: 'supabase' },
  knowledge_read: { integration: 'supabase', executor: 'Braverton knowledge retrieval', access: 'read', probe: 'supabase' },
  knowledge_write: { integration: 'supabase', executor: 'owner-authorized knowledge tools', access: 'approval_gated', probe: 'supabase' },
  price_read: { integration: 'internal_platform', executor: 'canonical lib/pricing.ts reader', access: 'read', probe: null },
  platform_status_read: { integration: 'internal_platform', executor: 'platform status tools', access: 'read', probe: null },
  repository_read: { integration: 'github_app', executor: 'GitHub repository tools', access: 'read', probe: 'github_app' },
  github_read: { integration: 'github_app', executor: 'GitHub App read APIs', access: 'read', probe: 'github_app' },
  github_write: { integration: 'github_app', executor: 'approval-gated GitHub write APIs', access: 'approval_gated', probe: 'github_app' },
  file_read: { integration: 'supabase', executor: 'authorized project/file storage tools', access: 'read', probe: 'supabase' },
  file_write: { integration: 'supabase', executor: 'authorized project/file storage tools', access: 'approval_gated', probe: 'supabase' },
  database_read: { integration: 'supabase', executor: 'server-side Supabase queries', access: 'read', probe: 'supabase' },
  database_write: { integration: 'supabase', executor: 'approval-gated server-side database operations', access: 'approval_gated', probe: 'supabase' },
  project_read: { integration: 'supabase', executor: 'owner-scoped project APIs', access: 'read', probe: 'supabase' },
  web_search: { integration: 'tavily', executor: 'lib/ai/web-search.ts Tavily Search/Extract', access: 'read', probe: 'tavily' },
  gemini_computer_use: { integration: 'gemini', executor: 'Gemini computer-use model provider', access: 'read', probe: null },
  browser: { integration: 'github_actions_runtime', executor: 'LEOOSRUNTIME workspace-runtime.yml browser job', access: 'read', probe: 'github_actions_runtime' },
  computer_use: { integration: 'github_actions_runtime', executor: 'LEOOSRUNTIME workspace-runtime.yml browser job', access: 'read', probe: 'github_actions_runtime' },
  test_execute: { integration: 'github_actions_runtime', executor: 'ephemeral GitHub Actions workspace runner', access: 'approval_gated', probe: 'github_actions_runtime' },
  deployment: { integration: 'vercel', executor: 'approval-gated Vercel publish workflow', access: 'approval_gated', probe: 'vercel' },
  hosting_read: { integration: 'vercel', executor: 'Vercel project/deployment read APIs', access: 'read', probe: 'vercel' },
  hosting_write: { integration: 'vercel', executor: 'approval-gated Vercel project APIs', access: 'approval_gated', probe: 'vercel' },
  website_builder: { integration: 'internal_platform', executor: 'Braverton website-builder orchestrator', access: 'approval_gated', probe: null },
  public_site_audit: { integration: 'internal_platform', executor: 'safe public-site HTTP audit', access: 'read', probe: null },
  image_generation: { integration: 'gemini', executor: 'configured image generation provider', access: 'approval_gated', probe: null },
  video_generation: { integration: 'google_veo', executor: 'configured Google video generation provider', access: 'approval_gated', probe: null },
  email_read: { integration: 'external_email', executor: 'customer-authorized email connector', access: 'read', probe: null },
  email_send: { integration: 'external_email', executor: 'customer-authorized email connector with approval', access: 'approval_gated', probe: null },
  calendar_read: { integration: 'external_calendar', executor: 'customer-authorized calendar connector', access: 'read', probe: null },
  calendar_write: { integration: 'external_calendar', executor: 'customer-authorized calendar connector with approval', access: 'approval_gated', probe: null },
  notes_read: { integration: 'supabase', executor: 'account-scoped notes storage', access: 'read', probe: 'supabase' },
  notes_write: { integration: 'supabase', executor: 'account-scoped notes storage', access: 'approval_gated', probe: 'supabase' },
  memory_read: { integration: 'supabase', executor: 'account-scoped memory store', access: 'read', probe: 'supabase' },
  memory_write: { integration: 'supabase', executor: 'account-scoped memory store', access: 'approval_gated', probe: 'supabase' },
  payment_read: { integration: 'paystack', executor: 'Paystack read-only transaction APIs', access: 'read', probe: 'paystack' },
  payment_write: { integration: 'paystack', executor: 'approval-gated payment operations', access: 'approval_gated', probe: 'paystack' },
  invoice_read: { integration: 'internal_platform', executor: 'Braverton invoice records', access: 'read', probe: null },
  invoice_write: { integration: 'internal_platform', executor: 'approval-gated invoice records', access: 'approval_gated', probe: null },
  analytics_read: { integration: 'external_analytics', executor: 'configured analytics connector', access: 'read', probe: null },
};

export function mapAgentCapabilities(agent: AgentDefinition) {
  return agent.allowedTools.map(capability => {
    const binding = CAPABILITY_BINDINGS[capability];
    return {
      capability,
      mapped: Boolean(binding && binding.integration !== 'unmapped'),
      integration: binding?.integration || 'unmapped',
      executor: binding?.executor || 'No executor mapping registered',
      access: binding?.access || 'internal',
      probe: binding?.probe || null,
    };
  });
}

export function listIntegrationKeys(): IntegrationKey[] {
  return ['supabase','tavily','gemini','github_app','github_actions_runtime','vercel','support_storage','web3forms','paystack','google_veo','external_email','external_calendar','external_crm','external_analytics'];
}

export function getCapabilityMappingSummary(agents: AgentDefinition[]) {
  const rows = agents.flatMap(agent => mapAgentCapabilities(agent).map(binding => ({ agentId: agent.id, ...binding })));
  return {
    totalBindings: rows.length,
    mappedBindings: rows.filter(row => row.mapped).length,
    unmappedBindings: rows.filter(row => !row.mapped).length,
    rows,
  };
}
