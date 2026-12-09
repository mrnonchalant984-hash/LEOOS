"use client";

import { useEffect, useState } from "react";
import { Activity, BarChart3, Bot, Coins, FolderKanban, Globe2, Sparkles } from "lucide-react";
import { LEOAppShell } from "@/components/LEOAppShell";

type AnalyticsData = {
  counts: { projects: number; websites: number; conversations: number };
  usageTrend: { date: string; tokens: number }[];
};

export default function Analytics() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/dashboard", { cache: "no-store" })
      .then(async response => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Analytics could not be loaded.");
        if (active) setData(body as AnalyticsData);
      })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : "Analytics could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const days = data?.usageTrend || [];
  const total = days.reduce((sum, item) => sum + item.tokens, 0);
  const max = Math.max(1, ...days.map(item => item.tokens));
  const average = days.length ? Math.round(total / days.length) : 0;
  const metrics = [
    { label: "Projects", value: data?.counts.projects ?? "—", icon: FolderKanban, tone: "text-violet-200 bg-violet-400/10" },
    { label: "Websites", value: data?.counts.websites ?? "—", icon: Globe2, tone: "text-cyan-100 bg-cyan-400/10" },
    { label: "Bram conversations", value: data?.counts.conversations ?? "—", icon: Bot, tone: "text-sky-200 bg-sky-400/10" },
    { label: "Tracked tokens · 7 days", value: loading ? "—" : total.toLocaleString(), icon: Coins, tone: "text-fuchsia-200 bg-fuchsia-400/10" },
  ];

  return <LEOAppShell title="Analytics" subtitle="Understand your workspace activity and usage.">
    <main className="space-y-4 pb-8">
      <section className="page-hero">
        <span className="mini-label inline-flex items-center gap-2"><Sparkles size={12}/> Workspace intelligence</span>
        <h2>See momentum across your projects.</h2>
        <p>Usage and project metrics come from recorded Braverton account data. Empty periods remain empty rather than being filled with sample values.</p>
        <div className="mt-5 flex flex-wrap gap-2 text-[10px]">
          <span className="rounded-full border border-cyan-200/15 bg-cyan-200/[.06] px-3 py-1.5 text-cyan-100">7-day reporting window</span>
          <span className="rounded-full border border-violet-200/15 bg-violet-200/[.06] px-3 py-1.5 text-violet-100">Account-scoped data</span>
        </div>
      </section>

      {error && <div role="alert" className="rounded-xl border border-rose-300/20 bg-rose-400/[.06] p-4 text-sm text-rose-100">{error}</div>}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(({ label, value, icon: Icon, tone }) => <section key={label} className="metric rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3"><p className="text-xs text-slate-400">{label}</p><span className={"grid h-9 w-9 place-items-center rounded-xl " + tone}><Icon size={17}/></span></div>
          <strong className="mt-5 block text-3xl font-semibold tracking-tight text-white">{typeof value === "number" ? value.toLocaleString() : value}</strong>
          <small className="mt-1 block text-[10px] text-slate-500">Recorded account data</small>
        </section>)}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.25fr_.75fr]">
        <section className="leo-panel">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h3 className="text-sm font-semibold text-white">AI activity timeline</h3><p className="mt-1 text-xs text-slate-500">Daily token volume from recorded usage events.</p></div>
            <span className="rounded-full border border-cyan-200/15 bg-cyan-200/[.06] px-3 py-1.5 text-[10px] font-semibold text-cyan-100">{total.toLocaleString()} total tokens</span>
          </div>
          {loading ? <div className="mt-5 h-52 animate-pulse rounded-xl bg-white/[.04]"/> : days.length ? <div className="mt-6 flex h-52 items-end gap-2 sm:gap-4">
            {days.map(day => <div key={day.date} className="group flex h-full min-w-0 flex-1 flex-col justify-end">
              <div className="flex min-h-0 flex-1 items-end">
                <div title={day.tokens.toLocaleString() + " tokens"} style={{ height: Math.max(3, day.tokens / max * 100) + "%" }} className="w-full rounded-t-xl bg-gradient-to-t from-violet-600/70 via-indigo-400 to-cyan-300 shadow-[0_0_22px_rgba(103,232,249,.12)] transition-all group-hover:brightness-125"/>
              </div>
              <span className="mt-2 truncate text-center text-[9px] text-slate-500">{new Date(day.date + "T00:00:00").toLocaleDateString(undefined, { weekday: "short" })}</span>
            </div>)}
          </div> : <div className="mt-5 grid h-52 place-items-center rounded-xl border border-dashed border-white/10 text-xs text-slate-500">No usage recorded for this period.</div>}
        </section>

        <section className="leo-panel">
          <div className="flex items-center gap-2"><Activity size={16} className="text-cyan-200"/><h3 className="text-sm font-semibold text-white">Activity summary</h3></div>
          <div className="mt-4 space-y-3">
            <div className="rounded-xl border border-white/[.07] bg-white/[.025] p-4"><p className="text-[10px] uppercase tracking-wider text-slate-500">Daily average</p><strong className="mt-2 block text-2xl font-semibold text-white">{average.toLocaleString()}</strong><p className="mt-1 text-[10px] text-slate-500">Tokens per day in this window</p></div>
            <div className="rounded-xl border border-white/[.07] bg-white/[.025] p-4"><p className="text-[10px] uppercase tracking-wider text-slate-500">Highest activity day</p><strong className="mt-2 block text-2xl font-semibold text-white">{Math.max(0, ...days.map(day => day.tokens)).toLocaleString()}</strong><p className="mt-1 text-[10px] text-slate-500">Tokens in one recorded day</p></div>
            <div className="rounded-xl border border-white/[.07] bg-white/[.025] p-4"><p className="text-[10px] uppercase tracking-wider text-slate-500">Data coverage</p><strong className="mt-2 block text-2xl font-semibold text-white">{days.filter(day => day.tokens > 0).length} / {days.length || 7}</strong><p className="mt-1 text-[10px] text-slate-500">Days with recorded token activity</p></div>
          </div>
        </section>
      </div>
    </main>
  </LEOAppShell>;
}
