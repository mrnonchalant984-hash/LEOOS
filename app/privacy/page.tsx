import { siteData } from "@/data/site";

export default function Privacy() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-16">
      <article className="rounded-3xl border border-white/10 bg-white/[.04] p-7 md:p-10">
        <p className="text-sm font-bold text-yellow-300">BRAVERTON · YOUR PRIVACY</p>
        <h1 className="mt-2 text-4xl font-black">Privacy Policy</h1>
        <p className="mt-3 text-sm text-zinc-500">Last updated: December 17, 2026</p>
        <p className="mt-6 leading-7 text-zinc-300">This policy explains what information Braverton handles when you visit our website, create an account, use Bram, build a project, make a payment or contact support.</p>
        <div className="mt-8 space-y-7 text-zinc-300 leading-7">
          <section><h2 className="text-xl font-bold text-white">1. Information you provide</h2><p className="mt-2">This may include your name, email address, account details, project instructions, messages sent to Bram, files or images you choose to upload, feedback, support requests and information you provide when you make a purchase.</p></section>
          <section><h2 className="text-xl font-bold text-white">2. Information created when you use Braverton</h2><p className="mt-2">We may keep records needed to run your account and projects, such as project settings, saved work, activity and usage totals, service status, payment references, support history and security events. We use these records to provide the service, show your project history, manage plan limits, investigate problems and protect customer accounts.</p></section>
          <section><h2 className="text-xl font-bold text-white">3. How we use your information</h2><p className="mt-2">We use information to operate Braverton, respond to your requests, provide AI-assisted features, process payments, maintain project access, improve reliability, prevent misuse, communicate important service updates and meet legal obligations. Your instructions and relevant files may be sent to the AI or other providers needed to carry out the feature you request.</p></section>
          <section><h2 className="text-xl font-bold text-white">4. Service providers</h2><p className="mt-2">Braverton uses service providers for account access, database and file storage, AI assistance, project collaboration, hosting, payments, email and service monitoring. Depending on the feature, these may include Supabase, Google Gemini, GitHub, Vercel, Cloudflare, Paystack and configured email or monitoring providers. Each provider handles information under its own terms and privacy practices. We share only the information reasonably needed to provide or protect the relevant feature.</p></section>
          <section><h2 className="text-xl font-bold text-white">5. Keeping information safe</h2><p className="mt-2">We use access controls and security measures intended to protect account and project information. No online service can promise perfect security, so keep passwords and private access keys confidential and do not place secrets in project instructions unless a feature specifically provides a secure way to handle them.</p></section>
          <section><h2 className="text-xl font-bold text-white">6. How long information is kept</h2><p className="mt-2">We keep information for as long as it is reasonably needed to provide the service, maintain your project history, handle payments and support, protect the platform or meet legal obligations. The period may differ by record type and by the retention rules of the providers involved.</p></section>
          <section><h2 className="text-xl font-bold text-white">7. Your choices</h2><p className="mt-2">You may contact us to ask for access to, correction of or deletion of personal information. We may need to verify your request and may retain some records where the law or a legitimate service need requires it. You can also choose what information and files you submit to AI features.</p></section>
          <section><h2 className="text-xl font-bold text-white">8. Young users</h2><p className="mt-2">Braverton is not intended to be used in a way that conflicts with the age or consent requirements that apply where you live. If a parent or guardian believes a young person&apos;s information was provided without required permission, please contact us so we can review the request.</p></section>
          <section><h2 className="text-xl font-bold text-white">9. Changes and contact</h2><p className="mt-2">We may update this policy as Braverton changes. The latest version and its update date will be posted here. For privacy questions or requests, contact <a className="text-yellow-300 underline" href={`mailto:${siteData.email}`}>{siteData.email}</a>.</p></section>
        </div>
      </article>
    </main>
  );
}
