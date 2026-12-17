import { notFound } from 'next/navigation';
import { Activity, CreditCard, Database, Github, Mail, Sparkles } from 'lucide-react';
import { LEOAppShell, Panel, StatusPill } from '@/components/LEOAppShell';
import { getUserAccess, isPlatformOwner } from '@/lib/auth';

export const dynamic = 'force-dynamic';
const configured = (...values: Array<string | undefined>) => values.length > 0 && values.every(value => Boolean(value?.trim()));

export default async function PlatformServicesAdminPage() {
  const access = await getUserAccess();
  const allowed = Boolean(access && (isPlatformOwner(access.profile) || access.profile?.role === 'support_admin'));
  if (!allowed) notFound();
  const services = [
    { name: 'Google Gemini', description: 'AI provider used by Bram.', ready: configured(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY), Icon: Sparkles },
    { name: 'Supabase', description: 'Authentication, project data and storage.', ready: configured(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY), Icon: Database },
    { name: 'Vercel', description: 'Connected deployment and hosting operations.', ready: configured(process.env.VERCEL_TOKEN), Icon: Activity },
    { name: 'Paystack', description: 'Prepaid plan checkout and payment verification.', ready: configured(process.env.PAYSTACK_SECRET_KEY, process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY), Icon: CreditCard },
    { name: 'GitHub', description: 'Source control and GitHub App installation.', ready: configured(process.env.GITHUB_APP_ID, process.env.GITHUB_APP_PRIVATE_KEY || process.env.GITHUB_APP_PRIVATE_KEY_BASE64), Icon: Github },
    { name: 'Email', description: 'Transactional and support email delivery.', ready: configured(process.env.RESEND_API_KEY, process.env.CONTACT_FROM_EMAIL), Icon: Mail },
  ];
  return <LEOAppShell title="Platform services" subtitle="Internal configuration visibility for Braverton operators.">
    <div className="page-hero"><span className="mini-label">Admin only</span><h2>Platform service configuration</h2><p>This view is restricted to Braverton owners and support administrators. CONFIGURED means required environment values are present; it does not confirm provider uptime or a successful live transaction.</p></div>
    <div className="mt-4 grid gap-3 md:grid-cols-2">{services.map(({name,description,ready,Icon})=><Panel key={name}><div className="flex items-center gap-3"><div className="data-icon"><Icon size={17}/></div><div className="min-w-0 flex-1"><strong className="text-sm">{name}</strong><p className="mt-1 text-xs text-zinc-500">{description}</p></div><StatusPill status={ready?'CONFIGURED':'NOT CONFIGURED'}/></div></Panel>)}</div>
  </LEOAppShell>;
}