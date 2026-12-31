import { siteData } from "@/data/site";

export default function Privacy() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-16">
      <article className="rounded-3xl border border-white/10 bg-white/[.04] p-7 md:p-10">
        <p className="text-sm font-bold text-yellow-300">BRAVERTON · YOUR PRIVACY</p>
        <h1 className="mt-2 text-4xl font-black">Privacy Policy</h1>
        <p className="mt-3 text-sm text-zinc-500">Last updated: December 25, 2026</p>
        <p className="mt-6 leading-7 text-zinc-300">This policy explains how Braverton handles personal information when you visit our website, create an account, use Bram, build or manage a project, connect an integration, make a payment or contact us. Braverton is currently operated by its founder, Leonard Udoh, as an independent platform and is not represented as a registered company or registered business name.</p>
        <div className="mt-8 space-y-7 text-zinc-300 leading-7">
          <section>
            <h2 className="text-xl font-bold text-white">1. Who is responsible for your information?</h2>
            <p className="mt-2">The Braverton platform is operated by Leonard Udoh. For privacy questions or requests, contact <a className="text-yellow-300 underline" href={`mailto:${siteData.email}`}>{siteData.email}</a> or write to Idua, Eket, Akwa Ibom State, Nigeria.</p>
          </section>
          <section>
            <h2 className="text-xl font-bold text-white">2. Information we handle</h2>
            <p className="mt-2">Depending on the features you use, this may include:</p>
            <ul className="mt-2 list-disc space-y-2 pl-6">
              <li><strong>Account information:</strong> email address, name, authentication identifiers and account or profile settings.</li>
              <li><strong>Conversations and instructions:</strong> messages you send to Bram, Bram&apos;s responses, conversation titles and related session information. Conversation history is stored so you can return to your chats and so the service can operate.</li>
              <li><strong>Project information:</strong> project names, settings, metadata, source files, code, saved revisions and other work you create or import.</li>
              <li><strong>Files and media:</strong> files and images you upload, and images or other assets generated or saved through platform features. These may be stored with private access controls and linked to your account or project.</li>
              <li><strong>Payments and plans:</strong> plan selection, billing period, transaction references, payment status, subscription or renewal records and related support information. Payments are handled through Paystack; payment details submitted to Paystack are subject to its own privacy terms.</li>
              <li><strong>Support and contact details:</strong> your name, email address, message, complaint details and any optional reference you provide.</li>
              <li><strong>Technical and usage information:</strong> service events, feature usage, performance information, diagnostic and security logs, and information such as browser or device details that may be made available by the services involved.</li>
            </ul>
          </section>
          <section>
            <h2 className="text-xl font-bold text-white">3. How we use information</h2>
            <p className="mt-2">We use information to create and secure accounts; provide Bram and other requested features; process prompts and relevant files through the AI providers needed for a request; save and restore conversations and projects; operate integrations, previews and deployments; process and verify payments; enforce plan limits; respond to support requests; diagnose errors; protect the platform; improve reliability and understand product usage; and comply with legal obligations.</p>
            <p className="mt-2">We rely on the basis that applies to the activity, which may include providing a service or taking steps you request before a service is provided, our legitimate interests in operating and securing Braverton, your consent where consent is required, and compliance with legal obligations. Where processing relies on consent, you may withdraw it; this does not affect processing that took place before withdrawal.</p>
          </section>
          <section>
            <h2 className="text-xl font-bold text-white">4. Conversations, AI processing and project content</h2>
            <p className="mt-2">Messages and responses in Bram chat are saved to Braverton&apos;s conversation database and associated with the account that owns the chat. Project source files and workspace archives are saved to project records and private file storage. Uploaded images and generated assets may be stored in private storage and referenced by asset records. Private workspace code and prompts are not sold or used to train public AI models. This allows the platform to display conversation history, reopen projects, use saved assets and support project workflows.</p>
            <p className="mt-2">When you ask Bram or another AI feature to do something, the relevant prompt, conversation context and files may be sent to the AI model provider selected for that feature, such as Google Gemini, or another configured provider. Do not submit passwords, private keys, payment-card details or other sensitive information unless a feature explicitly provides a secure and appropriate way to handle it. AI providers may process submitted information under their own terms and privacy policies.</p>
          </section>
          <section>
            <h2 className="text-xl font-bold text-white">5. Service providers and integrations</h2>
            <p className="mt-2">Braverton relies on service providers to operate the platform. Depending on the feature and your settings, these may include Supabase for authentication, databases and file storage; Google Gemini and other configured AI providers; GitHub for repository connections; Vercel and Cloudflare for hosting, deployment and preview infrastructure; Paystack for payments; and email, error-monitoring and analytics providers. If you connect an external account or ask Braverton to use an integration, relevant information may be exchanged with that provider to carry out your request.</p>
            <p className="mt-2">We also use website and product measurement tools. The application loads Google Tag Manager and Vercel Analytics and Speed Insights. Braverton uses PostHog for product analytics to understand feature usage and improve the workspace. The events and information PostHog receives depend on the deployed configuration. Google Analytics may also be used if enabled in the live configuration. These tools may receive page, interaction, device, performance or usage information. Their processing is also subject to the providers&apos; own privacy documentation and configuration.</p>
            <p className="mt-2">We do not control the independent privacy practices of external providers. Review the provider&apos;s terms and privacy information before connecting an account or using a third-party service.</p>
          </section>
          <section>
            <h2 className="text-xl font-bold text-white">6. Cookies, local storage and similar technologies</h2>
            <p className="mt-2">Braverton uses browser local storage for preferences such as your selected theme. Google Tag Manager can load measurement tags, and analytics or service providers may use cookies, local storage, pixels or similar technologies depending on the tags and settings enabled in the live deployment. The exact technologies and retention periods can therefore depend on the active provider configuration and your browser settings. You can manage cookies through your browser controls; blocking some technologies may affect certain site features or measurement.</p>
          </section>
          <section>
            <h2 className="text-xl font-bold text-white">7. Sharing and international processing</h2>
            <p className="mt-2">We do not make your information public merely because you use Braverton. We may disclose relevant information to the service providers described above, to people or services you choose to connect or share work with, where you direct us to do so, or where disclosure is required to protect the service, respond to a lawful request or meet a legal obligation.</p>
            <p className="mt-2">Some providers may process or store information in countries outside Nigeria. Where personal information is transferred across borders, Braverton will use a transfer basis and safeguards required by applicable data-protection law. The laws of the destination country may differ from those in Nigeria.</p>
          </section>
          <section>
            <h2 className="text-xl font-bold text-white">8. How long information is kept</h2>
            <p className="mt-2">We keep information for as long as it is reasonably needed for the purposes described in this policy, including providing your account and projects, maintaining conversation history, supporting payments and disputes, protecting the platform and meeting legal obligations. Retention can vary by information type, account status, backup cycles and the policies of the providers involved. We do not currently publish one fixed deletion period for every category of information. Some records may remain for a limited period in backups or where retention is required for security, accounting or legal reasons.</p>
          </section>
          <section>
            <h2 className="text-xl font-bold text-white">9. Security</h2>
            <p className="mt-2">We use technical and organisational measures intended to protect personal information, including account access controls and private storage for relevant project and media files. No website, database, transmission method or storage system can be guaranteed to be completely secure. Protect your account credentials and avoid placing secrets in prompts, source files or public project content.</p>
          </section>
          <section>
            <h2 className="text-xl font-bold text-white">10. Your privacy rights and choices</h2>
            <p className="mt-2">Subject to applicable law, you may ask us to confirm whether we process your personal information and request access to it, correction of inaccurate information, deletion, restriction of processing, or a copy in a portable format. You may also object to certain processing and withdraw consent where consent is the basis. Some information may need to be retained where the law permits or requires it, or where it is needed to establish or defend a legal claim.</p>
            <p className="mt-2">To make a request, email <a className="text-yellow-300 underline" href={`mailto:${siteData.email}`}>{siteData.email}</a> with the subject “Privacy Request”. We may ask for information reasonably needed to verify your identity and locate the relevant account. You may also lodge a complaint with the Nigeria Data Protection Commission or another competent supervisory authority where applicable.</p>
          </section>
          <section>
            <h2 className="text-xl font-bold text-white">11. Young users</h2>
            <p className="mt-2">You must be at least 13 years old to use Braverton. If local law requires a higher minimum age or verifiable parent or guardian consent, that requirement also applies. If you believe a young person&apos;s personal information was provided without permission required by law, contact us so we can review the matter.</p>
          </section>
          <section>
            <h2 className="text-xl font-bold text-white">12. Changes to this policy</h2>
            <p className="mt-2">We may update this policy when Braverton&apos;s features, providers or legal obligations change. The latest version and its update date will be posted on this page. Material changes will be communicated through the website or another appropriate channel where required.</p>
          </section>
        </div>
      </article>
    </main>
  );
}
