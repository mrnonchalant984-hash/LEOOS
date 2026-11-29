import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getUserFromRequest, requireSupportStaff } from '@/lib/auth';
import { enforceUserRateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const BUCKET = 'support-attachments';
const MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED = new Set(['image/png','image/jpeg','image/webp','application/pdf','text/plain']);

async function ticketAccess(req: NextRequest, ticketId: string) {
  const staff = await requireSupportStaff(req);
  const user = staff?.user || await getUserFromRequest(req);
  if (!user) return { error: NextResponse.json({ error: 'Authentication required.' }, { status: 401 }) };
  const db = adminSupabase();
  const { data: ticket, error } = await db.from('marketplace_support_tickets')
    .select('id,user_id,status').eq('id',ticketId).maybeSingle();
  if (error || !ticket || (!staff && ticket.user_id !== user.id)) {
    return { error: NextResponse.json({ error: 'Ticket not found.' }, { status: 404 }) };
  }
  return { db, ticket, user, isStaff: Boolean(staff) };
}

function safeFileName(value: unknown) {
  if (typeof value !== 'string') return null;
  const name = value.normalize('NFKC').replace(/[\\/\\\\\x00-\x1f\x7f]/g,'_').replace(/\.\./g,'_').trim().slice(0,150);
  return name && name !== '.' ? name : null;
}

function sniffContentType(bytes: Uint8Array): string | null {
  if (bytes.length >= 8 && bytes[0]===0x89 && bytes[1]===0x50 && bytes[2]===0x4e && bytes[3]===0x47 && bytes[4]===0x0d && bytes[5]===0x0a && bytes[6]===0x1a && bytes[7]===0x0a) return 'image/png';
  if (bytes.length >= 3 && bytes[0]===0xff && bytes[1]===0xd8 && bytes[2]===0xff) return 'image/jpeg';
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0,4))==='RIFF' && String.fromCharCode(...bytes.slice(8,12))==='WEBP') return 'image/webp';
  if (bytes.length >= 5 && String.fromCharCode(...bytes.slice(0,5))==='%PDF-') return 'application/pdf';
  if (bytes.length && !bytes.slice(0,Math.min(bytes.length,8192)).includes(0)) {
    try { new TextDecoder('utf-8',{fatal:true}).decode(bytes); return 'text/plain'; } catch { return null; }
  }
  return null;
}

