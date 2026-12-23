import Link from 'next/link';
import { ArrowRight, Code2, Handshake, MessageSquare, Users } from 'lucide-react';
import { createPublicMetadata } from '@/lib/seo';
import CommunityProjectBoard from '@/components/CommunityProjectBoard';
import CommunityEvents from '@/components/CommunityEvents';

export const metadata = createPublicMetadata({
  title: 'Braverton Community',
  description: 'A community for developers, learners and builders to share projects, contribute and collaborate.',
  path: '/community',
});

const waysToParticipate = [
  { title: 'Build in public', description: 'Share a project with a clear purpose, working links and an honest account of its current state.', icon: Code2 },
  { title: 'Contribute meaningfully', description: 'Help with code, design, research, documentation, testing, mentoring or thoughtful feedback.', icon: Handshake },
  { title: 'Learn together', description: 'Exchange practical knowledge, review ideas and help other builders make progress.', icon: Users },
];

export default function CommunityPage() {
  return <main className="min-h-screen bg-[var(--bg)] text-white">
    <section className="border-b border-white/10 bg-[radial-gradient(ellipse_at_15%_0%,rgba(34,211,238,.14),transparent_48%)] px-5 py-20 sm:px-8 lg:px-12">
      <div className="mx-auto max-w-6xl">
        <p className="inline-flex items-center gap-2 rounded-full border border-cyan-200/20 bg-cyan-200/[.06] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.18em] text-cyan-100"><Users size={14}/> Braverton Community</p>
        <h1 className="mt-7 max-w-4xl text-4xl font-semibold leading-tight tracking-[-.05em] sm:text-6xl">A community built around meaningful work.</h1>
        <p className="mt-6 max-w-3xl text-base leading-8 text-slate-300">A place for developers, learners and founders to share what they are building, contribute to useful projects and form thoughtful collaborations.</p>
        <div className="mt-9 flex flex-wrap gap-3"><Link href="/auth" className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-slate-950 hover:bg-cyan-100">Join Braverton <ArrowRight size={15}/></Link><Link href="/contact" className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-5 py-3 text-sm font-semibold hover:bg-white/[.06]">Community partnerships</Link></div>
      </div>
    </section>
    <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:px-12">
      <div className="grid gap-4 md:grid-cols-3">{waysToParticipate.map(({title,description,icon:Icon}) => <article key={title} className="rounded-2xl border border-white/10 bg-white/[.035] p-6"><Icon size={21} className="text-cyan-200"/><h2 className="mt-5 text-lg font-semibold">{title}</h2><p className="mt-3 text-sm leading-7 text-slate-400">{description}</p></article>)}</div>
      <div className="mt-12 rounded-3xl border border-white/10 bg-white/[.035] p-7"><div className="flex items-center gap-3"><MessageSquare size={20} className="text-cyan-200"/><h2 className="text-xl font-semibold">Community standards</h2></div><ul className="mt-5 grid gap-3 text-sm leading-6 text-slate-300 md:grid-cols-2"><li>• Share real work and label unfinished projects clearly.</li><li>• Credit collaborators and respect intellectual property.</li><li>• Give specific, constructive feedback.</li><li>• Keep discussions safe, respectful and relevant.</li><li>• Do not publish secrets, private data or unsafe instructions.</li><li>• Report abuse and misleading claims through support.</li></ul></div>
    </section>
    <div className="mx-auto max-w-6xl px-5 pb-16 sm:px-8 lg:px-12"><CommunityEvents /><CommunityProjectBoard /></div>
  </main>;
}
