"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  Activity, ArrowRight, ArrowUpRight, Bot, Braces, CheckCircle2, Cloud,
  Code2, Database, Eye, FileCode2, GitBranch, Globe, Layers, Lock,
  MonitorCheck, Palette, Rocket, Search, Server, ShieldCheck, Sparkles,
  TestTube2, Workflow, Zap, type LucideIcon,
} from "lucide-react";
import { FRAMEWORK_SUPPORT } from "@/lib/builders/framework-support";

const specialists: Array<{ name: string; role: string; detail: string; icon: LucideIcon; tone: string }> = [
  { name: "Bram", role: "AI Software Architect", detail: "Coordinates the work, preserves project context, and routes tasks to the right specialist.", icon: Bot, tone: "from-violet-500/25 to-indigo-500/5" },
  { name: "Project Manager", role: "Planning & coordination", detail: "Turns product goals into ordered tasks, dependencies, and acceptance criteria.", icon: Workflow, tone: "from-sky-500/25 to-cyan-500/5" },
  { name: "Developer", role: "Implementation", detail: "Works with connected project files and authorized development tools.", icon: Code2, tone: "from-blue-500/25 to-indigo-500/5" },
  { name: "Research", role: "Evidence & discovery", detail: "Researches current information, compares sources, and grounds decisions in evidence.", icon: Search, tone: "from-fuchsia-500/25 to-purple-500/5" },
  { name: "Code Review", role: "Quality & maintainability", detail: "Reviews changes for correctness, security, performance, and maintainability.", icon: Eye, tone: "from-amber-500/25 to-orange-500/5" },
  { name: "Testing / QA", role: "Verification", detail: "Uses actual test and runtime results; never invents a passing check.", icon: TestTube2, tone: "from-emerald-500/25 to-teal-500/5" },
  { name: "Security", role: "Trust & protection", detail: "Checks access boundaries, secrets, data handling, and risky operations.", icon: ShieldCheck, tone: "from-rose-500/25 to-pink-500/5" },
  { name: "DevOps", role: "Builds & delivery", detail: "Inspects build configuration, CI, infrastructure, and deployment readiness.", icon: Server, tone: "from-cyan-500/25 to-blue-500/5" },
];

const integrations: Array<{ name: string; note: string; icon: LucideIcon; tone: string }> = [
  { name: "GitHub", note: "Source control", icon: GitBranch, tone: "text-white bg-white/10" },
  { name: "Supabase", note: "Data & auth", icon: Database, tone: "text-emerald-300 bg-emerald-400/10" },
  { name: "Vercel", note: "Web deployment", icon: Cloud, tone: "text-sky-200 bg-sky-400/10" },
  { name: "Cloudflare", note: "Preview delivery", icon: Globe, tone: "text-orange-300 bg-orange-400/10" },
  { name: "Gemini", note: "AI engine", icon: Sparkles, tone: "text-violet-200 bg-violet-400/10" },
  { name: "Paystack", note: "Payments", icon: Zap, tone: "text-cyan-200 bg-cyan-400/10" },
];

const steps = [
  { number: "01", title: "Describe the idea", copy: "Start with a plain-language brief. Bram helps clarify the product, users, and the outcome you want.", icon: Sparkles, color: "text-violet-200 bg-violet-400/15" },
  { number: "02", title: "Plan the architecture", copy: "Break the work into an implementation plan, system boundaries, and ordered specialist tasks.", icon: Workflow, color: "text-sky-200 bg-sky-400/15" },
  { number: "03", title: "Build in context", copy: "Create and update project files in a workspace that keeps the work connected.", icon: Code2, color: "text-cyan-200 bg-cyan-400/15" },
  { number: "04", title: "Verify and ship", copy: "Run supported checks, inspect browser evidence, and deploy through connected providers.", icon: Rocket, color: "text-emerald-200 bg-emerald-400/15" },
];

function runtimeLabel(mode: string) {
  if (mode === "instant_static_preview") return "Instant browser preview";
  if (mode === "hosted_node_build_check") return "Build & test";
  if (mode === "vercel_deployment") return "Vercel preview & deploy";
  if (mode === "expo_native_build") return "Native build workflow";
  if (mode === "ephemeral_language_build_check") return "Language checks";
  return "Project source";
}

function frameworkCapability(mode: string) {
  if (mode === "instant_static_preview") return "Create a self-contained web experience and open it in an isolated browser preview.";
  if (mode === "hosted_node_build_check") return "Generate the project and run supported package build and test checks.";
  if (mode === "vercel_deployment") return "Connect a Vercel project to preview and deploy the application.";
  if (mode === "expo_native_build") return "Create native app projects through the connected Expo workflow.";
  if (mode === "ephemeral_language_build_check") return "Generate source and run language-specific validation, tests and build checks.";
  return "Generate project source and connect a supported runtime.";
}

function reveal(reduced: boolean, delay = 0) {
  if (reduced) return { initial: false as const, transition: { duration: 0 } };
  return {
    initial: { opacity: 0, y: 24 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 0.16 },
    transition: { duration: 0.65, delay, ease: [0.22, 1, 0.36, 1] as const },
  };
}

