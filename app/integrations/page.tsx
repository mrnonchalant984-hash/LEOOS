import { LEOAppShell, Panel } from '@/components/LEOAppShell';
import { McpConnectionManager } from '@/components/McpConnectionManager';
import { CustomerConnectionsManager } from '@/components/CustomerConnectionsManager';
import { getUserAccess, isPlatformOwner } from '@/lib/auth';

export default async function Integrations() {
  const access = await getUserAccess();
  const showTechnicalDetails = Boolean(access && (isPlatformOwner(access.profile) || access.profile?.role === 'support_admin'));
  const mcpOrigin = process.env.MCP_PUBLIC_URL || process.env.NEXT_PUBLIC_SITE_URL || 'https://leoos-omega.vercel.app';
  const mcpUrl = `${mcpOrigin.replace(/\\/$/, '')}/mcp`;
  return (
    <LEOAppShell title="Integrations" subtitle="Connect the services your projects need.">
      <div className="page-hero">
        <span className="mini-label">Your connected tools</span>
        <h2>Choose which services your projects can use.</h2>
        <p>Connect your own accounts, review the permissions Braverton requests and disconnect access when you no longer need it. A provider appearing here does not mean your account is already connected.</p>
      </div>
      <Panel className="mt-5">
        <h2 className="text-base font-semibold">What powers Bram, and what you can connect</h2>
        <p className="mt-2 text-sm leading-6 text-zinc-400">Google Gemini is the AI provider used by Braverton to power Bram and supported built-in AI capabilities. Separately, you may connect providers such as OpenAI or Claude for your own project workflows where those integrations are available. Connecting an external provider does not change the model that powers Bram.</p>
      </Panel>
      <CustomerConnectionsManager showTechnicalDetails={showTechnicalDetails} />
      <McpConnectionManager configuredBravertonMcpUrl={mcpUrl} showTechnicalDetails={showTechnicalDetails} />
    </LEOAppShell>
  );
}