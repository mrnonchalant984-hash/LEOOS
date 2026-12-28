"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createBrowserClient } from "@supabase/ssr";
import { ArrowRight, Check, ShieldCheck } from "lucide-react";
import {
  BILLING_PERIODS,
  formatNairaKobo,
  getPlanPrice,
  freePlan,
  planConfig,
  PUBLIC_PAID_PLAN_KEYS,
  publicPlanToInternal,
  type BillingPeriod,
  type PublicPaidPlanKey,
} from "@/lib/pricing";

const featureLabels: Record<string, string> = {
  chat: "Bram AI workspace",
  "file-review": "Project file review",
  "image-generation": "Image generation",
  "code-review": "Code review",
  "website-builder": "Website builder",
  "web-app-builder": "Web app builder",
  "saas-builder": "SaaS builder",
  voice: "Voice interaction",
  "agent-access": "AI agent access",
  "browser-automation": "Browser automation",
  "advertising-studio": "Advertising Studio",
  "team-projects": "Shared team projects",
  "team-roles": "Role-based access",
  "white-label-hosting": "White-label hosting (no Braverton badge)",
};

const periodLabels: Record<BillingPeriod, string> = {
  monthly: "Monthly",
  quarterly: "Quarterly",
  yearly: "Yearly",
};

const USD_PER_NGN = 0.00071766;
const USD_RATE_DATE = "27 Dec 2026";

const periodMonths: Record<BillingPeriod, number> = {
  monthly: 1,
  quarterly: 3,
  yearly: 12,
};

