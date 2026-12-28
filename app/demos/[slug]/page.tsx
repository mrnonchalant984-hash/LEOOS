import { notFound } from 'next/navigation';
import Link from 'next/link';
import { big12Projects } from '@/data/site';
import { createPublicMetadata } from '@/lib/seo';
import { DemoPreviewBar } from '@/components/demos/DemoPreviewBar';

export function generateStaticParams() {
  return big12Projects.map(project => ({ slug: project.id }));
}

export const dynamicParams = false;

const demoPrompts: Record<string, string> = {
  cutmaster: 'Create a premium, responsive barbershop website for Cutmaster Barbershop with service pricing, barber profiles, a photo gallery, appointment booking flow, opening hours and WhatsApp contact. Use a confident editorial visual style.',
  tastehub: 'Create a polished restaurant website for Tastehub with a menu, food photography, featured dishes, table reservation flow, opening hours, location and online ordering call to action.',
  'john-doe': 'Create a professional personal portfolio website for John Doe with a strong introduction, skills, selected projects, career experience, testimonials and a contact form.',
  gracelife: 'Create a welcoming community website for GraceLife with service times, ministries, events, outreach programmes, leadership information and visitor contact details.',
  primenest: 'Create a premium real estate website for PrimeNest with property listings, search filters, featured homes, property detail pages and an enquiry flow.',
  techvault: 'Create a modern technology brand website for TechVault with product categories, featured devices, product comparisons, support information and a clean shopping journey.',
  'azure-bay': 'Create a luxury hotel and resort website for Azure Bay with room categories, amenities, destination photography, availability enquiry and booking calls to action.',
  medicalplus: 'Create a trustworthy healthcare website for MedicalPlus with medical services, clinician profiles, appointment requests, patient information and accessible design.',
  'noxva-export': 'Create a professional export and logistics website for Noxva Export with product categories, export capabilities, shipping information, company profile and business enquiry form.',
  explorenijia: 'Create a travel discovery website for ExploreNijia with destination guides, trip ideas, curated experiences, travel articles and enquiry calls to action.',
  'leonard-collage': 'Create a creative showcase website for Codernard Collage with an expressive portfolio grid, project case studies, creative services and contact details.',
  'pixel-forge': 'Create a bold gaming and digital entertainment website for Pixel Forge with featured games, news, community highlights, platform information and immersive visuals.',
};

const highlights: Record<string, string[]> = {
  cutmaster: ['Precision cuts and grooming', 'Meet the barbers', 'Book an appointment'],
  tastehub: ['Explore the menu', 'Chef-selected favourites', 'Reserve your table'],
  'john-doe': ['About and experience', 'Selected work', 'Let’s collaborate'],
  gracelife: ['Gather and grow', 'Community ministries', 'Events and outreach'],
  primenest: ['Featured properties', 'Find your next home', 'Arrange a viewing'],
  techvault: ['Explore technology', 'Compare products', 'Customer support'],
  'azure-bay': ['Rooms and suites', 'Resort experiences', 'Plan your stay'],
  medicalplus: ['Care services', 'Meet the clinicians', 'Request an appointment'],
  'noxva-export': ['Products and sourcing', 'Global logistics', 'Request a quotation'],
  explorenijia: ['Discover destinations', 'Curated experiences', 'Plan your journey'],
  'leonard-collage': ['Selected projects', 'Creative disciplines', 'Start a collaboration'],
  'pixel-forge': ['Featured experiences', 'Latest updates', 'Join the community'],
};

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const project = big12Projects.find(item => item.id === slug);
  if (!project) return { title: 'Demo not found', robots: { index: false, follow: false } };
  return createPublicMetadata({
    title: `${project.name} — Live Braverton Demo`,
    description: `${project.description} Explore this template preview built with Braverton and customize it with Bram.`,
    path: `/demos/${slug}`,
  });
}

