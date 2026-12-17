import { Badge } from '@/components/ui/badge';
import { Star } from 'lucide-react';
import { TestimonialForm } from '@/components/TestimonialForm';
import { TestimonialsCarousel } from '@/components/TestimonialsCarousel';
import { createPublicMetadata } from '@/lib/seo';

export const metadata = createPublicMetadata({
  title: 'Braverton Client Experiences',
  description: 'Read published feedback from Braverton customers and collaborators, or share your own experience with the platform.',
  path: '/wall-of-love',
});

export default function WallOfLovePage() {
  return <main className="mx-auto max-w-6xl px-4 py-16 sm:py-20">
    <Badge>Wall of Love</Badge>
    <h1 className="mt-4 text-4xl font-black sm:text-5xl">Client experiences</h1>
    <p className="mt-3 max-w-2xl text-zinc-400">Published testimonials from clients and collaborators.</p>
    <section aria-label="Trustpilot rating" className="mt-8 flex flex-wrap items-center gap-4 rounded-2xl border border-white/10 bg-white/[.04] p-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[.16em] text-zinc-400">Trustpilot rating</p>
        <p className="mt-1 text-3xl font-bold text-white">4.5<span className="text-base text-zinc-400">/5</span></p>
      </div>
      <div className="flex gap-1 text-emerald-400" aria-label="4.5 out of 5">
        {Array.from({ length: 5 }, (_, index) => <Star key={index} size={20} fill="currentColor" />)}
      </div>
      <p className="max-w-md text-xs leading-5 text-zinc-400">Trustpilot score supplied by Braverton. Check the Trustpilot profile for the latest score and review details.</p>
    </section>
    <TestimonialsCarousel />
    <section className="mt-16 max-w-xl">
      <h2 className="mb-4 text-2xl font-bold">Share your experience</h2>
      <TestimonialForm />
    </section>
  </main>;
}
