"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { createBrowserClient } from '@supabase/ssr';
import { Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, Bot, CreditCard, Globe2, RefreshCw, ShieldCheck, Wallet, Workflow, type LucideIcon } from 'lucide-react';

type Overview = {
  metrics: Record<string, number | null>;
  operations: Record<string, number | null>;
  growth: Record<string, number | null>;
  retention: Record<string, number | null>;
  revenue: { byCurrency: Array<{ currency: string; amount: number; transactions: number }>; sourcesAvailable: number };
  generatedAt: string;
};
type Spend = {
  policy: { monthly_budget_usd: number | null; daily_budget_usd: number | null; per_request_budget_usd: number | null; warning_threshold_pct: number; enabled: boolean } | null;
  pricing: { activeModels: number; models: Array<{ provider: string; model: string }> };
  usage: { monthUsd: number; dayUsd: number; reservedUsd: number };
  events: Array<{ event_type: string; reason: string | null; created_at: string }>;
  generatedAt: string;
};

function Metric({ label, value, icon: Icon, detail }: { label: string; value: number | string | null | undefined; icon: LucideIcon; detail?: string }) {
  return <div className="rounded-2xl border border-white/10 bg-white/[.035] p-4">
    <div className="flex items-center justify-between gap-2 text-zinc-400"><span className="text-xs">{label}</span><Icon size={16}/></div>
    <strong className="mt-2 block text-2xl font-bold tabular-nums">{value == null ? '—' : typeof value === 'number' ? value.toLocaleString('en-US') : value}</strong>
    {detail && <p className="mt-1 text-xs text-zinc-500">{detail}</p>}
  </div>;
}