export default function BravertonLandingExperience() {
  const [prompt, setPrompt] = useState("");
  const router = useRouter();
  const reduced = useReducedMotion() ?? false;

  function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = prompt.trim();
    router.push(value ? "/app?prompt=" + encodeURIComponent(value) : "/app");
  }

  return (
    <main className="overflow-hidden bg-[#080b18] text-white selection:bg-fuchsia-300/30 selection:text-white">
      <div className="relative isolate">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          <div className="absolute inset-0 opacity-60 [background-image:linear-gradient(rgba(255,255,255,.045)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.045)_1px,transparent_1px)] [background-size:44px_44px] [mask-image:linear-gradient(to_bottom,black,transparent_92%)]" />
          <motion.div animate={reduced ? undefined : { x: [0, 24, 0], y: [0, -18, 0], scale: [1, 1.07, 1] }} transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }} className="absolute -left-48 -top-64 h-[620px] w-[620px] rounded-full bg-violet-600/25 blur-[120px]" />
          <motion.div animate={reduced ? undefined : { x: [0, -20, 0], y: [0, 22, 0] }} transition={{ duration: 17, repeat: Infinity, ease: "easeInOut" }} className="absolute right-[-10rem] top-20 h-[520px] w-[520px] rounded-full bg-cyan-500/20 blur-[120px]" />
          <div className="absolute bottom-[-18rem] left-1/3 h-[540px] w-[540px] rounded-full bg-fuchsia-600/15 blur-[130px]" />
        </div>

        <header className="mx-auto flex max-w-[1440px] items-center justify-between px-5 py-5 sm:px-8 lg:px-12">
          <Link href="/" className="group flex items-center gap-3" aria-label="Braverton home">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-cyan-300 via-blue-500 to-violet-600 shadow-lg shadow-blue-500/25 ring-1 ring-white/20"><Sparkles size={19} /></span>
            <span className="text-[17px] font-bold tracking-[-.04em]">braverton<span className="text-cyan-300">.</span><span className="mt-0.5 block text-[9px] font-medium uppercase tracking-[.24em] text-slate-400">Build what you imagine</span></span>
          </Link>
          <nav className="hidden items-center gap-8 text-[13px] font-medium text-slate-300 lg:flex">
            <a href="#proof" className="transition hover:text-white">Product tour</a>
            <a href="#workflow" className="transition hover:text-white">How it works</a>
            <a href="#agents" className="transition hover:text-white">AI team</a>
            <a href="#frameworks" className="transition hover:text-white">Frameworks</a>
            <a href="#integrations" className="transition hover:text-white">Integrations</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/auth" className="hidden rounded-full px-4 py-2.5 text-xs font-semibold text-slate-300 transition hover:bg-white/5 hover:text-white sm:inline-flex">Sign in</Link>
            <Link href="/app" className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-xs font-bold text-slate-950 shadow-lg shadow-white/10 transition hover:-translate-y-0.5 hover:bg-cyan-100 sm:px-5">Open workspace <ArrowUpRight size={14} /></Link>
          </div>
        </header>

        <section className="relative mx-auto grid max-w-[1440px] items-center gap-14 px-5 pb-24 pt-14 sm:px-8 md:pb-32 md:pt-20 lg:grid-cols-[1.02fr_.98fr] lg:gap-8 lg:px-12 lg:pt-24">
          <motion.div {...reveal(reduced)} className="relative z-10">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-200/20 bg-cyan-300/[.08] px-3.5 py-2 text-[10px] font-bold uppercase tracking-[.19em] text-cyan-100 shadow-[0_0_40px_rgba(34,211,238,.08)]">
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-300" /></span>
              Your AI software creation workspace
            </div>
            <h1 className="mt-8 max-w-[760px] text-[clamp(3.3rem,7.3vw,6.8rem)] font-semibold leading-[.99] tracking-[-.075em]">
              Turn your next
              <span className="block bg-gradient-to-r from-cyan-200 via-blue-300 to-fuchsia-300 bg-clip-text pb-2 text-transparent">big idea into</span>
              <span className="block">real software.</span>
            </h1>
            <p className="mt-7 max-w-[610px] text-base leading-8 text-slate-300/80 sm:text-lg">Meet Bram, your AI Software Architect. Plan the system, build in a persistent workspace, coordinate specialist agents, test with real evidence, and ship through the tools you connect.</p>
            <form onSubmit={start} className="mt-9 max-w-[650px] rounded-[26px] border border-white/15 bg-[#10172a]/85 p-3 shadow-[0_25px_100px_rgba(0,0,0,.4)] backdrop-blur-2xl">
              <label htmlFor="braverton-idea" className="sr-only">Describe what you want to build</label>
              <textarea id="braverton-idea" value={prompt} onChange={event => setPrompt(event.target.value)} rows={2} maxLength={4000} placeholder="Describe the product you want to bring to life…" className="min-h-[78px] w-full resize-y bg-transparent px-4 py-3 text-sm leading-6 text-white outline-none placeholder:text-slate-500" />
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-2 pt-3"><span className="text-[11px] text-slate-500">Start with an idea. Bram helps shape the plan.</span><button type="submit" className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-300 via-blue-400 to-violet-400 px-5 py-3 text-xs font-extrabold text-[#07101f] shadow-lg shadow-blue-500/20 transition hover:-translate-y-0.5 hover:shadow-blue-500/40">Start building <ArrowRight size={15} /></button></div>
            </form>
            <div className="mt-4 flex flex-wrap gap-2">{["A SaaS dashboard", "A marketplace with payments", "A Next.js product site"].map(item => <button key={item} type="button" onClick={() => router.push("/app?prompt=" + encodeURIComponent(item))} className="rounded-full border border-white/10 bg-white/[.04] px-3.5 py-2 text-[11px] text-slate-300 transition hover:border-cyan-200/40 hover:bg-cyan-200/10 hover:text-white">{item}</button>)}</div>
            <div className="mt-8 flex flex-wrap gap-x-7 gap-y-3 text-[10px] font-semibold uppercase tracking-[.16em] text-slate-500"><span className="inline-flex items-center gap-2"><Lock size={12} className="text-emerald-300" /> Project-scoped work</span><span className="inline-flex items-center gap-2"><Activity size={12} className="text-cyan-300" /> Verifiable execution</span><span className="inline-flex items-center gap-2"><Layers size={12} className="text-fuchsia-300" /> One connected workflow</span></div>
          </motion.div>

          <motion.div {...reveal(reduced, .12)} className="relative mx-auto w-full max-w-[690px] lg:ml-auto">
            <motion.div aria-hidden="true" animate={reduced ? undefined : { y: [0, -12, 0], rotate: [0, 2, 0] }} transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }} className="absolute -left-9 top-12 h-40 w-40 rounded-full bg-gradient-to-br from-cyan-400/35 to-blue-600/5 blur-2xl" />
            <div className="relative rounded-[30px] border border-white/15 bg-gradient-to-br from-white/15 via-white/[.035] to-white/[.02] p-[1px] shadow-[0_35px_120px_rgba(0,0,0,.5)]">
              <div className="overflow-hidden rounded-[29px] bg-[#0c1222]/95 backdrop-blur-2xl">
                <div className="flex items-center justify-between border-b border-white/10 px-5 py-4"><div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-rose-400" /><span className="h-2.5 w-2.5 rounded-full bg-amber-300" /><span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /><span className="ml-3 text-[10px] font-semibold tracking-wide text-slate-400">BRAVERTON WORKSPACE</span></div><span className="rounded-full border border-violet-300/20 bg-violet-300/10 px-2.5 py-1 text-[9px] font-bold text-violet-200">ILLUSTRATIVE PREVIEW</span></div>
                <div className="grid min-h-[380px] grid-cols-[112px_1fr] sm:grid-cols-[150px_1fr]">
                  <aside className="border-r border-white/10 bg-[#080e1b] p-3"><p className="mb-4 text-[8px] font-bold uppercase tracking-[.18em] text-slate-600">Project files</p>{["app", "components", "lib", "public"].map((name, i) => <div key={name} className={"mb-2 flex items-center gap-2 rounded-lg px-2 py-2 text-[10px] " + (i === 0 ? "bg-blue-400/10 text-blue-200" : "text-slate-500")}><span className="h-1.5 w-1.5 rounded-sm bg-current" />{name}</div>)}<div className="mt-5 border-t border-white/10 pt-4"><p className="mb-3 text-[8px] font-bold uppercase tracking-[.16em] text-slate-600">Specialists</p>{["Bram", "Frontend", "QA"].map((name, i) => <div key={name} className="mb-2 flex items-center gap-2 text-[9px] text-slate-400"><span className={"h-1.5 w-1.5 rounded-full " + (i === 0 ? "bg-violet-300" : i === 1 ? "bg-cyan-300" : "bg-emerald-300")} />{name}</div>)}</div></aside>
                  <div className="min-w-0"><div className="flex items-center justify-between border-b border-white/10 px-4 py-3"><span className="text-[10px] font-medium text-slate-300">app / dashboard / page.tsx</span><span className="text-[9px] text-slate-600">TypeScript</span></div><div className="grid gap-4 p-4 sm:grid-cols-2">
                    <div className="min-w-0 rounded-xl border border-white/10 bg-[#080d19] p-3"><div className="mb-4 flex items-center gap-2"><FileCode2 size={13} className="text-cyan-300" /><span className="text-[9px] font-semibold text-slate-400">Source workspace</span></div><div className="space-y-2 font-mono text-[9px] leading-5 text-slate-500"><p><span className="text-fuchsia-300">export default</span> <span className="text-cyan-200">function</span> Dashboard() {"{"}</p><p className="pl-3"><span className="text-violet-300">return</span> (</p><p className="pl-6 text-emerald-200">&lt;ProductDashboard /&gt;</p><p className="pl-3">);</p><p>{"}"}</p></div><div className="mt-6 rounded-lg border border-cyan-300/15 bg-cyan-300/[.06] p-2.5"><div className="flex items-center gap-2 text-[9px] font-semibold text-cyan-100"><CheckCircle2 size={12} /> Files stay with the project</div></div></div>
                    <div className="rounded-xl border border-white/10 bg-gradient-to-br from-[#14264a] via-[#111a36] to-[#251344] p-3"><div className="mb-3 flex items-center justify-between"><span className="text-[9px] font-semibold text-slate-300">App preview</span><span className="h-1.5 w-1.5 rounded-full bg-emerald-300" /></div><div className="rounded-lg border border-white/10 bg-[#0b1020]/80 p-3"><div className="mb-4 flex items-center justify-between"><div className="h-2 w-16 rounded-full bg-white/35" /><div className="h-5 w-5 rounded-full bg-gradient-to-br from-cyan-300 to-violet-400" /></div><div className="mb-3 h-14 rounded-lg bg-gradient-to-br from-cyan-400/35 via-blue-500/20 to-fuchsia-500/35" /><div className="grid grid-cols-2 gap-2"><div className="h-12 rounded-md border border-white/10 bg-white/[.05]" /><div className="h-12 rounded-md border border-white/10 bg-white/[.05]" /></div><div className="mt-3 h-2 w-3/4 rounded-full bg-white/10" /><div className="mt-2 h-2 w-1/2 rounded-full bg-white/10" /></div><div className="mt-3 flex items-center gap-2 rounded-lg bg-emerald-300/10 px-2.5 py-2 text-[9px] text-emerald-200"><MonitorCheck size={12} /> Preview is distinct from deployment</div></div>
                  </div><div className="mx-4 mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-300/15 bg-violet-300/[.07] px-3 py-2.5"><div className="flex items-center gap-2 text-[9px] text-violet-100"><Bot size={13} /> Bram · architecture and task routing</div><span className="text-[8px] text-slate-500">Demo interface · not live account data</span></div></div>
                </div>
              </div>
            </div>
          </motion.div>
        </section>
      </div>

      <section id="integrations" className="border-y border-white/[.08] bg-white/[.025]"><div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-5 py-8 sm:px-8 lg:flex-row lg:items-center lg:justify-between lg:px-12"><div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-slate-500">Connected foundations</p><p className="mt-1 text-sm text-slate-300">Your tools. Your code. One workflow.</p></div><div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:flex lg:gap-7">{integrations.map(({ name, note, icon: Icon, tone }) => <div key={name} className="flex items-center gap-2.5"><span className={"grid h-9 w-9 place-items-center rounded-xl " + tone}><Icon size={16} /></span><span><strong className="block text-xs font-semibold text-slate-200">{name}</strong><small className="text-[10px] text-slate-500">{note}</small></span></div>)}</div></div></section>

      <section id="proof" className="relative overflow-hidden border-b border-white/10 bg-[#0a1020] px-5 py-24 sm:px-8 lg:px-12 lg:py-32">
        <div aria-hidden="true" className="pointer-events-none absolute -left-40 top-10 h-[420px] w-[420px] rounded-full bg-cyan-500/10 blur-[120px]" />
        <div className="relative mx-auto grid max-w-[1440px] gap-12 lg:grid-cols-[.82fr_1.18fr] lg:items-center">
          <motion.div {...reveal(reduced)}>
            <p className="text-[10px] font-bold uppercase tracking-[.22em] text-cyan-200">Proof, not progress theatre</p>
            <h2 className="mt-5 text-4xl font-semibold tracking-[-.055em] sm:text-5xl lg:text-6xl">See what actually happened.</h2>
            <p className="mt-5 max-w-xl text-sm leading-7 text-slate-400 sm:text-base">A useful build workspace should make the work legible. Braverton separates saved source files, previews, verification and production release—so a green label never pretends to mean more than it does.</p>
            <ul className="mt-8 space-y-4 text-sm text-slate-300">
              {["File changes belong to the selected project.", "A preview is not the same as a production deployment.", "Checks are tied to the run that produced them.", "Production release stays a deliberate, approved step."].map(item => <li key={item} className="flex items-start gap-3"><CheckCircle2 size={17} className="mt-0.5 shrink-0 text-emerald-300" /><span>{item}</span></li>)}
            </ul>
            <Link href="/app" className="mt-9 inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-xs font-extrabold text-slate-950 transition hover:-translate-y-0.5 hover:bg-cyan-100">Explore the workspace <ArrowUpRight size={14} /></Link>
          </motion.div>
          <motion.div {...reveal(reduced, .12)} className="relative">
            <div className="absolute -inset-6 rounded-[36px] bg-gradient-to-br from-cyan-400/10 via-blue-500/10 to-violet-500/10 blur-2xl" />
            <div className="relative overflow-hidden rounded-[28px] border border-white/15 bg-[#0c1425] shadow-[0_35px_110px_rgba(0,0,0,.42)]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
                <div><p className="text-[9px] font-bold uppercase tracking-[.18em] text-slate-500">Project activity</p><p className="mt-1 text-sm font-semibold text-white">A clear trail from idea to release</p></div>
                <span className="rounded-full border border-violet-200/20 bg-violet-200/[.08] px-3 py-1.5 text-[9px] font-bold uppercase tracking-wider text-violet-100">Illustrative product tour</span>
              </div>
              <div className="grid gap-0 md:grid-cols-[.78fr_1.22fr]">
                <div className="border-b border-white/10 bg-[#080e1b] p-5 md:border-b-0 md:border-r">
                  <p className="text-[9px] font-bold uppercase tracking-[.16em] text-slate-500">Workspace</p>
                  <div className="mt-5 space-y-3">
                    <div className="flex items-center gap-3 rounded-xl border border-cyan-200/15 bg-cyan-300/[.06] p-3"><span className="grid h-9 w-9 place-items-center rounded-lg bg-cyan-300/10 text-cyan-100"><FileCode2 size={16} /></span><span className="min-w-0"><strong className="block text-xs text-slate-100">Project files</strong><small className="text-[10px] text-slate-500">Source workspace</small></span></div>
                    <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[.025] p-3"><span className="grid h-9 w-9 place-items-center rounded-lg bg-blue-300/10 text-blue-100"><MonitorCheck size={16} /></span><span className="min-w-0"><strong className="block text-xs text-slate-100">Preview</strong><small className="text-[10px] text-slate-500">Separate environment</small></span></div>
                    <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[.025] p-3"><span className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-300/10 text-emerald-100"><ShieldCheck size={16} /></span><span className="min-w-0"><strong className="block text-xs text-slate-100">Verification</strong><small className="text-[10px] text-slate-500">Run-linked evidence</small></span></div>
                  </div>
                </div>
                <div className="p-5 sm:p-6">
                  <div className="flex items-center justify-between"><p className="text-[9px] font-bold uppercase tracking-[.16em] text-slate-500">Example execution trail</p><Activity size={14} className="text-cyan-200" /></div>
                  <div className="mt-5 space-y-0">
                    {[
                      { title: "Source files saved", detail: "Changes attached to the selected project", state: "Example event", tone: "border-cyan-300/30 bg-cyan-300" },
                      { title: "Preview prepared", detail: "Preview remains separate from production", state: "Example event", tone: "border-blue-300/30 bg-blue-300" },
                      { title: "Browser checks recorded", detail: "Assertions and diagnostics linked to a run", state: "Evidence step", tone: "border-emerald-300/30 bg-emerald-300" },
                      { title: "Production release", detail: "Requires an explicit approval step", state: "Approval gate", tone: "border-violet-300/30 bg-violet-300" },
                    ].map((event, index) => <div key={event.title} className="relative flex gap-3 pb-5 last:pb-0">
                      {index < 3 ? <span aria-hidden="true" className="absolute left-[7px] top-4 h-full w-px bg-white/10" /> : null}
                      <span className={"relative mt-1.5 h-3.5 w-3.5 shrink-0 rounded-full border " + event.tone} />
                      <div className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[.025] px-3.5 py-3">
                        <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-xs font-semibold text-slate-100">{event.title}</strong><span className="text-[8px] font-bold uppercase tracking-wider text-slate-500">{event.state}</span></div>
                        <p className="mt-1 text-[10px] leading-5 text-slate-400">{event.detail}</p>
                      </div>
                    </div>)}
                  </div>
                </div>
              </div>
              <div className="border-t border-white/10 bg-white/[.02] px-5 py-3 text-[9px] leading-5 text-slate-500">Illustrative interface only. Your workspace displays actual project events and check results from your own runs.</div>
            </div>
          </motion.div>
        </div>
      </section>

      <section id="workflow" className="mx-auto max-w-[1440px] px-5 py-24 sm:px-8 lg:px-12 lg:py-32">
        <motion.div {...reveal(reduced)} className="mx-auto max-w-3xl text-center"><p className="text-[10px] font-bold uppercase tracking-[.22em] text-cyan-200">A better way to build</p><h2 className="mt-5 text-4xl font-semibold tracking-[-.055em] sm:text-5xl lg:text-6xl">One idea. <span className="bg-gradient-to-r from-cyan-200 via-blue-300 to-fuchsia-300 bg-clip-text text-transparent">Every step connected.</span></h2><p className="mx-auto mt-5 max-w-2xl text-sm leading-7 text-slate-400 sm:text-base">Move from a product brief to a maintainable codebase without losing the context, decisions, or evidence along the way.</p></motion.div>
        <div className="mt-14 grid gap-4 md:grid-cols-2 xl:grid-cols-4">{steps.map(({ number, title, copy, icon: Icon, color }, index) => <motion.article key={number} {...reveal(reduced, index * .07)} className="group relative overflow-hidden rounded-[26px] border border-white/10 bg-gradient-to-br from-white/[.075] to-white/[.02] p-7 transition duration-300 hover:-translate-y-1 hover:border-cyan-200/25 hover:shadow-[0_24px_70px_rgba(34,211,238,.08)]"><div className="flex items-center justify-between"><span className="text-xs font-bold tracking-[.18em] text-slate-500">{number}</span><span className={"grid h-11 w-11 place-items-center rounded-2xl " + color}><Icon size={20} /></span></div><h3 className="mt-9 text-xl font-semibold tracking-tight">{title}</h3><p className="mt-3 text-sm leading-6 text-slate-400">{copy}</p><div className="mt-8 h-1 w-12 rounded-full bg-gradient-to-r from-cyan-300 via-blue-400 to-fuchsia-400 transition-all duration-500 group-hover:w-24" /></motion.article>)}</div>
      </section>

      <section id="agents" className="relative overflow-hidden border-y border-white/10 bg-[#0d1427] px-5 py-24 sm:px-8 lg:px-12 lg:py-32"><div aria-hidden="true" className="absolute -right-48 top-0 h-[600px] w-[600px] rounded-full bg-violet-600/15 blur-[130px]" /><div className="relative mx-auto max-w-[1440px]">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end"><div className="max-w-3xl"><p className="text-[10px] font-bold uppercase tracking-[.22em] text-fuchsia-200">A specialist team, coordinated by Bram</p><h2 className="mt-5 text-4xl font-semibold tracking-[-.055em] sm:text-5xl lg:text-6xl">Not one chatbot doing everything.</h2><p className="mt-5 max-w-2xl text-sm leading-7 text-slate-400 sm:text-base">Bram routes work to focused roles, passes relevant project context, and coordinates bounded handoffs. Each specialist has its own tools and permission boundaries.</p></div><Link href="/services" className="inline-flex w-fit items-center gap-2 rounded-full border border-white/15 px-5 py-3 text-xs font-semibold text-white transition hover:border-fuchsia-200/40 hover:bg-fuchsia-200/10">Explore capabilities <ArrowUpRight size={14} /></Link></div>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{specialists.map(({ name, role, detail, icon: Icon, tone }, index) => <motion.article key={name} {...reveal(reduced, index * .035)} className={"rounded-[24px] border border-white/10 bg-gradient-to-br " + tone + " p-5 backdrop-blur-xl transition hover:-translate-y-1 hover:border-white/20"}><div className="flex items-start justify-between"><span className="grid h-11 w-11 place-items-center rounded-2xl border border-white/10 bg-[#0a1020]/70"><Icon size={19} /></span>{name === "Bram" ? <span className="rounded-full bg-violet-200/15 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-violet-100">Orchestrator</span> : <span className="text-[9px] font-semibold uppercase tracking-wider text-slate-500">Specialist</span>}</div><h3 className="mt-6 text-lg font-semibold">{name}</h3><p className="mt-1 text-[10px] font-bold uppercase tracking-[.13em] text-cyan-100/80">{role}</p><p className="mt-3 text-xs leading-6 text-slate-300/70">{detail}</p></motion.article>)}</div>
        <p className="mt-5 text-[10px] leading-5 text-slate-500">Specialist availability and actions depend on account plan, permissions, and connected tools. Bram does not claim a task is complete without evidence.</p>
      </div></section>

      <section className="mx-auto grid max-w-[1440px] gap-12 px-5 py-24 sm:px-8 lg:grid-cols-[.9fr_1.1fr] lg:items-center lg:px-12 lg:py-32">
        <motion.div {...reveal(reduced)}><p className="text-[10px] font-bold uppercase tracking-[.22em] text-emerald-200">Browser execution with Bram</p><h2 className="mt-5 text-4xl font-semibold tracking-[-.055em] sm:text-5xl">See what the browser actually sees.</h2><p className="mt-5 text-sm leading-7 text-slate-400 sm:text-base">Bram can run bounded browser tasks on approved public pages and deployed project previews, check expected page content, capture screenshots, and return diagnostics from an isolated temporary runner.</p><ul className="mt-7 space-y-3 text-sm text-slate-300">{["Navigate approved public hosts and inspect page content", "Run explicit URL, title, text, and selector assertions", "Return screenshot evidence and bounded diagnostics", "Keep sensitive actions blocked rather than silently executing them"].map(item => <li key={item} className="flex items-start gap-3"><CheckCircle2 size={17} className="mt-0.5 shrink-0 text-emerald-300" />{item}</li>)}</ul><p className="mt-5 text-[10px] leading-5 text-slate-500">Browser jobs are temporary, host-restricted, and not persistent logged-in sessions. Interactive approval and resume are not available yet.</p></motion.div>
        <motion.div {...reveal(reduced, .12)} className="relative"><div className="absolute -inset-8 rounded-[40px] bg-gradient-to-br from-emerald-400/10 via-cyan-400/10 to-violet-500/15 blur-2xl" /><div className="relative overflow-hidden rounded-[28px] border border-white/15 bg-[#0d1728] shadow-[0_35px_100px_rgba(0,0,0,.4)]">
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-4"><div className="flex items-center gap-2"><Globe size={14} className="text-emerald-200" /><span className="text-xs font-semibold">Bram browser check</span></div><span className="rounded-full border border-emerald-300/20 bg-emerald-300/10 px-2.5 py-1 text-[9px] font-bold text-emerald-200">CAPABILITY OVERVIEW</span></div>
          <div className="border-b border-white/10 bg-[#080f1d] px-4 py-3"><div className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[.04] px-3 py-2 text-[10px] text-slate-400"><Lock size={11} className="text-emerald-300" /> approved-preview.example / dashboard</div></div>
          <div className="grid gap-4 p-5 sm:grid-cols-[1.2fr_.8fr]"><div className="rounded-xl border border-white/10 bg-gradient-to-br from-[#143253] via-[#14233d] to-[#31204d] p-4"><div className="flex items-center justify-between"><span className="text-[9px] font-bold uppercase tracking-[.15em] text-cyan-100/80">Page snapshot</span><Eye size={13} className="text-cyan-100" /></div><div className="mt-5 h-20 rounded-xl border border-white/10 bg-gradient-to-r from-cyan-300/25 via-blue-400/20 to-fuchsia-400/30" /><div className="mt-4 grid grid-cols-3 gap-2"><div className="h-12 rounded-lg bg-white/10" /><div className="h-12 rounded-lg bg-white/[.07]" /><div className="h-12 rounded-lg bg-white/[.05]" /></div><div className="mt-4 h-2 w-4/5 rounded-full bg-white/15" /><div className="mt-2 h-2 w-3/5 rounded-full bg-white/10" /></div>
            <div className="space-y-2"><div className="rounded-xl border border-emerald-300/15 bg-emerald-300/[.06] p-3"><div className="flex items-center gap-2 text-[10px] font-semibold text-emerald-100"><CheckCircle2 size={12} /> Title assertion</div><p className="mt-1 text-[9px] text-slate-400">Expected content check</p></div><div className="rounded-xl border border-cyan-300/15 bg-cyan-300/[.06] p-3"><div className="flex items-center gap-2 text-[10px] font-semibold text-cyan-100"><Activity size={12} /> Page diagnostics</div><p className="mt-1 text-[9px] text-slate-400">Console and request errors</p></div><div className="rounded-xl border border-violet-300/15 bg-violet-300/[.06] p-3"><div className="flex items-center gap-2 text-[10px] font-semibold text-violet-100"><FileCode2 size={12} /> Evidence returned</div><p className="mt-1 text-[9px] text-slate-400">Screenshot and action log</p></div></div>
          </div><div className="border-t border-white/10 px-5 py-3 text-[9px] text-slate-500">Illustrative interface · results appear only after a real browser job completes.</div>
        </div></motion.div>
      </section>

      <section id="frameworks" className="border-y border-white/10 bg-gradient-to-b from-[#101a31] to-[#0a1020] px-5 py-24 sm:px-8 lg:px-12 lg:py-32"><div className="mx-auto max-w-[1440px]">
        <div className="max-w-3xl"><p className="text-[10px] font-bold uppercase tracking-[.22em] text-sky-200">Frameworks & project types</p><h2 className="mt-5 text-4xl font-semibold tracking-[-.055em] sm:text-5xl lg:text-6xl">Build across the stacks you use.</h2><p className="mt-5 text-sm leading-7 text-slate-400 sm:text-base">Every listed stack is supported for project creation. The available browser preview, validation and deployment workflow is shown clearly for each runtime—so you know what Bram can actually run.</p></div>
        <div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">{FRAMEWORK_SUPPORT.map(framework => <article key={framework.id} className="rounded-2xl border border-white/10 bg-[#080e1b]/65 p-4 transition hover:border-sky-200/25 hover:bg-[#111b30]"><div className="flex items-center justify-between gap-3"><span className="text-sm font-semibold text-slate-100">{framework.name}</span><Braces size={15} className="shrink-0 text-sky-200" /></div><span className="mt-3 inline-flex rounded-full border border-cyan-200/15 bg-cyan-300/[.08] px-2.5 py-1 text-[9px] font-bold text-cyan-100">{runtimeLabel(framework.runtimeMode)}</span><p className="mt-3 text-[10px] leading-5 text-slate-400">{frameworkCapability(framework.runtimeMode)}</p></article>)}</div>
      </div></section>

      <section className="mx-auto max-w-[1440px] px-5 py-24 sm:px-8 lg:px-12 lg:py-32"><div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-[30px] border border-violet-300/15 bg-gradient-to-br from-violet-500/15 via-blue-500/10 to-transparent p-8 sm:p-10"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-violet-300/15 text-violet-100"><Palette size={22} /></span><h2 className="mt-7 text-3xl font-semibold tracking-tight">Designed for ideas at every stage.</h2><p className="mt-4 max-w-lg text-sm leading-7 text-slate-300/70">Explore a product direction, create a first working version, improve an existing codebase, or coordinate a team workflow from one place.</p><Link href="/app" className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-violet-100">Open Braverton <ArrowRight size={15} /></Link></div>
        <div className="rounded-[30px] border border-cyan-300/15 bg-gradient-to-br from-cyan-500/15 via-emerald-500/10 to-transparent p-8 sm:p-10"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-cyan-300/15 text-cyan-100"><Zap size={22} /></span><h2 className="mt-7 text-3xl font-semibold tracking-tight">Built around real engineering.</h2><p className="mt-4 max-w-lg text-sm leading-7 text-slate-300/70">Plans, file changes, checks, browser evidence, integrations, and deployments stay grounded in actual project state—not simulated progress.</p><Link href="/pricing" className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-cyan-100">View plans <ArrowRight size={15} /></Link></div>
      </div></section>

      <section id="capabilities" className="border-y border-white/10 bg-[#0d1427] px-5 py-20 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-[1440px]">
          <div className="max-w-3xl">
            <p className="text-[10px] font-bold uppercase tracking-[.22em] text-cyan-200">The connected platform</p>
            <h2 className="mt-5 text-4xl font-semibold tracking-[-.055em] sm:text-5xl">From a clear brief to software you can keep improving.</h2>
            <p className="mt-5 text-sm leading-7 text-slate-400 sm:text-base">Braverton brings creation, quality and delivery into one workspace, with tools that support the full software lifecycle.</p>
          </div>
          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ["AI images and mockups", "Explore visual directions and product concepts alongside your software work."],
              ["Code review", "Review implementation quality, maintainability and potential risks."],
              ["Hosting and custom domains", "Connect supported deployment and domain providers for delivery."],
            ].map(([title, copy]) => <article key={title} className="rounded-2xl border border-white/10 bg-white/[.035] p-5"><h3 className="text-sm font-semibold text-white">{title}</h3><p className="mt-2 text-xs leading-6 text-slate-400">{copy}</p></article>)}
          </div>
          <div className="mt-10 grid gap-4 lg:grid-cols-2">
            <article className="rounded-2xl border border-violet-300/15 bg-violet-300/[.05] p-6"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-violet-200">Interactive preview</p><h3 className="mt-3 text-xl font-semibold text-white">See the work in context.</h3><p className="mt-2 text-sm leading-6 text-slate-400">The workspace keeps source files and preview surfaces connected while making clear that a preview is not a deployment.</p></article>
            <article className="rounded-2xl border border-cyan-300/15 bg-cyan-300/[.05] p-6"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-cyan-200">Hands-on services</p><h3 className="mt-3 text-xl font-semibold text-white">Additional engineering support.</h3><p className="mt-2 text-sm leading-6 text-slate-400">Bring in expert support for defined implementation, review or delivery needs when appropriate.</p></article>
          </div>
          <div className="mt-10 rounded-2xl border border-white/10 bg-white/[.025] p-6"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-slate-400">Founder note</p><p className="mt-3 max-w-4xl text-sm leading-7 text-slate-300">Braverton is being built around a simple principle: software work should be understandable, connected and verifiable—from the first brief through ongoing improvement.</p></div>
        </div>
      </section>

      <section id="common-questions" className="mx-auto max-w-[1100px] px-5 py-20 sm:px-8 lg:px-12">
        <div className="max-w-2xl"><p className="text-[10px] font-bold uppercase tracking-[.22em] text-cyan-200">COMMON QUESTIONS</p><h2 className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-4xl">A few things to know about Braverton.</h2></div>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          <article className="rounded-2xl border border-white/10 bg-white/[.025] p-5"><h3 className="font-semibold text-white">What is Braverton?</h3><p className="mt-2 text-sm leading-6 text-slate-400">Braverton is an AI-assisted software creation workspace for planning, building, testing and managing projects.</p></article>
          <article className="rounded-2xl border border-white/10 bg-white/[.025] p-5"><h3 className="font-semibold text-white">What does Bram do?</h3><p className="mt-2 text-sm leading-6 text-slate-400">Bram is the AI Software Architect that helps coordinate project planning and authorized engineering tasks.</p></article>
          <article className="rounded-2xl border border-white/10 bg-white/[.025] p-5"><h3 className="font-semibold text-white">Can I connect my own tools?</h3><p className="mt-2 text-sm leading-6 text-slate-400">Yes. Supported integrations can connect source control, data, hosting, preview and payment workflows.</p></article>
          <article className="rounded-2xl border border-white/10 bg-white/[.025] p-5"><h3 className="font-semibold text-white">Does a preview mean my app is live?</h3><p className="mt-2 text-sm leading-6 text-slate-400">No. Preview, build verification and production deployment are distinct steps with separate evidence.</p></article>
        </div>
      </section>

      <section className="px-5 pb-24 sm:px-8 lg:px-12 lg:pb-32"><div className="relative mx-auto max-w-[1440px] overflow-hidden rounded-[34px] border border-white/15 bg-gradient-to-br from-[#15516a] via-[#243a83] to-[#5c267d] p-8 shadow-[0_35px_120px_rgba(42,87,190,.2)] sm:p-12 lg:p-16"><div aria-hidden="true" className="absolute -right-20 -top-32 h-96 w-96 rounded-full border border-white/15 bg-white/[.04] blur-sm" /><div aria-hidden="true" className="absolute -bottom-48 left-1/3 h-96 w-96 rounded-full bg-fuchsia-400/20 blur-[90px]" /><div className="relative max-w-3xl"><p className="text-[10px] font-bold uppercase tracking-[.22em] text-cyan-100">Build what you imagine</p><h2 className="mt-5 text-4xl font-semibold tracking-[-.055em] sm:text-5xl lg:text-6xl">Your next product starts with one good idea.</h2><p className="mt-5 max-w-xl text-sm leading-7 text-white/75 sm:text-base">Bring the brief. Bram and your connected workspace can help turn it into a real, verifiable software project.</p><Link href="/app" className="mt-8 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3.5 text-xs font-extrabold text-slate-950 shadow-xl transition hover:-translate-y-0.5 hover:bg-cyan-100">Start building with Bram <ArrowUpRight size={15} /></Link></div></div></section>

      <footer className="border-t border-white/10 px-5 py-8 sm:px-8 lg:px-12"><div className="mx-auto flex max-w-[1440px] flex-col gap-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between"><div><span className="font-bold text-white">braverton.</span><span className="ml-3">Build what you imagine.</span></div><div className="flex flex-wrap gap-5"><Link href="/about" className="hover:text-white">About</Link><Link href="/pricing" className="hover:text-white">Pricing</Link><Link href="/integrations" className="hover:text-white">Integrations</Link><Link href="/terms" className="hover:text-white">Terms</Link></div><span>© {new Date().getFullYear()} Braverton</span></div></footer>
    </main>
  );
}
