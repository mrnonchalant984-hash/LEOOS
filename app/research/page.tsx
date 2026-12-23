import Link from 'next/link';
import { ArrowRight, BookOpenCheck, FlaskConical, GitBranch, Microscope } from 'lucide-react';
import { createPublicMetadata } from '@/lib/seo';
import ResearchPublicationList from '@/components/ResearchPublicationList';

export const metadata = createPublicMetadata({
  title: 'Braverton Research',
  description: 'Technology research, reproducible methods, technical reports and research collaborations from Braverton.',
  path: '/research',
});

const principles = [
  { title: 'Evidence before claims', description: 'Separate measured results, source-backed findings, interpretation and open questions.' },
  { title: 'Reproducible work', description: 'Publish methods, assumptions, evaluation criteria and artifacts when they can be shared safely.' },
  { title: 'Responsible collaboration', description: 'Work with researchers, developers and institutions with clear scope, attribution and review.' },
];

export default function ResearchPage() {
  return <main className="min-h-screen bg-[var(--bg)] text-white">
    <section className="border-b border-white/10 bg-[radial-gradient(ellipse_at_15%_0%,rgba(139,92,246,.16),transparent_48%)] px-5 py-20 sm:px-8 lg:px-12">
      <div className="mx-auto max-w-6xl">
        <p className="inline-flex items-center gap-2 rounded-full border border-violet-200/20 bg-violet-200/[.06] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.18em] text-violet-100"><FlaskConical size={14}/> Braverton Research</p>
        <h1 className="mt-7 max-w-4xl text-4xl font-semibold leading-tight tracking-[-.05em] sm:text-6xl">Research that moves technology forward.</h1>
        <p className="mt-6 max-w-3xl text-base leading-8 text-slate-300">A dedicated research and insights division focused on applied AI, software systems, developer infrastructure and the responsible use of emerging technology.</p>
        <div className="mt-9 flex flex-wrap gap-3">
          <Link href="/research/insights" className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-slate-950 hover:bg-violet-100">Explore research insights <ArrowRight size={15}/></Link>
          <Link href="/research/submit" className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-5 py-3 text-sm font-semibold hover:bg-white/[.06]">Submit research</Link><Link href="/research/review" className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-5 py-3 text-sm font-semibold hover:bg-white/[.06]">Reviewer workspace</Link>
        </div>
      </div>
    </section>
    <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:px-12">
      <div className="grid gap-4 md:grid-cols-3">
        {principles.map((item, index) => <article key={item.title} className="rounded-2xl border border-white/10 bg-white/[.035] p-6"><span className="text-xs font-bold text-violet-200">0{index + 1}</span><h2 className="mt-4 text-lg font-semibold">{item.title}</h2><p className="mt-3 text-sm leading-7 text-slate-400">{item.description}</p></article>)}
      </div>
      <div className="mt-12 grid gap-4 lg:grid-cols-2">
        <article className="rounded-3xl border border-white/10 bg-white/[.035] p-7"><Microscope size={22} className="text-violet-200"/><h2 className="mt-5 text-xl font-semibold">Research themes</h2><ul className="mt-4 space-y-3 text-sm leading-6 text-slate-300"><li>• Applied AI reliability, evaluation and human oversight</li><li>• Software architecture, developer productivity and platform engineering</li><li>• Secure integrations, identity and trustworthy automation</li><li>• Digital infrastructure and technology access across emerging markets</li></ul></article>
        <article className="rounded-3xl border border-white/10 bg-white/[.035] p-7"><BookOpenCheck size={22} className="text-cyan-200"/><h2 className="mt-5 text-xl font-semibold">Publication standards</h2><p className="mt-4 text-sm leading-7 text-slate-400">Published work will identify its authors, publication date, methods, sources and limitations. Reproducibility artifacts and datasets will be linked when available and safe to release. Braverton will not present unpublished concepts as completed research.</p><div className="mt-6 flex items-center gap-2 text-xs text-slate-500"><GitBranch size={14}/> Methods, artifacts and version history matter.</div></article>
      </div>
    </section>
    <div className="mx-auto max-w-6xl px-5 pb-16 sm:px-8 lg:px-12"><ResearchPublicationList /></div>
  </main>;
}
