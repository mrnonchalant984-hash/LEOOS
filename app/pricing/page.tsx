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
  planPricingNgn,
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
  "video-generation": "AI video generation",
  "browser-automation": "Browser automation",
  "advertising-studio": "Advertising Studio",
  "team-projects": "Shared team projects",
  "team-roles": "Role-based access",
};

const periodLabels: Record<BillingPeriod, string> = {
  monthly: "Monthly",
  quarterly: "Quarterly",
  yearly: "Yearly",
};

const periodMonths: Record<BillingPeriod, number> = {
  monthly: 1,
  quarterly: 3,
  yearly: 12,
};

export default function Pricing() {
  const router = useRouter();
  const [period, setPeriod] = useState<BillingPeriod>("monthly");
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

        <div
          className="pricing-toggle mx-auto mt-8 inline-flex w-full max-w-md rounded-xl border border-white/10 bg-white/[.03] p-1"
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
        <p className="mt-3 text-xs text-zinc-500" aria-live="polite">
          {displayedPeriod}. The full selected-period amount is charged at checkout.
        </p>
      </header>

      {purchaseError && (
        <p className="mx-auto mt-6 max-w-2xl text-center text-sm text-red-300" role="alert">
          {purchaseError}
        </p>
      )}

      <div className="pricing-grid mx-auto mt-9 grid max-w-6xl gap-5 sm:grid-cols-2 lg:grid-cols-3">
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
                  ? "₦12,500/month + ₦5,000/month hosting after the 90-day trial."
                  : "Hosting is included with this plan."}
              </p>

              <div className="mt-6">
                <p className="text-4xl font-black tracking-tight text-white">
                  {priceAvailable ? formatNairaKobo(amount) : "Price unavailable"}
                </p>
                <p className="mt-2 text-sm text-zinc-400">
                  {period === "monthly" ? "for 1 month" : `total for ${periodMonths[period]} months`}
                </p>
                <p className="mt-1 text-xs text-zinc-500">{displayedPeriod}</p>
                {period !== "monthly" && <p className="mt-2 text-xs font-medium text-emerald-200">Total {formatNairaKobo(amount)} · Save {formatNairaKobo(savings)} compared with monthly payments.</p>}
                {period !== "monthly" && <p className="mt-2 text-xs font-medium text-emerald-200">Pay {formatNairaKobo(amount)} instead of {formatNairaKobo(expectedTotal)} · save {formatNairaKobo(savings)}.</p>}
              </div>

              <div className="mt-5 grid grid-cols-4 gap-2 border-y border-white/10 py-4 text-center">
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
          <p className="mt-2 text-xs leading-5 text-zinc-400">
            Business and Team plans are not eligible. Standard is <strong>{formatNairaKobo(Math.round(planPricingNgn.standard * (1 - (planConfig.standard.studentDiscountPercent || 0) / 100)) * 100)}/month</strong> after the 40% discount; Pro is <strong>{formatNairaKobo(Math.round(planPricingNgn.pro * (1 - (planConfig.pro.studentDiscountPercent || 0) / 100)) * 100)}/month</strong>. The discount duration is [PLACEHOLDER: CONFIRM DURATION].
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

      <section className="mx-auto mt-8 max-w-6xl rounded-2xl border border-white/10 bg-white/[.025] p-5 sm:flex sm:items-center sm:justify-between sm:gap-8 sm:p-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.16em] text-zinc-400">Start free</p>
          <h2 className="mt-2 text-xl font-bold">{freePlan.name} plan</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400">
            {freePlan.description} Includes {freePlan.limits.maxProjects} project, {freePlan.limits.monthlyMessages} messages per month (up to {freePlan.limits.dailyMessages} per day), {freePlan.limits.monthlyBuilds} successful builds per month, and {freePlan.limits.monthlyImageCredits} image credit per month.
          </p>
        </div>
        <Link
          href="/auth?next=%2Fdashboard"
          className="mt-5 inline-flex min-h-12 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-white/20 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/[.06] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:mt-0 sm:w-auto"
        >
          Create free account <ArrowRight aria-hidden="true" size={16} />
        </Link>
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
        <p className="mt-2 text-sm text-zinc-400">The same shared plan configuration powers these limits and the plan cards above.</p>
        <div className="mt-4 overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-white/[.04] text-zinc-300"><tr>{["Plan","Monthly","Projects","Builds / month","Image credits / month","Seats","Research","Hosting"].map(x=><th key={x} className="px-4 py-3 font-semibold">{x}</th>)}</tr></thead>
            <tbody>
              <tr className="border-t border-white/10"><td className="px-4 py-3 font-semibold">Free</td><td className="px-4 py-3">₦0</td><td className="px-4 py-3">{freePlan.limits.maxProjects}</td><td className="px-4 py-3">{freePlan.limits.monthlyBuilds}</td><td className="px-4 py-3">{freePlan.limits.monthlyImageCredits}</td><td className="px-4 py-3">{freePlan.limits.seats}</td><td className="px-4 py-3">[PLACEHOLDER: confirm Free research access]</td><td className="px-4 py-3">[PLACEHOLDER: confirm Free plan hosting and trial terms]</td></tr>
              {PUBLIC_PAID_PLAN_KEYS.map((key) => { const plan=planConfig[publicPlanToInternal[key]]; return <tr key={key} className="border-t border-white/10"><td className="px-4 py-3 font-semibold">{plan.name}</td><td className="px-4 py-3">{formatNairaKobo(getPlanPrice(publicPlanToInternal[key],"monthly"))}/mo</td><td className="px-4 py-3">{plan.limits.maxProjects}</td><td className="px-4 py-3">{plan.limits.monthlyBuilds}</td><td className="px-4 py-3">{plan.limits.monthlyImageCredits}</td><td className="px-4 py-3">{plan.limits.seats}</td><td className="px-4 py-3">[PLACEHOLDER: confirm]</td><td className="px-4 py-3">{key==="standard"?"₦5,000/mo after trial":"Included"}</td></tr> })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-zinc-500">Image credits are monthly allowances for image generation. [PLACEHOLDER: confirm how retries, variations and failed generations affect credit use.]</p>
        <p className="mt-3 text-xs text-zinc-500">Business currently includes one seat. [PLACEHOLDER: confirm whether Business should include additional seats.]</p>
      </section>
      <section className="mx-auto mt-10 max-w-4xl">
        <h2 className="text-2xl font-bold text-white">Pricing questions</h2>
        <div className="mt-4 divide-y divide-white/10 rounded-2xl border border-white/10 px-5">
          {[
            ["What happens when my plan ends?","Your prepaid access period ends. [PLACEHOLDER: confirm grace period, project read-only access and renewal behavior.]"],
            ["Is hosting included?","Standard, Pro, Business and Team include a 90-day hosting trial. Hosting is included after the trial on Pro, Business and Team. Standard hosting is ₦5,000/month. [PLACEHOLDER: confirm Free hosting after trial.]"],
            ["What is the refund policy?","See the Braverton refund policy for eligibility and request steps. [PLACEHOLDER: review the published refund-policy wording and confirm it matches the actual payment and support process before launch.]"],
            ["What counts as a build?","A successful build is a completed build operation recorded by Braverton. [PLACEHOLDER: define which retries, previews and failed runs count.]"],
            ["Can I switch plans?","You can select another plan and complete a new prepaid Paystack payment. [PLACEHOLDER: confirm proration and remaining-balance treatment.]"],
            ["What is a seat?","A seat is one person with access to a shared Braverton team workspace. Team includes five seats; Business currently includes one. [PLACEHOLDER: confirm Business additional-seat availability and the exact role permissions.]"],
            ["How do image credits work?","Each plan includes the image-generation credits shown above. [PLACEHOLDER: confirm whether failed generations, retries, edits and variations consume credits, and whether unused credits roll over.]"],
            ["Which plans include Research?","Research availability depends on the plan and current feature access. [PLACEHOLDER: confirm whether Research is included in Free, Standard, Pro, Business and Team before publishing a plan-by-plan answer.]"]
          ].map(([question,answer])=><details key={question} className="py-4"><summary className="cursor-pointer font-semibold text-white">{question}</summary><p className="mt-2 text-sm leading-6 text-zinc-400">{answer}</p></details>)}
        </div>
        <p className="mt-4 text-sm text-zinc-400">Refund terms are available in the <Link href="/refund-policy" className="text-white underline underline-offset-4">Braverton refund policy</Link>.</p>
      </section>
      <p className="mx-auto mt-5 max-w-6xl text-xs leading-5 text-zinc-500">
        Save 5% when you pay quarterly and get 2 months free when you pay yearly. These are prepaid, time-limited plan purchases—not automatic recurring Paystack subscriptions. Prepaid in naira, with no automatic charges. You can choose another period and pay again when you want to extend access. Plan access unlocks only after Paystack confirms payment. Eligible projects include a 90-day hosting trial. After the trial, hosting is included with Pro, Business and Team; Standard hosting is ₦5,000 per month.
      </p>
    </main>
  );
}
