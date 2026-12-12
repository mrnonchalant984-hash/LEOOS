import { createPublicMetadata } from '@/lib/seo';
import Link from 'next/link';
import { ArrowRight, Bot, Code2, Globe, Workflow, ShieldCheck, Sparkles } from 'lucide-react';
import { CodaAvatar } from '@/components/CodaAvatar';

export const metadata = createPublicMetadata({
  title: 'Meet Bram',
  description: 'Meet Bram, your AI building partner for turning ideas into websites, apps and digital products.',
  path: "/coda",
  type: 'website',
});

const features = [
  { icon: Code2, title: 'Create something real', text: 'Describe the website or app you want. Bram helps turn your idea into an organised project you can keep improving.' },
  { icon: Workflow, title: 'Keep the work organised', text: 'Break a big goal into clear steps and keep the important decisions together as your project grows.' },
  { icon: Globe, title: 'Create websites and apps', text: 'Build pages and product features, then review your work before sharing it with others.' },
  { icon: ShieldCheck, title: 'Stay in control', text: 'Review changes, connect the services you choose and approve important actions.' },
];

export default function BramAIPage() {
  const faq = [
    ['Who is Bram?', 'Bram is the AI assistant in Braverton. Tell Bram what you want to make or improve, and it helps you work through the next steps.'],
    ['Can Bram deploy a website automatically?', 'Bram can help prepare and publish projects through supported hosting connections. Publishing requires the right setup and your permission; a project is only marked live after the hosting service confirms it.'],
    ['Is Braverton only for developers?', 'No. Braverton is designed for founders, creators, businesses and developers. Describe what you want in everyday language, with advanced controls available when you need them.'],
  ];
  const faqSchema = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([question, answer]) => ({ '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: answer } })) };

  return <main className="leo-ai-marketing">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema).replace(/</g, '\\u003c') }} />
    <section className="leo-ai-hero">
      <div className="leo-ai-hero-copy">
        <p className="leo-ai-eyebrow"><span><Sparkles size={15}/></span> Your AI building partner</p>
        <h1>Meet Bram.<br/><em>Make the work move.</em></h1>
        <p className="leo-ai-lead">Describe what you want to make. Bram helps you plan it, create your project, check supported results and prepare to share your work.</p>
        <div className="leo-ai-actions">
          <Link href="/app" className="leo-ai-primary">Open Bram <ArrowRight size={17}/></Link>
          <Link href="/pricing" className="leo-ai-secondary">Explore plans</Link>
        </div>
        <div className="leo-ai-proof"><span><Bot size={15}/> Understands your project</span><span><ShieldCheck size={15}/> Review before action</span></div>
      </div>
      <div className="leo-ai-product-card" aria-label="Bram workflow overview">
        <div className="leo-ai-card-head"><span className="leo-ai-avatar"><CodaAvatar mood="default" size={36}/></span><div><strong>Bram</strong><small>Your AI partner</small></div><span className="leo-ai-online"><i/> READY</span></div>
        <div className="leo-ai-card-message"><small>YOUR IDEA</small><p>Build a customer portal with account access, project tracking and a responsive dashboard.</p></div>
        <div className="leo-ai-card-step"><span>01</span><div><strong>Understand the request</strong><small>What you need</small></div><span className="leo-ai-step-state">Ready</span></div>
        <div className="leo-ai-card-step"><span>02</span><div><strong>Make a plan</strong><small>Pages, features and checks</small></div><span className="leo-ai-step-state">Planned</span></div>
        <div className="leo-ai-card-step"><span>03</span><div><strong>Review the result</strong><small>Review the result</small></div><span className="leo-ai-step-state">Review</span></div>
        <p className="leo-ai-card-foot">Illustrative workflow · Not a live execution report</p>
      </div>
    </section>

    <section className="leo-ai-section leo-ai-features">
      <div className="leo-ai-section-heading"><span>WHAT BRAM CAN HELP YOU DO</span><h2>One assistant to help you move from idea to first version.</h2><p>Keep your idea and your work together as your project takes shape.</p></div>
      <div className="leo-ai-feature-grid">{features.map(({ icon: Icon, title, text }) => <article className="leo-ai-feature-card" key={title}><span className="leo-ai-feature-icon"><Icon size={22}/></span><h3>{title}</h3><p>{text}</p></article>)}</div>
    </section>

    <section className="leo-ai-section leo-ai-process">
      <div><span className="leo-ai-section-kicker">A CLEARER PROCESS</span><h2>From first idea to something you can review.</h2><p>Bram makes each step clear and tells you what has actually been completed.</p></div>
      <div className="leo-ai-process-list"><article><b>01</b><div><strong>Describe the outcome</strong><p>Start with the website, application, feature or problem you want to solve.</p></div></article><article><b>02</b><div><strong>Organize the work</strong><p>Make a clear plan and review the direction before work begins.</p></div></article><article><b>03</b><div><strong>Build and verify</strong><p>Create and improve the project, run the checks that are available and review the result before publishing.</p></div></article></div>
    </section>

    <section className="leo-ai-section leo-ai-faq"><div className="leo-ai-section-heading"><span>COMMON QUESTIONS</span><h2>Frequently asked questions</h2></div><div className="leo-ai-faq-list">{faq.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div></section>

    <section className="leo-ai-cta"><div><span>READY WHEN YOU ARE</span><h2>Start with the idea you want to build.</h2><p>Tell Bram what you want to create and take the first step.</p></div><Link href="/app" className="leo-ai-primary">Get started with Bram <ArrowRight size={17}/></Link></section>
  </main>;
}
