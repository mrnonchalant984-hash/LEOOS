import { Activity, CreditCard, Database, Globe2, KeyRound, Sparkles } from 'lucide-react';
import { LEOAppShell, Panel, StatusPill } from '@/components/LEOAppShell';
import { ServiceLiveness } from '@/components/ServiceLiveness';
import { getUserAccess, isPlatformOwner } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const configured = (value?: string) => Boolean(value?.trim());

export default async function Status() {
  const access = await getUserAccess();
  const showTechnicalDetails = Boolean(access && (isPlatformOwner(access.profile) || access.profile?.role === 'support_admin'));
  const services = [
    ['Supabase', configured(process.env.NEXT_PUBLIC_SUPABASE_URL), Database],
    ['Google Gemini', configured(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY), Sparkles],
    ['Vercel API', configured(process.env.VERCEL_TOKEN), Activity],
    ['Paystack', configured(process.env.PAYSTACK_SECRET_KEY), CreditCard],
    ['Sentry', configured(process.env.SENTRY_DSN) && configured(process.env.NEXT_PUBLIC_SENTRY_DSN), KeyRound],
  ] as const;

  return <LEOAppShell title="System Status" subtitle="Service availability and application status.">
    <div className="page-hero">
      <span className="mini-label">Operational transparency</span>
      <h2>Check Braverton service availability.</h2>
      <p>This page reports the application&apos;s current response state. External services may have separate availability; contact support if you need help with a connection.</p>
    </div>
    <ServiceLiveness/>
    <div className="mt-3 data-list">{services.map(([name, isConfigured, Icon]) => <Panel key={name}>
      <div className="flex items-center gap-3"><div className="data-icon"><Icon size={16}/></div><div className="flex-1"><strong className="text-sm">{name}</strong><p className="text-[10px] text-zinc-500">{showTechnicalDetails ? (isConfigured ? 'Configuration detected; provider health is not checked here.' : 'Configuration not detected in this server environment.') : 'Service availability is monitored separately. Contact support if you need assistance.'}</p></div><StatusPill status={showTechnicalDetails ? (isConfigured ? 'CONFIGURED' : 'NOT CONFIGURED') : (isConfigured ? 'AVAILABLE' : 'CHECK STATUS')}/></div>
    </Panel>)}</div>
    <Panel className="mt-3">
      <div className="flex items-center gap-3"><div className="data-icon"><Globe2 size={16}/></div><div><strong className="text-sm">Vercel Speed Insights</strong><p className="mt-1 text-xs leading-5 text-zinc-500">{showTechnicalDetails ? 'The measurement component is installed at 25% sampling. Enable Speed Insights in the Vercel project and deploy before expecting real-user LCP, INP, and CLS data.' : 'Performance monitoring is handled by Braverton operations.'}</p></div></div>
    </Panel>
  </LEOAppShell>;
}
