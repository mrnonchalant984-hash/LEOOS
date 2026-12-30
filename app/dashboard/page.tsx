"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";
import {
  Activity, ArrowRight, Bell, Bot, Coins, FolderKanban,
  Globe2, MessageSquare, Sparkles, Zap,
} from "lucide-react";
import { LEOAppShell } from "@/components/LEOAppShell";

type DashboardData = {
  user: { name: string; email: string };
  owner: boolean;
  plan: string;
  status: string;
  billingPeriod: string | null;
  endsAt: string | null;
  credits: number | string;
  counts: { conversations: number; memories: number; projects: number; websites: number; unreadNotifications: number };
  conversations: { id: string; title: string | null; updated_at: string }[];
  projects: { id: string; project_name: string; type: string | null; status: string | null; progress: number | null; created_at: string }[];
  websites: { id: string; source_project_id: string | null; business_name: string | null; website_type: string; status: string; live_url: string | null; updated_at: string; requirements: { template_name?: string } | null }[];
  notifications: { id: string; title: string; body: string; created_at: string; read: boolean }[];
  activity: { id: string; kind: string; title: string; created_at: string }[];
  usageTrend: { date: string; tokens: number }[];
  usageLimits: {
    messages: { used: number; limit: number };
    dailyMessages: { used: number; limit: number };
    builds: { used: number; limit: number };
    projects: { used: number; limit: number };
  };
};

function timeAgo(value: string) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return Math.floor(seconds / 60) + "m ago";
  if (seconds < 86400) return Math.floor(seconds / 3600) + "h ago";
  return Math.floor(seconds / 86400) + "d ago";
}

function MetricCard({ label, value, hint, icon: Icon, tone }: {
  label: string; value: string | number; hint: string; icon: typeof Activity; tone: string;
}) {
  return <section className="metric rounded-2xl p-4 sm:p-5">
    <div className="flex items-center justify-between gap-3">
      <p className="text-xs font-medium text-slate-400">{label}</p>
      <span className={"grid h-9 w-9 place-items-center rounded-xl " + tone}><Icon size={17}/></span>
    </div>
    <p className="mt-5 text-3xl font-semibold tracking-tight text-white">{typeof value === "number" ? value.toLocaleString() : value}</p>
    <p className="mt-1 text-[11px] text-slate-500">{hint}</p>
  </section>;
}

function UsageBars({ values }: { values: DashboardData["usageTrend"] }) {
  const max = Math.max(1, ...values.map(item => item.tokens));
  return <div className="mt-5 flex h-44 items-end gap-2 sm:gap-3">
    {values.map(item => <div key={item.date} className="group flex h-full min-w-0 flex-1 flex-col justify-end">
      <div className="relative flex h-full items-end">
        <div title={item.tokens.toLocaleString() + " tokens"} style={{ height: Math.max(4, item.tokens / max * 100) + "%" }}
          className="w-full rounded-t-lg bg-gradient-to-t from-violet-600/65 via-indigo-400 to-cyan-300 shadow-[0_0_18px_rgba(103,232,249,.12)] transition-all group-hover:brightness-125"/>
      </div>
      <span className="mt-2 truncate text-center text-[9px] text-slate-500">{new Date(item.date + "T00:00:00").toLocaleDateString(undefined, { weekday: "short" })}</span>
    </div>)}
  </div>;
}

function LimitBar({ label, used, limit }: { label: string; used: number; limit: number }) {
  const percent = limit > 0 ? Math.min(100, Math.max(0, used / limit * 100)) : 0;
  return <div className="rounded-xl border border-white/[.07] bg-black/15 p-3">
    <div className="flex items-center justify-between gap-3 text-xs">
      <span className="text-slate-300">{label}</span>
      <span className="tabular-nums text-slate-400">{used.toLocaleString()} / {limit > 0 ? limit.toLocaleString() : "Unlimited"}</span>
    </div>
    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[.07]">
      <div className="h-full rounded-full bg-gradient-to-r from-violet-400 via-indigo-400 to-cyan-300" style={{ width: percent + "%" }}/>
    </div>
  </div>;
}

