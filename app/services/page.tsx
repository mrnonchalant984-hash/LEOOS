import { createPublicMetadata } from '@/lib/seo';
import Link from 'next/link';
import { ArrowRight, Mic, Bot, Eye, Image, Layers, Link2, MonitorCheck, Rocket, Search, ShieldCheck, Workflow, Palette, Sparkles } from 'lucide-react';

export const metadata = createPublicMetadata({
  title: 'What you can do with Braverton',
  description: 'Explore how Braverton helps people turn ideas into websites, apps and digital products with practical AI tools.',
  path: '/services',
  type: 'website',
});

const capabilities = [
  {
    title: 'Build with Bram',
    description: 'Explain what you want in everyday language. Bram helps you shape the idea, make a plan and create or improve your project.',
    benefit: 'Start with an idea instead of a blank screen.',
    href: '/app',
    action: 'Start a conversation',
    icon: Bot,
  },
  {
    title: 'Create websites and apps',
    description: 'Bring your pages, features and product ideas together in a real project you can keep working on.',
    benefit: 'Move from a brief to organised project files.',
    href: '/app',
    action: 'Create a project',
    icon: Layers,
  },
  {
    title: 'Design and visuals',
    description: 'Explore visual ideas and create supporting images for your projects with the creative tools available in your plan.',
    benefit: 'Give your product a clearer look and feel.',
    href: '/studio',
    action: 'Open creative studio',
    icon: Image,
  },
  {
    title: 'Review and improve',
    description: 'Ask Bram to inspect your work, explain what could be better and help you make focused improvements.',
    benefit: 'Understand what needs attention before you publish.',
    href: '/app',
    action: 'Improve a project',
    icon: Eye,
  },
  {
    title: 'Edit pages visually',
    description: 'Select supported elements in your project preview and ask Bram to adjust them. Available editing depends on the project and preview.',
    benefit: 'Make focused changes without searching through every file.',
    href: '/app',
    action: 'Open the visual editor',
    icon: Palette,
  },
  {
    title: 'Start from a template',
    description: 'Choose a guided starting point for common website and app ideas, then shape it with Bram.',
    benefit: 'Get past the blank-page stage faster.',
    href: '/templates',
    action: 'Explore templates',
    icon: Sparkles,
  },
  {
    title: 'Research your next move',
    description: 'Gather information from public websites and use it to make more informed decisions about your product or business.',
    benefit: 'Make decisions with useful information, not guesswork.',
    href: '/app',
    action: 'Research with Bram',
    icon: Search,
  },
  {
    title: 'Preview and check your work',
    description: 'See supported projects in a preview and run the checks available for their type. A preview or successful check is not the same as publishing.',
    benefit: 'Review the result before sharing it publicly.',
    href: '/app?intent=projects',
    action: 'View my projects',
    icon: MonitorCheck,
  },
  {
    title: 'Connect the tools you use',
    description: 'Connect supported services such as source control, hosting and data tools when your project needs them.',
    benefit: 'Keep the services behind your work connected.',
    href: '/integrations',
    action: 'Explore connections',
    icon: Link2,
  },
  {
    title: 'Publish when you are ready',
    description: 'Use a supported hosting connection to publish your project. The required account and provider access must be connected first.',
    benefit: 'Take a finished project from preview to a public website.',
    href: '/app',
    action: 'Ask Bram to publish',
    icon: Rocket,
  },
  {
    title: 'Voice and accessibility',
    description: 'Use supported voice features to talk through ideas and tasks, alongside the regular chat experience.',
    benefit: 'Choose a more natural way to work through an idea.',
    href: '/app',
    action: 'Open Bram',
    icon: Mic,
  },
  {
    title: 'Keep projects organised',
    description: 'Return to your saved projects, review their files and continue improving your work over time.',
    benefit: 'Keep your work together in one place.',
    href: '/app?intent=projects',
    action: 'Open my projects',
    icon: Workflow,
  },

];

const capabilityStages = [
  { title: '1. Plan & Create', description: 'Shape the idea and create the first version.', items: capabilities.slice(0, 3) },
  { title: '2. Inspect & Improve', description: 'Research, review, edit and verify the project.', items: capabilities.slice(3, 8) },
  { title: '3. Connect & Publish', description: 'Connect services, organise work and prepare to publish.', items: capabilities.slice(8, 12) },
];

const steps: Array<[string, string, string]> = [
  ['1', 'Describe your idea', 'Tell Bram what you want to make and who it is for.'],
  ['2', 'Shape the first version', 'Work through the plan and create the parts your project needs.'],
  ['3', 'Review and improve', 'Open the project, check the available preview and make changes.'],
  ['4', 'Publish when ready', 'Connect a supported hosting account and publish when the result is ready.'],
];

