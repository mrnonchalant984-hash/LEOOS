import Link from 'next/link';
import { ArrowUpRight, BrainCircuit, Code2, GraduationCap } from 'lucide-react';

const divisions = [
  { name: 'Braverton AI', eyebrow: 'Intelligent products', description: 'Build, plan and improve digital products with Bram and the Braverton software workspace.', href: '/app', action: 'Explore Braverton AI', icon: BrainCircuit },
  { name: 'Braverton Academy', eyebrow: 'Education and learning', description: 'Develop practical skills in artificial intelligence, software engineering and modern product development.', href: '/academy', action: 'Explore learning paths', icon: GraduationCap },
  { name: 'Braverton Developers', eyebrow: 'Developer infrastructure', description: 'Connect Braverton as a remote MCP Server from Claude, Cursor or VS Code. Use Streamable HTTP and OAuth to trigger supported builds, inspect project validation results and manage projects, alongside scoped APIs and SDKs.', href: '/developers', action: 'Explore developer tools', icon: Code2 },
  /* Re-enable when the divisions launch:
  { name: 'Braverton Research', eyebrow: 'Technology research', description: 'Explore applied AI, software systems, reproducible methods and research collaborations.', href: '/research', action: 'Explore research', icon: FlaskConical },
  { name: 'Braverton Community', eyebrow: 'Builders and contributors', description: 'Share projects, contribute practical work and collaborate with developers and learners.', href: '/community', action: 'Join the community', icon: Users },
  */
];

export default function BravertonEcosystemOverview() {
  return (
    <section className="braverton-ecosystem-overview border-y border-white/10 bg-[#0a1020] px-5 py-20 text-white sm:px-8 lg:px-12 lg:py-24">
      <div className="mx-auto max-w-[1440px]">
        <div className="max-w-3xl">
          <p className="text-[10px] font-bold uppercase tracking-[.22em] text-cyan-200">The Braverton ecosystem</p>
          <h2 className="mt-4 text-3xl font-semibold tracking-[-.045em] sm:text-5xl">One company. Multiple ways to move technology forward.</h2>
          <p className="mt-5 text-sm leading-7 text-slate-400 sm:text-base">Braverton brings together intelligent products, practical education and developer infrastructure. Each division serves a different need, while sharing one company vision.</p>
        </div>
        <div className="mt-10 grid gap-4 lg:grid-cols-3">
          {divisions.map(({ name, eyebrow, description, href, action, icon: Icon }) => (
            <article key={name} className="rounded-3xl border border-white/10 bg-white/[.035] p-6 transition hover:-translate-y-1 hover:border-cyan-200/25 hover:bg-white/[.05]">
              <span className="grid h-12 w-12 place-items-center rounded-2xl border border-cyan-200/15 bg-cyan-200/[.07] text-cyan-100"><Icon size={22}/></span>
              <p className="mt-6 text-[10px] font-bold uppercase tracking-[.18em] text-cyan-200">{eyebrow}</p>
              <h3 className="mt-2 text-xl font-semibold">{name}</h3>
              <p className="mt-3 min-h-[72px] text-sm leading-6 text-slate-400">{description}</p>
              <Link href={href} className="mt-6 inline-flex items-center gap-2 text-xs font-bold text-white transition hover:text-cyan-100">{action}<ArrowUpRight size={14}/></Link>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
