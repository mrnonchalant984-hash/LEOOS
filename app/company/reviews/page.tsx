'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, RefreshCw } from 'lucide-react';

type RecordItem = { id: string; status: string; title?: string; subject?: string; organization_name?: string; abstract?: string; summary?: string; message?: string; description?: string; research_area?: string; category?: string; relationship_type?: string; contribution_type?: string };
type Queue = { research: RecordItem[]; ventures: RecordItem[]; community: RecordItem[]; community_projects: RecordItem[]; business: RecordItem[] };
const labels = { research: 'Research submissions', ventures: 'Venture applications', community: 'Community contributions', community_projects: 'Community project moderation', business: 'Business requests' } as const;

export default function CompanyReviewsPage() {
  const [queue, setQueue] = useState<Queue | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('load');
  async function load() {
    setBusy('load'); setError('');
    try {
      const response = await fetch('/api/company/reviews', { cache: 'no-store' });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Review queues could not be loaded.');
      setQueue(body);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Review queues could not be loaded.'); }
    finally { setBusy(''); }
  }
  async function decide(kind: keyof Queue, id: string, status: string) {
    setBusy(id); setError('');
    try {
      const response = await fetch('/api/company/reviews', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, id, status }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'The decision could not be saved.');
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'The decision could not be saved.'); }
    finally { setBusy(''); }
  }
  useEffect(() => {
    let active = true;
    fetch('/api/company/reviews', { cache: 'no-store' }).then(async response => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Review queues could not be loaded.');
      if (active) setQueue(body);
    }).catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : 'Review queues could not be loaded.');
    }).finally(() => { if (active) setBusy(''); });
    return () => { active = false; };
  }, []);
  function actions(kind: keyof Queue) {
    if (kind === 'research') return [['in_review','Move to review'],['accepted','Accept'],['rejected','Reject']];
    if (kind === 'ventures') return [['in_review','Move to review'],['approved','Approve'],['declined','Decline']];
    if (kind === 'community') return [['accepted','Accept contribution'],['declined','Decline']];
    if (kind === 'community_projects') return [['published','Approve and publish'],['archived','Archive project']];
    return [['in_progress','In progress'],['resolved','Resolve'],['closed','Close']];
  }
  return <main className="min-h-screen bg-[var(--bg)] px-5 py-12 text-white sm:px-8 lg:px-12"><div className="mx-auto max-w-7xl">
    <Link href="/company/metrics" className="inline-flex items-center gap-2 text-xs text-slate-400 hover:text-white"><ArrowLeft size={14}/> Company metrics</Link>
    <div className="mt-8 flex flex-wrap items-end justify-between gap-4"><div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-cyan-200">Owner operations</p><h1 className="mt-3 text-4xl font-semibold">Division review queues</h1><p className="mt-3 text-sm text-slate-400">Review submissions and record decisions across Research, Ventures, Community and Business.</p></div><Link href="/company/mentorship" className="rounded-xl border border-cyan-200/30 px-4 py-2.5 text-sm text-cyan-100">Mentorship</Link><Link href="/company/crm" className="rounded-xl border border-cyan-200/30 px-4 py-2.5 text-sm text-cyan-100">Sales CRM</Link><Link href="/company/research-reviews" className="rounded-xl border border-violet-200/30 px-4 py-2.5 text-sm text-violet-100">Research peer reviews</Link><Link href="/company/events" className="rounded-xl border border-cyan-200/30 px-4 py-2.5 text-sm text-cyan-100">Publish community event</Link><button onClick={() => void load()} disabled={!!busy} className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-sm disabled:opacity-50"><RefreshCw size={14}/> Refresh</button></div>
    {error && <p role="alert" className="mt-6 rounded-xl border border-amber-300/20 bg-amber-300/[.06] p-4 text-sm text-amber-100">{error}</p>}
    {!queue && <p className="mt-8 text-sm text-slate-400">{busy ? 'Loading review queues…' : 'No review data available.'}</p>}
    {queue && <div className="mt-9 grid gap-6 lg:grid-cols-2">{(Object.keys(labels) as (keyof Queue)[]).map(kind => <section key={kind} className="rounded-2xl border border-white/10 bg-white/[.025] p-5"><div className="flex items-center justify-between"><h2 className="text-lg font-semibold">{labels[kind]}</h2><span className="text-xs text-slate-500">{queue[kind].length} pending</span></div>
      {queue[kind].length === 0 && <p className="mt-4 text-sm text-slate-500">No pending records.</p>}
      <div className="mt-4 space-y-3">{queue[kind].map(item => <article key={item.id} className="rounded-xl border border-white/10 bg-black/10 p-4"><h3 className="font-semibold">{item.title || item.organization_name || item.subject || 'Community contribution'}</h3><p className="mt-2 text-xs leading-6 text-slate-400">{item.abstract || item.summary || item.description || item.message || item.research_area || item.category || item.relationship_type || item.contribution_type || 'Submitted for review'}</p><div className="mt-4 flex flex-wrap gap-2">{actions(kind).map(([status,label]) => <button key={status} disabled={!!busy} onClick={() => void decide(kind,item.id,status)} className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold hover:bg-white/[.06] disabled:opacity-40">{busy === item.id ? 'Saving…' : label}</button>)}</div></article>)}</div>
    </section>)}</div>}
  </div></main>;
}