export default function ServicesPage() {
  return (
    <main className="mx-auto max-w-7xl px-4 py-14 text-white sm:px-6 sm:py-20 lg:px-8">
      <section className="mx-auto max-w-3xl text-center">
        <p className="text-xs font-bold uppercase tracking-[.18em] text-cyan-300">Explore Braverton</p>
        <h1 className="mt-5 text-balance text-4xl font-black tracking-tight sm:text-6xl">Turn a good idea into something real.</h1>
        <p className="mt-5 text-base leading-8 text-zinc-300 sm:text-lg">Braverton brings planning, creation and project improvement into one place. Tell Bram what you want to make, then work through each step at your own pace.</p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link href="/app" className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 font-bold text-black transition hover:bg-cyan-100">Start with Bram <ArrowRight size={17}/></Link>
          <Link href="/pricing" className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-5 py-3 font-semibold text-white transition hover:bg-white/[.06]">Compare plans</Link>
        </div>
      </section>

      <section className="mt-16 sm:mt-20" aria-labelledby="braverton-tools">
        <div className="mb-7">
          <p className="text-xs font-bold uppercase tracking-[.16em] text-cyan-300">What you can do</p>
          <h2 id="braverton-tools" className="mt-2 text-3xl font-black sm:text-4xl">Useful tools for every stage.</h2>
          <p className="mt-3 max-w-2xl leading-7 text-zinc-400">Start simply and explore more as your project grows. Some actions depend on your plan, project type or a connected service.</p>
        </div>
        <div className="space-y-10">
          {capabilityStages.map(stage => <section key={stage.title} aria-label={stage.title}>
            <div className="mb-4"><h3 className="text-xl font-bold">{stage.title}</h3><p className="mt-1 text-sm text-zinc-500">{stage.description}</p></div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {stage.items.map(({ title, description, benefit, href, action, icon: Icon }) => (
                <article key={title} className="flex min-h-full flex-col rounded-2xl border border-white/10 bg-white/[.03] p-5 transition hover:border-cyan-300/25 hover:bg-white/[.045] sm:p-6">
                  <div className="grid h-11 w-11 place-items-center rounded-xl border border-cyan-300/20 bg-cyan-300/10 text-cyan-200"><Icon size={20}/></div>
                  <h4 className="mt-5 text-lg font-bold">{title}</h4>
                  <p className="mt-3 flex-1 text-sm leading-7 text-zinc-400">{description}</p>
                  <p className="mt-4 text-xs font-medium leading-5 text-cyan-100/80">{benefit}</p>
                  <Link href={href} className="mt-5 inline-flex w-fit items-center gap-2 rounded-lg border border-white/10 px-3.5 py-2.5 text-sm font-semibold transition hover:border-cyan-300/30 hover:bg-cyan-300/10">{action} <ArrowRight size={15}/></Link>
                </article>
              ))}
            </div>
          </section>)}
        </div>
      </section>

      <section className="mt-20 rounded-3xl border border-white/10 bg-white/[.025] p-6 sm:p-9" aria-labelledby="how-it-works">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[.16em] text-cyan-300">A clear way to begin</p>
          <h2 id="how-it-works" className="mt-2 text-3xl font-black">From first thought to next step.</h2>
        </div>
        <ol className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map(([number, title, description]) => (
            <li key={number} className="rounded-2xl border border-white/10 bg-black/20 p-5">
              <span className="text-sm font-black text-cyan-300">{number.padStart(2, '0')}</span>
              <h3 className="mt-4 font-bold">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-zinc-400">{description}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-16 grid gap-5 rounded-3xl border border-cyan-300/15 bg-gradient-to-br from-cyan-300/[.08] via-blue-400/[.04] to-violet-400/[.08] p-7 sm:grid-cols-[1fr_auto] sm:items-center sm:p-9">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.16em] text-cyan-200">A useful distinction</p>
          <h2 className="mt-2 text-2xl font-black">Preview first. Publish when you are ready.</h2>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-zinc-300">What you can preview, test and publish depends on the kind of project and the services connected to your account. Braverton keeps these steps separate so you can see what has actually happened.</p>
        </div>
        <Link href="/projects" className="inline-flex w-fit items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-black transition hover:bg-cyan-100">View projects <ArrowRight size={16}/></Link>
      </section>

      <section className="mt-16 rounded-3xl border border-violet-300/20 bg-violet-300/[.045] p-7 sm:p-9" aria-labelledby="hands-on-services">
        <p className="text-xs font-bold uppercase tracking-[.16em] text-violet-200">Optional professional support</p>
        <h2 id="hands-on-services" className="mt-2 text-2xl font-black">Hands-on Implementation &amp; Review</h2>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-zinc-300">For work that needs a dedicated implementation or independent technical review, Braverton can discuss a clearly scoped design, build or code-review engagement. Scope, deliverables, dependencies and pricing are agreed before work begins.</p>
        <Link href="/contact" className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-slate-950">Discuss a project <ArrowRight size={16}/></Link>
      </section>

      <section className="mt-16 text-center">
        <h2 className="text-3xl font-black">Ready to get started?</h2>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-zinc-400">You do not need to know where to begin. Describe your idea and Bram can help you work out the next step.</p>
        <Link href="/app" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-cyan-300 px-5 py-3 font-bold text-slate-950 transition hover:bg-cyan-200">Tell Bram your idea <ArrowRight size={17}/></Link>
      </section>
    </main>
  );
}
