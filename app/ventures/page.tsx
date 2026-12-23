import DivisionIntakeForm from '@/components/DivisionIntakeForm';
import { createPublicMetadata } from '@/lib/seo';

export const metadata = createPublicMetadata({ title: 'Braverton Ventures', description: 'Startup support, incubation and partnership pathways for founders building useful technology.', path: '/ventures' });

export default function VenturesPage() {
  return <main className="min-h-screen bg-[var(--bg)] px-5 py-16 text-white sm:px-8 lg:px-12"><section className="mx-auto max-w-4xl">
    <p className="text-xs font-bold uppercase tracking-[.2em] text-cyan-200">Braverton Ventures</p>
    <h1 className="mt-5 text-4xl font-semibold tracking-tight sm:text-5xl">Support ambitious technology ventures.</h1>
    <p className="mt-5 max-w-3xl text-base leading-8 text-slate-300">A pathway for founders and organisations seeking startup support, incubation, strategic partnerships or investment discussions. Every application is reviewed; submission is not a promise of funding or acceptance.</p>
    <div className="mt-8 rounded-2xl border border-white/10 bg-white/[.035] p-5"><h2 className="text-lg font-semibold">Apply to Braverton Ventures</h2><p className="mt-2 text-sm leading-7 text-slate-400">Tell us what you are building, its current stage and the support you are seeking.</p></div>
    <div className="mt-6"><a href="/ventures/mentorship" className="text-sm font-semibold text-cyan-200 underline underline-offset-4">Explore venture mentorship →</a></div><DivisionIntakeForm division="ventures"/>
  </section></main>;
}
