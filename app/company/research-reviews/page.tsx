'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';

type Submission = { id: string; title: string; research_area: string; status: string; submitted_at: string };
type Assignment = { id: string; submission_id: string; reviewer_id: string; status: string; due_at: string | null; assigned_at: string };
type Review = { id: string; assignment_id: string; overall_score: number; recommendation: string; strengths: string; concerns: string; review_text: string; submitted_at: string };
export default function CompanyResearchReviewsPage() {
  const [submissions,setSubmissions] = useState<Submission[]>([]);
  const [assignments,setAssignments] = useState<Assignment[]>([]);
  const [reviews,setReviews] = useState<Review[]>([]);
  const [emails,setEmails] = useState<Record<string,string>>({});
  const [busy,setBusy] = useState('');
  const [message,setMessage] = useState('');
  async function load() {
    const response = await fetch('/api/company/research-reviews',{cache:'no-store'});
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || 'Research review queue could not be loaded.');
    setSubmissions(body.submissions || []); setAssignments(body.assignments || []); setReviews(body.reviews || []);
  }
  useEffect(() => { let active=true; fetch('/api/company/research-reviews',{cache:'no-store'}).then(async response => { const body=await response.json(); if(!response.ok) throw new Error(body.error || 'Research review queue could not be loaded.'); if(active){setSubmissions(body.submissions||[]);setAssignments(body.assignments||[]);setReviews(body.reviews||[]);} }).catch(error => { if(active) setMessage(error instanceof Error ? error.message : 'Research review queue could not be loaded.'); }); return () => { active=false; }; },[]);
  async function assign(submissionId:string) {
    setBusy(submissionId); setMessage('');
    try {
      const response=await fetch('/api/company/research-reviews',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({submission_id:submissionId,reviewer_email:emails[submissionId] || ''})});
      const body=await response.json(); if(!response.ok) throw new Error(body.error || 'Reviewer could not be assigned.');
      setMessage('Reviewer assigned successfully.'); setEmails(current=>({...current,[submissionId]:''})); await load();
    } catch(error) { setMessage(error instanceof Error ? error.message : 'Reviewer could not be assigned.'); }
    finally { setBusy(''); }
  }
  return <main className="min-h-screen bg-[var(--bg)] px-5 py-12 text-white sm:px-8"><section className="mx-auto max-w-6xl"><Link href="/company/reviews" className="text-xs text-cyan-200">← Company operations</Link><p className="mt-8 text-xs font-bold uppercase tracking-[.2em] text-violet-200">Research editorial operations</p><h1 className="mt-3 text-3xl font-semibold">Peer review management</h1><p className="mt-3 text-sm leading-7 text-slate-400">Assign registered Braverton accounts as independent reviewers and inspect completed assessments.</p>
    {message && <p role="status" className="mt-5 rounded-xl border border-white/10 p-3 text-sm text-slate-300">{message}</p>}
    <h2 className="mt-9 text-lg font-semibold">Submissions awaiting review</h2><div className="mt-4 grid gap-4 md:grid-cols-2">{submissions.map(item=><article key={item.id} className="rounded-2xl border border-white/10 bg-white/[.035] p-5"><p className="text-[10px] uppercase tracking-[.16em] text-violet-200">{item.research_area} · {item.status.replaceAll('_',' ')}</p><h3 className="mt-3 font-semibold">{item.title}</h3><label className="mt-4 block text-xs text-slate-300">Registered reviewer email<input type="email" required value={emails[item.id] || ''} onChange={event=>setEmails(current=>({...current,[item.id]:event.target.value}))} className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 p-3 text-sm text-white"/></label><button type="button" disabled={busy===item.id || !emails[item.id]} onClick={()=>void assign(item.id)} className="mt-3 rounded-lg bg-violet-200 px-4 py-2.5 text-xs font-bold text-slate-950 disabled:opacity-50">{busy===item.id?'Assigning…':'Assign peer reviewer'}</button></article>)}</div>
    <h2 className="mt-10 text-lg font-semibold">Reviewer assignments</h2><div className="mt-4 overflow-x-auto rounded-2xl border border-white/10"><table className="w-full text-left text-xs"><thead className="bg-white/[.04] text-slate-400"><tr><th className="p-3">Submission</th><th className="p-3">Reviewer account</th><th className="p-3">Status</th><th className="p-3">Due date</th></tr></thead><tbody>{assignments.map(item=><tr key={item.id} className="border-t border-white/10"><td className="p-3">{submissions.find(s=>s.id===item.submission_id)?.title || item.submission_id}</td><td className="p-3 font-mono">{item.reviewer_id}</td><td className="p-3">{item.status}</td><td className="p-3">{item.due_at ? new Date(item.due_at).toLocaleDateString() : 'Not set'}</td></tr>)}</tbody></table></div>
    <h2 className="mt-10 text-lg font-semibold">Completed peer reviews</h2><div className="mt-4 space-y-3">{reviews.map(review=><article key={review.id} className="rounded-xl border border-white/10 bg-white/[.03] p-4"><div className="flex flex-wrap justify-between gap-2"><strong className="text-sm">Score: {review.overall_score}/5 · {review.recommendation}</strong><span className="text-xs text-slate-500">{new Date(review.submitted_at).toLocaleDateString()}</span></div><p className="mt-3 text-sm text-slate-300">{review.review_text}</p><p className="mt-2 text-xs text-slate-500">Strengths: {review.strengths}</p><p className="mt-2 text-xs text-slate-500">Concerns: {review.concerns}</p></article>)}</div>
  </section></main>;
}
