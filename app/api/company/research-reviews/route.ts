import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireOwner } from '@/lib/auth';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });

export async function GET(req: NextRequest) {
  const owner = await requireOwner(req);
  if (!owner) return json({ error: 'Owner access and trusted-device verification are required.' }, 403);
  const db = adminSupabase();
  const [submissions, assignments, reviews] = await Promise.all([
    db.from('research_submissions').select('id,title,research_area,status,submitted_at').in('status', ['submitted','in_review']).order('submitted_at', { ascending: false }).limit(100),
    db.from('research_review_assignments').select('id,submission_id,reviewer_id,status,assigned_at,due_at,completed_at').order('assigned_at', { ascending: false }).limit(300),
    db.from('research_peer_reviews').select('id,assignment_id,overall_score,recommendation,strengths,concerns,review_text,submitted_at').order('submitted_at', { ascending: false }).limit(300),
  ]);
  const failure = [submissions, assignments, reviews].find(result => result.error);
  if (failure?.error) return json({ error: 'Peer review operations are unavailable until the research review schema is applied.' }, 503);
  return json({ submissions: submissions.data ?? [], assignments: assignments.data ?? [], reviews: reviews.data ?? [] });
}

export async function POST(req: NextRequest) {
  const owner = await requireOwner(req);
  if (!owner) return json({ error: 'Owner access and trusted-device verification are required.' }, 403);
  const body = await req.json().catch(() => null);
  const submissionId = typeof body?.submission_id === 'string' ? body.submission_id : '';
  const email = typeof body?.reviewer_email === 'string' ? body.reviewer_email.trim().toLowerCase() : '';
  const dueAt = typeof body?.due_at === 'string' && body.due_at ? new Date(body.due_at) : null;
  if (!submissionId || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'Provide a research submission and the registered reviewer email.' }, 400);
  if (dueAt && (!Number.isFinite(dueAt.getTime()) || dueAt.getTime() < Date.now() + 60_000 || dueAt.getTime() > Date.now() + 90 * 86400_000)) return json({ error: 'Review due date must be between one minute and 90 days from now.' }, 400);
  const db = adminSupabase();
  const { data: submission, error: submissionError } = await db.from('research_submissions').select('id,status,user_id').eq('id', submissionId).maybeSingle();
  if (submissionError) return json({ error: 'The research submission could not be loaded.' }, 503);
  if (!submission || !['submitted','in_review'].includes(submission.status)) return json({ error: 'This submission is not available for peer review.' }, 404);
  const { data: users, error: usersError } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (usersError) return json({ error: 'Reviewer accounts could not be verified.' }, 503);
  const reviewer = users.users.find(user => user.email?.toLowerCase() === email);
  if (!reviewer) return json({ error: 'No registered Braverton account matches that reviewer email.' }, 404);
  if (reviewer.id === owner.user.id || reviewer.id === submission.user_id) return json({ error: 'The submission author and company owner cannot act as its peer reviewer.' }, 400);
  const { data, error } = await db.from('research_review_assignments').insert({
    submission_id: submissionId, reviewer_id: reviewer.id, assigned_by: owner.user.id,
    due_at: dueAt?.toISOString() ?? null,
  }).select('id,submission_id,reviewer_id,status,assigned_at,due_at').single();
  if (error) return json({ error: 'The reviewer could not be assigned. They may already have an active assignment.' }, 409);
  const { error: updateError } = await db.from('research_submissions').update({ status: 'in_review' }).eq('id', submissionId);
  if (updateError) return json({ error: 'The reviewer was assigned, but the submission status could not be updated.' }, 503);
  return json({ ok: true, assignment: data }, 201);
}
