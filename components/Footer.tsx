'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { siteData } from '@/data/site';

const appPrefixes = ['/dashboard','/app','/projects','/agents','/deployments','/analytics','/api-keys','/audit','/auth','/account','/admin','/developers','/docs','/integrations','/notifications','/observability','/organizations','/engineering','/leocode-early-access','/resources','/setup/keys','/support','/status','/team','/templates','/tutorials','/webhooks','/cli','/plugins','/ide','/meeting-room','/offline','/mcp','/payment','/studio','/settings','/workflows','/workforce'];

export function Footer() {
  const pathname = usePathname();
  if (appPrefixes.some(prefix => pathname === prefix || pathname.startsWith(`${prefix}/`))) return null;

  return (
    <footer className="border-t border-white/10 bg-[#080b18] px-5 py-12 text-white sm:px-8 lg:px-12">
      <div className="mx-auto grid max-w-7xl gap-9 sm:grid-cols-2 lg:grid-cols-5">
        <div className="lg:col-span-1"><Link href="/" className="text-xl font-black tracking-tight">Braverton<span className="text-cyan-300">.</span></Link><p className="mt-3 text-sm leading-6 text-slate-400">Build what you imagine. Intelligent products, developer tools and learning opportunities for a more connected world.</p><p className="mt-4 text-xs text-slate-500">© {new Date().getFullYear()} Braverton</p></div>
        <div><h2 className="text-sm font-semibold">Explore</h2><nav className="mt-4 grid gap-3 text-sm text-slate-400"><Link href="/about">About Braverton</Link><Link href="/academy">Braverton Academy</Link><Link href="/research" className="flex items-center justify-between gap-2">Braverton Research <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] text-slate-500">Coming soon</span></Link><Link href="/community" className="flex items-center justify-between gap-2">Braverton Community <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] text-slate-500">Coming soon</span></Link><Link href="/pricing">Pricing</Link><Link href="/services">Hands-on services</Link><Link href="/store" className="flex items-center justify-between gap-2">Braverton Store <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] text-slate-500">Coming soon</span></Link><Link href="/resources">Resources</Link><Link href="/blog">Blog</Link></nav></div>
        <div><h2 className="text-sm font-semibold">Support</h2><nav className="mt-4 grid gap-3 text-sm text-slate-400"><Link href="/contact">Contact</Link><Link href="/support">Help centre</Link><Link href="/status">System status</Link><a href={`mailto:${siteData.email}`}>{siteData.email}</a></nav></div>
        <div><h2 className="text-sm font-semibold">Platform</h2><nav className="mt-4 grid gap-3 text-sm text-slate-400"><Link href="/app" >Bram Workspace</Link><Link href="/projects">Projects</Link><Link href="/integrations">Integrations</Link><Link href="/templates">Templates</Link><Link href="/docs">Documentation</Link><Link href="/developers">Developer platform</Link></nav></div>
        <div><h2 className="text-sm font-semibold">Legal</h2><nav className="mt-4 grid gap-3 text-sm text-slate-400"><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/refund-policy">Refund policy</Link></nav></div>
      </div>
    </footer>
  );
}
