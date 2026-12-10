import { LEOAppShell, Panel } from '@/components/LEOAppShell';
import { McpConnectionManager } from '@/components/McpConnectionManager';
import { CustomerConnectionsManager } from '@/components/CustomerConnectionsManager';
import Image from 'next/image';
import { getUserAccess, isPlatformOwner } from '@/lib/auth';

const providers = [
  { name: 'Google Gemini', description: 'Bram intelligence, tool orchestration, voice and image workflows.', slug: 'googlegemini', color: '8E75FF', category: 'AI' },
  { name: 'Supabase', description: 'Authentication, Postgres database, private storage and realtime.', slug: 'supabase', color: '3ECF8E', category: 'Data platform' },
  { name: 'GitHub', description: 'Source control, repository import and isolated Actions execution.', slug: 'github', color: 'FFFFFF', category: 'Source control' },
  { name: 'Vercel', description: 'Application hosting, deployment status and custom domains.', slug: 'vercel', color: 'FFFFFF', category: 'Hosting' },
  { name: 'Cloudflare', description: 'Static preview delivery and edge infrastructure on the free tier.', slug: 'cloudflare', color: 'F38020', category: 'Preview delivery' },
  { name: 'Paystack', description: 'Naira checkout and payment processing.', slug: 'paystack', color: '00C3F7', category: 'Payments' },
  { name: 'Resend', description: 'Transactional email delivery where configured.', slug: 'resend', color: 'FFFFFF', category: 'Messaging' },
] as const;

export default async function Integrations() {
  const access = await getUserAccess();
  const showTechnicalDetails = Boolean(access && (isPlatformOwner(access.profile) || access.profile?.role === 'support_admin'));
  const mcpOrigin = process.env.MCP_PUBLIC_URL || process.env.NEXT_PUBLIC_SITE_URL;
  const mcpUrl = mcpOrigin ? `${mcpOrigin.replace(/\/$/, '')}/mcp` : undefined;
  return (
    <LEOAppShell title="Integrations" subtitle="Connect the services your projects use.">
      <div className="page-hero">
        <span className="mini-label">Integration control plane</span>
        <h2>Bring your development stack together.</h2>
        <p>Provider logos identify supported services; they do not mean an account is connected. Connection status is checked separately in the controls below.</p>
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
