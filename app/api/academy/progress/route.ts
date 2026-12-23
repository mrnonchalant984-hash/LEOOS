import { NextRequest, NextResponse } from 'next/server';
import { getProfile, adminSupabase } from '@/lib/auth';
import { enforceUserRateLimit } from '@/lib/rate-limit';
import { academyCourses } from '@/lib/academy-courses';
import { getAcademyAssessment, gradeAcademyAssessment } from '@/lib/academy-assessments';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
const courseBySlug = (slug: string) => academyCourses.find(course => course.slug === slug);
const lessonSlug = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export async function GET(req: NextRequest) {
  const context = await getProfile(req);
  if (!context) return json({ error: 'Sign in to access your learning profile.' }, 401);
  const course = req.nextUrl.searchParams.get('course');
  const assessmentSlug = req.nextUrl.searchParams.get('assessment');
  if (assessmentSlug) {
    const questions = getAcademyAssessment(assessmentSlug);
    if (!questions) return json({ error: 'Assessment not found.' }, 404);
    return json({ assessment: questions.map(({ id, prompt, options }) => ({ id, prompt, options })) });
  }
  const db = adminSupabase();
  const [enrollments, progress, certificates] = await Promise.all([
    db.from('academy_enrollments').select('course_slug,enrolled_at,last_activity_at').eq('user_id', context.user.id).order('last_activity_at', { ascending: false }),
    db.from('academy_lesson_progress').select('course_slug,lesson_slug,status,completed_at,updated_at').eq('user_id', context.user.id),
    db.from('academy_certificates').select('course_slug,public_id,issued_at,revoked_at').eq('user_id', context.user.id).is('revoked_at', null),
  ]);
  const failure = enrollments.error || progress.error || certificates.error;
  if (failure) return json({ error: 'Learning records are not available. The Academy database migration must be applied first.', code: 'ACADEMY_SCHEMA_UNAVAILABLE' }, 503);
  return json({
    courses: course ? academyCourses.filter(item => item.slug === course) : academyCourses,
    enrollments: enrollments.data ?? [],
    progress: progress.data ?? [],
    certificates: certificates.data ?? [],
  });
}

export async function POST(req: NextRequest) {
  const context = await getProfile(req);
  if (!context) return json({ error: 'Sign in to save learning progress.' }, 401);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'A valid learning action is required.' }, 400);
  const courseSlug = typeof body.course_slug === 'string' ? body.course_slug : '';
  const course = courseBySlug(courseSlug);
  if (!course) return json({ error: 'Unknown Academy course.' }, 404);
  const limited = await enforceUserRateLimit(context.user.id, 'academy-learning-actions', 60, 60);
  if (limited) return limited;
  if (body.action === 'assessment_submit') {
    const assessmentLimit = await enforceUserRateLimit(context.user.id, 'academy-final-assessment', 5, 3600);
    if (assessmentLimit) return assessmentLimit;
  }
  const db = adminSupabase();
  const enrollment = await db.from('academy_enrollments').upsert({ user_id: context.user.id, course_slug: courseSlug, last_activity_at: new Date().toISOString() }, { onConflict: 'user_id,course_slug' });
  if (enrollment.error) return json({ error: 'Could not save your course enrolment.', code: 'ACADEMY_SAVE_FAILED' }, 503);

  if (body.action === 'enroll') return json({ ok: true, enrolled: true, course_slug: courseSlug });

  if (body.action === 'lesson_complete') {
    const title = typeof body.lesson_title === 'string' ? body.lesson_title : '';
    const lesson = course.lessons.find(item => item.title === title);
    if (!lesson) return json({ error: 'Unknown lesson for this course.' }, 400);
    const result = await db.from('academy_lesson_progress').upsert({
      user_id: context.user.id, course_slug: courseSlug, lesson_slug: lessonSlug(lesson.title),
      status: 'completed', completed_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id,course_slug,lesson_slug' }).select('course_slug,lesson_slug,status,completed_at').single();
    if (result.error) return json({ error: 'Lesson progress could not be saved.', code: 'ACADEMY_PROGRESS_SAVE_FAILED' }, 503);
    return json({ ok: true, progress: result.data });
  }

  if (body.action === 'assessment_submit') {
    const answers = body.answers;
    if (!answers || typeof answers !== 'object' || Array.isArray(answers)) return json({ error: 'Submit an answer for each assessment question.' }, 400);
    const assessment = getAcademyAssessment(courseSlug);
    if (!assessment) return json({ error: 'Assessment is not available.' }, 404);
    const { data: completed } = await db.from('academy_lesson_progress').select('lesson_slug').eq('user_id', context.user.id).eq('course_slug', courseSlug).eq('status', 'completed');
    const completedSlugs = new Set((completed ?? []).map(item => item.lesson_slug));
    if (!course.lessons.every(lesson => completedSlugs.has(lessonSlug(lesson.title)))) {
      return json({ error: 'Complete every course lesson before taking the final assessment.', code: 'LESSONS_INCOMPLETE' }, 409);
    }
    const graded = gradeAcademyAssessment(courseSlug, answers as Record<string, number>);
    if (!graded) return json({ error: 'One or more answers are invalid. Review the assessment and try again.' }, 400);
    const attempt = await db.from('academy_assessment_attempts').insert({
      user_id: context.user.id, course_slug: courseSlug, assessment_version: '1',
      answers, score: graded.score, passed: graded.passed,
    }).select('id,score,passed,submitted_at').single();
    if (attempt.error) return json({ error: 'Assessment result could not be saved.', code: 'ASSESSMENT_SAVE_FAILED' }, 503);
    let certificate = null;
    if (graded.passed) {
      const issued = await db.from('academy_certificates').upsert({
        user_id: context.user.id, course_slug: courseSlug, assessment_attempt_id: attempt.data.id, revoked_at: null,
      }, { onConflict: 'user_id,course_slug' }).select('public_id,issued_at').single();
      if (issued.error) return json({ error: 'You passed, but certificate issuance could not be completed. Contact support with your assessment result.', code: 'CERTIFICATE_ISSUE_FAILED' }, 503);
      certificate = issued.data;
    }
    return json({ ok: true, result: attempt.data, feedback: graded.feedback, certificate });
  }
  return json({ error: 'Unsupported Academy action.' }, 400);
}