export default function Dashboard() {
  const router = useRouter();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const supabase = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
      const session = (await supabase.auth.getSession()).data.session;
      if (!session) { router.push("/auth"); return; }
      const response = await fetch("/api/dashboard", {
        headers: { Authorization: "Bearer " + session.access_token },
        cache: "no-store",
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Dashboard data could not be loaded.");
      if (active) setData(body as DashboardData);
    })().catch(cause => { if (active) setError(cause instanceof Error ? cause.message : "Dashboard data could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [router]);

  const totalTokens = (data?.usageTrend || []).reduce((sum, day) => sum + day.tokens, 0);
  const projects = data?.projects || [];
  const conversations = data?.conversations || [];
  const activity = data?.activity || [];
  const renewalDaysRemaining = useMemo(() => {
    if (!data || data.status !== "active" || !data.endsAt) return null;
    const expiry = new Date(data.endsAt);
    if (!Number.isFinite(expiry.getTime())) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    expiry.setHours(0, 0, 0, 0);
    return Math.round((expiry.getTime() - today.getTime()) / 86400000);
  }, [data?.status, data?.endsAt]);
  const expiryLabel = data?.endsAt
    ? new Date(data.endsAt).toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" })
    : "";

  return <LEOAppShell title="Overview" subtitle="Your projects, usage and recent work at a glance.">
    <main className="braverton-dashboard-content pb-8">
      <section className="braverton-dashboard-hero relative overflow-hidden rounded-[26px] border border-violet-300/20 bg-gradient-to-br from-[#25245a] via-[#172a55] to-[#102b3c] p-5 shadow-[0_25px_90px_rgba(0,0,0,.22)] sm:p-7 lg:p-8">
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-28 h-80 w-80 rounded-full bg-cyan-300/15 blur-3xl"/>
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 left-1/3 h-64 w-64 rounded-full bg-fuchsia-400/10 blur-3xl"/>
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-200/20 bg-cyan-200/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.18em] text-cyan-100"><Sparkles size={12}/> Braverton workspace</div>
            <h2 className="mt-4 text-3xl font-semibold tracking-[-.045em] text-white sm:text-4xl">{greeting}{data?.user.name ? ", " + data.user.name.split(" ")[0] : ""}.</h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-200/70">Your next product starts here. Ask Bram to plan a new build, continue a project, or review the work already in your workspace.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/app" className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-xs font-bold text-slate-950 shadow-lg shadow-white/10 transition hover:-translate-y-0.5"><Bot size={15}/> Open Bram <ArrowRight size={14}/></Link>
            <Link href="/projects" className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/[.06] px-4 py-3 text-xs font-semibold text-white transition hover:bg-white/10"><FolderKanban size={15}/> Projects</Link>
          </div>
        </div>
        {data && <div className="relative mt-6 flex flex-wrap items-center gap-3 border-t border-white/10 pt-4 text-[11px] text-slate-300/70">
          <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300"/> Account active</span>
          <span className="hidden h-3 w-px bg-white/15 sm:block"/>
          <span>Plan: {data.plan}</span>
          <span className="hidden h-3 w-px bg-white/15 sm:block"/>
          <span>{data.counts.memories.toLocaleString()} saved memory records</span>
        </div>}
      </section>

      {error && <div role="alert" className="rounded-2xl border border-rose-300/20 bg-rose-400/[.07] p-4 text-sm text-rose-100">{error}</div>}

      {renewalDaysRemaining !== null && renewalDaysRemaining >= 0 && renewalDaysRemaining <= 7 && (
        <section role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/20 bg-amber-300/[.06] px-4 py-3">
          <div>
            <p className="text-sm font-semibold text-amber-100">{data?.plan} plan {renewalDaysRemaining === 0 ? "expires today" : `expires in ${renewalDaysRemaining} day${renewalDaysRemaining === 1 ? "" : "s"}`}</p>
            <p className="mt-1 text-xs text-amber-100/70">Access ends {expiryLabel}. Plans are prepaid and do not renew automatically.</p>
          </div>
          <Link href="/pricing" className="inline-flex min-h-10 items-center justify-center rounded-xl bg-amber-300 px-4 py-2 text-xs font-bold text-black">Renew now</Link>
        </section>
      )}

      <div className="braverton-dashboard-metrics grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Projects" value={loading ? "—" : data?.counts.projects ?? 0} hint="Your connected project work" icon={FolderKanban} tone="bg-violet-400/10 text-violet-200"/>
        <MetricCard label="AI conversations" value={loading ? "—" : data?.counts.conversations ?? 0} hint="Saved Bram conversations" icon={MessageSquare} tone="bg-sky-400/10 text-sky-200"/>
        <MetricCard label="Available credits" value={loading ? "—" : data?.credits ?? 0} hint={data?.plan || "Account balance"} icon={Coins} tone="bg-cyan-400/10 text-cyan-100"/>
        <MetricCard label="Websites" value={loading ? "—" : data?.counts.websites ?? 0} hint="Website projects in your account" icon={Globe2} tone="bg-fuchsia-400/10 text-fuchsia-200"/>
      </div>

      <div className="braverton-dashboard-usage grid gap-4 xl:grid-cols-[1.2fr_.8fr]">
        <section className="leo-panel">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h3 className="text-sm font-semibold text-white">AI activity</h3><p className="mt-1 text-xs text-slate-500">Recorded token usage across the last seven days.</p></div>
            <span className="rounded-full border border-cyan-200/15 bg-cyan-200/[.06] px-3 py-1.5 text-[10px] font-semibold text-cyan-100">{totalTokens.toLocaleString()} tokens</span>
          </div>
          {loading ? <div className="mt-5 h-44 animate-pulse rounded-xl bg-white/[.04]"/> : data?.usageTrend?.length ? <UsageBars values={data.usageTrend}/> : <div className="mt-5 grid h-44 place-items-center rounded-xl border border-dashed border-white/10 text-xs text-slate-500">No usage recorded in this period.</div>}
        </section>
        <section className="leo-panel">
          <div className="flex items-center gap-2"><Zap size={16} className="text-cyan-200"/><h3 className="text-sm font-semibold text-white">Plan usage</h3></div>
          <p className="mt-1 text-xs text-slate-500">Current usage windows returned by your account.</p>
          {data ? <div className="mt-4 space-y-3">
            <LimitBar label="Chat requests this month" {...data.usageLimits.messages}/>
            <LimitBar label="Chat requests today" {...data.usageLimits.dailyMessages}/>
            <LimitBar label="Builds this month" {...data.usageLimits.builds}/>
            <LimitBar label="Projects" {...data.usageLimits.projects}/>
          </div> : <div className="mt-4 space-y-3">{[1,2,3,4].map(x=><div key={x} className="h-14 animate-pulse rounded-xl bg-white/[.04]"/>)}</div>}
          <Link href="/pricing" className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-cyan-200 hover:text-white">Explore plans <ArrowRight size={13}/></Link>
        </section>
      </div>

      <div className="braverton-dashboard-projects grid gap-4 xl:grid-cols-2">
        <section className="leo-panel">
          <div className="flex items-center justify-between gap-3"><div><h3 className="text-sm font-semibold text-white">Recent projects</h3><p className="mt-1 text-xs text-slate-500">Continue where you left off.</p></div><Link href="/projects" className="text-xs font-semibold text-cyan-200">All projects <ArrowRight size={13} className="inline"/></Link></div>
          <div className="mt-4 space-y-2">
            {loading ? [1,2,3].map(x=><div key={x} className="h-16 animate-pulse rounded-xl bg-white/[.04]"/>) : projects.length ? projects.map(project=><Link key={project.id} href={"/app?intent=ide&project_id="+encodeURIComponent(project.id)} className="group flex items-center gap-3 rounded-xl border border-white/[.07] bg-white/[.025] p-3 transition hover:border-cyan-200/25 hover:bg-white/[.05]">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-violet-400/20 to-cyan-400/15 text-cyan-100"><FolderKanban size={17}/></span>
              <span className="min-w-0 flex-1"><strong className="block truncate text-xs font-semibold text-slate-100">{project.project_name}</strong><small className="mt-1 block text-[10px] text-slate-500">{project.type || "Software project"} · {project.status || "In progress"}</small></span>
              <ArrowRight size={15} className="text-slate-600 transition group-hover:translate-x-1 group-hover:text-cyan-200"/>
            </Link>) : <p className="rounded-xl border border-dashed border-white/10 p-5 text-xs text-slate-500">No projects yet. Start with Bram and create your first workspace.</p>}
          </div>
        </section>

        <section className="leo-panel">
          <div className="flex items-center justify-between gap-3"><div><h3 className="text-sm font-semibold text-white">Recent conversations</h3><p className="mt-1 text-xs text-slate-500">Your saved discussions with Bram.</p></div><Link href="/app" className="text-xs font-semibold text-cyan-200">Open Bram <ArrowRight size={13} className="inline"/></Link></div>
          <div className="mt-4 space-y-2">
            {loading ? [1,2,3].map(x=><div key={x} className="h-14 animate-pulse rounded-xl bg-white/[.04]"/>) : conversations.length ? conversations.map(chat=><Link key={chat.id} href={"/app?session_id="+encodeURIComponent(chat.id)} className="flex items-center gap-3 rounded-xl border border-white/[.07] bg-white/[.025] p-3 transition hover:border-violet-200/25 hover:bg-white/[.05]">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-violet-400/10 text-violet-200"><MessageSquare size={15}/></span>
              <span className="min-w-0 flex-1"><strong className="block truncate text-xs font-semibold text-slate-100">{chat.title || "New Bram conversation"}</strong><small className="mt-1 block text-[10px] text-slate-500">{timeAgo(chat.updated_at)}</small></span>
              <ArrowRight size={14} className="text-slate-600"/>
            </Link>) : <p className="rounded-xl border border-dashed border-white/10 p-5 text-xs text-slate-500">Your saved Bram conversations will appear here.</p>}
          </div>
        </section>
      </div>

      <div className="braverton-dashboard-updates grid gap-4 xl:grid-cols-[1.1fr_.9fr]">
        <section className="leo-panel">
          <div className="flex items-center gap-2"><Activity size={16} className="text-violet-200"/><h3 className="text-sm font-semibold text-white">Workspace activity</h3></div>
          <div className="mt-3 space-y-1">
            {activity.length ? activity.slice(0,6).map(item=><div key={item.id} className="flex items-center gap-3 border-b border-white/[.06] py-3 last:border-0">
              <span className="h-2 w-2 shrink-0 rounded-full bg-gradient-to-r from-violet-300 to-cyan-300"/>
              <span className="min-w-0 flex-1 truncate text-xs text-slate-300">{item.title}</span>
              <span className="shrink-0 text-[10px] text-slate-600">{timeAgo(item.created_at)}</span>
            </div>) : <p className="py-4 text-xs text-slate-500">No recent activity has been recorded yet.</p>}
          </div>
        </section>
        <section className="leo-panel">
          <div className="flex items-center gap-2"><Bell size={16} className="text-cyan-200"/><h3 className="text-sm font-semibold text-white">Notifications</h3><span className="ml-auto rounded-full bg-cyan-300/10 px-2 py-1 text-[10px] text-cyan-100">{data?.counts.unreadNotifications ?? 0} unread</span></div>
          <div className="mt-3 space-y-2">
            {data?.notifications?.length ? data.notifications.slice(0,4).map(item=><article key={item.id} className="rounded-xl border border-white/[.07] bg-white/[.025] p-3">
              <div className="flex items-start gap-2"><span className={"mt-1 h-2 w-2 shrink-0 rounded-full "+(item.read?"bg-slate-600":"bg-cyan-300")}/><div className="min-w-0"><p className="text-xs font-semibold text-slate-100">{item.title}</p><p className="mt-1 line-clamp-2 text-[10px] leading-5 text-slate-500">{item.body}</p></div></div>
            </article>) : <p className="py-4 text-xs text-slate-500">You&apos;re all caught up.</p>}
          </div>
          <Link href="/notifications" className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-cyan-200">Open notifications <ArrowRight size={13}/></Link>
        </section>
      </div>
      {data?.notifications?.some(item => !item.read) && <aside className="braverton-dashboard-toast" role="status" aria-live="polite"><span className="block text-[9px] font-bold uppercase tracking-[.16em] text-emerald-100/70">New notification</span><strong className="mt-1 block text-xs">{data.notifications.find(item => !item.read)?.title}</strong><p className="mt-1 line-clamp-2 text-[10px] leading-5 text-white/70">{data.notifications.find(item => !item.read)?.body}</p></aside>}
    </main>
  </LEOAppShell>;
}
