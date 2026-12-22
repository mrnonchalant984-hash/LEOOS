import DivisionIntakeForm from '@/components/DivisionIntakeForm';
import { createPublicMetadata } from '@/lib/seo';

export const metadata = createPublicMetadata({ title: 'Braverton Business', description: 'Business support, enterprise conversations, billing help and strategic partnerships.', path: '/business' });

export default function BusinessPage() {
  return <main className="min-h-screen bg-[var(--bg)] px-5 py-16 text-white sm:px-8 lg:px-12"><section className="mx-auto max-w-4xl">
    <p className="text-xs font-bold uppercase tracking-[.2em] text-cyan-200">Braverton Business</p>
    <h1 className="mt-5 text-4xl font-semibold tracking-tight sm:text-5xl">Work with Braverton.</h1>
    <p className="mt-5 max-w-3xl text-base leading-8 text-slate-300">Connect with the team for product support, billing questions, enterprise requirements, sales enquiries and strategic partnerships.</p>
    <div className="mt-8 rounded-2xl border border-white/10 bg-white/[.035] p-5"><h2 className="text-lg font-semibold">Contact Braverton Business</h2><p className="mt-2 text-sm leading-7 text-slate-400">Your request will be saved to your account so its status can be tracked.</p></div>
    <DivisionIntakeForm division="business"/>
  </section></main>;
}
