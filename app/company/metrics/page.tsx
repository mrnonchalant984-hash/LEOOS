'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, RefreshCw } from 'lucide-react';

type Metrics = {
  period: { days: number };
  academy: { activeLearners30d: number; enrollments30d: number; completedLessons30d: number; assessmentAttempts30d: number; assessmentPassRate30d: number | null; certificatesIssued30d: number };
  ai: { requests30d: number; activeUsers30d: number; tokens30d: number; creditsConsumed30d: number };
  reliability: { apiErrorRate30d: number | null; averageApiLatencyMs30d: number | null; applicationErrors30d: number };
  developers: { activeDevelopers30d: number; activeApiKeys30d: number; verifiedIntegrations: number; apiRequests30d: number };
  research: { publishedWorks: number; reproducibleWorks: number; collaborationsActiveOrCompleted: number };
  community: { publishedProjects: number; acceptedContributions30d: number; activeContributors30d: number };
  ventures: { supportedOrPartnered: number; supportedStartups: number; successfulPartnerships: number; active: number; completed: number };
  business: { revenueByCurrency30d: Record<string, number>; retainedSubscriptions30d: number; cancellations30d: number; customerSatisfactionAverage30d: number | null; customerSatisfactionResponses30d: number; supportResolutionEvents30d: number };
  dataNote: string;
};

function Metric({ label, value, detail }: { label: string; value: string | number; detail: string }) {
  return <article className="rounded-2xl border border-white/10 bg-white/[.035] p-5"><p className="text-xs text-slate-400">{label}</p><p className="mt-3 text-3xl font-semibold tracking-tight text-white">{value}</p><p className="mt-2 text-xs leading-5 text-slate-500">{detail}</p></article>;
}

