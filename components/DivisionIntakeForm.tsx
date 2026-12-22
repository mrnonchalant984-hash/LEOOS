'use client';

import { useState } from 'react';

type Division = 'research' | 'ventures' | 'business';
export default function DivisionIntakeForm({ division }: { division: Division }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const endpoint = division === 'research' ? '/api/research/submissions' : division === 'ventures' ? '/api/ventures/applications' : '/api/business/requests';
  const update = (key: string, value: string) => setValues(current => ({ ...current, [key]: value }));
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setMessage(''); setFailed(false);
    try {
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || 'Your submission could not be saved.');
      setValues({});
      setMessage('Your submission has been received. You can review its status from your Braverton account.');
    } catch (reason) {
      setFailed(true);
      setMessage(reason instanceof Error ? reason.message : 'Your submission could not be saved.');
    } finally { setBusy(false); }
  }
  const input = (key: string, label: string, required = true, maxLength = 180) => (
    <label key={key} className="block text-sm text-slate-300">{label}
      <input required={required} maxLength={maxLength} value={values[key] || ''} onChange={event => update(key, event.target.value)} className="mt-2 w-full rounded-xl border border-white/10 bg-white/[.04] px-3 py-3 text-sm text-white outline-none focus:border-cyan-200/50"/>
    </label>
  );
  const textarea = (key: string, label: string, minLength: number, maxLength: number) => (
    <label key={key} className="block text-sm text-slate-300">{label}
      <textarea required minLength={minLength} maxLength={maxLength} value={values[key] || ''} onChange={event => update(key, event.target.value)} className="mt-2 min-h-32 w-full rounded-xl border border-white/10 bg-white/[.04] px-3 py-3 text-sm leading-6 text-white outline-none focus:border-cyan-200/50"/>
    </label>
  );
  const select = (key: string, label: string, options: [string, string][]) => (
    <label key={key} className="block text-sm text-slate-300">{label}
      <select required value={values[key] || ''} onChange={event => update(key, event.target.value)} className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-3 text-sm text-white">
        <option value="">Select an option</option>{options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>
    </label>
  );
  return <form onSubmit={submit} className="mt-8 grid gap-4 rounded-2xl border border-white/10 bg-white/[.035] p-5 sm:p-7">
    {division === 'research' && <>
      {input('title', 'Research title', true, 200)}
      {input('research_area', 'Research area', true, 120)}
      {textarea('abstract', 'Abstract and research question', 30, 5000)}
      {input('artifact_url', 'Artifact or dataset URL (optional)', false, 2048)}
      {input('methodology_url', 'Methodology URL (optional)', false, 2048)}
    </>}
    {division === 'ventures' && <>
      {input('organization_name', 'Startup or organisation name', true, 180)}
      {select('relationship_type', 'Application type', [['startup_support','Startup support'],['incubation','Incubation'],['partnership','Partnership'],['investment','Investment discussion']])}
      {input('stage', 'Current stage', true, 80)}
      {input('website_url', 'Website URL (optional)', false, 2048)}
      {textarea('summary', 'What are you building and what support do you need?', 30, 3000)}
    </>}
    {division === 'business' && <>
      {select('category', 'Request category', [['product_support','Product support'],['billing','Billing'],['enterprise','Enterprise'],['sales','Sales'],['partnership','Partnership'],['other','Other']])}
      {input('subject', 'Subject', true, 160)}
      {textarea('message', 'How can Braverton help?', 20, 5000)}
    </>}
    {message && <p role="status" className={failed ? 'text-sm text-amber-200' : 'text-sm text-emerald-200'}>{message}</p>}
    <button disabled={busy} className="w-fit rounded-xl bg-white px-5 py-3 text-sm font-bold text-slate-950 disabled:opacity-50">{busy ? 'Submitting…' : 'Submit for review'}</button>
    <p className="text-xs leading-5 text-slate-500">Sign in is required. Your submission is private to your account and reviewed by the Braverton team.</p>
  </form>;
}
