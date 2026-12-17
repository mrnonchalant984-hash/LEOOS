"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  Activity, ArrowRight, ArrowUpRight, Bot, CheckCircle2, Cloud, Plus, Send,
  Code2, Database, Eye, FileCode2, GitBranch, Globe, Layers, Lock,
  MonitorCheck, Palette, Rocket, Search, Server, ShieldCheck, Sparkles,
  TestTube2, Workflow, Zap, type LucideIcon,
} from "lucide-react";
import { FRAMEWORK_SUPPORT } from "@/lib/builders/framework-support";
import { BravertonSocialProof } from "@/components/BravertonSocialProof";

const specialists: Array<{ name: string; role: string; detail: string; icon: LucideIcon; tone: string }> = [
  { name: "Bram", role: "Your AI building partner", detail: "Helps you shape an idea, choose a direction and move your project forward.", icon: Bot, tone: "from-violet-500/25 to-indigo-500/5" },
  { name: "Project Planner", role: "Planning", detail: "Breaks a big idea into clear steps so you can see what comes next.", icon: Workflow, tone: "from-sky-500/25 to-cyan-500/5" },
  { name: "Builder", role: "Creating and improving", detail: "Creates and updates the pages and features that make up your project.", icon: Code2, tone: "from-blue-500/25 to-indigo-500/5" },
  { name: "Research", role: "Finding useful information", detail: "Finds and compares information to help you make more informed decisions.", icon: Search, tone: "from-fuchsia-500/25 to-purple-500/5" },
  { name: "Quality Check", role: "Review and improvement", detail: "Looks for issues and suggests practical ways to improve your work.", icon: Eye, tone: "from-amber-500/25 to-orange-500/5" },
  { name: "Testing", role: "Checking your work", detail: "Runs the checks available for your project and explains what passed or needs attention.", icon: TestTube2, tone: "from-emerald-500/25 to-teal-500/5" },
  { name: "Safety Checks", role: "Protecting your work", detail: "Helps check project access, private information and important settings.", icon: ShieldCheck, tone: "from-rose-500/25 to-pink-500/5" },
  { name: "Publishing Support", role: "Getting ready to go live", detail: "Helps prepare your project for publishing through a connected hosting service.", icon: Server, tone: "from-cyan-500/25 to-blue-500/5" },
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

function reveal(reduced: boolean, delay = 0) {
  if (reduced) return { initial: false as const, transition: { duration: 0 } };
  return {
    initial: { opacity: 0, y: 24 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 0.16 },
    transition: { duration: 0.65, delay, ease: [0.22, 1, 0.36, 1] as const },
  };
}

const FRAMEWORK_CATEGORY_IDS: Record<string, string[]> = {
  "Web": ["html-css-js", "react-vite", "vue-vite", "svelte-vite", "astro", "nextjs"],
  "Backend": ["node-express", "python-fastapi", "python-django", "php-laravel"],
  "Systems & Enterprise": ["java-spring", "go", "rust", "dotnet"],
  "Mobile": ["expo"],
};

const FRAMEWORK_DESCRIPTIONS: Record<string, string> = {
  "html-css-js": "Static HTML, CSS and JavaScript with isolated browser preview.",
  "react-vite": "Component-based interfaces built with Vite tooling.",
  "vue-vite": "Progressive user interfaces developed with Vite.",
  "svelte-vite": "Compile-first components powered by Svelte and Vite.",
  "astro": "Content-focused websites with Astro islands architecture.",
  "nextjs": "Full-stack React applications through connected Vercel delivery.",
  "node-express": "Server-side JavaScript APIs and application services.",
  "python-fastapi": "Python APIs with asynchronous request handling.",
  "python-django": "Python web applications with batteries-included tooling.",
  "php-laravel": "PHP applications built with Laravel conventions.",
  "java-spring": "Java services and enterprise application backends.",
  "go": "Efficient services and command-line applications in Go.",
  "rust": "Memory-safe systems and performance-focused software.",
  "dotnet": "C# applications and ASP.NET Core services.",
  "expo": "Cross-platform mobile apps built with React Native.",
};

function frameworkBadge(mode: string) {
  if (mode === "instant_static_preview") return "Instant preview";
  if (mode === "hosted_node_build_check") return "Build and test checks included";
  if (mode === "vercel_deployment") return "Vercel deployment";
  if (mode === "expo_native_build") return "Native workflow";
  return "Language build & tests";
}

export default function BravertonLandingExperience() {
  const [prompt, setPrompt] = useState("");
  const [promptHandoffError, setPromptHandoffError] = useState("");
  const [projectMode, setProjectMode] = useState("Web App");
  const [activeFrameworkCategory, setActiveFrameworkCategory] = useState("Web");
  const socialProofLabel = "An AI software workspace for founders, creators, students and small businesses";
  const router = useRouter();
  const reduced = useReducedMotion() ?? false;

  function openWorkspaceWithPrompt(value: string) {
    const brief = value.trim();
    setPromptHandoffError("");
    if (!brief) { router.push("/app"); return; }
    try {
      window.sessionStorage.setItem("braverton:initial-prompt", brief);
      router.push("/app");
    } catch {
      if (brief.length <= 4000) router.push("/app?prompt=" + encodeURIComponent(brief));
      else setPromptHandoffError("Your browser blocked temporary storage, so the full brief could not be transferred. Your text is still here; allow site storage and try again.");
    }
  }

  function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = prompt.trim();
    const modePrompt = value && projectMode !== "Web App" ? projectMode + ": " + value : value;
    openWorkspaceWithPrompt(modePrompt);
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
            <a href="#agents" className="transition hover:text-white">How Bram helps</a>
            <a href="#frameworks" className="transition hover:text-white">Frameworks</a>
            <a href="#integrations" className="transition hover:text-white">Integrations</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/auth" className="hidden rounded-full px-4 py-2.5 text-xs font-semibold text-slate-300 transition hover:bg-white/5 hover:text-white sm:inline-flex">Sign in</Link>
            <Link href="/app" className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-xs font-bold text-slate-950 shadow-lg shadow-white/10 transition hover:-translate-y-0.5 hover:bg-cyan-100 sm:px-5">Open workspace <ArrowUpRight size={14} /></Link>
          </div>
        </header>

        <section className="relative mx-auto max-w-[1440px] px-5 pb-24 pt-16 text-center sm:px-8 md:pb-28 md:pt-20 lg:px-12 lg:pt-24">
          <motion.div {...reveal(reduced)} className="mx-auto flex max-w-5xl flex-col items-center">
            <div role="note" aria-label={socialProofLabel} className="mb-8 inline-flex max-w-full items-center gap-2 rounded-full border border-white/15 bg-white/[.055] px-4 py-2.5 text-xs font-medium text-slate-200 shadow-[0_12px_50px_rgba(0,0,0,.25)] backdrop-blur-xl"><span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-300" />{socialProofLabel}</div>
            <h1 className="max-w-5xl text-balance text-[clamp(3rem,8vw,7.1rem)] font-semibold leading-[.98] tracking-[-.075em]">
              Build what you <span className="bg-gradient-to-r from-cyan-200 via-blue-300 to-fuchsia-300 bg-clip-text text-transparent">imagine.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-sm leading-7 text-slate-300/85 sm:text-base sm:leading-8">From your first idea to a project you can shape, review and share—with Bram guiding the way.</p>
            <form onSubmit={start} className="mt-9 w-full max-w-4xl rounded-[26px] border border-white/15 bg-[#10172a]/80 p-3 text-left shadow-[0_25px_100px_rgba(0,0,0,.38)] backdrop-blur-2xl transition focus-within:border-cyan-200/40 focus-within:shadow-[0_25px_100px_rgba(34,211,238,.09)]">
              <label htmlFor="braverton-idea" className="sr-only">Describe what you want to build</label>
              <textarea id="braverton-idea" value={prompt} onChange={event => { setPrompt(event.target.value); setPromptHandoffError(""); }} rows={3} maxLength={79990} placeholder="Describe what you want to build… (large project briefs welcome)" className="min-h-[72px] w-full resize-y bg-transparent px-4 py-3 text-sm leading-6 text-white outline-none placeholder:text-slate-500 focus-visible:outline-none" />
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-1 pt-3">
                <button type="button" onClick={() => router.push("/app")} aria-label="Open workspace to attach files" title="Open workspace to attach files" className="grid h-10 w-10 place-items-center rounded-full border border-white/10 bg-white/[.05] text-slate-300 transition hover:border-cyan-200/40 hover:bg-cyan-200/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"><Plus size={18} /></button>
                <div className="ml-auto flex items-center gap-2">
                  <label htmlFor="braverton-project-mode" className="sr-only">Project type</label>
                  <select id="braverton-project-mode" value={projectMode} onChange={event => setProjectMode(event.target.value)} className="h-10 max-w-[132px] rounded-full border border-white/15 bg-[#0a1020] px-3 text-[11px] font-semibold text-slate-200 outline-none transition focus-visible:ring-2 focus-visible:ring-cyan-300">
                    <option>Web App</option><option>Mobile</option><option>Backend</option><option>Game</option>
                  </select>
                  <button type="submit" aria-label="Start building" className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-cyan-300 via-blue-400 to-violet-500 text-[#07101f] shadow-lg shadow-blue-500/20 transition hover:-translate-y-0.5 hover:shadow-blue-500/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#080b18]"><Send size={16} /></button>
                </div>
              </div>
            </form>
            <p className="mt-3 text-[10px] text-slate-500">Preview, build checks and production deployment remain separate steps.</p>
            {promptHandoffError && <p role="alert" className="mt-3 rounded-xl border border-amber-300/20 bg-amber-300/5 px-3 py-2 text-xs text-amber-100">{promptHandoffError}</p>}
            <div className="mt-10 w-full max-w-5xl">
              <div className="mb-4 flex items-center justify-center gap-3 text-xs font-semibold text-slate-300"><span className="h-px flex-1 bg-white/10" /><span>Pick a template to start from</span><span className="h-px flex-1 bg-white/10" /></div>
              <div className="grid gap-3 text-left sm:grid-cols-3">
                {[
                  { title: "SaaS dashboard", description: "Analytics, users and workspace management.", prompt: "Build a SaaS dashboard with analytics, user management and a clean responsive workspace.", icon: MonitorCheck, accent: "from-cyan-400/20 to-blue-500/5" },
                  { title: "Marketplace", description: "Product discovery, listings and checkout flows.", prompt: "Build a marketplace with product listings, search, seller profiles and checkout flow.", icon: Globe, accent: "from-violet-400/20 to-fuchsia-500/5" },
                  { title: "Portfolio", description: "A polished home for projects and your work.", prompt: "Build a modern portfolio website with project showcases, about section and contact form.", icon: Layers, accent: "from-blue-400/20 to-cyan-500/5" },
                ].map(template => {
                  const Icon = template.icon;
                  return <button key={template.title} type="button" onClick={() => openWorkspaceWithPrompt(template.prompt)} className="group overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-white/[.07] to-white/[.025] p-4 text-left transition duration-150 hover:-translate-y-1 hover:border-cyan-200/30 hover:shadow-[0_18px_50px_rgba(34,211,238,.08)] motion-reduce:transform-none motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300">
                    <div className={"mb-4 flex h-20 items-end gap-2 overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br " + template.accent} aria-hidden="true"><span className="h-8 w-1/4 rounded-t-md bg-white/15" /><span className="h-12 w-1/3 rounded-t-md bg-white/20" /><span className="h-6 flex-1 rounded-t-md bg-white/10" /><span className="h-10 w-1/5 rounded-t-md bg-white/25" /></div>
                    <div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 bg-white/[.06] text-cyan-100"><Icon size={16} /></span><span className="text-sm font-semibold text-white">{template.title}</span></div>
                    <p className="mt-2 text-[11px] leading-5 text-slate-400">{template.description}</p>
                  </button>;
                })}
              </div>
            </div>
          </motion.div>
        </section>
      </div>

      <BravertonSocialProof />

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
                <span className="rounded-full border border-violet-200/20 bg-violet-200/[.08] px-3 py-1.5 text-[9px] font-bold uppercase tracking-wider text-violet-100">Workspace walkthrough</span>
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
              <div className="border-t border-white/10 bg-white/[.02] px-5 py-3 text-[9px] leading-5 text-slate-500">Interface walkthrough. For project-specific results, use the activity and verification records in your workspace.</div>
            </div>
          </motion.div>
        </div>
      </section>

      <section id="evidence" className="border-y border-white/10 bg-[#080e1b] px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
        <div className="mx-auto max-w-[1440px]">
          <div className="max-w-3xl"><p className="text-[10px] font-bold uppercase tracking-[.22em] text-cyan-200">Evidence from real work</p><h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-5xl">Judge the product by what it does.</h2><p className="mt-4 text-sm leading-7 text-slate-400">This section is reserved for real Braverton workspace captures, a recorded walkthrough and projects with permission to be shown. No customer quotes, usage totals or project outcomes are published until they can be verified.</p></div>
          <div className="mt-10 grid gap-4 md:grid-cols-2">
            <article className="rounded-2xl border border-dashed border-white/25 bg-white/[.025] p-5"><div className="flex aspect-video items-center justify-center rounded-xl bg-black/30 text-center text-sm font-semibold text-slate-400">[ADD REAL WORKSPACE SCREENSHOT]</div><h3 className="mt-4 font-semibold">Project workspace</h3><p className="mt-1 text-xs text-slate-500">Show a real project with its source files and current state.</p></article>
            <article className="rounded-2xl border border-dashed border-white/25 bg-white/[.025] p-5"><div className="flex aspect-video items-center justify-center rounded-xl bg-black/30 text-center text-sm font-semibold text-slate-400">[ADD REAL BUILD / TEST SCREENSHOT]</div><h3 className="mt-4 font-semibold">Build and verification evidence</h3><p className="mt-1 text-xs text-slate-500">Use a genuine run with its actual result and date.</p></article>
          </div>
          <article className="mt-4 rounded-2xl border border-dashed border-white/25 bg-white/[.025] p-5"><div className="flex aspect-video items-center justify-center rounded-xl bg-black/30 text-center text-sm font-semibold text-slate-400">[ADD PRODUCT DEMO VIDEO OR EMBED URL]</div><h3 className="mt-4 font-semibold">Watch Braverton in use</h3><p className="mt-1 text-xs text-slate-500">Record a short, unedited walkthrough of a real brief-to-preview workflow.</p></article>
          <div className="mt-12"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.22em] text-violet-200">Built with Braverton</p><h3 className="mt-2 text-2xl font-semibold">Projects worth inspecting.</h3></div><p className="max-w-md text-xs leading-5 text-slate-500">Only publish projects you built with Braverton or have permission to feature.</p></div>
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              {['[ADD REAL PROJECT 1]','[ADD REAL PROJECT 2]','[ADD REAL PROJECT 3]'].map((name) => <article key={name} className="rounded-2xl border border-dashed border-white/25 bg-white/[.025] p-4"><div className="flex aspect-[16/10] items-center justify-center rounded-xl bg-black/30 text-xs font-semibold text-slate-500">[ADD PROJECT SCREENSHOT]</div><h4 className="mt-3 text-sm font-semibold text-white">{name}</h4><p className="mt-1 text-xs text-slate-500">[ADD VERIFIED DESCRIPTION AND LIVE / PREVIEW STATUS]</p><p className="mt-2 text-xs text-slate-500">[ADD APPROVED PROJECT LINK]</p></article>)}
            </div>
          </div>
          <div className="mt-12 grid gap-4 lg:grid-cols-[1fr_1fr]">
            <article className="rounded-2xl border border-dashed border-white/25 bg-white/[.025] p-6"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-cyan-200">Customer feedback</p><h3 className="mt-2 text-xl font-semibold">What builders say.</h3><div className="mt-5 space-y-4 text-sm text-slate-300"><p>“[ADD APPROVED, VERIFIABLE TESTIMONIAL]”</p><p className="text-xs text-slate-500">[ADD CUSTOMER NAME, ROLE AND PERMISSION]</p><div className="border-t border-white/10 pt-4"><p>“[ADD SECOND APPROVED TESTIMONIAL]”</p><p className="mt-1 text-xs text-slate-500">[ADD CUSTOMER NAME, ROLE AND PERMISSION]</p></div></div></article>
            <article className="rounded-2xl border border-dashed border-white/25 bg-white/[.025] p-6"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-violet-200">Independent reviews and usage</p><h3 className="mt-2 text-xl font-semibold">Evidence, not estimates.</h3><p className="mt-3 text-sm text-slate-400">Trustpilot profile: [ADD VERIFIED BRAVERTON TRUSTPILOT URL — do not link to a generic directory]</p><p className="mt-3 text-sm text-slate-400">Active users: [ADD VERIFIED COUNT + DATE]</p><p className="mt-2 text-sm text-slate-400">Projects created: [ADD VERIFIED COUNT + DATE]</p><p className="mt-2 text-sm text-slate-400">Successful builds: [ADD VERIFIED COUNT + DATE]</p><p className="mt-4 text-xs leading-5 text-slate-500">Replace every metric with a number from product analytics and state the measurement period. Remove any metric you cannot substantiate.</p></article>
          </div>
        </div>
      </section>

      <section id="workflow" className="mx-auto max-w-[1440px] px-5 py-24 sm:px-8 lg:px-12 lg:py-32">
        <motion.div {...reveal(reduced)} className="mx-auto max-w-3xl text-center"><p className="text-[10px] font-bold uppercase tracking-[.22em] text-cyan-200">A better way to build</p><h2 className="mt-5 text-4xl font-semibold tracking-[-.055em] sm:text-5xl lg:text-6xl">One idea. <span className="bg-gradient-to-r from-cyan-200 via-blue-300 to-fuchsia-300 bg-clip-text text-transparent">Every step connected.</span></h2><p className="mx-auto mt-5 max-w-2xl text-sm leading-7 text-slate-400 sm:text-base">Move from a product brief to a maintainable codebase without losing the context, decisions, or evidence along the way.</p></motion.div>
        <div className="mt-14 grid gap-4 md:grid-cols-2 xl:grid-cols-4">{steps.map(({ number, title, copy, icon: Icon, color }, index) => <motion.article key={number} {...reveal(reduced, index * .07)} className="group relative overflow-hidden rounded-[26px] border border-white/10 bg-gradient-to-br from-white/[.075] to-white/[.02] p-7 transition duration-300 hover:-translate-y-1 hover:border-cyan-200/25 hover:shadow-[0_24px_70px_rgba(34,211,238,.08)]"><div className="flex items-center justify-between"><span className="text-xs font-bold tracking-[.18em] text-slate-500">{number}</span><span className={"grid h-11 w-11 place-items-center rounded-2xl " + color}><Icon size={20} /></span></div><h3 className="mt-9 text-xl font-semibold tracking-tight">{title}</h3><p className="mt-3 text-sm leading-6 text-slate-400">{copy}</p><div className="mt-8 h-1 w-12 rounded-full bg-gradient-to-r from-cyan-300 via-blue-400 to-fuchsia-400 transition-all duration-500 group-hover:w-24" /></motion.article>)}</div>
      </section>

      <section id="agents" className="relative overflow-hidden border-y border-white/10 bg-[#0d1427] px-5 py-24 sm:px-8 lg:px-12 lg:py-32"><div aria-hidden="true" className="absolute -right-48 top-0 h-[600px] w-[600px] rounded-full bg-violet-600/15 blur-[130px]" /><div className="relative mx-auto max-w-[1440px]">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end"><div className="max-w-3xl"><p className="text-[10px] font-bold uppercase tracking-[.22em] text-fuchsia-200">A specialist team, coordinated by Bram</p><h2 className="mt-5 text-4xl font-semibold tracking-[-.055em] sm:text-5xl lg:text-6xl">Not one chatbot doing everything.</h2><p className="mt-5 max-w-2xl text-sm leading-7 text-slate-400 sm:text-base">Bram routes work to focused roles, passes relevant project context, and coordinates bounded handoffs. Each specialist has its own tools and permission boundaries.</p></div><Link href="/services" className="inline-flex w-fit items-center gap-2 rounded-full border border-white/15 px-5 py-3 text-xs font-semibold text-white transition hover:border-fuchsia-200/40 hover:bg-fuchsia-200/10">Explore capabilities <ArrowUpRight size={14} /></Link></div>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{specialists.map(({ name, role, detail, icon: Icon, tone }, index) => <motion.article key={name} {...reveal(reduced, index * .035)} className={"rounded-[24px] border border-white/10 bg-gradient-to-br " + tone + " p-5 backdrop-blur-xl transition hover:-translate-y-1 hover:border-white/20"}><div className="flex items-start justify-between"><span className="grid h-11 w-11 place-items-center rounded-2xl border border-white/10 bg-[#0a1020]/70"><Icon size={19} /></span>{name === "Bram" ? <span className="rounded-full bg-violet-200/15 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-violet-100">AI partner</span> : <span className="text-[9px] font-semibold uppercase tracking-wider text-slate-500">Specialist</span>}</div><h3 className="mt-6 text-lg font-semibold">{name}</h3><p className="mt-1 text-[10px] font-bold uppercase tracking-[.13em] text-cyan-100/80">{role}</p><p className="mt-3 text-xs leading-6 text-slate-300/70">{detail}</p></motion.article>)}</div>
        <p className="mt-5 text-[10px] leading-5 text-slate-500">Some tools depend on your plan and connected services. Bram reports what it has actually completed.</p>
      </div></section>

      <section className="mx-auto grid max-w-[1440px] gap-12 px-5 py-24 sm:px-8 lg:grid-cols-[.9fr_1.1fr] lg:items-center lg:px-12 lg:py-32">
        <motion.div {...reveal(reduced)}><p className="text-[10px] font-bold uppercase tracking-[.22em] text-emerald-200">Browser checks with Bram</p><h2 className="mt-5 text-4xl font-semibold tracking-[-.055em] sm:text-5xl">See what the browser actually sees.</h2><p className="mt-5 text-sm leading-7 text-slate-400 sm:text-base">Bram can check public pages and supported project previews, confirm expected content, capture screenshots and explain problems it finds.</p><ul className="mt-7 space-y-3 text-sm text-slate-300">{["Open public pages and review what appears", "Check page titles, text and key page elements", "Share screenshots and a clear summary of findings", "Keep account sign-ins and other sensitive actions protected"].map(item => <li key={item} className="flex items-start gap-3"><CheckCircle2 size={17} className="mt-0.5 shrink-0 text-emerald-300" />{item}</li>)}</ul><p className="mt-5 text-[10px] leading-5 text-slate-500">Browser checks are limited to public pages and supported project previews. Bram does not sign in to accounts, submit forms or perform sensitive actions on your behalf.</p></motion.div>
        <motion.div {...reveal(reduced, .12)} className="relative"><div className="absolute -inset-8 rounded-[40px] bg-gradient-to-br from-emerald-400/10 via-cyan-400/10 to-violet-500/15 blur-2xl" /><div className="relative overflow-hidden rounded-[28px] border border-white/15 bg-[#0d1728] shadow-[0_35px_100px_rgba(0,0,0,.4)]">
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-4"><div className="flex items-center gap-2"><Globe size={14} className="text-emerald-200" /><span className="text-xs font-semibold">Bram browser check</span></div><span className="rounded-full border border-emerald-300/20 bg-emerald-300/10 px-2.5 py-1 text-[9px] font-bold text-emerald-200">CAPABILITY OVERVIEW</span></div>
          <div className="border-b border-white/10 bg-[#080f1d] px-4 py-3"><div className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[.04] px-3 py-2 text-[10px] text-slate-400"><Lock size={11} className="text-emerald-300" /> approved-preview.example / dashboard</div></div>
          <div className="grid gap-4 p-5 sm:grid-cols-[1.2fr_.8fr]"><div className="rounded-xl border border-white/10 bg-gradient-to-br from-[#143253] via-[#14233d] to-[#31204d] p-4"><div className="flex items-center justify-between"><span className="text-[9px] font-bold uppercase tracking-[.15em] text-cyan-100/80">Page snapshot</span><Eye size={13} className="text-cyan-100" /></div><div className="mt-5 h-20 rounded-xl border border-white/10 bg-gradient-to-r from-cyan-300/25 via-blue-400/20 to-fuchsia-400/30" /><div className="mt-4 grid grid-cols-3 gap-2"><div className="h-12 rounded-lg bg-white/10" /><div className="h-12 rounded-lg bg-white/[.07]" /><div className="h-12 rounded-lg bg-white/[.05]" /></div><div className="mt-4 h-2 w-4/5 rounded-full bg-white/15" /><div className="mt-2 h-2 w-3/5 rounded-full bg-white/10" /></div>
            <div className="space-y-2"><div className="rounded-xl border border-emerald-300/15 bg-emerald-300/[.06] p-3"><div className="flex items-center gap-2 text-[10px] font-semibold text-emerald-100"><CheckCircle2 size={12} /> Title assertion</div><p className="mt-1 text-[9px] text-slate-400">Expected content check</p></div><div className="rounded-xl border border-cyan-300/15 bg-cyan-300/[.06] p-3"><div className="flex items-center gap-2 text-[10px] font-semibold text-cyan-100"><Activity size={12} /> Page diagnostics</div><p className="mt-1 text-[9px] text-slate-400">Console and request errors</p></div><div className="rounded-xl border border-violet-300/15 bg-violet-300/[.06] p-3"><div className="flex items-center gap-2 text-[10px] font-semibold text-violet-100"><FileCode2 size={12} /> Evidence returned</div><p className="mt-1 text-[9px] text-slate-400">Screenshot and action log</p></div></div>
          </div><div className="border-t border-white/10 px-5 py-3 text-[9px] text-slate-500">Product interface preview · live results appear only after a browser job completes.</div>
        </div></motion.div>
      </section>

      <section id="frameworks" className="border-y border-white/10 bg-gradient-to-b from-[#101a31] to-[#0a1020] px-5 py-20 sm:px-8 lg:px-12 lg:py-28"><div className="mx-auto max-w-[1440px]">
        <div className="max-w-3xl"><p className="text-[10px] font-bold uppercase tracking-[.22em] text-sky-200">What you can create</p><h2 className="mt-5 text-4xl font-semibold tracking-[-.055em] sm:text-5xl lg:text-6xl">Create the kind of project you need.</h2><p className="mt-5 text-sm leading-7 text-slate-400 sm:text-base">Choose a project type to see how Braverton can help you create and check it.</p></div>
        <div className="mt-8 rounded-2xl border border-white/10 bg-[#080e1b]/65 p-4 sm:p-5">
          <p className="mb-3 text-[10px] font-bold uppercase tracking-[.16em] text-slate-400">What happens next</p>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-[10px] leading-5 text-slate-400">
            <span><strong className="text-cyan-100">Quick preview</strong> — see supported pages in your browser.</span>
            <span><strong className="text-sky-100">Build checks</strong> — run the available checks for your project.</span>
            <span><strong className="text-violet-100">Publishing</strong> — publish through a connected hosting account.</span>
            <span><strong className="text-amber-100">Project checks</strong> — run available checks for supported project types.</span>
            <span><strong className="text-emerald-100">Mobile app workflow</strong> — use a connected mobile build service.</span>
          </div>
        </div>
        <div className="mt-7 flex flex-wrap gap-2" role="tablist" aria-label="Framework categories">
          {["Web", "Backend", "Systems & Enterprise", "Mobile"].map((category, index) => <button key={category} id={"framework-tab-" + index} type="button" role="tab" aria-selected={activeFrameworkCategory === category} aria-controls="framework-panel" tabIndex={activeFrameworkCategory === category ? 0 : -1} onClick={() => setActiveFrameworkCategory(category)} onKeyDown={event => {
            if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return;
            event.preventDefault();
            const tabs = Array.from(event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? []);
            const currentIndex = tabs.indexOf(event.currentTarget);
            const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (currentIndex + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
            tabs[nextIndex]?.focus();
            tabs[nextIndex]?.click();
          }} className={"rounded-full border px-4 py-2.5 text-xs font-semibold transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 " + (activeFrameworkCategory === category ? "border-cyan-200/40 bg-cyan-200/10 text-cyan-100" : "border-white/10 bg-white/[.03] text-slate-400 hover:border-white/20 hover:text-white")}>{category}</button>)}
        </div>
        <motion.div key={activeFrameworkCategory} id="framework-panel" role="tabpanel" tabIndex={0} aria-labelledby={"framework-tab-" + ["Web", "Backend", "Systems & Enterprise", "Mobile"].indexOf(activeFrameworkCategory)} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduced ? 0 : 0.15 }} className="mt-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {FRAMEWORK_SUPPORT.filter(framework => FRAMEWORK_CATEGORY_IDS[activeFrameworkCategory]?.includes(framework.id)).map(framework => {
              const badge = frameworkBadge(framework.runtimeMode);
              return <article key={framework.id} className="rounded-2xl border border-white/10 bg-[#080e1b]/65 p-4 transition duration-150 hover:border-sky-200/25 hover:bg-[#111b30] motion-reduce:transition-none">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[.045]"><img src={"https://cdn.simpleicons.org/" + framework.logoSlug} alt="" width={21} height={21} loading="lazy" className="h-[21px] w-[21px] object-contain" /></span>
                  <div className="min-w-0"><h3 className="truncate text-sm font-semibold text-slate-100">{framework.name}</h3><span className={"mt-1 inline-flex rounded-full border px-2 py-1 text-[9px] font-bold " + (badge === "Instant preview" ? "border-cyan-200/15 bg-cyan-300/[.08] text-cyan-100" : badge === "Vercel deployment" ? "border-violet-200/15 bg-violet-300/[.08] text-violet-100" : badge === "Native workflow" ? "border-emerald-200/15 bg-emerald-300/[.08] text-emerald-100" : badge === "Build and test checks included" ? "border-sky-200/15 bg-sky-300/[.08] text-sky-100" : "border-amber-200/15 bg-amber-300/[.08] text-amber-100")}>{badge}</span></div>
                </div>
                <p className="mt-3 text-[11px] leading-5 text-slate-400">{FRAMEWORK_DESCRIPTIONS[framework.id]}</p>
                <p className="mt-3 border-t border-white/[.07] pt-3 text-[10px] leading-5 text-slate-500">Read the documentation for runtime-specific checks, preview support and publishing requirements.</p>
              </article>;
            })}
          </div>
        </motion.div>
      </div></section>

      <section className="mx-auto max-w-[1440px] px-5 py-24 sm:px-8 lg:px-12 lg:py-32"><div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-[30px] border border-violet-300/15 bg-gradient-to-br from-violet-500/15 via-blue-500/10 to-transparent p-8 sm:p-10"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-violet-300/15 text-violet-100"><Palette size={22} /></span><h2 className="mt-7 text-3xl font-semibold tracking-tight">For ideas at every stage.</h2><p className="mt-4 max-w-lg text-sm leading-7 text-slate-300/70">Explore a product direction, create a first working version, improve an existing codebase, or coordinate a team workflow from one place.</p><Link href="/app" className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-violet-100">Open Braverton <ArrowRight size={15} /></Link></div>
        <div className="rounded-[30px] border border-cyan-300/15 bg-gradient-to-br from-cyan-500/15 via-emerald-500/10 to-transparent p-8 sm:p-10"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-cyan-300/15 text-cyan-100"><Zap size={22} /></span><h2 className="mt-7 text-3xl font-semibold tracking-tight">Built around real results.</h2><p className="mt-4 max-w-lg text-sm leading-7 text-slate-300/70">Your saved work, checks, connected services and publishing status reflect what has actually happened—not pretend progress.</p><Link href="/pricing" className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-cyan-100">View plans <ArrowRight size={15} /></Link></div>
      </div></section>

      <section id="capabilities" className="border-y border-white/10 bg-[#0d1427] px-5 py-20 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-[1440px]">
          <div className="max-w-3xl">
            <p className="text-[10px] font-bold uppercase tracking-[.22em] text-cyan-200">One place for your work</p>
            <h2 className="mt-5 text-4xl font-semibold tracking-[-.055em] sm:text-5xl">From your idea to something you can keep improving.</h2>
            <p className="mt-5 text-sm leading-7 text-slate-400 sm:text-base">Braverton brings creating, checking and publishing together, so you can keep moving from one step to the next.</p>
          </div>
          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ["AI images and mockups", "Explore visual directions and product concepts alongside your software work."],
              ["Code review", "Review implementation quality, maintainability and potential risks."],
              ["Hosting and custom domains", "Connect supported deployment and domain providers for delivery."],
            ].map(([title, copy]) => <article key={title} className="rounded-2xl border border-white/10 bg-white/[.035] p-5"><h3 className="text-sm font-semibold text-white">{title}</h3><p className="mt-2 text-xs leading-6 text-slate-400">{copy}</p></article>)}
          </div>
          <div className="mt-10 grid gap-4 lg:grid-cols-2">
            <article className="rounded-2xl border border-violet-300/15 bg-violet-300/[.05] p-6"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-violet-200">Platform first</p><h3 className="mt-3 text-xl font-semibold text-white">Build independently with Bram.</h3><p className="mt-2 text-sm leading-6 text-slate-400">Braverton is a self-serve software workspace for founders, creators, students and small businesses. Plan, build, inspect and improve your own projects.</p><Link href="/about" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-violet-100">Why I built it <ArrowRight size={14}/></Link></article>
            <article className="rounded-2xl border border-cyan-300/15 bg-cyan-300/[.05] p-6"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-cyan-200">Optional add-on</p><h3 className="mt-3 text-xl font-semibold text-white">Hands-on help when needed.</h3><p className="mt-2 text-sm leading-6 text-slate-400">I also take on selected, clearly scoped implementation, technical review and product work. This is optional support—not the product itself.</p><Link href="/services" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-cyan-100">Discuss a project <ArrowRight size={14}/></Link></article>
          </div>
          <div className="mt-10 grid gap-5 rounded-2xl border border-white/10 bg-white/[.025] p-6 sm:grid-cols-[120px_1fr] sm:items-center"><div className="grid aspect-square place-items-center rounded-xl border border-dashed border-white/25 bg-white/[.03] text-center text-[10px] font-semibold text-slate-500">[ADD FOUNDER PHOTO]</div><div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-slate-400">A note from the founder</p><h3 className="mt-2 text-lg font-semibold text-white">I’m Leonard Udoh, an independent software builder from Akwa Ibom, Nigeria, and the founder of Braverton.</h3><p className="mt-2 max-w-4xl text-sm leading-7 text-slate-300">I’m building Braverton for founders, creators, students and small businesses who have useful ideas but need a clearer, more connected way to turn them into software. I work across product thinking, interface design and full-stack development, and I care about practical tools, visible work and honest delivery—not claims that a preview is a finished product.</p></div></div>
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

      <section className="px-5 pb-24 sm:px-8 lg:px-12 lg:pb-32"><div className="relative mx-auto max-w-[1440px] overflow-hidden rounded-[34px] border border-white/15 bg-gradient-to-br from-[#15516a] via-[#243a83] to-[#5c267d] p-8 shadow-[0_35px_120px_rgba(42,87,190,.2)] sm:p-12 lg:p-16"><div aria-hidden="true" className="absolute -right-20 -top-32 h-96 w-96 rounded-full border border-white/15 bg-white/[.04] blur-sm" /><div aria-hidden="true" className="absolute -bottom-48 left-1/3 h-96 w-96 rounded-full bg-fuchsia-400/20 blur-[90px]" /><div className="relative max-w-3xl"><p className="text-[10px] font-bold uppercase tracking-[.22em] text-cyan-100">Build what you imagine</p><h2 className="mt-5 text-4xl font-semibold tracking-[-.055em] sm:text-5xl lg:text-6xl">Your next product starts with one good idea.</h2><p className="mt-5 max-w-xl text-sm leading-7 text-white/75 sm:text-base">Bring your idea. Bram can help you turn it into a project you can review, improve and share.</p><Link href="/app" className="mt-8 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3.5 text-xs font-extrabold text-slate-950 shadow-xl transition hover:-translate-y-0.5 hover:bg-cyan-100">Start building with Bram <ArrowUpRight size={15} /></Link></div></div></section>

    </main>
  );
}
