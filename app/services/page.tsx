import { createPublicMetadata } from '@/lib/seo';
import Link from 'next/link';
import { ArrowRight, AudioLines, Bot, Code2, GitBranch, History, Image, MonitorCheck, MonitorPlay, Search, Workflow, Zap } from 'lucide-react';
import { FRAMEWORK_SUPPORT } from '@/lib/builders/framework-support';

export const metadata = createPublicMetadata({
  title: 'Braverton Platform Capabilities',
  description: 'Explore the AI software development capabilities available across Braverton plans.',
  path: '/services',
  type: 'website',
});

const capabilities = [
  { title: 'Bram AI architect', description: 'Plan architecture, generate and edit project files, explain decisions and help debug implementation.', icon: Bot },
  { title: 'Code review', description: 'Review project structure, quality, accessibility, performance and security concerns as part of the workspace.', icon: Code2 },
  { title: 'AI mockups and images', description: 'Create visual directions and image assets within the usage allowance of your plan.', icon: Image },
  { title: 'Voice conversations', description: 'Use voice input and supported spoken responses to work through ideas and development tasks.', icon: AudioLines },
  { title: 'Browser research', description: 'Inspect public websites and gather evidence for product, design and implementation decisions.', icon: Search },
  { title: 'Instant browser preview', description: 'Preview supported static HTML, CSS and classic JavaScript immediately in an isolated browser frame.', icon: MonitorPlay },
  { title: 'Browser testing', description: 'Run bounded read-only checks against a successfully deployed project preview.', icon: MonitorCheck },
  { title: 'Integrations and MCP', description: 'Connect supported providers and approved MCP tools to extend project workflows.', icon: GitBranch },
  { title: 'Project workspaces and history', description: 'Manage source files, restore saved revisions and sync protected GitHub branches.', icon: History },
  { title: 'Automations and agents', description: 'Set up approved repeatable workflows and delegate supported tasks.', icon: Zap },
  { title: 'Hosting and custom domains', description: 'Deploy through a connected Vercel account and manage custom domains after the provider verifies DNS and ownership.', icon: Workflow },
];

export default function ServicesPage() {
  return (
    <main className="mx-auto max-w-7xl px-4 py-16 text-white sm:py-24">
      <section className="mx-auto max-w-3xl text-center">
        <p className="text-sm font-bold uppercase tracking-[.18em] text-cyan-300">Braverton platform</p>
        <h1 className="mt-5 text-4xl font-black tracking-tight sm:text-6xl">One workspace. A complete set of building tools.</h1>
        <p className="mt-5 text-lg leading-8 text-zinc-300">AI mockups, code review, voice, research and project-building tools are platform capabilities—not separate one-off services to purchase. Your plan determines usage limits and project capacity.</p>
        <Link href="/pricing" className="mt-8 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 font-bold text-black">Compare plans <ArrowRight size={17} /></Link>
      </section>
      <section aria-labelledby="capability-list" className="mt-16">
        <div className="mb-7"><p className="text-sm font-bold uppercase tracking-[.16em] text-cyan-300">Included platform capabilities</p><h2 id="capability-list" className="mt-2 text-3xl font-black">Tools that work together.</h2></div>
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {capabilities.map(({title,description,icon:Icon}) => (
            <article key={title} className="rounded-2xl border border-white/10 bg-white/[.03] p-6">
              <div className="grid h-11 w-11 place-items-center rounded-xl border border-cyan-300/20 bg-cyan-300/10 text-cyan-200"><Icon size={20}/></div>
              <h3 className="mt-5 text-xl font-bold">{title}</h3>
              <p className="mt-3 leading-7 text-zinc-400">{description}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="mt-20" aria-labelledby="framework-support">
        <p className="text-sm font-bold uppercase tracking-[.16em] text-cyan-300">Framework support</p>
        <h2 id="framework-support" className="mt-2 text-3xl font-black">Know what can run, preview and build today.</h2>
        <p className="mt-3 max-w-3xl leading-7 text-zinc-400">Bram can generate source across these ecosystems. Actual execution and preview support depends on the available runtime adapter; this matrix does not promise a running server where none exists.</p>
        <div className="mt-7 overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-white/[.04] text-xs uppercase tracking-wider text-zinc-400"><tr><th className="px-4 py-3">Framework</th><th className="px-4 py-3">Execution path</th><th className="px-4 py-3">Preview</th><th className="px-4 py-3">Current boundary</th></tr></thead>
            <tbody>{FRAMEWORK_SUPPORT.map(item => (
              <tr key={item.id} className="border-t border-white/10 align-top">
                <td className="px-4 py-3 font-semibold text-zinc-200">{item.name}</td>
                <td className="px-4 py-3 text-zinc-400">{item.runtimeMode.replace(/_/g, ' ')}</td>
                <td className="px-4 py-3"><span className={item.previewAvailable ? 'text-emerald-300' : 'text-amber-200'}>{item.previewAvailable ? 'Available' : 'Not available yet'}</span></td>
                <td className="px-4 py-3 text-xs leading-5 text-zinc-500">{item.note}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>
      <section className="mt-16 rounded-2xl border border-white/10 bg-white/[.03] p-7">
        <p className="text-sm font-bold uppercase tracking-[.16em] text-cyan-300">Need a guided start?</p>
        <h2 className="mt-2 text-2xl font-black">Discuss your project.</h2>
        <p className="mt-2 max-w-2xl leading-7 text-zinc-400">Start with a clear scope and a conversation about your product, timeline and technical requirements.</p>
        <Link href="/contact" className="mt-5 inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-sm font-semibold">Discuss your project <ArrowRight size={15}/></Link>
      </section>
      <p className="mt-10 text-sm leading-6 text-zinc-500">Availability varies by framework, project type, provider connection and plan allowance. Braverton shows whether a preview or deployment has actually completed; it does not represent planned capability as a live result.</p>
    </main>
  );
}