export default async function DemoPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const project = big12Projects.find(item => item.id === slug);
  if (!project) notFound();
  const prompt = demoPrompts[slug];
  if (!prompt) notFound();
  const features = highlights[slug] || ['Explore the concept', 'See key features', 'Get in touch'];

  return (
    <main className="min-h-screen bg-[#080a10] text-white">
      <DemoPreviewBar demoTitle={project.name} demoPrompt={prompt} />
      <header className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-6 sm:px-8">
        <Link href="/" className="text-sm font-black tracking-tight">BRAVERTON <span className="text-[#F2D36B]">DEMO</span></Link>
        <nav className="hidden items-center gap-6 text-xs text-zinc-400 sm:flex">
          <a href="#overview" className="hover:text-white">Overview</a>
          <a href="#highlights" className="hover:text-white">Highlights</a>
          <a href="#contact" className="hover:text-white">Contact</a>
        </nav>
        <span className="rounded-full border border-white/10 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">Template preview</span>
      </header>

      <section id="overview" className="mx-auto grid max-w-7xl items-center gap-10 px-5 pb-16 pt-8 sm:px-8 lg:grid-cols-[1.05fr_.95fr] lg:pb-24 lg:pt-14">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.22em] text-[#F2D36B]">{project.type} · Braverton showcase</p>
          <h1 className="mt-5 max-w-3xl text-5xl font-black leading-[1.02] tracking-tight sm:text-7xl">{project.name}</h1>
          <p className="mt-6 max-w-xl text-base leading-8 text-zinc-400 sm:text-lg">{project.description}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="#highlights" className="rounded-full bg-[#F2D36B] px-6 py-3 text-sm font-bold text-neutral-950 transition hover:bg-yellow-300">Explore the demo</a>
            <Link href={`/app?prompt=${encodeURIComponent(prompt)}`} className="rounded-full border border-white/15 px-6 py-3 text-sm font-semibold text-white hover:bg-white/5">Customize this template</Link>
          </div>
          <p className="mt-5 text-xs text-zinc-600">A concept preview. Business details, transactions and bookings are illustrative until connected to your services.</p>
        </div>
        <div className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-zinc-900">
          <img src={project.image} alt={`${project.name} visual preview`} className="aspect-[4/3] w-full object-cover" />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-6">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#F2D36B]">Designed with Bram</p>
            <p className="mt-2 text-xl font-bold">{project.name}</p>
          </div>
        </div>
      </section>

      <section id="highlights" className="border-y border-white/[.07] bg-white/[.025]">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:py-20">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[.2em] text-[#F2D36B]">Explore the experience</p>
            <h2 className="mt-4 text-3xl font-black sm:text-5xl">Everything in one considered experience.</h2>
            <p className="mt-4 leading-7 text-zinc-400">A starting point for a complete, responsive website. Customize the content, visual direction and functionality with Bram.</p>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {features.map((feature, index) => (
              <article key={feature} className="rounded-2xl border border-white/10 bg-[#0d1018] p-6">
                <p className="text-xs font-semibold text-[#F2D36B]">0{index + 1}</p>
                <h3 className="mt-5 text-lg font-bold">{feature}</h3>
                <p className="mt-3 text-sm leading-6 text-zinc-500">A tailored section that can be expanded into a complete customer-facing workflow.</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="contact" className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:py-20">
        <div className="flex flex-col justify-between gap-8 rounded-[2rem] border border-[#F2D36B]/20 bg-[#F2D36B]/[.06] p-7 sm:p-10 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[.2em] text-[#F2D36B]">Make it yours</p>
            <h2 className="mt-3 text-3xl font-black sm:text-4xl">Build your version with Bram.</h2>
            <p className="mt-3 leading-7 text-zinc-400">Start with this {project.type.toLowerCase()} brief, then refine every section for your brand and business.</p>
          </div>
          <Link href={`/app?prompt=${encodeURIComponent(prompt)}`} className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-full bg-[#F2D36B] px-6 text-sm font-bold text-neutral-950 hover:bg-yellow-300">Customize with Bram →</Link>
        </div>
      </section>
      <footer className="border-t border-white/[.07] px-5 py-7 text-center text-xs text-zinc-600">Demo concept · Built with Braverton</footer>
    </main>
  );
}
