import Link from 'next/link';
import { ArrowRight, BrainCircuit, Code2, FlaskConical, Network, ShieldCheck, Workflow } from 'lucide-react';
import { createPublicMetadata } from '@/lib/seo';

export const metadata = createPublicMetadata({
  title: 'Braverton AI & Technology',
  description: 'Braverton builds AI-powered software experiences, developer infrastructure and practical technology for people and organisations.',
  path: '/ai',
});

const pillars = [
  { icon: BrainCircuit, title: 'Applied artificial intelligence', text: 'Build useful AI experiences around real tasks, with clear boundaries, measurable outcomes and human oversight.' },
  { icon: Workflow, title: 'AI-powered product creation', text: 'Bram brings planning, project context and supported build workflows together so people can move from an idea toward a working product.' },
  { icon: Network, title: 'Connected technology', text: 'Develop integrations and software systems that help products, services and teams work together.' },
  { icon: ShieldCheck, title: 'Responsible execution', text: 'Prioritise permission-aware actions, verification, privacy and clear reporting of what the system has actually completed.' },
];

export default function AiTechnologyPage() {
  return <main className="min-h-screen bg-[var(--bg)] text-white">
    <section className="border-b border-white/10 bg-[radial-gradient(ellipse_at_15%_0%,rgba(34,211,238,.16),transparent_48%)] px-5 py-20 sm:px-8 lg:px-12">
      <div className="mx-auto max-w-6xl">
        <p className="inline-flex items-center gap-2 rounded-full border border-cyan-200/20 bg-cyan-200/[.06] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.18em] text-cyan-100"><BrainCircuit size={14}/> Braverton AI & Technology</p>
        <h1 className="mt-7 max-w-4xl text-4xl font-semibold leading-tight tracking-[-.05em] sm:text-6xl">Build technology that makes capability useful.</h1>
        <p className="mt-6 max-w-3xl text-base leading-8 text-slate-300">Braverton is an AI and technology company focused on practical AI systems, software products, developer infrastructure and connected digital experiences. We build tools that help people turn complex ideas into useful work.</p>
        <div className="mt-9 flex flex-wrap gap-3">
          <Link href="/app" className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-slate-950">Explore Bram <ArrowRight size={15}/></Link>
          <Link href="/research" className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-5 py-3 text-sm font-semibold hover:bg-white/[.06]">Explore research</Link>
        </div>
      </div>
    </section>
    <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:px-12">
      <div className="max-w-3xl"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-cyan-200">Our technology focus</p><h2 className="mt-3 text-3xl font-semibold tracking-tight">Research, engineering and real-world application.</h2><p className="mt-4 text-sm leading-7 text-slate-400">The work spans AI-enabled product experiences, software engineering, platform systems and responsible automation. Capabilities are released as they are built, tested and made available.</p></div>
      <div className="mt-9 grid gap-4 md:grid-cols-2">{pillars.map(({icon:Icon,title,text})=><article key={title} className="rounded-2xl border border-white/10 bg-white/[.035] p-6"><Icon size={22} className="text-cyan-200"/><h3 className="mt-5 text-lg font-semibold">{title}</h3><p className="mt-3 text-sm leading-7 text-slate-400">{text}</p></article>)}</div>
    </section>
    <section className="border-y border-white/10 bg-white/[.02] px-5 py-16 sm:px-8 lg:px-12"><div className="mx-auto max-w-6xl"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-cyan-200">Explore the ecosystem</p><div className="mt-6 grid gap-4 md:grid-cols-3">
      <Link href="/developers" className="rounded-2xl border border-white/10 p-5 hover:bg-white/[.04]"><Code2 size={21} className="text-cyan-200"/><h3 className="mt-4 font-semibold">Developer platform</h3><p className="mt-2 text-sm leading-6 text-slate-400">APIs, documentation and tools for developers.</p></Link>
      <Link href="/research" className="rounded-2xl border border-white/10 p-5 hover:bg-white/[.04]"><FlaskConical size={21} className="text-violet-200"/><h3 className="mt-4 font-semibold">Research</h3><p className="mt-2 text-sm leading-6 text-slate-400">Applied research, methods and reproducible work.</p></Link>
      <Link href="/academy" className="rounded-2xl border border-white/10 p-5 hover:bg-white/[.04]"><BrainCircuit size={21} className="text-emerald-200"/><h3 className="mt-4 font-semibold">Academy</h3><p className="mt-2 text-sm leading-6 text-slate-400">Structured learning in AI and software engineering.</p></Link>
    </div></div></section>
    <section className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-5 py-14 sm:px-8 lg:px-12"><div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-cyan-200">Braverton</p><h2 className="mt-3 text-2xl font-semibold">Build what you imagine.</h2><p className="mt-2 text-sm text-slate-400">Start with Bram or explore the wider technology ecosystem.</p></div><Link href="/app" className="inline-flex items-center gap-2 rounded-xl bg-cyan-200 px-5 py-3 text-sm font-bold text-slate-950">Get started <ArrowRight size={15}/></Link></section>
  </main>;
}
