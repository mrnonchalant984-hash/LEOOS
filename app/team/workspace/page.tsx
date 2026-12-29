"use client";

import Link from 'next/link';
import { useEffect, useState } from 'react';

type Team = { id: string; name: string; description: string; is_virtual: boolean; member_role: string; responsibilities: string };
type Task = { id: string; title: string; description: string; status: string; priority: string; due_at: string | null; team_name: string };
type WorkspaceData = { member: { id: string; name: string }; teams: Team[]; tasks: Task[] };
type Analytics = { period: string; requests: number; inputTokens: number; outputTokens: number; totalTokens: number; credits: number; byFeature: Array<{ feature: string; requests: number; tokens: number; credits: number }>; truncated: boolean };

function number(value: number) { return Number(value || 0).toLocaleString(); }

export default function BravertonTeamWorkspacePage() {
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/api/team/me', { cache: 'no-store' }).then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Team workspace unavailable.');
        return data as WorkspaceData;
      }),
      fetch('/api/team/analytics', { cache: 'no-store' }).then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Product analytics unavailable.');
        return data as Analytics;
      }),
    ]).then(([teamData, analyticsData]) => {
      if (!active) return;
      setWorkspace(teamData);
      setAnalytics(analyticsData);
    }).catch(cause => {
      if (active) setError(cause instanceof Error ? cause.message : 'Team workspace unavailable.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return <main className="min-h-screen bg-[#09090f] px-4 py-8 text-white sm:px-6">
    <div className="mx-auto max-w-6xl">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-violet-300">Braverton · Internal workspace</p>
          <h1 className="mt-2 text-3xl font-bold">Team workspace</h1>
          <p className="mt-2 text-sm text-zinc-400">Research, assigned work and privacy-safe product telemetry.</p>
        </div>
        <Link href="/app" className="rounded-xl bg-violet-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-400">Open Bram</Link>
      </header>

      {loading && <div className="mt-8 rounded-2xl border border-white/10 p-6 text-sm text-zinc-400">Loading your team workspace…</div>}
      {error && <div role="alert" className="mt-8 rounded-2xl border border-amber-400/30 bg-amber-400/5 p-5 text-sm text-amber-100">{error}</div>}

      {workspace && <>
        <section className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <p className="text-sm text-zinc-400">Welcome</p>
          <h2 className="mt-1 text-xl font-semibold">{workspace.member.name}</h2>
          <p className="mt-2 text-xs text-zinc-500">Internal team membership does not grant founder, owner, billing or production-administration permissions.</p>
        </section>

        <section className="mt-6 grid gap-4 md:grid-cols-2">
          {workspace.teams.map(team => <article key={team.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">{team.name}</h2>
              <span className="rounded-full border border-violet-400/30 px-3 py-1 text-xs text-violet-200">{team.member_role}</span>
            </div>
            <p className="mt-2 text-sm text-zinc-400">{team.description || 'Internal Braverton team.'}</p>
            <p className="mt-4 text-xs uppercase tracking-wide text-zinc-500">Your responsibilities</p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-200">{team.responsibilities || 'Responsibilities have not yet been specified.'}</p>
            <p className="mt-4 text-xs text-zinc-500">{team.is_virtual ? 'Remote / virtual team' : 'Location-based team'}</p>
          </article>)}
        </section>

        <section className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <h2 className="text-lg font-semibold">Your assigned work</h2>
          {workspace.tasks.length ? <div className="mt-4 grid gap-3 md:grid-cols-2">
            {workspace.tasks.map(task => <article key={task.id} className="rounded-xl border border-white/10 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2"><strong>{task.title}</strong><span className="text-xs text-zinc-400">{task.status.replaceAll('_', ' ')}</span></div>
              <p className="mt-2 text-sm text-zinc-400">{task.description || 'No additional details.'}</p>
              <p className="mt-3 text-xs text-zinc-500">{task.team_name} · {task.priority} priority{task.due_at ? ' · Due ' + new Date(task.due_at).toLocaleDateString() : ''}</p>
            </article>)}
          </div> : <p className="mt-3 text-sm text-zinc-400">No active tasks have been assigned to your account.</p>}
        </section>

        <section className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><h2 className="text-lg font-semibold">Braverton product usage</h2><p className="mt-1 text-sm text-zinc-400">Aggregated activity for the last 30 days. No customer identities, prompts or conversations are shown.</p></div>
            <span className="text-xs text-zinc-500">Privacy-safe aggregate view</span>
          </div>
          {analytics && <><div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[['AI requests', number(analytics.requests)], ['Total tokens', number(analytics.totalTokens)], ['Input tokens', number(analytics.inputTokens)], ['Output tokens', number(analytics.outputTokens)]].map(([label, value]) => <div key={label} className="rounded-xl border border-white/10 p-4"><p className="text-xs text-zinc-400">{label}</p><p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p></div>)}
          </div>
          <h3 className="mt-6 text-sm font-semibold">Usage by product area</h3>
          <div className="mt-3 space-y-2">{analytics.byFeature.map(item => <div key={item.feature} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/5 px-3 py-2 text-sm"><span>{item.feature.replaceAll('_', ' ')}</span><span className="text-zinc-400">{number(item.requests)} requests · {number(item.tokens)} tokens</span></div>)}</div>
          {analytics.truncated && <p className="mt-3 text-xs text-amber-300">The displayed totals are based on the latest 20,000 usage records in the reporting period.</p>}
          </>}
        </section>
      </>}
    </div>
  </main>;
}
