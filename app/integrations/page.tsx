import Link from 'next/link';
import { LEOAppShell, Panel } from '@/components/LEOAppShell';
import { McpConnectionManager } from '@/components/McpConnectionManager';
import { CustomerConnectionsManager } from '@/components/CustomerConnectionsManager';
import { getUserAccess, isPlatformOwner } from '@/lib/auth';

export default async function IntegrationsPage() {
  const access = await getUserAccess();
  const showTechnicalDetails = Boolean(access && (isPlatformOwner(access.profile) || access.profile?.role === 'support_admin'));
  if (!access) return <LEOAppShell title="Integrations" subtitle="Connect the services your projects need."><Panel className="mx-auto mt-8 max-w-xl text-center"><h2 className="text-xl font-semibold">Sign in to manage integrations</h2><p className="mt-2 text-sm text-zinc-400">Connect accounts and manage permissions from your Braverton workspace.</p><Link href="/auth?next=%2Fintegrations" className="primary-button mt-5 inline-flex">Sign in to continue</Link></Panel></LEOAppShell>;
  const origin = (process.env.NEXT_PUBLIC_SITE_URL || 'https://leoos-omega.vercel.app').replace(/\/+$/, '');
  // NEXT_PUBLIC_SITE_URL is canonical so the endpoint follows the custom domain.
  // MCP_PUBLIC_URL remains an optional fallback for dedicated MCP origins.
  const mcpOrigin = (process.env.NEXT_PUBLIC_SITE_URL || process.env.MCP_PUBLIC_URL || origin).replace(/\/+$/, '');
  const mcpUrl = `${mcpOrigin}/mcp`;
  return <LEOAppShell title="Integrations" subtitle="Connect the services your projects need.">
    <div className="page-hero">
      <span className="mini-label">Your connected tools</span>
      <h2>Connect the services your projects need.</h2>
      <p>Connect accounts you own and review the permissions Braverton requests. A provider listing does not mean your account is already linked.</p>
    </div>
    <Panel className="mt-4">
      <h2 className="text-base font-semibold">What powers Bram, and what you can connect</h2>
      <p className="mt-2 text-sm leading-6 text-zinc-400">Google Gemini is the configured AI provider that powers Bram and Braverton’s built-in AI capabilities. Where available, you can connect providers such as OpenAI or Claude for your own project workflows or external AI clients. Those connections do not change the model that powers Bram.</p>
    </Panel>
    <CustomerConnectionsManager showTechnicalDetails={showTechnicalDetails} />
    <McpConnectionManager configuredBravertonMcpUrl={mcpUrl} showTechnicalDetails={showTechnicalDetails} />
  </LEOAppShell>;
}