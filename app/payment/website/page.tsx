import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Website Checkout | Braverton" }

export default function WebsitePayment() {
  return (
    <main className="min-h-screen bg-zinc-950 px-5 py-16 text-white">
      <section className="mx-auto max-w-xl rounded-3xl border border-zinc-800 bg-zinc-900 p-8">
        <p className="text-sm font-bold text-yellow-300">BRAVERTON PROJECT BUILDER</p>
        <h1 className="mt-2 text-3xl font-black">Build with your plan</h1>
        <p className="mt-3 text-zinc-400">
          Website, web app and SaaS creation are covered by your active Braverton plan. Hosting is a separate service after the included 90-day trial. Review the plans and hosting renewal details before proceeding.
        </p>
        <div className="mt-7 flex flex-wrap gap-3"><Link href="/pricing" className="inline-flex rounded-xl bg-yellow-400 px-5 py-3 font-bold text-black">View plans</Link><Link href="/payment/hosting-renewal" className="inline-flex rounded-xl border border-white/15 px-5 py-3 font-semibold text-white">Hosting renewal</Link></div>
      </section>
    </main>
  );
}
