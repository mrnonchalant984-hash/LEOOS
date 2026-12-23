'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';

type Assignment = { id: string; due_at: string | null; submission: { id: string; title: string; abstract: string; research_area: string; artifact_url: string | null; methodology_url: string | null } };
export default function ResearchReviewPage() {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [drafts, setDrafts] = useState<Record<string, { score: string; recommendation: string; strengths: string; concerns: string; review: string }>>({});
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => {
    let active = true;
    fetch('/api/research/reviews', { cache: 'no-store' }).then(async response => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Peer review assignments could not be loaded.');
      if (active) setAssignments(body.assignments || []);
    }).catch(error => { if (active) setMessage(error instanceof Error ? error.message : 'Peer review assignments could not be loaded.'); });
    return () => { active = false; };
  }, []);
  function update(id: string, key: 'score' | 'recommendation' | 'strengths' | 'concerns' | 'review', value: string) {
    setDrafts(current => { const previous = current[id] || { score: '3', recommendation: 'revise', strengths: '', concerns: '', review: '' }; return { ...current, [id]: { ...previous, [key]: value } }; });
  }
  async function submit(assignment: Assignment) {
    const draft = drafts[assignment.id];
    if (!draft) return;
    setBusy(assignment.id); setMessage('');
    try {
      const response = await fetch('/api/research/reviews', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ assignment_id: assignment.id, overall_score: Number(draft.score), recommendation: draft.recommendation, strengths: draft.strengths, concerns: draft.concerns, review_text: draft.review }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Peer review could not be submitted.');
      setAssignments(current => current.filter(item => item.id !== assignment.id));
      setMessage('Peer review submitted. Thank you for contributing to the research process.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Peer review could not be submitted.'); }
    finally { setBusy(''); }
  }
  const field = (id: string, key: 'strengths' | 'concerns' | 'review', label: string, min: number, max: number) => <label className="block text-xs text-slate-300">{label}<textarea required minLength={min} maxLength={max} value={drafts[id]?.[key] || ''} onChange={event => update(id,key,event.target.value)} className="mt-2 min-h-24 w-full rounded-lg border border-white/10 bg-black/20 p-3 text-sm text-white"/></label>;
  return <main className="min-h-screen bg-[var(--bg)] px-5 py-12 text-white sm:px-8"><section className="mx-auto max-w-5xl"><Link href="/research" className="text-xs text-cyan-200">← Research</Link><p className="mt-8 text-xs font-bold uppercase tracking-[.2em] text-violet-200">Research reviewer workspace</p><h1 className="mt-3 text-3xl font-semibold">Assigned peer reviews</h1><p className="mt-3 text-sm leading-7 text-slate-400">Provide independent, constructive feedback. Your recommendation informs the editorial decision; it does not automatically publish or reject a submission.</p>
    {message && <p role="status" className="mt-5 rounded-xl border border-white/10 p-3 text-sm text-slate-300">{message}</p>}
    {assignments.length === 0 && <p className="mt-8 rounded-xl border border-dashed border-white/10 p-6 text-sm text-slate-500">No active peer review assignments are linked to this account.</p>}
    <div className="mt-8 space-y-5">{assignments.map(item => <article key={item.id} className="rounded-2xl border border-white/10 bg-white/[.035] p-6"><p className="text-[10px] font-bold uppercase tracking-[.16em] text-violet-200">{item.submission.research_area}</p><h2 className="mt-3 text-xl font-semibold">{item.submission.title}</h2><p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-slate-300">{item.submission.abstract}</p><div className="mt-4 flex flex-wrap gap-4 text-xs">{item.submission.artifact_url && <a href={item.submission.artifact_url} target="_blank" rel="noreferrer" className="text-cyan-200">Research artifact ↗</a>}{item.submission.methodology_url && <a href={item.submission.methodology_url} target="_blank" rel="noreferrer" className="text-cyan-200">Methodology ↗</a>}</div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2"><label className="text-xs text-slate-300">Overall score<select value={drafts[item.id]?.score || '3'} onChange={event => update(item.id,'score',event.target.value)} className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950 p-3 text-sm"><option value="1">1 — Weak</option><option value="2">2 — Below standard</option><option value="3">3 — Adequate</option><option value="4">4 — Strong</option><option value="5">5 — Excellent</option></select></label><label className="text-xs text-slate-300">Recommendation<select value={drafts[item.id]?.recommendation || 'revise'} onChange={event => update(item.id,'recommendation',event.target.value)} className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950 p-3 text-sm"><option value="accept">Accept</option><option value="revise">Revise</option><option value="reject">Reject</option></select></label></div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">{field(item.id,'strengths','Strengths (20–3,000 characters)',20,3000)}{field(item.id,'concerns','Concerns and limitations (20–3,000 characters)',20,3000)}</div>{field(item.id,'review','Detailed review (50–5,000 characters)',50,5000)}
      <button type="button" disabled={busy === item.id} onClick={() => void submit(item)} className="mt-5 rounded-lg bg-violet-200 px-4 py-2.5 text-xs font-bold text-slate-950 disabled:opacity-50">{busy === item.id ? 'Submitting…' : 'Submit peer review'}</button>
    </article>)}</div>
  </section></main>;
}
