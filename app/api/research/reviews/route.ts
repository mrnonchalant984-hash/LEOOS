import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile } from '@/lib/auth';
import { enforceUserRateLimit } from '@/lib/rate-limit';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });

export async function GET(req: NextRequest) {
  const auth = await getProfile(req);
  if (!auth) return json({ error: 'Sign in to access assigned peer reviews.' }, 401);
  const db = adminSupabase();
  const { data: assignments, error } = await db.from('research_review_assignments')
    .select('id,submission_id,status,assigned_at,due_at')
    .eq('reviewer_id', auth.user.id).eq('status', 'assigned').order('due_at', { ascending: true }).limit(50);
  if (error) return json({ error: 'Your review assignments are unavailable.', code: 'REVIEW_ASSIGNMENTS_UNAVAILABLE' }, 503);
  const ids = (assignments ?? []).map(item => item.submission_id);
  const { data: submissions, error: submissionError } = ids.length
    ? await db.from('research_submissions').select('id,title,abstract,research_area,artifact_url,methodology_url,submitted_at').in('id', ids)
    : { data: [], error: null };
  if (submissionError) return json({ error: 'Assigned research records could not be loaded.' }, 503);
  const byId = new Map((submissions ?? []).map(item => [item.id, item]));
  return json({ assignments: (assignments ?? []).map(item => ({ ...item, submission: byId.get(item.submission_id) ?? null })).filter(item => item.submission) });
}

export async function POST(req: NextRequest) {
  const auth = await getProfile(req);
  if (!auth) return json({ error: 'Sign in to submit a peer review.' }, 401);
  const limited = await enforceUserRateLimit(auth.user.id, 'research-peer-review', 10, 60);
  if (limited) return limited;
  const body = await req.json().catch(() => null);
  const assignmentId = typeof body?.assignment_id === 'string' ? body.assignment_id : '';
  const score = Number(body?.overall_score);
  const recommendation = typeof body?.recommendation === 'string' ? body.recommendation : '';
  const strengths = typeof body?.strengths === 'string' ? body.strengths.trim() : '';
  const concerns = typeof body?.concerns === 'string' ? body.concerns.trim() : '';
  const reviewText = typeof body?.review_text === 'string' ? body.review_text.trim() : '';
  if (!assignmentId || !Number.isInteger(score) || score < 1 || score > 5 || !['accept','revise','reject'].includes(recommendation) || strengths.length < 20 || strengths.length > 3000 || concerns.length < 20 || concerns.length > 3000 || reviewText.length < 50 || reviewText.length > 5000) {
    return json({ error: 'Provide a score, recommendation, strengths, concerns and a review within the stated limits.' }, 400);
  }
  const db = adminSupabase();
  const { data: assignment, error: assignmentError } = await db.from('research_review_assignments')
    .select('id,submission_id').eq('id', assignmentId).eq('reviewer_id', auth.user.id).eq('status', 'assigned').maybeSingle();
  if (assignmentError) return json({ error: 'Your assignment could not be verified.' }, 503);
  if (!assignment) return json({ error: 'This review assignment is not active for your account.' }, 404);
  const { data, error } = await db.from('research_peer_reviews').insert({
    assignment_id: assignment.id, overall_score: score, recommendation, strengths, concerns, review_text: reviewText,
  }).select('id,assignment_id,overall_score,recommendation,submitted_at').single();
  if (error) return json({ error: 'Your peer review could not be saved.', code: 'PEER_REVIEW_SAVE_FAILED' }, 503);
  const { error: updateError } = await db.from('research_review_assignments').update({ status: 'submitted', completed_at: new Date().toISOString() }).eq('id', assignment.id).eq('status', 'assigned');
  if (updateError) return json({ error: 'The review was saved, but assignment status could not be updated. Contact research operations.' }, 503);
  return json({ ok: true, review: data }, 201);
}
