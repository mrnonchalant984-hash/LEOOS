'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Award, BookOpen, CheckCircle2, Circle, Loader2 } from 'lucide-react';

type Lesson = { title: string; objective: string; content: string[]; practice: string; checkpoint: string };
type Course = { slug: string; title: string; summary: string; lessons: Lesson[]; outcomes: string[] };
type Question = { id: string; prompt: string; options: string[] };
type State = { courses: Course[]; enrollments: { course_slug: string }[]; progress: { course_slug: string; lesson_slug: string; status: string }[]; certificates: { course_slug: string; public_id: string; issued_at: string }[] };

const slug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export default function AcademyLearningPage() {
  const [data, setData] = useState<State | null>(null);
  const [selected, setSelected] = useState('');
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState('load');
  const [error, setError] = useState('');
  async function load() {
    setBusy('load'); setError('');
    try {
      const response = await fetch('/api/academy/progress', { cache: 'no-store' });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Learning profile could not be loaded.');
      setData(body);
      const requestedCourse = new URLSearchParams(window.location.search).get('course');
        const validRequestedCourse = body.courses?.some((item: Course) => item.slug === requestedCourse) ? requestedCourse : '';
        setSelected(current => current || validRequestedCourse || body.courses?.[0]?.slug || '');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Learning profile could not be loaded.'); }
    finally { setBusy(''); }
  }
  useEffect(() => {
    let active = true;
    fetch('/api/academy/progress', { cache: 'no-store' }).then(async response => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Learning profile could not be loaded.');
      if (active) {
        setData(body);
        const requestedCourse = new URLSearchParams(window.location.search).get('course');
        const validRequestedCourse = body.courses?.some((item: Course) => item.slug === requestedCourse) ? requestedCourse : '';
        setSelected(current => current || validRequestedCourse || body.courses?.[0]?.slug || '');
      }
    }).catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : 'Learning profile could not be loaded.');
    }).finally(() => { if (active) setBusy(''); });
    return () => { active = false; };
  }, []);
  const course = useMemo(() => data?.courses.find(item => item.slug === selected), [data, selected]);
  const completed = new Set((data?.progress ?? []).filter(item => item.course_slug === selected && item.status === 'completed').map(item => item.lesson_slug));
  const certificate = data?.certificates.find(item => item.course_slug === selected);
  const enrolled = data?.enrollments.some(item => item.course_slug === selected) ?? false;
  async function post(payload: Record<string, unknown>) {
    setBusy(payload.action as string || 'save'); setError('');
    try {
      const response = await fetch('/api/academy/progress', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'The learning update could not be saved.');
      return body;
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'The learning update could not be saved.'); return null; }
    finally { setBusy(''); }
  }
  async function enroll() {
    const body = await post({ action: 'enroll', course_slug: selected });
    if (body) await load();
  }
  async function completeLesson(title: string) {
    const body = await post({ action: 'lesson_complete', course_slug: selected, lesson_title: title });
    if (body) await load();
  }
  async function startAssessment() {
    setBusy('assessment'); setError(''); setResult(null); setAnswers({});
    try {
      const response = await fetch('/api/academy/progress?assessment=' + encodeURIComponent(selected), { cache: 'no-store' });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Assessment could not be loaded.');
      setQuestions(body.assessment ?? []);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Assessment could not be loaded.'); }
    finally { setBusy(''); }
  }
  async function submitAssessment() {
    const body = await post({ action: 'assessment_submit', course_slug: selected, answers });
    if (body) { setResult(body); setQuestions([]); await load(); }
  }
  return <main className="min-h-screen bg-[var(--bg)] px-5 py-12 text-white sm:px-8 lg:px-12">
    <div className="mx-auto max-w-6xl">
      <Link href="/academy" className="inline-flex items-center gap-2 text-xs text-slate-400 hover:text-white"><ArrowLeft size={14}/> Braverton Academy</Link>
      <div className="mt-8"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-cyan-200">Learner workspace</p><h1 className="mt-3 text-4xl font-semibold tracking-tight">Your learning progress</h1><p className="mt-3 max-w-2xl text-sm leading-7 text-slate-400">Sign in to enrol, save completed lessons, take graded assessments and verify certificates earned through passing results.</p></div>
      {error && <p role="alert" className="mt-6 rounded-xl border border-amber-300/20 bg-amber-300/[.06] p-4 text-sm text-amber-100">{error}</p>}
      {busy === 'load' && <p className="mt-8 flex items-center gap-2 text-sm text-slate-400"><Loader2 size={15} className="animate-spin"/> Loading learner records…</p>}
      {data && <div className="mt-9 grid gap-8 lg:grid-cols-[280px_1fr]">
        <aside className="space-y-2">{data.courses.map(item => <button key={item.slug} onClick={() => { setSelected(item.slug); setQuestions([]); setResult(null); }} className={`w-full rounded-xl border px-4 py-3 text-left text-sm transition ${selected === item.slug ? 'border-cyan-200/40 bg-cyan-200/[.08] text-white' : 'border-white/10 bg-white/[.025] text-slate-300 hover:bg-white/[.05]'}`}>{item.title}</button>)}</aside>
        {course && <section className="min-w-0">
          <div className="rounded-2xl border border-white/10 bg-white/[.035] p-6"><h2 className="text-2xl font-semibold">{course.title}</h2><p className="mt-3 text-sm leading-7 text-slate-400">{course.summary}</p><p className="mt-4 text-xs text-slate-500">{completed.size} of {course.lessons.length} lessons completed</p>{!enrolled && <button disabled={!!busy} onClick={() => void enroll()} className="mt-4 rounded-lg bg-cyan-200 px-4 py-2 text-xs font-bold text-slate-950 disabled:opacity-50">Enroll in this course</button>}<div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-cyan-200 transition-all" style={{ width: `${completed.size / course.lessons.length * 100}%` }}/></div></div>
          <div className="mt-5 space-y-3">{course.lessons.map((lesson,index) => { const done = completed.has(slug(lesson.title)); return <article key={lesson.title} className="rounded-2xl border border-white/10 bg-white/[.025] p-5"><div className="flex items-start justify-between gap-4"><div><p className="text-[10px] font-bold uppercase tracking-wider text-cyan-200">Lesson {index + 1}</p><h3 className="mt-2 text-lg font-semibold">{lesson.title}</h3><p className="mt-2 text-sm text-slate-400">{lesson.objective}</p></div>{done ? <CheckCircle2 className="shrink-0 text-emerald-300"/> : <Circle className="shrink-0 text-slate-600"/>}</div><div className="mt-4 space-y-3">{lesson.content.map(paragraph => <p key={paragraph} className="text-sm leading-7 text-slate-300">{paragraph}</p>)}</div><div className="mt-4 rounded-xl border border-white/10 p-4"><p className="text-[10px] font-bold uppercase text-cyan-200">Practice</p><p className="mt-2 text-sm leading-6 text-slate-300">{lesson.practice}</p><p className="mt-3 text-xs leading-5 text-slate-400">Checkpoint: {lesson.checkpoint}</p></div><button disabled={done || !!busy} onClick={() => void completeLesson(lesson.title)} className="mt-4 rounded-lg bg-white px-4 py-2 text-xs font-bold text-slate-950 disabled:opacity-50">{done ? 'Completed' : 'Mark lesson complete'}</button></article>; })}</div>
          <div className="mt-6 rounded-2xl border border-white/10 bg-white/[.035] p-5"><div className="flex items-center gap-3"><BookOpen size={18} className="text-violet-200"/><h3 className="text-lg font-semibold">Final assessment</h3></div><p className="mt-2 text-sm text-slate-400">Complete every lesson to unlock the graded assessment. A score of 70% or higher earns a verifiable course certificate.</p><button disabled={completed.size !== course.lessons.length || !!busy} onClick={() => void startAssessment()} className="mt-4 rounded-lg bg-cyan-200 px-4 py-2 text-xs font-bold text-slate-950 disabled:opacity-40">{busy === 'assessment' ? 'Loading…' : 'Start assessment'}</button>
            {questions.length > 0 && <div className="mt-5 space-y-5">{questions.map((question,index) => <fieldset key={question.id} className="rounded-xl border border-white/10 p-4"><legend className="px-1 text-sm font-semibold">{index + 1}. {question.prompt}</legend>{question.options.map((option,optionIndex) => <label key={option} className="mt-3 flex cursor-pointer items-center gap-3 text-sm text-slate-300"><input type="radio" name={question.id} checked={answers[question.id] === optionIndex} onChange={() => setAnswers(current => ({...current,[question.id]:optionIndex}))}/>{option}</label>)}</fieldset>)}<button disabled={questions.some(question => answers[question.id] === undefined) || !!busy} onClick={() => void submitAssessment()} className="rounded-lg bg-white px-4 py-2 text-xs font-bold text-slate-950 disabled:opacity-40">Submit assessment</button></div>}
            {result && <div className="mt-5 rounded-xl border border-white/10 p-4"><p className="text-lg font-semibold">{result.result.passed ? 'Assessment passed' : 'Keep learning and try again'}</p><p className="mt-2 text-sm text-slate-300">Score: {result.result.score}%</p>{result.feedback?.map((item:any) => <p key={item.id} className="mt-2 text-xs leading-5 text-slate-400">{item.correct ? 'Correct' : 'Review'} — {item.explanation}</p>)}{result.certificate && <Link href={`/academy/certificates/${result.certificate.public_id}`} className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-cyan-200"><Award size={16}/> View certificate BRV</Link>}</div>}
            {certificate && <div className="mt-4 rounded-xl border border-emerald-200/20 bg-emerald-200/[.05] p-4"><p className="text-sm font-semibold text-emerald-100">Certificate earned</p><Link href={`/academy/certificates/${certificate.public_id}`} className="mt-2 inline-flex items-center gap-2 text-xs text-emerald-200"><Award size={14}/> Verify {certificate.public_id}</Link></div>}
          </div>
        </section>}
      </div>}
      {!data && !loading && <Link href="/auth" className="mt-8 inline-flex rounded-xl bg-white px-5 py-3 text-sm font-bold text-slate-950">Sign in to start learning</Link>}
    </div>
  </main>;
}
