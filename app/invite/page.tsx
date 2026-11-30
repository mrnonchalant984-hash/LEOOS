"use client";

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ShieldCheck, Users } from 'lucide-react';

function InvitationContent() {
  const search = useSearchParams();
  const router = useRouter();
  const token = search.get('token') || '';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [accepted, setAccepted] = useState(false);

  async function acceptInvitation() {
    if (busy || !/^[a-f0-9]{64}$/i.test(token)) return;
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/organizations/invitations/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Invitation could not be accepted.');
      setAccepted(true);
      window.setTimeout(() => router.push('/organizations'), 900);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Invitation could not be accepted.');
    } finally { setBusy(false); }
  }

  const loginHref = `/login?next=${encodeURIComponent(`/invite?token=${token}`)}`;
  const validToken = /^[a-f0-9]{64}$/i.test(token);

  return <main className="mx-auto flex min-h-[75vh] max-w-xl items-center px-4 py-12">
    <section className="w-full rounded-3xl border border-white/10 bg-zinc-950 p-7 text-white shadow-2xl">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-400/10 text-orange-300"><Users size={22}/></div>
      <p className="mt-5 text-xs font-bold uppercase tracking-[0.2em] text-orange-300">Braverton Team invitation</p>
      <h1 className="mt-2 text-3xl font-black">Join the organization</h1>
      <p className="mt-3 text-sm leading-6 text-zinc-400">Accept this invitation to access shared projects and collaboration tools. You must use the same verified email address that received the invitation.</p>
      {!validToken && <p role="alert" className="mt-5 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">This invitation link is missing or invalid.</p>}
      {error && <p role="alert" className="mt-5 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
      {accepted ? <p role="status" className="mt-5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">Invitation accepted. Opening your organizations…</p> : <div className="mt-6 space-y-3">
        <button type="button" onClick={() => void acceptInvitation()} disabled={!validToken || busy} className="w-full rounded-xl bg-orange-400 p-3 text-sm font-bold text-black disabled:opacity-50">{busy ? 'Accepting…' : 'Accept invitation'}</button>
        <Link href={loginHref} className="block w-full rounded-xl border border-white/15 p-3 text-center text-sm font-semibold text-zinc-200">Sign in or create an account</Link>
      </div>}
      <div className="mt-6 flex items-start gap-2 border-t border-white/10 pt-4 text-xs leading-5 text-zinc-500"><ShieldCheck size={15} className="mt-0.5 shrink-0"/> Invitation links expire after seven days and can only be accepted by the invited verified email address.</div>
    </section>
  </main>;
}

export default function InvitationPage() {
  return <Suspense fallback={<main className="p-8 text-sm text-zinc-500">Loading invitation…</main>}><InvitationContent/></Suspense>;
}
