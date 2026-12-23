'use client';
import { useState } from 'react';
import Link from 'next/link';

export default function CompanyEventsPage() {
  const [values, setValues] = useState({ title: '', description: '', starts_at: '', ends_at: '', location: '', virtual_url: '', capacity: '' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const update = (key: keyof typeof values, value: string) => setValues(current => ({ ...current, [key]: value }));
  async function publish(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      const response = await fetch('/api/community/events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...values, starts_at: new Date(values.starts_at).toISOString(), ends_at: new Date(values.ends_at).toISOString() }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Event could not be published.');
      setMessage(`Published “${body.event.title}”. It is now visible on the Community page.`);
      setValues({ title: '', description: '', starts_at: '', ends_at: '', location: '', virtual_url: '', capacity: '' });
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Event could not be published.'); }
    finally { setBusy(false); }
  }
  const field = (key: keyof typeof values, label: string, type = 'text') => <label className="block text-sm text-slate-300">{label}<input required={['title','starts_at','ends_at'].includes(key)} type={type} value={values[key]} onChange={event => update(key, event.target.value)} className="mt-2 w-full rounded-xl border border-white/10 bg-white/[.04] px-3 py-3 text-sm text-white"/></label>;
  return <main className="min-h-screen bg-[var(--bg)] px-5 py-14 text-white"><section className="mx-auto max-w-3xl">
    <Link href="/company/reviews" className="text-xs text-cyan-200">← Company operations</Link>
    <p className="mt-8 text-xs font-bold uppercase tracking-[.2em] text-cyan-200">Community operations</p><h1 className="mt-3 text-3xl font-semibold">Publish a community event</h1><p className="mt-3 text-sm leading-7 text-slate-400">Only the company owner can publish events. Published events appear in the public Community events list.</p>
    <form onSubmit={publish} className="mt-8 grid gap-4 rounded-2xl border border-white/10 bg-white/[.035] p-6">
      {field('title','Event title')}<label className="block text-sm text-slate-300">Description<textarea required minLength={20} maxLength={3000} value={values.description} onChange={event => update('description',event.target.value)} className="mt-2 min-h-28 w-full rounded-xl border border-white/10 bg-white/[.04] px-3 py-3 text-sm text-white"/></label>
      <div className="grid gap-4 sm:grid-cols-2">{field('starts_at','Starts at','datetime-local')}{field('ends_at','Ends at','datetime-local')}</div>
      <div className="grid gap-4 sm:grid-cols-2">{field('location','Venue (optional)')}{field('virtual_url','Virtual URL (optional)','url')}</div>
      {field('capacity','Capacity (optional)','number')}
      {message && <p role="status" className="text-sm text-cyan-100">{message}</p>}
      <button disabled={busy} className="w-fit rounded-xl bg-cyan-200 px-5 py-3 text-sm font-bold text-slate-950 disabled:opacity-50">{busy ? 'Publishing…' : 'Publish event'}</button>
    </form>
  </section></main>;
}
