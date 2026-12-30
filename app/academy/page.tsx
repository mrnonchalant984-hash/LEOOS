import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, BookOpen, BrainCircuit, Code2, GraduationCap, Rocket, ShieldCheck } from 'lucide-react';
import { JsonLd } from '@/components/JsonLd';
import { SITE_ORIGIN, createPublicMetadata } from '@/lib/seo';

export const metadata: Metadata = createPublicMetadata({
  title: 'Braverton Academy',
  description: 'Learn artificial intelligence, software engineering and modern product development through practical learning paths from Braverton.',
  path: '/academy',
});

const learningPaths = [
  {
    title: 'AI Foundations and Responsible Use',
    slug: 'ai-foundations',
    level: 'Foundations',
    duration: '2–3 hours',
    skills: ["AI literacy","Prompt design","Responsible use"],
    skills: ["AI literacy","Prompt design","Responsible use"],
    description: 'Understand what modern AI systems can and cannot do, how to work effectively with AI assistants, and how to evaluate outputs responsibly.',
    icon: BrainCircuit,
    topics: ['How AI assistants work', 'Writing clear instructions and context', 'Evaluating accuracy and limitations', 'Privacy, safety and responsible use'],
    resources: [{ label: 'Explore Braverton AI', href: '/leo-ai' }, { label: 'Read the learning resources', href: '/resources' }],
  },
  {
    title: 'Build Software with Bram',
    slug: 'build-with-bram',
    level: 'Practical workflow',
    duration: '4–6 hours',
    skills: ["Project planning","Source review","Build verification"],
    skills: ["Project planning","Source review","Build verification"],
    description: 'Move from a product idea to a structured project, understand the build workflow, review generated work and verify what is ready to publish.',
    icon: Rocket,
    topics: ['Turn an idea into a project brief', 'Plan a software implementation', 'Review source files and previews', 'Test and verify before deployment'],
    resources: [{ label: 'Start the interactive tutorials', href: '/tutorials' }, { label: 'Open the Bram workspace', href: '/app' }],
  },
  {
    title: 'Software Engineering Essentials',
    slug: 'software-engineering',
    level: 'Engineering',
    duration: '6–8 hours',
    skills: ["Architecture","APIs","Authentication"],
    skills: ["Architecture","APIs","Authentication"],
    description: 'Develop a practical understanding of web application architecture, source control, APIs, data, authentication and maintainable software.',
    icon: Code2,
    topics: ['Web application architecture', 'Frontend and backend responsibilities', 'APIs, data and authentication', 'Source control and engineering quality'],
    resources: [{ label: 'Read the engineering documentation', href: '/docs' }, { label: 'Explore developer resources', href: '/developers' }],
  },
  {
    title: 'Developer APIs and Integrations',
    slug: 'developer-apis',
    level: 'Developer',
    duration: '3–4 hours',
    skills: ["API integration","Webhooks","CLI and SDK"],
    skills: ["API integration","Webhooks","CLI and SDK"],
    description: 'Learn how to integrate with Braverton using scoped credentials, API requests, webhooks and the supported developer tools.',
    icon: BookOpen,
    topics: ['API authentication and scopes', 'Making and inspecting requests', 'Webhook events and signature verification', 'SDK and command-line workflows'],
    resources: [{ label: 'Open the developer platform', href: '/developers' }, { label: 'Read API documentation', href: '/docs/api' }, { label: 'Explore webhooks', href: '/webhooks' }],
  },
  {
    title: 'Deployment, Security and Operations',
    slug: 'deployment-operations',
    level: 'Advanced practice',
    duration: '4–6 hours',
    skills: ["Deployment","Security","Operations"],
    skills: ["Deployment","Security","Operations"],
    description: 'Learn to prepare software for release, distinguish previews from production, understand deployment evidence and apply security-minded operating practices.',
    icon: ShieldCheck,
    topics: ['Build and deployment lifecycle', 'Environment and secret management', 'Release verification and rollback planning', 'Monitoring and operational readiness'],
    resources: [{ label: 'Explore deployment workflows', href: '/deployments' }, { label: 'Read security and permissions', href: '/docs/security-and-permissions' }, { label: 'Explore observability', href: '/observability' }],
  },
];

