import Link from 'next/link';
import { ArrowRight, Bot, CheckCircle2, Code2, Compass, ShieldCheck, Workflow } from 'lucide-react';
import { JsonLd } from '@/components/JsonLd';
import { SITE_ORIGIN } from '@/lib/seo';

const principles = [
  { title: 'Clear scope', copy: 'A project should have an understandable goal, agreed boundaries and visible next steps before anyone treats it as ready.' },
  { title: 'Honest delivery', copy: 'I distinguish work that is drafted, saved, tested, previewed and deployed. I do not present one state as another.' },
  { title: 'Preview is not production', copy: 'A preview helps you inspect a change. Production requires its own release process, configuration and verification.' },
];

export default function AboutPage() {
  return (
    <main className="min-h-screen bg-[var(--bg)] text-white">
      <JsonLd data={{
        '@context': 'https://schema.org',
        '@type': 'Person',
        '@id': SITE_ORIGIN + '/about#leonard-udoh',
        name: 'Leonard Udoh',
        jobTitle: 'Founder of Braverton',
        url: SITE_ORIGIN + '/about',
        worksFor: { '@id': SITE_ORIGIN + '/#organization' },
      }} />
      <section className="mx-auto max-w-5xl px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
        <div>
          <p className="inline-flex rounded-full border border-cyan-300/20 bg-cyan-300/[.07] px-4 py-2 text-xs font-semibold uppercase tracking-[.18em] text-cyan-200">About Braverton</p>
          <h1 className="mt-6 text-4xl font-semibold leading-tight tracking-[-.05em] sm:text-6xl">Building intelligent technology for a more connected world.</h1>
          <p className="mt-6 max-w-2xl text-base leading-8 text-slate-300">Braverton is a global AI and technology company building intelligent products, developer tools and learning opportunities that empower people and businesses. Our ecosystem brings together AI-powered software creation, education and the infrastructure developers need to build.</p>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-400">Bram and Braverton AI are central products in a wider technology company. Our long-term work spans education, developer infrastructure, research and responsible innovation.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/app" className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-slate-950">Start building with Bram <ArrowRight size={16}/></Link>
            <Link href="/contact" className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-5 py-3 text-sm font-semibold text-white">Discuss a project</Link>
          </div>
        </div>
      </section>

      <section className="border-y border-white/10 bg-[var(--braverton-surface)]">
        <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-12">
          <div className="max-w-3xl"><p className="text-xs font-bold uppercase tracking-[.2em] text-cyan-200">Why I built it</p><h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">Technology should create more ways for people to learn, build and make progress.</h2><p className="mt-5 text-sm leading-7 text-slate-300">Braverton began with a practical goal: make software creation more connected and understandable. That product remains an important part of our work, but the company vision is broader. We are building an ecosystem where people can use intelligent products, learn modern technology, access developer tools and contribute to new ideas. We will grow these capabilities through real products, useful learning material and responsible engineering.</p></div>
          <div className="mt-10 grid gap-4 md:grid-cols-2"><article className="rounded-2xl border border-white/10 bg-white/[.03] p-6"><Compass className="text-cyan-200" size={22}/><h3 className="mt-4 text-lg font-semibold">My background</h3><p className="mt-2 text-sm leading-7 text-slate-400">I’m Leonard Udoh, an independent software builder from Akwa Ibom, Nigeria, and the founder of Braverton. I’m building the product myself, bringing together product thinking, interface design, full-stack web development and AI-assisted engineering. Braverton is the project through which I’m working to make software creation more connected, understandable and verifiable.</p></article><article className="rounded-2xl border border-white/10 bg-white/[.03] p-6"><Workflow className="text-violet-200" size={22}/><h3 className="mt-4 text-lg font-semibold">Who it is for</h3><p className="mt-2 text-sm leading-7 text-slate-400">People and organizations who want to learn, build and apply technology: students, developers, founders, creators, researchers and businesses. We aim to make practical tools and knowledge more accessible while keeping quality, safety and transparency at the centre.</p></article></div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-12">
        <div className="max-w-3xl"><p className="text-xs font-bold uppercase tracking-[.2em] text-violet-200">Meet Bram</p><h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">An AI Software Architect with specialist roles.</h2><p className="mt-5 text-sm leading-7 text-slate-400">Bram is the central assistant in the Braverton workspace. Bram helps clarify the brief, plan the architecture, coordinate specialist tasks and keep the project context connected. Depending on the task and available tools, specialist roles support planning, building, research, quality review, testing and delivery preparation.</p></div>
        <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[{name:'Bram',role:'Architecture and coordination',icon:Bot},{name:'Planner',role:'Scope and implementation steps',icon:Workflow},{name:'Builder',role:'Code and project changes',icon:Code2},{name:'Review and testing',role:'Checks and quality feedback',icon:ShieldCheck}].map(({name,role,icon:Icon})=><article key={name} className="rounded-2xl border border-white/10 bg-white/[.03] p-5"><Icon size={22} className="text-cyan-200"/><h3 className="mt-4 font-semibold">{name}</h3><p className="mt-2 text-sm text-slate-400">{role}</p></article>)}
        </div>
      </section>

      <section className="border-y border-white/10 bg-[var(--braverton-surface)]">
        <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-12"><p className="text-xs font-bold uppercase tracking-[.2em] text-cyan-200">How I work</p><div className="mt-5 grid gap-4 md:grid-cols-3">{principles.map(({title,copy})=><article key={title} className="rounded-2xl border border-white/10 bg-white/[.03] p-6"><CheckCircle2 className="text-emerald-300" size={21}/><h3 className="mt-4 text-lg font-semibold">{title}</h3><p className="mt-2 text-sm leading-7 text-slate-400">{copy}</p></article>)}</div></div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-12"><div className="rounded-3xl border border-cyan-300/20 bg-gradient-to-br from-cyan-300/[.10] to-violet-400/[.06] p-8 sm:p-12"><p className="text-xs font-bold uppercase tracking-[.2em] text-cyan-200">Build with Braverton</p><h2 className="mt-4 max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">Bring the idea. Keep control of the decisions.</h2><p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300">Start in the workspace with Bram. If you need a defined piece of hands-on implementation or review, you can discuss that separately with me.</p><div className="mt-7 flex flex-wrap gap-3"><Link href="/app" className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-slate-950">Start building with Bram <ArrowRight size={16}/></Link><Link href="/contact" className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-5 py-3 text-sm font-semibold text-white">Discuss a project</Link></div></div></section>
    </main>
  );
}
