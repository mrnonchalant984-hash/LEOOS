import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, GraduationCap } from 'lucide-react';
import { academyCourses, getAcademyCourse } from '@/lib/academy-courses';
import { createPublicMetadata } from '@/lib/seo';

export function generateStaticParams() {
  return academyCourses.map((course) => ({ courseSlug: course.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ courseSlug: string }> }): Promise<Metadata> {
  const { courseSlug } = await params;
  const course = getAcademyCourse(courseSlug);
  if (!course) return {};
  return createPublicMetadata({
    title: course.title,
    description: course.summary,
    path: `/academy/${course.slug}`,
  });
}

export default async function AcademyCoursePage({ params }: { params: Promise<{ courseSlug: string }> }) {
  const { courseSlug } = await params;
  const course = getAcademyCourse(courseSlug);
  if (!course) notFound();

  return (
    <main className="min-h-screen bg-[var(--bg)] text-white">
      <section className="border-b border-white/10 bg-[radial-gradient(ellipse_at_15%_0%,rgba(34,211,238,.13),transparent_48%)] px-5 py-16 sm:px-8 lg:px-12 lg:py-20">
        <div className="mx-auto max-w-5xl">
          <Link href="/academy" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-400 transition hover:text-white"><ArrowLeft size={14}/> All Academy learning paths</Link>
          <p className="mt-9 inline-flex items-center gap-2 rounded-full border border-cyan-200/20 bg-cyan-200/[.06] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.18em] text-cyan-100"><GraduationCap size={14}/> Braverton Academy · {course.level}</p>
          <h1 className="mt-6 max-w-4xl text-4xl font-semibold leading-[1.08] tracking-[-.05em] sm:text-6xl">{course.title}</h1>
          <p className="mt-5 max-w-3xl text-base leading-8 text-slate-300">{course.summary}</p>
          <div className="mt-8 flex flex-wrap items-center gap-4 text-xs text-slate-400"><span className="inline-flex items-center gap-2"><BookOpen size={15}/>{course.lessons.length} lessons · Self-paced learning</span><Link href={`/academy/learning?course=${course.slug}`} className="rounded-lg bg-white px-4 py-2 text-xs font-bold text-slate-950">Track progress and assessment</Link></div>
        </div>
      </section>
      <section className="mx-auto grid max-w-5xl gap-12 px-5 py-14 sm:px-8 lg:grid-cols-[.8fr_1.2fr] lg:px-12">
        <aside>
          <h2 className="text-lg font-semibold">What you will learn</h2>
          <ul className="mt-5 space-y-3">{course.outcomes.map((outcome) => <li key={outcome} className="flex gap-3 text-sm leading-6 text-slate-300"><CheckCircle2 size={16} className="mt-1 shrink-0 text-cyan-200"/>{outcome}</li>)}</ul>
          <div className="mt-8 rounded-2xl border border-white/10 bg-white/[.035] p-5"><p className="text-xs font-bold uppercase tracking-[.16em] text-cyan-200">How to use this course</p><p className="mt-3 text-sm leading-7 text-slate-400">Read each lesson, complete the practice activity and use the checkpoint question to test your understanding. These lessons are educational material, not a certification or a record of assessed achievement.</p></div>
        </aside>
        <div>
          <h2 className="text-lg font-semibold">Course curriculum</h2>
          <div className="mt-5 space-y-4">
            {course.lessons.map((lesson, index) => (
              <article key={lesson.title} className="rounded-2xl border border-white/10 bg-white/[.035] p-5 sm:p-6">
                <p className="text-[10px] font-bold uppercase tracking-[.17em] text-cyan-200">Lesson {String(index + 1).padStart(2, '0')}</p>
                <h3 className="mt-2 text-xl font-semibold tracking-tight">{lesson.title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-400">{lesson.objective}</p>
                <div className="mt-5 space-y-3">{lesson.content.map((paragraph) => <p key={paragraph} className="text-sm leading-7 text-slate-300">{paragraph}</p>)}</div>
                <div className="mt-5 rounded-xl border border-cyan-200/15 bg-cyan-200/[.045] p-4"><p className="text-[10px] font-bold uppercase tracking-[.15em] text-cyan-100">Practice activity</p><p className="mt-2 text-sm leading-6 text-slate-300">{lesson.practice}</p></div>
                <div className="mt-4 border-l-2 border-violet-300/50 pl-4"><p className="text-[10px] font-bold uppercase tracking-[.15em] text-violet-200">Knowledge checkpoint</p><p className="mt-2 text-sm leading-6 text-slate-300">{lesson.checkpoint}</p></div>
              </article>
            ))}
          </div>
          <Link href="/tutorials" className="mt-8 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-slate-950 transition hover:bg-cyan-100">Continue with interactive tutorials <ArrowRight size={15}/></Link>
        </div>
      </section>
    </main>
  );
}
