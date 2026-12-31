'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Send } from 'lucide-react';

type Status = { type: 'success' | 'error'; message: string };
const fieldClass = 'min-h-12 w-full rounded-xl border border-white/15 bg-white/[.045] px-4 py-3 text-base text-white outline-none transition-colors placeholder:text-zinc-500 hover:border-white/25 focus-visible:border-white/60 focus-visible:ring-2 focus-visible:ring-white/30';

export default function ComplaintsPage() {
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    setStatus(null);
    const form = event.currentTarget;
    const data = new FormData(form);
    const accessKey = process.env.NEXT_PUBLIC_WEB3FORMS_ACCESS_KEY?.trim();
    if (!accessKey) {
      setStatus({ type: 'error', message: 'The complaints form is not configured yet. Please use the Contact page to reach Braverton.' });
      setLoading(false);
      return;
    }

    try {
      const response = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          access_key: accessKey,
          name: String(data.get('name') ?? ''),
          email: String(data.get('email') ?? ''),
          replyto: String(data.get('email') ?? ''),
          subject: 'Braverton complaint: ' + String(data.get('category') ?? 'General'),
          from_name: 'Braverton Complaints Form',
          category: String(data.get('category') ?? ''),
          payment_reference: String(data.get('paymentReference') ?? ''),
          message: String(data.get('details') ?? ''),
          botcheck: '',
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.success !== true) {
        throw new Error(typeof result.message === 'string' ? result.message : 'Your complaint could not be delivered. Please try again.');
      }
      form.reset();
      setStatus({ type: 'success', message: 'Your complaint has been submitted to Braverton through Web3Forms.' });
    } catch (error) {
      setStatus({ type: 'error', message: error instanceof Error ? error.message : 'Your complaint could not be submitted. Please try again.' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-14 sm:py-20">
      <header className="mx-auto max-w-2xl text-center">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-zinc-400">Braverton support</p>
        <h1 className="mt-4 text-4xl font-black tracking-tight sm:text-6xl">Complaints</h1><Link href="/refund-policy" className="mt-3 inline-block text-sm text-yellow-300 underline">Read the refund policy</Link>
        <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-zinc-300">Tell us what went wrong. Include enough detail for us to review the issue and respond. Refund requests are reviewed under our refund policy.</p>
      </header>
      <form onSubmit={submit} className="mx-auto mt-10 max-w-2xl rounded-2xl border border-white/10 bg-white/[.025] p-5 shadow-[0_24px_80px_rgba(0,0,0,.24)] sm:mt-12 sm:p-8">
        <div className="grid gap-5">
          <div className="grid gap-2">
            <label htmlFor="complaint-name" className="text-sm font-semibold text-zinc-100">Full name</label>
            <input id="complaint-name" name="name" autoComplete="name" minLength={2} maxLength={120} required className={fieldClass} placeholder="Your name" />
          </div>
          <div className="grid gap-2">
            <label htmlFor="complaint-email" className="text-sm font-semibold text-zinc-100">Email address</label>
            <input id="complaint-email" name="email" type="email" autoComplete="email" maxLength={254} required className={fieldClass} placeholder="you@example.com" />
          </div>
          <div className="grid gap-2">
            <label htmlFor="complaint-category" className="text-sm font-semibold text-zinc-100">What is your complaint about?</label>
            <select id="complaint-category" name="category" required defaultValue="" className={fieldClass + ' appearance-none'}>
              <option value="" disabled>Select a category</option>
              <option className="bg-zinc-950" value="Account access">Account access</option>
              <option className="bg-zinc-950" value="Billing or refund">Billing or refund</option>
              <option className="bg-zinc-950" value="Hosting or website availability">Hosting or website availability</option>
              <option className="bg-zinc-950" value="Project or build">Project or build</option>
              <option className="bg-zinc-950" value="Privacy or personal data">Privacy or personal data</option>
              <option className="bg-zinc-950" value="Security concern">Security concern</option>
              <option className="bg-zinc-950" value="Other">Other</option>
            </select>
          </div>
          <div className="grid gap-2">
            <label htmlFor="complaint-payment-reference" className="text-sm font-semibold text-zinc-100">Payment reference <span className="font-normal text-zinc-500">(optional)</span></label>
            <input id="complaint-payment-reference" name="paymentReference" maxLength={160} className={fieldClass} placeholder="If your complaint concerns a payment" />
          </div>
          <div className="grid gap-2">
            <label htmlFor="complaint-details" className="text-sm font-semibold text-zinc-100">Complaint details</label>
            <textarea id="complaint-details" name="details" minLength={20} maxLength={12000} rows={7} required className={fieldClass + ' min-h-44 resize-y'} placeholder="Explain what happened, when it happened and what outcome you are requesting." />
            <p className="text-xs text-zinc-500">Do not include passwords, private keys or full payment-card details.</p>
          </div>
        </div>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
          <Link href="/contact" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/15 px-5 py-3 text-sm font-semibold text-zinc-200 transition-colors hover:bg-white/[.05]"><ArrowLeft size={16} /> Back to Contact</Link>
          <button type="submit" disabled={loading} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-black transition-colors hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-55">
            {loading ? 'Submitting…' : <><Send size={16} /> Submit complaint</>}
          </button>
        </div>
        {status && <p role={status.type === 'success' ? 'status' : 'alert'} aria-live={status.type === 'success' ? 'polite' : 'assertive'} className={'mt-5 flex items-start gap-2 rounded-xl border p-4 text-sm leading-6 ' + (status.type === 'success' ? 'border-emerald-300/20 bg-emerald-300/[.06] text-emerald-100' : 'border-red-400/25 bg-red-400/[.06] text-red-200')}>
          {status.type === 'success' && <CheckCircle2 size={17} className="mt-0.5 shrink-0" />}{status.message}
        </p>}
      </form>
    </main>
  );
}
