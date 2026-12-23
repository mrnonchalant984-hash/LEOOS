'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X, ArrowRight, Search, ChevronDown } from 'lucide-react';
import { ThemeToggle } from '@/components/ThemeToggle';

const navGroups = [
  { label: 'Products', items: [['AI & technology', '/ai'], ['Braverton AI', '/app'], ['Bram workspace', '/app'], ['Braverton Store', '/store'], ['Templates', '/templates'], ['Integrations', '/integrations']] },
  { label: 'Learn', items: [['Braverton Academy', '/academy'], ['Tutorials', '/tutorials'], ['Resource centre', '/resources'], ['Documentation', '/docs']] },
  { label: 'Research & Community', items: [['Braverton Research', '/research'], ['Submit research', '/research/submit'], ['Braverton Community', '/community']] },
  { label: 'Developers', items: [['Developer platform', '/developers'], ['API keys', '/api-keys'], ['Webhooks', '/webhooks'], ['Command-line tools', '/cli']] },
  { label: 'Company', items: [['About Braverton', '/about'], ['Braverton Ventures', '/ventures'], ['Braverton Business', '/business'], ['Contact', '/contact'], ['News and insights', '/blog']] },
  { label: 'Pricing', items: [['Plans and pricing', '/pricing'], ['Student discount', '/pricing#student-discount']] },
] as const;

const appPrefixes = ['/dashboard','/app','/projects','/agents','/deployments','/analytics','/api-keys','/audit','/auth','/account','/admin','/developers','/docs','/integrations','/notifications','/observability','/organizations','/engineering','/leocode-early-access','/resources','/settings','/status','/support','/templates','/tutorials','/setup/keys','/team','/webhooks','/workflows','/workforce','/studio','/ide','/cli','/plugins','/meeting-room','/offline','/mcp','/payment','/company'];
export function Header() {
  const [open, setOpen] = useState(false);
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const pathname = usePathname();
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/auth/me', { cache: 'no-store', signal: controller.signal })
      .then(async response => { const result = await response.json(); setAuthenticated(Boolean(result.authenticated)); })
      .catch(() => setAuthenticated(false));
    return () => controller.abort();
  }, [pathname]);
  if (appPrefixes.some(prefix => pathname === prefix || pathname.startsWith(`${prefix}/`))) return null;

  return <header className="public-header">
    <div className="public-header-inner">
      <Link href="/" className="public-brand"><span className="public-mark">B</span><span>Braverton</span></Link>
      <nav className="public-nav" aria-label="Main navigation">
        {navGroups.map(group => <details key={group.label} className="group relative">
          <summary className="flex cursor-pointer list-none items-center gap-1 px-3 py-2 text-sm font-semibold text-current hover:opacity-75">{group.label}<ChevronDown size={13}/></summary>
          <div className="absolute left-0 top-full z-50 mt-2 min-w-48 rounded-xl border border-white/10 bg-[#151515] p-2 text-white shadow-2xl">
            {group.items.map(([label, href]) => <Link key={href} href={href} className="block rounded-lg px-3 py-2.5 text-sm text-zinc-300 hover:bg-white/10 hover:text-white">{label}</Link>)}
          </div>
        </details>)}
      </nav>
      <div className="public-actions">
        <ThemeToggle />
        <Link href="/docs" className="public-search" aria-label="Search documentation" title="Search documentation"><Search size={16}/></Link>
        {authenticated === false && <Link href={`/auth?next=${encodeURIComponent(pathname || '/')}`} className="public-sign-in">Sign in</Link>}
        {authenticated === true && <Link href="/dashboard" className="public-sign-in">My account</Link>}
        <Link href="/app" className="get-started">Start building <ArrowRight size={13}/></Link>
        <button type="button" onClick={() => setOpen(!open)} aria-label={open ? 'Close navigation' : 'Open navigation'} className="menu-button">{open ? <X size={17}/> : <Menu size={17}/>}</button>
      </div>
    </div>
    {open && <nav className="mobile-public-nav" aria-label="Mobile navigation">
      {navGroups.map(group => <details key={group.label} className="border-b border-white/10 py-2">
        <summary className="flex cursor-pointer list-none items-center justify-between py-2 font-semibold">{group.label}<ChevronDown size={14}/></summary>
        <div className="grid gap-1 pb-2">{group.items.map(([label, href]) => <Link key={href} href={href} onClick={() => setOpen(false)} className="rounded-lg px-3 py-2 text-sm">{label}</Link>)}</div>
      </details>)}
      <div className="flex flex-wrap gap-2 pt-3">
        {authenticated === false && <Link href={`/auth?next=${encodeURIComponent(pathname || '/')}`} onClick={() => setOpen(false)} className="mobile-primary">Sign in</Link>}
        {authenticated === true && <Link href="/dashboard" onClick={() => setOpen(false)} className="mobile-primary">My account</Link>}
        <Link href="/app" onClick={() => setOpen(false)} className="mobile-primary">Start building <ArrowRight size={13}/></Link>
      </div>
    </nav>}
  </header>;
}