export function FounderCommandCentre() {
  const client = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    return url && key ? createBrowserClient(url, key) : null;
  }, []);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [spend, setSpend] = useState<Spend | null>(null);
  const [error, setError] = useState('');
  const [spendError, setSpendError] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [monthly, setMonthly] = useState('');
  const [daily, setDaily] = useState('');
  const [perRequest, setPerRequest] = useState('');
  const [warning, setWarning] = useState('80');
  const [enabled, setEnabled] = useState(false);

  const load = useCallback(async () => {
    setError('');
    if (!client) { setError('Founder dashboard authentication is unavailable.'); return; }
    const { data: { session } } = await client.auth.getSession();
    if (!session) { setError('Sign in again to access the Founder Command Centre.'); return; }
    const headers = { Authorization: 'Bearer ' + session.access_token };
    const [overviewResponse, spendResponse] = await Promise.all([
      fetch('/api/admin/founder/overview', { headers, cache: 'no-store' }),
      fetch('/api/admin/spend-controls', { headers, cache: 'no-store' }),
    ]);
    const [overviewJson, spendJson] = await Promise.all([
      overviewResponse.json().catch(() => null),
      spendResponse.json().catch(() => null),
    ]);
    if (overviewResponse.ok) {
      setOverview(overviewJson);
    } else {
      setError(overviewJson?.error || 'Company overview could not be loaded.');
    }
    if (!spendResponse.ok) {
      setSpendError(spendJson?.error || 'Spending controls could not be loaded.');
      setSpend(null);
      return;
    }
    setSpendError('');
    setSpend(spendJson);
    const policy = spendJson.policy;
    setMonthly(policy?.monthly_budget_usd == null ? '' : String(policy.monthly_budget_usd));
    setDaily(policy?.daily_budget_usd == null ? '' : String(policy.daily_budget_usd));
    setPerRequest(policy?.per_request_budget_usd == null ? '' : String(policy.per_request_budget_usd));
    setWarning(String(policy?.warning_threshold_pct ?? 80));
    setEnabled(Boolean(policy?.enabled));
  }, [client]);

  useEffect(() => { void Promise.resolve().then(() => load()).catch(e => setError(e instanceof Error ? e.message : 'Founder dashboard could not be loaded.')); }, [load]);

  async function saveSpendControls(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    setError('');
    try {
      if (!client) throw new Error('Founder dashboard authentication is unavailable.');
      const { data: { session } } = await client.auth.getSession();
      if (!session) throw new Error('Sign in again.');
      const response = await fetch('/api/admin/spend-controls', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          monthlyBudgetUsd: Number(monthly),
          dailyBudgetUsd: Number(daily),
          perRequestBudgetUsd: Number(perRequest),
          warningThresholdPct: Number(warning),
          enabled,
        }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error || 'Spending controls could not be saved.');
      setMessage(enabled ? 'Hard spending limits are active.' : 'Spending limits are saved but not active.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Spending controls could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  const m = overview?.metrics;
  const o = overview?.operations;
  const money = (value: number | undefined) => value == null ? '—' : '$' + value.toFixed(2);
  return <section className="mt-8 rounded-3xl border border-white/10 bg-zinc-950/90 p-4 sm:p-6" aria-labelledby="founder-command-title">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="text-xs font-bold uppercase tracking-[.18em] text-emerald-300">Braverton · Founder workspace</p>
        <h2 id="founder-command-title" className="text-2xl font-black sm:text-3xl">Founder Command Centre</h2>
        <p className="mt-1 text-sm text-zinc-400">Live company records, operational exceptions and spending authority.</p>
      </div>
      <button onClick={() => void load().catch(e => setError(e instanceof Error ? e.message : 'Refresh failed.'))} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/10 px-4 text-sm"><RefreshCw size={15}/> Refresh</button>
    </div>
    {error && <p role="alert" className="mt-4 rounded-xl border border-red-400/30 bg-red-950/30 p-3 text-sm text-red-200">{error}</p>}
    {overview && <div className="mt-5 grid grid-cols-2 gap-2 lg:grid-cols-4">
      <Metric label="Customers" value={m?.customers} icon={Globe2}/>
      <Metric label="Active subscriptions" value={m?.activeSubscriptions} icon={CreditCard}/>
      <Metric label="Developer API plans" value={m?.apiSubscriptions} icon={Bot}/>
      <Metric label="Active API keys" value={m?.activeApiKeys} icon={ShieldCheck}/>
      <Metric label="AI requests · 30 days" value={m?.aiRequests30d} icon={Activity}/>
      <Metric label="New business leads · 30 days" value={m?.newLeads30d} icon={ArrowUpRight}/>
      <Metric label="Active marketplace products" value={m?.activeMarketplaceProducts} icon={Wallet}/>
      <Metric label="Products awaiting review" value={m?.pendingMarketplaceProducts} icon={AlertTriangle}/>
      <Metric label="Marketplace orders" value={m?.marketplaceOrders} icon={ArrowDownRight}/>
    </div>}
    <div className="mt-5 flex flex-wrap gap-2">
      <a href="/admin/store" className="rounded-xl border border-white/10 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/[.06]">Marketplace operations</a>
      <a href="/developers" className="rounded-xl border border-white/10 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/[.06]">Developer API</a>
      <a href="/agents" className="rounded-xl border border-white/10 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/[.06]">AI agents</a>
      <a href="/store" className="rounded-xl border border-white/10 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/[.06]">Marketplace</a>
    </div>
    {overview && <div className="mt-5 rounded-2xl border border-white/10 p-4">
      <h3 className="font-bold">Verified revenue · This month</h3>
      <p className="mt-1 text-xs text-zinc-400">Core subscriptions, developer API payments and paid marketplace orders, grouped by transaction currency.</p>
      <div className="mt-3 flex flex-wrap gap-3">
        {overview.revenue.byCurrency.length ? overview.revenue.byCurrency.map(item => <div key={item.currency} className="rounded-xl bg-white/[.04] px-4 py-3">
          <p className="text-xs text-zinc-400">{item.currency} · {item.transactions} transactions</p>
          <strong className="mt-1 block text-xl tabular-nums">{new Intl.NumberFormat('en-US', { style: 'currency', currency: item.currency, maximumFractionDigits: 2 }).format(item.amount)}</strong>
        </div>) : <p className="text-sm text-zinc-400">No verified revenue transactions are recorded for this month.</p>}
      </div>
    </div>}
    {overview && <div className="mt-5 grid gap-3 lg:grid-cols-2">
      <div className="rounded-2xl border border-white/10 p-4">
        <h3 className="font-bold">Customer acquisition</h3>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Metric label="Approved affiliates" value={overview.growth.activeAffiliates} icon={Globe2}/>
          <Metric label="Affiliate clicks · 30 days" value={overview.growth.affiliateClicks30d} icon={ArrowUpRight}/>
          <Metric label="Affiliate commissions · 30 days" value={overview.growth.affiliateCommissions30d} icon={Wallet}/>
          <Metric label="New business leads · 30 days" value={m?.newLeads30d} icon={Activity}/>
        </div>
      </div>
      <div className="rounded-2xl border border-white/10 p-4">
        <h3 className="font-bold">Customer retention</h3>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Metric label="Incomplete onboarding" value={overview.retention.onboardingIncomplete} icon={Activity}/>
          <Metric label="Plans expiring · 7 days" value={overview.retention.expiringSubscriptions7d} icon={CreditCard}/>
          <Metric label="Expired plans · 30 days" value={overview.retention.expiredSubscriptions30d} icon={ArrowDownRight}/>
          <Metric label="Renewal reminders sent · 30 days" value={overview.retention.remindersSent30d} icon={RefreshCw}/>
        </div>
      </div>
    </div>}
    {overview && <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Metric label="Pending agent approvals" value={o?.pendingAgentApprovals} icon={AlertTriangle}/>
      <Metric label="Pending tool approvals" value={o?.pendingToolApprovals} icon={AlertTriangle}/>
      <Metric label="Failed agent jobs · 7 days" value={o?.failedAgentJobs} icon={AlertTriangle}/>
      <Metric label="Failed workflows · 7 days" value={o?.failedWorkflowJobs} icon={Workflow}/>
    </div>}
    <div className="mt-6 rounded-2xl border border-white/10 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h3 className="font-bold">Company AI spending controls</h3><p className="text-xs text-zinc-400">Hard USD caps apply before AI execution; reservations are reconciled against measured usage.</p></div>
        <span className={'rounded-full px-3 py-1 text-xs font-bold ' + (spend?.policy?.enabled ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-200')}>{spend?.policy?.enabled ? 'ACTIVE' : 'NOT ACTIVE'}</span>
      </div>
      {spendError && <p role="status" className="mt-3 rounded-xl border border-amber-300/20 bg-amber-950/20 p-3 text-xs text-amber-100">{spendError}</p>}
      {spend && <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Metric label="Month-to-date AI spend" value={money(spend.usage.monthUsd)} icon={Wallet}/>
        <Metric label="Today's AI spend" value={money(spend.usage.dayUsd)} icon={Activity}/>
        <Metric label="Reserved spend" value={money(spend.usage.reservedUsd)} icon={CreditCard}/>
        <Metric label="Verified model prices" value={spend.pricing.activeModels} icon={ShieldCheck}/>
      </div>}
      <form onSubmit={saveSpendControls} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs text-zinc-400">Monthly cap · USD<input required type="number" min="0.01" step="0.01" value={monthly} onChange={e => setMonthly(e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-white/10 bg-zinc-900 px-3 text-sm text-white"/></label>
        <label className="text-xs text-zinc-400">Daily cap · USD<input required type="number" min="0.01" step="0.01" value={daily} onChange={e => setDaily(e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-white/10 bg-zinc-900 px-3 text-sm text-white"/></label>
        <label className="text-xs text-zinc-400">Per-request cap · USD<input required type="number" min="0.01" step="0.01" value={perRequest} onChange={e => setPerRequest(e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-white/10 bg-zinc-900 px-3 text-sm text-white"/></label>
        <label className="text-xs text-zinc-400">Warning threshold %<select value={warning} onChange={e => setWarning(e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-white/10 bg-zinc-900 px-3 text-sm text-white"><option value="50">50%</option><option value="60">60%</option><option value="70">70%</option><option value="80">80%</option><option value="90">90%</option><option value="95">95%</option></select></label>
        <label className="flex items-center gap-2 text-sm text-zinc-300 sm:col-span-2"><input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)}/> Enable hard spending limits (blocks paid AI when a cap is reached)</label>
        <button disabled={saving} className="min-h-11 rounded-xl bg-emerald-400 px-4 font-bold text-zinc-950 disabled:opacity-50 sm:col-span-2">{saving ? 'Saving…' : 'Save spending controls'}</button>
      </form>
      {spend && spend.pricing.activeModels === 0 && <p className="mt-3 rounded-xl border border-amber-300/20 bg-amber-950/20 p-3 text-xs text-amber-100">No verified model prices are recorded. Configure verified prices in the AI Intelligence section before enabling hard limits. No model cost is guessed.</p>}
      {message && <p className="mt-3 text-sm text-emerald-300" role="status">{message}</p>}
      {spend?.events?.length ? <div className="mt-4"><h4 className="mb-2 text-sm font-semibold">Recent spend-control events</h4><div className="space-y-2">{spend.events.slice(0,6).map((event,index)=><div key={index} className="rounded-lg bg-white/[.035] p-2 text-xs"><b>{event.event_type}</b> · {event.reason || 'Recorded'} · {new Date(event.created_at).toLocaleString()}</div>)}</div></div> : null}
      <p className="mt-3 text-xs text-zinc-500">Model prices are configured under <a href="#ai-intelligence" className="text-emerald-300 underline">AI Intelligence</a>. The hard stop is enforced server-side and cannot be overridden by an AI agent.</p>
    </div>
    <p className="mt-4 text-right text-xs text-zinc-500">Last updated: {overview?.generatedAt ? new Date(overview.generatedAt).toLocaleString() : '—'}</p>
  </section>;
}
