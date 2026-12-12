import { LEOAppShell, Panel } from '@/components/LEOAppShell';
import { McpConnectionManager } from '@/components/McpConnectionManager';
import { CustomerConnectionsManager } from '@/components/CustomerConnectionsManager';
import Image from 'next/image';
import { getUserAccess, isPlatformOwner } from '@/lib/auth';

const providers = [
  { name: 'Google Gemini', description: 'Powers Bram conversations and supported creative tools.', slug: 'googlegemini', color: '8E75FF', category: 'AI tools' },
  { name: 'Supabase', description: 'Sign-in, project data and file storage for projects that use it.', slug: 'supabase', color: '3ECF8E', category: 'Project data' },
  { name: 'GitHub', description: 'Keep project files in a connected GitHub repository.', slug: 'github', color: 'FFFFFF', category: 'Project files' },
  { name: 'Vercel', description: 'Publish websites and manage hosting through your account.', slug: 'vercel', color: 'FFFFFF', category: 'Hosting' },
  { name: 'Cloudflare', description: 'Deliver previews for supported projects.', slug: 'cloudflare', color: 'F38020', category: 'Project previews' },
  { name: 'Paystack', description: 'Secure Braverton subscription payments in Nigerian naira.', slug: 'paystack', color: '00C3F7', category: 'Billing' },
  { name: 'Resend', description: 'Send account and project emails when configured.', slug: 'resend', color: 'FFFFFF', category: 'Messaging' },
] as const;

export default async function Integrations() {
  const access = await getUserAccess();
  const showTechnicalDetails = Boolean(access && (isPlatformOwner(access.profile) || access.profile?.role === 'support_admin'));
  const mcpOrigin = process.env.MCP_PUBLIC_URL || process.env.NEXT_PUBLIC_SITE_URL;
  const mcpUrl = mcpOrigin ? `${mcpOrigin.replace(/\/$/, '')}/mcp` : undefined;
  return (
    <LEOAppShell title="Integrations" subtitle="Connect services and manage their access.">
      <div className="page-hero">
        <span className="mini-label">Supported connections</span>
        <h2>Connect the services your projects need.</h2>
        <p>Choose the services you want to connect. Braverton checks connection status separately; a logo does not mean your account is already linked.</p>
      </div>
      <div className="two-grid">
        {providers.map(provider => (
          <Panel key={provider.slug}>
            <div className="flex min-w-0 items-center gap-4">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[.04] p-2.5">
                <Image
                  src={`https://cdn.simpleicons.org/${provider.slug}/${provider.color}`}
                  alt={`${provider.name} official brand mark`}
                  width={28}
                  height={28}
                  unoptimized
                  className="h-7 w-7 object-contain"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-sm">{provider.name}</strong>
                  <span className="rounded-full border border-white/10 px-2 py-1 text-[9px] uppercase tracking-wider text-zinc-400">{provider.category}</span>
                </div>
                <p className="mt-1 text-xs leading-5 text-zinc-500">{provider.description}</p>
              </div>
            </div>
          </Panel>
        ))}
      </div>
      <CustomerConnectionsManager showTechnicalDetails={showTechnicalDetails} />
      <McpConnectionManager configuredLeonardXMcpUrl={mcpUrl} showTechnicalDetails={showTechnicalDetails} />
    </LEOAppShell>
  );
}
