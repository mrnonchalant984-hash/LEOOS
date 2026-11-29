import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireOwner } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const owner = await requireOwner(req);
  if (!owner) return NextResponse.json({ error: 'Owner authorization required.' }, { status: 403 });
  const db = adminSupabase();
  const [staff, events] = await Promise.all([
    db.from('profiles').select('id,email,full_name,created_at').eq('role','support_admin').order('created_at',{ascending:true}).limit(100),
    db.from('support_staff_role_events').select('id,target_user_id,previous_role,new_role,reason,created_at').order('created_at',{ascending:false}).limit(30),
  ]);
  if (staff.error || events.error) return NextResponse.json({ error: 'Support staff directory is unavailable.' }, { status: 503 });
  const ids = [...new Set((events.data || []).map(event => event.target_user_id))];
  const { data: profiles } = ids.length ? await db.from('profiles').select('id,email,full_name').in('id',ids) : { data: [] };
  return NextResponse.json({
    staff: staff.data || [],
    history: (events.data || []).map(event => ({ ...event, target: (profiles || []).find(profile => profile.id === event.target_user_id) || null })),
  }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== new URL(req.url).origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  const owner = await requireOwner(req);
  if (!owner) return NextResponse.json({ error: 'Owner authorization required.' }, { status: 403 });
  const body = await req.json().catch(() => null) as { action?: unknown; email?: unknown; reason?: unknown } | null;
  if (!['grant','revoke'].includes(String(body?.action)) || typeof body?.email !== 'string' ||
      body.email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim()) ||
      typeof body.reason !== 'string' || body.reason.trim().length < 5 || body.reason.length > 1000) {
    return NextResponse.json({ error: 'Provide a valid account email and a reason of at least five characters.' }, { status: 400 });
  }
  const db = adminSupabase();
  const email = body.email.trim().toLowerCase();
  const { data: target, error: lookupError } = await db.from('profiles').select('id,email,full_name,role').eq('email',email).maybeSingle();
  if (lookupError || !target) return NextResponse.json({ error: 'No Braverton account was found for that email.' }, { status: 404 });
  if (target.role === 'owner' || target.id === owner.user.id) return NextResponse.json({ error: 'The platform owner cannot be changed through support staff management.' }, { status: 409 });
  if (!['user','support_admin'].includes(target.role)) return NextResponse.json({ error: 'This account role cannot be changed through support staff management.' }, { status: 409 });
  const nextRole = body.action === 'grant' ? 'support_admin' : 'user';
  if (target.role === nextRole) return NextResponse.json({ error: nextRole === 'support_admin' ? 'This account is already support staff.' : 'This account is not support staff.' }, { status: 409 });
  const { data: updated, error: updateError } = await db.from('profiles').update({ role: nextRole }).eq('id',target.id).eq('role',target.role).select('id,email,full_name,role').maybeSingle();
  if (updateError || !updated) return NextResponse.json({ error: 'Support staff role could not be changed; refresh and retry.' }, { status: 409 });
  const { error: auditError } = await db.from('support_staff_role_events').insert({
    actor_id: owner.user.id, target_user_id: target.id,
    previous_role: target.role, new_role: nextRole, reason: body.reason.trim(),
  });
  if (auditError) {
    await db.from('profiles').update({ role: target.role }).eq('id',target.id).eq('role',nextRole);
    return NextResponse.json({ error: 'Role change was rolled back because its audit record could not be saved.' }, { status: 503 });
  }
  return NextResponse.json({ user: updated, changed: true }, { status: 200 });
}
