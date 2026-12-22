import DivisionIntakeForm from '@/components/DivisionIntakeForm';
import { createPublicMetadata } from '@/lib/seo';

export const metadata = createPublicMetadata({ title: 'Submit Research', description: 'Submit original research, technical reports and reproducibility work to Braverton for review.', path: '/research/submit' });

export default function ResearchSubmitPage() {
  return <main className="min-h-screen bg-[var(--bg)] px-5 py-16 text-white sm:px-8 lg:px-12"><section className="mx-auto max-w-4xl">
    <p className="text-xs font-bold uppercase tracking-[.2em] text-violet-200">Braverton Research</p>
    <h1 className="mt-5 text-4xl font-semibold tracking-tight sm:text-5xl">Submit research for review.</h1>
    <p className="mt-5 max-w-3xl text-base leading-8 text-slate-300">Submit an original research proposal, technical report or reproducibility package. Submission does not imply acceptance or publication.</p>
    <DivisionIntakeForm division="research"/>
  </section></main>;
}