export default function AcademyPage() {
  return (
    <main className="min-h-screen bg-[var(--bg)] text-white">
      <JsonLd data={{
        '@context': 'https://schema.org',
        '@type': 'EducationalOrganization',
        '@id': SITE_ORIGIN + '/academy#organization',
        name: 'Braverton Academy',
        description: 'Braverton learning paths covering artificial intelligence, software engineering and developer technology.',
        url: SITE_ORIGIN + '/academy',
        parentOrganization: { '@id': SITE_ORIGIN + '/#organization' },
      }} />
      <section className="relative isolate overflow-hidden border-b border-white/10 px-5 pb-16 pt-20 sm:px-8 lg:px-12 lg:pb-20 lg:pt-28">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_18%_0%,rgba(34,211,238,.16),transparent_45%),radial-gradient(ellipse_at_90%_20%,rgba(139,92,246,.15),transparent_42%)]" />
        <div className="mx-auto max-w-7xl">
          <p className="inline-flex items-center gap-2 rounded-full border border-cyan-200/20 bg-cyan-200/[.06] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.2em] text-cyan-100"><GraduationCap size={14}/> Braverton Academy</p>
          <h1 className="mt-7 max-w-4xl text-balance text-4xl font-semibold leading-[1.05] tracking-[-.055em] sm:text-6xl lg:text-7xl">Learn the technology. <span className="bg-gradient-to-r from-cyan-200 via-blue-300 to-violet-300 bg-clip-text text-transparent">Build what comes next.</span></h1>
          <p className="mt-6 max-w-2xl text-base leading-8 text-slate-300">Practical learning paths for artificial intelligence, software engineering and modern product development. Learn the concepts, follow real workflows and use Braverton&apos;s developer resources to put your knowledge into practice.</p>
          <div className="mt-9 flex flex-wrap gap-3">
            <a href="#learning-paths" className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-slate-950 transition hover:bg-cyan-100">Explore learning paths <ArrowRight size={16}/></a>
            <Link href="/tutorials" className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/[.06]">Open interactive tutorials</Link>
            <Link href="/academy/learning" className="inline-flex items-center gap-2 rounded-xl border border-cyan-200/25 px-5 py-3 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-200/[.06]">My learning profile</Link>
          </div>
          <div className="mt-10 grid max-w-3xl gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-white/10 bg-white/[.035] p-5"><BookOpen size={18} className="text-cyan-200"/><strong className="mt-3 block text-sm">Structured paths</strong><span className="mt-1 block text-xs leading-5 text-slate-400">Follow topics in a useful learning sequence.</span></div>
            <div className="rounded-2xl border border-white/10 bg-white/[.035] p-5"><Code2 size={18} className="text-violet-200"/><strong className="mt-3 block text-sm">Practical work</strong><span className="mt-1 block text-xs leading-5 text-slate-400">Connect concepts to real engineering workflows.</span></div>
            <div className="rounded-2xl border border-white/10 bg-white/[.035] p-4"><ShieldCheck size={18} className="text-emerald-200"/><strong className="mt-3 block text-sm">Honest progress</strong><span className="mt-1 block text-xs leading-5 text-slate-400">Use real tutorials and documentation, not simulated credentials.</span></div>
          </div>
        </div>
      </section>
      <section className="mx-auto mt-8 max-w-7xl px-5 sm:px-8 lg:px-12"><div className="rounded-2xl border border-violet-200/15 bg-violet-200/[.035] px-5 py-4 sm:flex sm:items-center sm:justify-between sm:gap-6"><p className="text-sm text-slate-300">University students can access a <strong className="text-white">40% discount</strong> through Studid on eligible plans.</p><Link href="/pricing" className="mt-3 inline-flex text-sm font-semibold text-violet-200 underline underline-offset-4 sm:mt-0">View student discount details <ArrowRight size={14}/></Link></div></section>
      <section className="mx-auto mt-8 max-w-7xl px-5 sm:px-8 lg:px-12"><div className="rounded-2xl border border-violet-200/15 bg-violet-200/[.035] px-5 py-4 sm:flex sm:items-center sm:justify-between sm:gap-6"><p className="text-sm text-slate-300">University students can access a <strong className="text-white">40% discount</strong> through Studid on eligible plans.</p><Link href="/pricing" className="mt-3 inline-flex text-sm font-semibold text-violet-200 underline underline-offset-4 sm:mt-0">View student discount details <ArrowRight size={14}/></Link></div></section>
      <section id="learning-paths" className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:px-12 lg:py-20">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-cyan-200">Learning paths</p><h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Choose what you want to learn.</h2><p className="mt-3 max-w-2xl text-sm leading-7 text-slate-400">Each path connects a focused set of topics to Braverton tutorials, documentation and working product areas.</p></div>
          <span className="text-xs text-slate-500">Open access · Learn at your own pace</span>
        </div>
        <div className="mt-9 grid gap-4 lg:grid-cols-2">
          {learningPaths.map((path, index) => {
            const Icon = path.icon;
            return <article key={path.title} className="rounded-3xl border border-white/10 bg-white/[.035] p-6 transition hover:border-cyan-200/25 hover:bg-white/[.05] sm:p-7">
              <div className="flex items-start justify-between gap-4"><span className="grid h-12 w-12 place-items-center rounded-2xl border border-white/10 bg-cyan-200/[.07] text-cyan-100"><Icon size={21}/></span><span className="text-[10px] font-bold uppercase tracking-[.16em] text-slate-500">PATH {String(index + 1).padStart(2, '0')}</span></div>
              <div className="mt-6 flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-500"><span>{path.level}</span><span aria-hidden="true">·</span><span>{path.duration}</span></div>
              <h3 className="mt-2 text-xl font-semibold tracking-tight">{path.title}</h3>
              <p className="mt-3 text-sm leading-7 text-slate-400">{path.description}</p>
              <div className="mt-4 flex flex-wrap gap-2">{path.skills.map(skill => <span key={skill} className="rounded-full border border-white/10 bg-white/[.035] px-2.5 py-1 text-[10px] font-medium text-slate-300">{skill}</span>)}</div>
              <div className="mt-4 flex flex-wrap gap-2">{path.skills.map(skill => <span key={skill} className="rounded-full border border-white/10 bg-white/[.035] px-2.5 py-1 text-[10px] font-medium text-slate-300">{skill}</span>)}</div>
              <Link href={`/academy/${path.slug}`} className="mt-4 inline-flex items-center gap-2 text-xs font-bold text-cyan-100 transition hover:text-white">Open course curriculum <ArrowRight size={13}/></Link>
              <ul className="mt-5 grid gap-2 sm:grid-cols-2">{path.topics.map(topic => <li key={topic} className="flex items-start gap-2 text-xs leading-5 text-slate-300"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-200"/>{topic}</li>)}</ul>
              <div className="mt-6 flex flex-wrap gap-2 border-t border-white/10 pt-5">{path.resources.map(resource => <Link key={resource.href} href={resource.href} className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-[11px] font-semibold text-slate-200 transition hover:border-cyan-200/30 hover:bg-cyan-200/[.06]">{resource.label}<ArrowRight size={12}/></Link>)}</div>
            </article>;
          })}
        </div>
      </section>
      <section className="border-y border-white/10 bg-[var(--braverton-surface)] px-5 py-16 sm:px-8 lg:px-12">
        <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-[1fr_auto] lg:items-center">
          <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-violet-200">Keep building</p><h2 className="mt-3 text-3xl font-semibold tracking-tight">Learning should lead to real work.</h2><p className="mt-3 max-w-2xl text-sm leading-7 text-slate-400">When you&apos;re ready to apply what you&apos;ve learned, explore the Braverton developer platform or open a project workspace with Bram. The learning paths link to existing product capabilities and documentation.</p></div>
          <div className="flex flex-wrap gap-3"><Link href="/developers" className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-3 text-sm font-semibold hover:bg-white/[.06]">Developer platform <ArrowRight size={15}/></Link><Link href="/app" className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-bold text-slate-950 hover:bg-cyan-100">Open Bram <ArrowRight size={15}/></Link></div>
        </div>
      </section>
    </main>
  );
}