export default function CompanyMetricsPage() {
  const [data, setData] = useState<Metrics | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  async function load() {
    setLoading(true); setError('');
    try {
      const response = await fetch('/api/company/metrics', { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Metrics could not be loaded.');
      setData(result);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Metrics could not be loaded.');
    } finally { setLoading(false); }
  }
  useEffect(() => {
    let active = true;
    fetch('/api/company/metrics', { cache: 'no-store' }).then(async response => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Metrics could not be loaded.');
      if (active) setData(result);
    }).catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : 'Metrics could not be loaded.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  return <main className="min-h-screen bg-[var(--bg)] px-5 py-12 text-white sm:px-8 lg:px-12">
    <div className="mx-auto max-w-7xl">
      <Link href="/" className="inline-flex items-center gap-2 text-xs text-slate-400 hover:text-white"><ArrowLeft size={14}/> Braverton home</Link>
      <div className="mt-8 flex flex-wrap items-end justify-between gap-4"><div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-cyan-200">Company operations</p><h1 className="mt-3 text-4xl font-semibold tracking-tight">Ecosystem performance</h1><p className="mt-3 text-sm text-slate-400">Recorded platform activity over the last 30 days, alongside published research and venture records.</p></div><Link href="/company/reviews" className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-sm font-semibold">Review division submissions</Link><button onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-sm font-semibold disabled:opacity-50"><RefreshCw size={14} className={loading ? 'animate-spin' : ''}/> Refresh data</button></div>
      {loading && <p className="mt-10 text-sm text-slate-400">Loading verified platform metrics…</p>}
      {error && <div role="alert" className="mt-8 rounded-xl border border-amber-300/20 bg-amber-300/[.06] p-4 text-sm text-amber-100">{error}</div>}
      {data && <div className="mt-10 space-y-10">
        <section><h2 className="mb-4 text-lg font-semibold">Academy learning outcomes</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><Metric label="Active learners" value={data.academy.activeLearners30d} detail="Unique enrolled learners in 30 days"/><Metric label="Course enrolments" value={data.academy.enrollments30d} detail="New course enrolments in 30 days"/><Metric label="Completed lessons" value={data.academy.completedLessons30d} detail="Lessons marked complete in 30 days"/><Metric label="Assessment attempts" value={data.academy.assessmentAttempts30d} detail="Graded submissions in 30 days"/><Metric label="Assessment pass rate" value={data.academy.assessmentPassRate30d === null ? 'Not measured' : `${data.academy.assessmentPassRate30d}%`} detail="Passed attempts divided by all attempts"/><Metric label="Certificates issued" value={data.academy.certificatesIssued30d} detail="Valid certificates issued in 30 days"/></div></section>
        <section><h2 className="mb-4 text-lg font-semibold">AI usage and reliability</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><Metric label="AI requests" value={data.ai.requests30d.toLocaleString()} detail="Recorded AI usage events in 30 days"/><Metric label="AI active users" value={data.ai.activeUsers30d} detail="Distinct users with AI usage events"/><Metric label="Tokens processed" value={data.ai.tokens30d.toLocaleString()} detail="Prompt and completion tokens recorded"/><Metric label="Credits consumed" value={data.ai.creditsConsumed30d.toLocaleString()} detail="Platform credits recorded"/><Metric label="API error rate" value={data.reliability.apiErrorRate30d === null ? 'Not measured' : `${data.reliability.apiErrorRate30d}%`} detail="HTTP responses with status 400 or higher"/><Metric label="Average API latency" value={data.reliability.averageApiLatencyMs30d === null ? 'Not measured' : `${data.reliability.averageApiLatencyMs30d} ms`} detail="Mean recorded API request latency"/><Metric label="Application errors" value={data.reliability.applicationErrors30d} detail="Recorded error events in 30 days"/></div></section>
        <section><h2 className="mb-4 text-lg font-semibold">Developers and integrations</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><Metric label="Active developers" value={data.developers.activeDevelopers30d} detail="Distinct API users with requests in 30 days"/><Metric label="API requests" value={data.developers.apiRequests30d.toLocaleString()} detail="Recorded requests in 30 days"/><Metric label="Active API keys" value={data.developers.activeApiKeys30d} detail="Non-revoked keys used in 30 days"/><Metric label="Verified integrations" value={data.developers.verifiedIntegrations} detail="Integrations with verified status"/></div></section>
        <section><h2 className="mb-4 text-lg font-semibold">Research and community</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><Metric label="Published research" value={data.research.publishedWorks} detail="Publications marked published"/><Metric label="Reproducible work" value={data.research.reproducibleWorks} detail="Publications with both artifacts and methodology links"/><Metric label="Published projects" value={data.community.publishedProjects} detail="Projects shared with the community"/><Metric label="Accepted contributions" value={data.community.acceptedContributions30d} detail="Accepted contributions in 30 days"/><Metric label="Active contributors" value={data.community.activeContributors30d} detail="Distinct contributors in 30 days"/><Metric label="Research collaborations" value={data.research.collaborationsActiveOrCompleted} detail="Active or completed collaboration records"/></div></section>
        <section><h2 className="mb-4 text-lg font-semibold">Ventures and partnerships</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><Metric label="Supported ventures / partnerships" value={data.ventures.supportedOrPartnered} detail="Active and completed relationship records"/><Metric label="Supported startups" value={data.ventures.supportedStartups} detail="Startup support relationships"/><Metric label="Successful partnerships" value={data.ventures.successfulPartnerships} detail="Partnership records marked completed"/><Metric label="Active relationships" value={data.ventures.active} detail="Currently active records"/><Metric label="Completed relationships" value={data.ventures.completed} detail="Completed records"/></div></section>
        <section><h2 className="mb-4 text-lg font-semibold">Business health</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><Metric label="Revenue by currency" value={Object.keys(data.business.revenueByCurrency30d).length ? Object.entries(data.business.revenueByCurrency30d).map(([currency,value]) => `${currency} ${value.toLocaleString()}`).join(' · ') : 'No recorded events'} detail="Verified successful payments in 30 days"/><Metric label="Retained subscriptions" value={data.business.retainedSubscriptions30d} detail="Active subscriptions older than 30 days"/><Metric label="Cancellations" value={data.business.cancellations30d} detail="Subscriptions cancelled in 30 days"/><Metric label="Customer satisfaction" value={data.business.customerSatisfactionAverage30d ?? 'Not measured'} detail={`${data.business.customerSatisfactionResponses30d} recorded responses · scale defined by event instrumentation`}/></div></section>
        <p className="max-w-4xl text-xs leading-6 text-slate-500">{data.dataNote} Retention and satisfaction are event-based indicators; they are not substitutes for cohort retention analysis or a validated survey methodology.</p>
      </div>}
    </div>
  </main>;
}
