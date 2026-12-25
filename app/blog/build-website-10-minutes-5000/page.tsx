import Link from 'next/link';
import { JsonLd } from '@/components/JsonLd';
import { SITE_ORIGIN, SOCIAL_IMAGE_PATH } from '@/lib/seo';

const plans = [
  { name: 'Free', price: '₦0', detail: 'A starting point for one website project, with the free plan limits shown on the pricing page.' },
  { name: 'Standard', price: '₦12,500/month', detail: 'For individual builders. After the 90-day hosting trial, hosting is ₦5,000 per month.' },
  { name: 'Pro', price: '₦24,900/month', detail: 'Advanced project capacity, with hosting included.' },
  { name: 'Business', price: '₦52,000/month', detail: 'For heavier individual workloads, with hosting included.' },
  { name: 'Team', price: '₦49,000/month', detail: 'Shared team projects for up to five seats, with hosting included.' },
];

export default function Post() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-16">
      <JsonLd data={{
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        '@id': SITE_ORIGIN + '/blog/build-website-10-minutes-5000' + '#article',
        headline: 'How to Build a Professional Website with Braverton: Plans and Hosting',
        description: 'A practical guide to starting a website project with Braverton and understanding current plan prices and hosting.',
        url: SITE_ORIGIN + '/blog/build-website-10-minutes-5000',
        mainEntityOfPage: { '@type': 'WebPage', '@id': SITE_ORIGIN + '/blog/build-website-10-minutes-5000' },
        image: [SITE_ORIGIN + SOCIAL_IMAGE_PATH],
        author: { '@type': 'Person', name: 'Leonard Udoh', url: SITE_ORIGIN + '/about' },
        publisher: { '@id': SITE_ORIGIN + '/#organization' },
        inLanguage: 'en',
      }} />
      <article className="rounded-3xl border border-white/10 bg-white/[.04] p-8 md:p-12">
        <p className="text-orange-400">Leonard Udoh · Updated December 2026</p>
        <h1 className="mt-3 text-4xl font-black">How to Build a Professional Website with Braverton: Plans and Hosting</h1>
        <p className="mt-6 text-lg leading-8 text-zinc-300">Braverton brings website and software creation into an AI-assisted workspace. You can describe what you want to build, work with Bram, review the generated project and decide when it is ready to publish. This guide explains how to get started and what the current plans include.</p>

        <h2 className="mt-10 text-2xl font-bold">Start with a clear website brief</h2>
        <p className="mt-3 leading-8 text-zinc-300">Before opening a project, write down its purpose, intended audience, key pages and the action visitors should take. Include any brand assets and content you already have. A focused brief gives Bram clearer requirements to work from.</p>

        <h2 className="mt-10 text-2xl font-bold">Build and review with Bram</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-6 leading-8 text-zinc-300">
          <li>Create or sign in to your Braverton account.</li>
          <li>Open the workspace and tell Bram what the website should do, who it serves and which pages it needs.</li>
          <li>Review the proposed direction and ask for changes where needed.</li>
          <li>Check the saved project files and preview the website on mobile and desktop.</li>
          <li>Publish only after you have reviewed the result and confirmed it is ready.</li>
        </ol>

        <h2 className="mt-10 text-2xl font-bold">Current Braverton plans</h2>
        <p className="mt-3 leading-8 text-zinc-300">The monthly prices below reflect the current public plan configuration. Plans are prepaid for the billing period selected at checkout and do not automatically renew.</p>
        <div className="mt-5 overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="bg-white/[.05] text-zinc-200"><tr><th className="px-4 py-3">Plan</th><th className="px-4 py-3">Monthly price</th><th className="px-4 py-3">Hosting</th></tr></thead>
            <tbody className="text-zinc-300">
              {plans.map((plan) => <tr key={plan.name} className="border-t border-white/10"><td className="px-4 py-3 font-semibold text-white">{plan.name}</td><td className="px-4 py-3">{plan.price}</td><td className="px-4 py-3">{plan.detail}</td></tr>)}
            </tbody>
          </table>
        </div>
        <p className="mt-4 leading-8 text-zinc-300">Eligible projects receive a 90-day hosting trial after successful deployment. After the trial, Standard hosting costs ₦5,000 per month. Hosting is included with Pro, Business and Team. The selected plan and hosting terms are shown on the pricing page before payment.</p>
        <p className="mt-3 leading-8 text-zinc-300">Quarterly and yearly prepaid options may have different total prices from paying month by month. Check the live pricing page for the amount for your selected billing period before checkout.</p>

        <h2 className="mt-10 text-2xl font-bold">Choose the plan that matches your work</h2>
        <p className="mt-3 leading-8 text-zinc-300">Standard is for individual builders getting started with more project capacity. Pro adds higher allowances and advanced tools. Business is designed for heavier individual workloads. Team supports shared projects for up to five seats. Compare the current limits and features before choosing.</p>
        <Link className="mt-8 inline-block rounded-full bg-orange-500 px-6 py-3 font-bold text-black" href="/pricing">View current plans and pricing</Link>
      </article>
    </main>
  );
}
