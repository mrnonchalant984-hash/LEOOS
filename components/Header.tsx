'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X, ArrowRight, Search, ChevronDown } from 'lucide-react';
import { ThemeToggle } from '@/components/ThemeToggle';

const navGroups = [
  { label: 'Products', items: [['AI & technology', '/ai'], ['Braverton AI', '/app'], ['Bram workspace', '/app'], /* Re-enable when the store launches: ['Braverton Store', '/store'], */ ['Templates', '/templates'], ['Integrations', '/integrations']] },
  { label: 'Learn', items: [['Braverton Academy', '/academy'], ['Tutorials', '/tutorials'], ['Resource centre', '/resources'], ['Documentation', '/docs']] },
  /* Re-enable this dropdown when Research and Community launch:
  { label: 'Research & Community', items: [['Braverton Research', '/research'], ['Submit research', '/research/submit'], ['Braverton Community', '/community']] },
  */
  { label: 'Developers', items: [['Developer platform', '/developers'], ['API keys', '/api-keys'], ['Webhooks', '/webhooks'], ['Command-line tools', '/cli']] },
  { label: 'Company', items: [['About Braverton', '/about'], ['Braverton Ventures', '/ventures'], ['Braverton Business', '/business'], ['Contact', '/contact'], ['News and insights', '/blog']] },
  { label: 'Pricing', items: [['Plans and pricing', '/pricing'], ['Student discount', '/pricing#student-discount']] },
] as const;

const appPrefixes = ['/dashboard','/app','/projects','/agents','/deployments','/analytics','/api-keys','/audit','/auth','/account','/admin','/developers','/docs','/integrations','/notifications','/observability','/organizations','/engineering','/leocode-early-access','/resources','/settings','/status','/support','/templates','/tutorials','/setup/keys','/team','/webhooks','/workflows','/workforce','/studio','/ide','/cli','/plugins','/meeting-room','/offline','/mcp','/payment','/company'];
export function Header() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const desktopNavRef = useRef<HTMLElement | null>(null);
  const mobileNavRef = useRef<HTMLElement | null>(null);
  const mobileToggleRef = useRef<HTMLButtonElement | null>(null);
  const pathname = usePathname();
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/auth/me', { cache: 'no-store', signal: controller.signal })
      .then(async response => { const result = await response.json(); setAuthenticated(Boolean(result.authenticated)); })
      .catch(() => setAuthenticated(false));
    return () => controller.abort();
  }, [pathname]);
  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      const insideNavigation = desktopNavRef.current?.contains(target)
        || mobileNavRef.current?.contains(target)
        || mobileToggleRef.current?.contains(target);
      if (!insideNavigation) {
        setOpenMenu(null);
        setMobileOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpenMenu(null);
        setMobileOpen(false);
      }
    }
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  if (appPrefixes.some(prefix => pathname === prefix || pathname.startsWith(`${prefix}/`))) return null;

  return <header className="public-header">
    <div className="public-header-inner">
      <Link href="/" className="public-brand"><span className="public-mark">B</span><span>Braverton</span></Link>
      <nav ref={desktopNavRef} className="public-nav" aria-label="Main navigation">
        {navGroups.map(group => <div key={group.label} className="relative" onMouseLeave={() => setOpenMenu(null)}>
          <button
            type="button"
            aria-haspopup="true"
            aria-expanded={openMenu === group.label}
            onClick={() => setOpenMenu(current => current === group.label ? null : group.label)}
            className="flex items-center gap-1 rounded-full px-3 py-2 text-sm font-semibold text-current transition hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
          >
            {group.label}
            <ChevronDown size={13} className={`transition-transform ${openMenu === group.label ? 'rotate-180' : ''}`}/>
          </button>
          {openMenu === group.label && (
            <div data-lx-preserve-contrast="true" className="public-nav-dropdown absolute left-0 top-full z-50 mt-2 min-w-52 rounded-2xl border border-gray-200 bg-white p-2 text-gray-900 shadow-xl">
              {group.items.map(([label, href]) => <Link key={href} href={href} onClick={() => setOpenMenu(null)} className="block rounded-lg px-3 py-2.5 text-sm text-gray-900 transition-colors hover:bg-gray-100 hover:text-gray-900">{label}</Link>)}
            </div>
          )}
        </div>)}
      </nav>
      <div className="public-actions">
        <ThemeToggle />
        <Link href="/docs" className="public-search" aria-label="Search documentation" title="Search documentation"><Search size={16}/></Link>
        {authenticated === false && <Link href={`/auth?next=${encodeURIComponent(pathname || '/')}`} className="public-sign-in">Sign in</Link>}
        {authenticated === true && <Link href="/dashboard" className="public-sign-in">My account</Link>}
        <Link href="/app" className="get-started">Start building <ArrowRight size={13}/></Link>
        <button ref={mobileToggleRef} type="button" onClick={() => { setMobileOpen(current => !current); setOpenMenu(null); }} aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'} className="menu-button">{mobileOpen ? <X size={17}/> : <Menu size={17}/>}</button>
      </div>
    </div>
    {mobileOpen && <nav ref={mobileNavRef} className="mobile-public-nav" aria-label="Mobile navigation">
      {navGroups.map(group => <div key={group.label} className="border-b border-white/10 py-2">
        <button
          type="button"
          aria-haspopup="true"
          aria-expanded={openMenu === group.label}
          onClick={() => setOpenMenu(current => current === group.label ? null : group.label)}
          className="flex w-full items-center justify-between rounded-lg py-2 text-left font-semibold"
        >
          {group.label}<ChevronDown size={14} className={`transition-transform ${openMenu === group.label ? 'rotate-180' : ''}`}/>
        </button>
        {openMenu === group.label && <div data-lx-preserve-contrast="true" className="public-nav-dropdown mt-1 grid gap-1 rounded-2xl border border-gray-200 bg-white p-2 text-gray-900 shadow-xl">
          {group.items.map(([label, href]) => <Link key={href} href={href} onClick={() => { setOpenMenu(null); setMobileOpen(false); }} className="block rounded-lg px-3 py-2 text-sm text-gray-900 hover:bg-gray-100 hover:text-gray-900">{label}</Link>)}
        </div>}
      </div>)}
      <div className="flex flex-wrap gap-2 pt-3">
        {authenticated === false && <Link href={`/auth?next=${encodeURIComponent(pathname || '/')}`} onClick={() => setMobileOpen(false)} className="mobile-primary">Sign in</Link>}
        {authenticated === true && <Link href="/dashboard" onClick={() => setMobileOpen(false)} className="mobile-primary">My account</Link>}
        <Link href="/app" onClick={() => setMobileOpen(false)} className="mobile-primary">Start building <ArrowRight size={13}/></Link>
      </div>
    </nav>}
  </header>;
}