export default function Pricing() {
  const router = useRouter();
  const [period, setPeriod] = useState<BillingPeriod>("monthly");
  const [currency, setCurrency] = useState<"NGN" | "USD">("NGN");
  const formatAmount = (amountKobo: number) => currency === "NGN"
    ? formatNairaKobo(amountKobo)
    : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format((amountKobo / 100) * USD_PER_NGN);
  const [authenticated, setAuthenticated] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [loading, setLoading] = useState<PublicPaidPlanKey | "free" | "">("");
  const [purchaseError, setPurchaseError] = useState("");
  const [studentLoading, setStudentLoading] = useState(false);
  const [studentMessage, setStudentMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/auth/me", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Account state could not be checked.");
        return response.json();
      })
      .then((data) => setAuthenticated(data.authenticated === true))
      .catch(() => {
        if (!controller.signal.aborted) setAuthenticated(false);
      })
      .finally(() => {
        if (!controller.signal.aborted) setAuthChecked(true);
      });

    return () => controller.abort();
  }, []);

  async function pay(plan: PublicPaidPlanKey) {
    setLoading(plan);
    setPurchaseError("");
    try {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!supabaseUrl || !supabaseAnonKey) {
        throw new Error("Authentication is not configured. Please contact support.");
      }
      const supabase = createBrowserClient(supabaseUrl, supabaseAnonKey);
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      if (!data.session) {
        router.push(`/auth?next=${encodeURIComponent("/pricing")}`);
        return;
      }
      const response = await fetch("/api/payment/initialize", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data.session.access_token}`,
        },
        body: JSON.stringify({ plan, billing_period: period }),
      });
      const result = await response.json().catch(() => ({}));
      if (response.status === 401) {
        router.push(`/auth?next=${encodeURIComponent("/pricing")}`);
        return;
      }
      if (!response.ok || typeof result.authorization_url !== "string") {
        throw new Error(result.error || "Payment could not be started. Please try again.");
      }
      window.location.assign(result.authorization_url);
    } catch (error) {
      setPurchaseError(error instanceof Error
        ? error.message
        : "Payment could not be started. Please try again.");
    } finally {
      setLoading("");
    }
  }

  async function verifyStudent() {
    setStudentLoading(true);
    setStudentMessage("");
    try {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!supabaseUrl || !supabaseAnonKey) throw new Error("Your account session could not be checked.");
      const supabase = createBrowserClient(supabaseUrl, supabaseAnonKey);
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      if (!data.session) {
        router.push(`/auth?next=${encodeURIComponent("/pricing")}`);
        return;
      }
      const response = await fetch("/api/student-verification/start", {
        method: "POST",
        headers: { Authorization: `Bearer ${data.session.access_token}` },
        cache: "no-store",
      });
      const result = await response.json().catch(() => ({}));
      if (response.status === 401) {
        router.push(`/auth?next=${encodeURIComponent("/pricing")}`);
        return;
      }
      if (!response.ok || typeof result.link !== "string") {
        throw new Error(result.error || "University verification could not be started.");
      }
      window.location.assign(result.link);
    } catch (error) {
      setStudentMessage(error instanceof Error ? error.message : "University verification could not be started.");
    } finally {
      setStudentLoading(false);
    }
  }

  const displayedPeriod = period === "monthly"
    ? "Billed monthly"
    : period === "quarterly" ? "Billed every 3 months" : "Billed yearly";

  return (
    <main className="pricing-page mx-auto max-w-7xl px-4 py-14 sm:py-20">
      <header className="mx-auto max-w-3xl text-center">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-zinc-400">
          Braverton plans <span aria-hidden="true">·</span> prepaid, transparent pricing
        </p>
        <h1 className="mt-5 text-4xl font-black tracking-tight sm:text-6xl">
          Build at your pace.
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-zinc-300 sm:text-lg">
          Every plan includes Bram’s core capabilities. Choose the project capacity and monthly allowances that fit your work. Plans are prepaid for the selected period and do not automatically renew.
        </p>
        <div className="mt-6 inline-flex items-center gap-2 text-sm text-zinc-400">
          <ShieldCheck aria-hidden="true" size={16} />
          Secure checkout with Paystack. One payment covers the selected period; access follows verified payment.
        </div>

        <div className="mx-auto mt-8 flex w-full max-w-2xl flex-col items-center justify-center gap-3 sm:flex-row">
        <div
          className="pricing-toggle inline-flex w-full max-w-md rounded-xl border border-white/10 bg-white/[.03] p-1"
          role="group"
          aria-label="Billing period"
        >
          {BILLING_PERIODS.map((billingPeriod) => (
            <button
              key={billingPeriod}
              type="button"
              onClick={() => setPeriod(billingPeriod)}
              aria-pressed={period === billingPeriod}
              className={`min-h-11 flex-1 rounded-lg px-3 text-sm font-semibold capitalize transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                period === billingPeriod
                  ? "active"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              {periodLabels[billingPeriod]}
            </button>
          ))}
        </div>
        <div className="inline-flex shrink-0 rounded-xl border border-white/10 bg-white/[.03] p-1" role="group" aria-label="Display currency">
          {(["NGN", "USD"] as const).map((value) => (
            <button key={value} type="button" onClick={() => setCurrency(value)} aria-pressed={currency === value}
              className={`min-h-11 rounded-lg px-4 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${currency === value ? "active" : "text-zinc-400 hover:text-white"}`}>
              {value === "NGN" ? "₦ NGN" : "$ USD"}
            </button>
          ))}
        </div>
        </div>
        <p className="mt-3 text-xs text-zinc-500" aria-live="polite">
          {displayedPeriod}. The full selected-period amount is charged at checkout. {currency === "USD" ? `USD prices are indicative at ₦1 = ${USD_PER_NGN}; reference rate dated ${USD_RATE_DATE}. Paystack checkout remains in NGN.` : "Checkout is in NGN via Paystack."}
        </p>
      </header>

      {purchaseError && (
        <p className="mx-auto mt-6 max-w-2xl text-center text-sm text-red-300" role="alert">
          {purchaseError}
        </p>
      )}

      <div className="pricing-grid mx-auto mt-9 grid max-w-6xl gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <article className="pricing-card flex flex-col rounded-2xl border p-6 sm:p-7">
          <div className="pricing-card-top flex items-center justify-between gap-3"><span>START FREE</span><span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-bold text-emerald-200">No payment required</span></div>
          <h2 className="mt-3 text-2xl font-bold tracking-tight">{freePlan.name}</h2>
          <p className="mt-2 min-h-14 text-sm leading-6 text-zinc-400">{freePlan.description}</p>
          <p className="mt-2 text-xs leading-5 text-zinc-500">Start building with Bram at no cost. Your first successful production deployment starts a 90-day Braverton hosting trial; afterward, renew hosting for ₦5,000/month or host externally. No automatic charges.</p>
          <div className="mt-6"><p className="text-4xl font-black tracking-tight text-white">{formatAmount(0)}</p><p className="mt-2 text-sm text-zinc-400">Free forever</p></div>
          <div className="mt-5 grid grid-cols-2 gap-2 border-y border-white/10 py-4 text-center sm:grid-cols-5">
            <div><p className="text-lg font-bold text-white">{freePlan.limits.dailyMessages.toLocaleString()}</p><p className="mt-1 text-[11px] text-zinc-500">Bram AI msgs / day</p></div>
            <div><p className="text-lg font-bold text-white">{freePlan.limits.maxProjects}</p><p className="mt-1 text-[11px] text-zinc-500">Projects</p></div>
            <div><p className="text-lg font-bold text-white">{freePlan.limits.monthlyBuilds}</p><p className="mt-1 text-[11px] text-zinc-500">Builds / mo</p></div>
            <div><p className="text-lg font-bold text-white">{freePlan.limits.monthlyImageCredits}</p><p className="mt-1 text-[11px] text-zinc-500">Image credits / mo</p></div>
            <div><p className="text-lg font-bold text-white">{freePlan.limits.seats}</p><p className="mt-1 text-[11px] text-zinc-500">Seats</p></div>
          </div>
          <ul className="mt-5 grid flex-1 content-start gap-3 text-sm text-zinc-300">
            <li className="flex items-start gap-2.5"><Check aria-hidden="true" size={16} className="mt-0.5 shrink-0 text-zinc-100"/><span>{freePlan.limits.dailyMessages.toLocaleString()} Bram AI messages / day</span></li>
            <li className="flex items-start gap-2.5"><Check aria-hidden="true" size={16} className="mt-0.5 shrink-0 text-zinc-100"/><span>{freePlan.limits.maxProjects} projects</span></li>
            {freePlan.features.filter((feature) => feature !== "chat").map((feature) => <li key={feature} className="flex items-start gap-2.5"><Check aria-hidden="true" size={16} className="mt-0.5 shrink-0 text-zinc-100"/><span>{featureLabels[feature] || feature}</span></li>)}
          </ul>
          <Link href="/auth?next=%2Fdashboard" className="mt-7 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-white/20 px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-white/[.06]">Create free account <ArrowRight aria-hidden="true" size={16}/></Link>
          <p className="mt-3 text-center text-xs text-zinc-500">No card required to get started.</p>
        </article>
        {PUBLIC_PAID_PLAN_KEYS.map((publicKey) => {
          const plan = planConfig[publicPlanToInternal[publicKey]];
          // Render from the shared, version-controlled pricing source. Public pricing never
          // depends on an API request, session, or provider being available.
          const amount = getPlanPrice(publicPlanToInternal[publicKey], period);
          const monthlyAmount = getPlanPrice(publicPlanToInternal[publicKey], "monthly");
          const priceAvailable = Number.isSafeInteger(amount) && amount > 0;
          const expectedTotal = monthlyAmount * periodMonths[period];
          const savings = expectedTotal !== null && priceAvailable
            ? expectedTotal - amount
            : 0;
          const savingsPercent = savings > 0 && expectedTotal
            ? Math.round((savings / expectedTotal) * 100)
            : 0;
          const recommended = publicKey === "pro";

          return (
            <article
              key={publicKey}
              className={`pricing-card flex flex-col rounded-2xl border p-6 sm:p-7 ${
                recommended ? "featured" : ""
              }`}
            >
              <div className="pricing-card-top flex items-center justify-between gap-3">
                <span>{recommended ? "RECOMMENDED" : "BRAVERTON PLAN"}</span>
                {savingsPercent > 0 && (
                  <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-bold tracking-normal text-emerald-200">
                    Save {savingsPercent}%
                  </span>
                )}
              </div>
              <h2 className="mt-3 text-2xl font-bold tracking-tight">{plan.name}</h2>
              <p className="mt-2 min-h-14 text-sm leading-6 text-zinc-400">{plan.description}</p>
              <p className="mt-2 text-xs leading-5 text-zinc-500">
                {publicKey === "standard"
                  ? "Includes 90 days of free Braverton hosting. Afterward, export/host externally for free or continue Braverton hosting for ₦5,000/mo."
                  : "Hosting is included while this paid plan is active."}
              </p>

              <div className="mt-6">
                <p className="text-4xl font-black tracking-tight text-white">
                  {priceAvailable ? formatAmount(amount) : "Price unavailable"}
                </p>
                <p className="mt-2 text-sm text-zinc-400">
                  {period === "monthly" ? "for 1 month" : `total for ${periodMonths[period]} months`}
                </p>
                <p className="mt-1 text-xs text-zinc-500">{displayedPeriod}</p>
                <p className="mt-2 text-xs text-zinc-400">Effective monthly: {formatAmount(Math.round(amount / periodMonths[period]))}</p>
                {period !== "monthly" && <p className="mt-2 text-xs font-medium text-emerald-200">Pay {formatAmount(amount)} instead of {formatAmount(expectedTotal)} · save {formatAmount(savings)}.</p>}
              </div>

              <div className="mt-5 grid grid-cols-2 gap-2 border-y border-white/10 py-4 text-center sm:grid-cols-5">
                <div>
                  <p className="text-lg font-bold text-white">{plan.limits.monthlyMessages.toLocaleString()}</p>
                  <p className="mt-1 text-[11px] text-zinc-500">Bram AI msgs / mo</p>
                  {publicKey === "team" && <p className="mt-1 text-[10px] text-zinc-500">Shared across 5 seats</p>}
                </div>
                <div>
                  <p className="text-lg font-bold text-white">{plan.limits.maxProjects}</p>
                  <p className="mt-1 text-[11px] text-zinc-500">Projects</p>
                </div>
                <div>
                  <p className="text-lg font-bold text-white">{plan.limits.monthlyBuilds}</p>
                  <p className="mt-1 text-[11px] text-zinc-500">Builds / mo</p>
                </div>
                <div>
                  <p className="text-lg font-bold text-white">{plan.limits.monthlyImageCredits}</p>
                  <p className="mt-1 text-[11px] text-zinc-500">Image credits / mo</p>
                </div>
                <div>
                  <p className="text-lg font-bold text-white">{plan.limits.seats}</p>
                  <p className="mt-1 text-[11px] text-zinc-500">Seats</p>
                </div>
              </div>

              <ul className="mt-5 grid flex-1 content-start gap-3 text-sm text-zinc-300">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2.5">
                    <Check aria-hidden="true" size={16} className="mt-0.5 shrink-0 text-zinc-100" />
                    <span>{featureLabels[feature] || feature}</span>
                  </li>
                ))}
                
              </ul>

              <button
                type="button"
                disabled={!priceAvailable || !!loading || !authChecked}
                onClick={() => void pay(publicKey)}
                className="mt-7 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-bold text-black transition-colors hover:bg-zinc-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading === publicKey
                  ? "Opening secure checkout…"
                  : authChecked && !authenticated
                    ? `Sign in to choose ${plan.name}`
                    : `Choose ${plan.name}`}
                {loading !== publicKey && <ArrowRight aria-hidden="true" size={16} />}
              </button>
              <p className="mt-3 text-center text-xs text-zinc-500">
                {authChecked && !authenticated
                  ? "You’ll sign in before checkout."
                  : "Payment is verified before plan access is updated."}
              </p>
            </article>
          );
        })}
      </div>

      <section className="mx-auto mt-8 max-w-6xl rounded-2xl border border-sky-400/20 bg-sky-400/[.04] p-5 sm:flex sm:items-center sm:justify-between sm:gap-8 sm:p-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.16em] text-sky-200">University student discount</p>
          <h2 className="mt-2 text-xl font-bold text-white">Get 40% off Standard or Pro</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-300">
            Verify through Studid using your university’s sign-in. The discount is available once per Braverton account after Studid confirms your institution and student affiliation. Institution availability depends on Studid’s supported network.
          </p>
          {studentMessage && <p className="mt-3 text-sm text-sky-100" role="status" aria-live="polite">{studentMessage}</p>}
        </div>
        <button
          type="button"
          onClick={() => void verifyStudent()}
          disabled={studentLoading}
          className="mt-5 inline-flex min-h-12 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-sky-200/30 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-sky-200/10 disabled:cursor-not-allowed disabled:opacity-50 sm:mt-0 sm:w-auto"
        >
          {studentLoading ? "Opening university verification…" : "Verify with your university"}
        </button>
      </section>

      <div className="mx-auto mt-7 flex max-w-6xl flex-col gap-4 rounded-2xl border border-white/10 bg-white/[.02] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <p className="text-sm font-semibold text-white">Developer API billing is separate</p>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-zinc-400">
            These prices cover Bram AI and project-building subscriptions. API keys and API usage are managed separately.
          </p>
        </div>
        <Link
          href="/developers/pricing"
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-white/15 px-4 py-2 text-sm font-semibold text-white hover:bg-white/[.06] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          Developer API plans <ArrowRight aria-hidden="true" size={15} />
        </Link>
      </div>

      <section className="mx-auto mt-10 max-w-6xl">
        <h2 className="text-2xl font-bold text-white">Compare plans</h2>
        <p className="mt-2 text-sm text-zinc-400">See the full prepaid cost for each billing period, included monthly capacity and feature access.</p>
        <div className="mt-4 overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full min-w-[1480px] text-left text-sm">
            <thead className="bg-white/[.04] text-zinc-300"><tr>{["Plan","Monthly","Quarterly total","Yearly total","Bram AI allowance","Projects","Builds / mo","Images / mo","File review","Code review","Website builder","Web app builder","SaaS builder","AI agents","Voice","Hosting","White-label hosting","Shared team projects","Team roles","Seats"].map(x=><th key={x} className="px-4 py-3 font-semibold">{x}</th>)}</tr></thead>
            <tbody>
              <tr className="border-t border-white/10">
                <td className="px-4 py-3 font-semibold">Free</td><td className="px-4 py-3">{formatAmount(0)}</td><td className="px-4 py-3">—</td><td className="px-4 py-3">—</td>
                <td className="px-4 py-3">{freePlan.limits.dailyMessages.toLocaleString()} / day</td><td className="px-4 py-3">{freePlan.limits.maxProjects}</td><td className="px-4 py-3">{freePlan.limits.monthlyBuilds}</td><td className="px-4 py-3">{freePlan.limits.monthlyImageCredits}</td><td className="px-4 py-3">{freePlan.features.includes("file-review") ? "Included" : "—"}</td><td className="px-4 py-3">{freePlan.features.includes("code-review") ? "Included" : "—"}</td><td className="px-4 py-3">{freePlan.features.includes("website-builder") ? "Included" : "—"}</td><td className="px-4 py-3">{freePlan.features.includes("web-app-builder") ? "Included" : "—"}</td><td className="px-4 py-3">{freePlan.features.includes("saas-builder") ? "Included" : "—"}</td><td className="px-4 py-3">{freePlan.features.includes("agent-access") ? "Included" : "—"}</td><td className="px-4 py-3">{freePlan.features.includes("voice") ? "Included" : "—"}</td><td className="px-4 py-3">90-day trial, then ₦5,000/mo</td><td className="px-4 py-3">—</td><td className="px-4 py-3">—</td><td className="px-4 py-3">{freePlan.features.includes("team-roles") ? "Included" : "—"}</td><td className="px-4 py-3">{freePlan.limits.seats}</td>
              </tr>
              {PUBLIC_PAID_PLAN_KEYS.map((key) => { const plan=planConfig[publicPlanToInternal[key]]; return <tr key={key} className="border-t border-white/10">
                <td className="px-4 py-3 font-semibold">{plan.name}</td><td className="px-4 py-3">{formatAmount(getPlanPrice(publicPlanToInternal[key],"monthly"))}</td><td className="px-4 py-3">{formatAmount(getPlanPrice(publicPlanToInternal[key],"quarterly"))}</td><td className="px-4 py-3">{formatAmount(getPlanPrice(publicPlanToInternal[key],"yearly"))}</td>
                <td className="px-4 py-3">{plan.limits.monthlyMessages.toLocaleString()} / mo</td><td className="px-4 py-3">{plan.limits.maxProjects}</td><td className="px-4 py-3">{plan.limits.monthlyBuilds}</td><td className="px-4 py-3">{plan.limits.monthlyImageCredits}</td>
                <td className="px-4 py-3">{plan.features.includes("file-review") ? "Included" : "—"}</td><td className="px-4 py-3">{plan.features.includes("code-review") ? "Included" : "—"}</td><td className="px-4 py-3">{plan.features.includes("website-builder") ? "Included" : "—"}</td><td className="px-4 py-3">{plan.features.includes("web-app-builder") ? "Included" : "—"}</td><td className="px-4 py-3">{plan.features.includes("saas-builder") ? "Included" : "—"}</td><td className="px-4 py-3">{plan.features.includes("agent-access") ? "Included" : "—"}</td><td className="px-4 py-3">{plan.features.includes("voice") ? "Included" : "—"}</td><td className="px-4 py-3">{key === "standard" ? "90-day trial, then ₦5,000/mo" : "Included while plan is active"}</td><td className="px-4 py-3">{plan.features.includes("white-label-hosting") ? "Included" : "—"}</td><td className="px-4 py-3">{plan.features.includes("team-projects") ? "Included" : "—"}</td><td className="px-4 py-3">{plan.features.includes("team-roles") ? "Included" : "—"}</td><td className="px-4 py-3">{plan.limits.seats}</td>
              </tr> })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-zinc-500">Quarterly billing is 5% below three monthly payments. Yearly billing charges the equivalent of 10 months for 12 months of access. Prepaid plans do not auto-renew.</p>
      </section>
      <section className="mx-auto mt-10 max-w-4xl">
        <p className="text-sm text-zinc-400">Refund terms are available in the <Link href="/refund-policy" className="text-white underline underline-offset-4">Braverton refund policy</Link>.</p>
      </section>
      <p className="mx-auto mt-5 max-w-6xl text-xs leading-5 text-zinc-500">
        Save 5% when you pay quarterly and get 2 months free when you pay yearly. These are prepaid, time-limited plan purchases—not automatic recurring Paystack subscriptions. Prepaid in naira, with no automatic charges. You can choose another period and pay again when you want to extend access. Plan access unlocks only after Paystack confirms payment. Eligible projects include a 90-day hosting trial. After the trial, hosting is included with Pro, Business and Team; Standard hosting is ₦5,000 per month. USD prices are indicative estimates only; Paystack checkout remains in NGN.
      </p>
    </main>
  );
}