export async function GET(req: NextRequest) {
  const ticketId = req.nextUrl.searchParams.get('ticketId') || '';
  const attachmentId = req.nextUrl.searchParams.get('attachmentId') || '';
  const db = adminSupabase();
  if (attachmentId) {
    const { data: attachment, error } = await db.from('support_attachments').select('*').eq('id',attachmentId).maybeSingle();
    if (error || !attachment) return NextResponse.json({ error: 'Attachment not found.' }, { status: 404 });
    const access = await ticketAccess(req,attachment.ticket_id);
    if ('error' in access) return access.error;
    const { data: file, error: downloadError } = await db.storage.from(BUCKET).download(attachment.storage_path);
    if (downloadError || !file) return NextResponse.json({ error: 'Attachment file is unavailable.' }, { status: 404 });
    const bytes = new Uint8Array(await file.arrayBuffer());
    return new NextResponse(bytes, { headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Length': String(bytes.byteLength),
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(attachment.file_name)}`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    }});
  }
  if (!/^[0-9a-f-]{36}$/i.test(ticketId)) return NextResponse.json({ error: 'A valid ticket ID is required.' }, { status: 400 });
  const access = await ticketAccess(req,ticketId);
  if ('error' in access) return access.error;
  const { data, error } = await db.from('support_attachments')
    .select('id,ticket_id,file_name,content_type,size_bytes,created_at,uploaded_by')
    .eq('ticket_id',ticketId).order('created_at',{ascending:true}).limit(10);
  if (error) return NextResponse.json({ error: 'Attachments could not be listed.' }, { status: 503 });
  return NextResponse.json({ attachments: data || [] }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== new URL(req.url).origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  const body = await req.json().catch(() => null) as { action?: unknown; ticketId?: unknown; fileName?: unknown; contentType?: unknown; sizeBytes?: unknown; path?: unknown; token?: unknown } | null;
  if (typeof body?.ticketId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.ticketId)) return NextResponse.json({ error: 'A valid ticket ID is required.' }, { status: 400 });
  const access = await ticketAccess(req,body.ticketId);
  if ('error' in access) return access.error;
  const limited = await enforceUserRateLimit(access.user.id,'braverton-support-attachment',15,3600);
  if (limited) return limited;
  const db = access.db;

  if (body.action === 'create_upload') {
    const fileName = safeFileName(body.fileName);
    if (!fileName || typeof body.contentType !== 'string' || !ALLOWED.has(body.contentType) ||
        typeof body.sizeBytes !== 'number' || !Number.isInteger(body.sizeBytes) || body.sizeBytes < 1 || body.sizeBytes > MAX_BYTES) {
      return NextResponse.json({ error: 'Only PNG, JPEG, WEBP, PDF and plain-text files up to 8 MB are accepted.' }, { status: 400 });
    }
    const { count, error: countError } = await db.from('support_attachments').select('id',{count:'exact',head:true}).eq('ticket_id',body.ticketId);
    if (countError) return NextResponse.json({ error: 'Attachment limit could not be checked.' }, { status: 503 });
    if ((count || 0) >= 10) return NextResponse.json({ error: 'This ticket already has the maximum of 10 attachments.' }, { status: 409 });
    const path = `${access.ticket.id}/${access.ticket.user_id}/${randomUUID()}-${fileName}`;
    const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(path,{upsert:false});
    if (error || !data?.token || !data?.signedUrl) return NextResponse.json({ error: 'A secure upload URL could not be created.' }, { status: 503 });
    return NextResponse.json({ path, token:data.token, signedUrl:data.signedUrl, bucket:BUCKET, expiresInSeconds:120 }, { headers: { 'Cache-Control':'no-store' } });
  }

  if (body.action === 'complete') {
    if (typeof body.path !== 'string' || typeof body.contentType !== 'string' || !ALLOWED.has(body.contentType) ||
        !body.path.startsWith(`${access.ticket.id}/${access.ticket.user_id}/`)) {
      return NextResponse.json({ error: 'Invalid attachment upload confirmation.' }, { status: 400 });
    }
    const { data: file, error: fileError } = await db.storage.from(BUCKET).download(body.path);
    if (fileError || !file) return NextResponse.json({ error: 'Uploaded file could not be verified.' }, { status: 404 });
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.byteLength < 1 || bytes.byteLength > MAX_BYTES || sniffContentType(bytes) !== body.contentType) {
      await db.storage.from(BUCKET).remove([body.path]);
      return NextResponse.json({ error: 'File content did not match an allowed file type or size.' }, { status: 400 });
    }
    const fileName = safeFileName(body.path.split('/').pop()?.replace(/^[0-9a-f-]{36}-/i,''));
    if (!fileName) { await db.storage.from(BUCKET).remove([body.path]); return NextResponse.json({ error:'Invalid file name.' },{status:400}); }
    const { data: attachment, error } = await db.from('support_attachments').insert({
      ticket_id:access.ticket.id,uploaded_by:access.user.id,storage_path:body.path,
      file_name:fileName,content_type:body.contentType,size_bytes:bytes.byteLength,
    }).select('id,ticket_id,file_name,content_type,size_bytes,created_at').single();
    if (error || !attachment) {
      await db.storage.from(BUCKET).remove([body.path]);
      return NextResponse.json({ error: 'Attachment record could not be saved.' }, { status: 503 });
    }
    return NextResponse.json({ attachment }, { status: 201 });
  }
  return NextResponse.json({ error: 'Unsupported attachment action.' }, { status: 400 });
}
