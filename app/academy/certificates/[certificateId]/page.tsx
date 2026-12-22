import Link from 'next/link';
import { ArrowLeft, Award, ShieldCheck } from 'lucide-react';
import { createPublicMetadata } from '@/lib/seo';

export const metadata = createPublicMetadata({ title: 'Verify an Academy Certificate', description: 'Verify a Braverton Academy course certificate against its assessment record.', path: '/academy/certificates' });

export default async function CertificatePage({ params }: { params: Promise<{ certificateId: string }> }) {
  const { certificateId } = await params;
  let result: any = null;
  let error = 'Certificate verification is unavailable.';
  try {
    const base = process.env.NEXT_PUBLIC_SITE_URL || 'https://leoos-omega.vercel.app';
    const response = await fetch(new URL('/api/academy/certificates/' + encodeURIComponent(certificateId), base), { cache: 'no-store' });
    const body = await response.json();
    if (response.ok) result = body;
    else error = body.error || 'Certificate is not valid.';
  } catch { /* The page remains explicit when verification cannot be reached. */ }
  return <main className="min-h-screen bg-[var(--bg)] px-5 py-16 text-white sm:px-8">
    <div className="mx-auto max-w-2xl"><Link href="/academy" className="inline-flex items-center gap-2 text-xs text-slate-400 hover:text-white"><ArrowLeft size={14}/> Braverton Academy</Link>
      <section className="mt-8 rounded-3xl border border-white/10 bg-white/[.035] p-8">
        <Award size={30} className="text-cyan-200"/><p className="mt-5 text-[10px] font-bold uppercase tracking-[.2em] text-cyan-200">Certificate verification</p><h1 className="mt-3 text-3xl font-semibold">Braverton Academy</h1>
        {result ? <><div className="mt-6 flex items-center gap-2 text-sm font-semibold text-emerald-200"><ShieldCheck size={17}/> Valid certificate</div><p className="mt-4 text-sm leading-7 text-slate-300">Certificate ID: {result.certificate_id}</p><p className="mt-2 text-sm leading-7 text-slate-300">Course: {result.course_slug}</p><p className="mt-2 text-sm leading-7 text-slate-300">Assessment score: {result.assessment.score}%</p><p className="mt-2 text-sm leading-7 text-slate-400">Issued: {new Date(result.issued_at).toLocaleDateString()}</p></> : <p role="alert" className="mt-6 text-sm text-amber-100">{error}</p>}
      </section>
    </div>
  </main>;
}
