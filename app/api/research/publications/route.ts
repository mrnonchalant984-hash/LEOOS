import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireOwner } from '@/lib/auth';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
export async function GET() {
  try {
    const { data, error } = await adminSupabase().from('research_publications').select('slug,title,abstract,authors,publication_url,artifact_url,methodology_url,published_at').eq('status','published').order('published_at',{ascending:false}).limit(100);
    if (error) throw error;
    return json({ publications: data ?? [] });
  } catch { return json({ error: 'Published research is unavailable until the ecosystem migration is applied.', code: 'RESEARCH_PUBLICATIONS_UNAVAILABLE' }, 503); }
}
export async function POST(req: NextRequest) {
  const owner = await requireOwner(req);
  if (!owner) return json({ error: 'Owner access and trusted-device verification are required.' }, 403);
  const body = await req.json().catch(() => null);
  const slug = typeof body?.slug === 'string' ? body.slug.trim().toLowerCase() : '';
  const title = typeof body?.title === 'string' ? body.title.trim() : '';
  const abstract = typeof body?.abstract === 'string' ? body.abstract.trim() : '';
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || title.length < 5 || title.length > 200 || abstract.length < 30 || abstract.length > 5000) return json({ error: 'Provide a valid slug, title and abstract.' }, 400);
  const safeUrl = (value: unknown) => { if (!value) return null; try { const url = new URL(value as string); return ['http:','https:'].includes(url.protocol) ? url.toString() : false; } catch { return false; } };
  const publicationUrl = safeUrl(body.publication_url), artifactUrl = safeUrl(body.artifact_url), methodologyUrl = safeUrl(body.methodology_url);
  if (publicationUrl === false || artifactUrl === false || methodologyUrl === false) return json({ error: 'Publication links must be public HTTP or HTTPS URLs.' }, 400);
  const authors = Array.isArray(body.authors) ? body.authors.filter((name: unknown) => typeof name === 'string' && name.trim().length > 0 && name.trim().length <= 120).slice(0,30) : [];
  try {
    const { data, error } = await adminSupabase().from('research_publications').insert({ slug,title,abstract,authors,publication_url:publicationUrl,artifact_url:artifactUrl,methodology_url:methodologyUrl,status:'published',published_at:new Date().toISOString() }).select('slug,title,published_at').single();
    if (error) throw error;
    return json({ ok: true, publication: data }, 201);
  } catch { return json({ error: 'The research publication could not be saved.', code: 'RESEARCH_PUBLICATION_SAVE_FAILED' }, 503); }
}