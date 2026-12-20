import { isIP } from 'node:net';
import { NextRequest, NextResponse } from 'next/server';
import { getProfile, adminSupabase } from '@/lib/auth';
import { enforceUserRateLimit } from '@/lib/rate-limit';
import { runSeoAudit } from '@/lib/agents/seo-audit';
import { runPageSpeedAudit, PageSpeedInsightsError } from '@/lib/page-speed-insights';
import { getSearchConsoleKeywordHistory, getSearchConsolePerformance, type SearchConsoleDimension } from '@/lib/google';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DIMENSIONS = new Set<SearchConsoleDimension>(['query', 'page', 'country', 'device', 'date']);
const RESTRICTED_QUERY_TOPIC = /\\b(weapon|firearm|knife|knives|self[- ]defen[sc]e|controlled substance|drug|intoxicant|casino|gambling|sports bet|betting|prediction market|nicotine|alcohol|dangerous challenge|stunt)\\b/i;

function isPublicHttpUrl(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    return ['http:', 'https:'].includes(url.protocol) &&
      !url.username && !url.password &&
      !isIP(host) && host !== 'localhost' &&
      !host.endsWith('.localhost') && !host.endsWith('.local') &&
      !host.endsWith('.internal') && host.includes('.');
  } catch {
    return false;
  }
}

function isSearchConsoleProperty(value: string) {
  if (/^sc-domain:[a-z0-9.-]+$/i.test(value)) return true;
  return isPublicHttpUrl(value) && value.startsWith('https://');
}

function dateOffset(days: number) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

export async function POST(req: NextRequest) {
  const context = await getProfile(req);
  if (!context) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  const limited = await enforceUserRateLimit(context.user.id, 'bram-website-insights', 12, 3600);
  if (limited) return limited;

  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'A valid website-insights request is required.' }, { status: 400 });
  const action = typeof body.action === 'string' ? body.action : '';
  const projectId = typeof body.project_id === 'string' ? body.project_id.trim() : '';
  if (!['seo_audit', 'lighthouse', 'search_console', 'keyword_history'].includes(action)) {
    return NextResponse.json({ error: 'Choose seo_audit, lighthouse, search_console, or keyword_history.' }, { status: 400 });
  }
  if (!UUID.test(projectId)) return NextResponse.json({ error: 'A valid website project ID is required.' }, { status: 400 });

  const db = adminSupabase();
  let ownedProject = await db.from('website_projects').select('id').eq('id', projectId).eq('owner_user_id', context.user.id).maybeSingle();
  if (ownedProject.error) return NextResponse.json({ error: 'Website project ownership could not be verified.' }, { status: 503 });
  if (!ownedProject.data) {
    ownedProject = await db.from('website_projects').select('id').eq('source_project_id', projectId).eq('owner_user_id', context.user.id).maybeSingle();
    if (ownedProject.error) return NextResponse.json({ error: 'Website project ownership could not be verified.' }, { status: 503 });
  }
  if (!ownedProject.data) return NextResponse.json({ error: 'Website project not found.' }, { status: 404 });

  if (action === 'seo_audit') {
    const url = typeof body.url === 'string' ? body.url.trim() : '';
    if (!isPublicHttpUrl(url)) return NextResponse.json({ error: 'Provide a public website URL.' }, { status: 400 });
    const report = await runSeoAudit('Audit ' + url);
    return NextResponse.json(report, { headers: { 'Cache-Control': 'private, no-store' } });
  }

  if (action === 'lighthouse') {
    const url = typeof body.url === 'string' ? body.url.trim() : '';
    const strategy = body.strategy === 'desktop' ? 'desktop' : body.strategy === 'mobile' ? 'mobile' : null;
    if (!strategy || !isPublicHttpUrl(url)) return NextResponse.json({ error: 'Provide a public website URL and choose mobile or desktop Lighthouse strategy.' }, { status: 400 });
    try {
      const report = await runPageSpeedAudit(url, strategy, process.env.PAGESPEED_INSIGHTS_API_KEY);
      return NextResponse.json({ status: 'completed', url, ...report }, { headers: { 'Cache-Control': 'private, no-store' } });
    } catch (error) {
      const status = error instanceof PageSpeedInsightsError ? error.statusCode : 502;
      return NextResponse.json({ error: error instanceof Error ? error.message : 'Lighthouse audit failed.' }, { status });
    }
  }

  const siteUrl = typeof body.site_url === 'string' ? body.site_url.trim() : '';
  if (!isSearchConsoleProperty(siteUrl)) return NextResponse.json({ error: 'Provide an HTTPS URL-prefix property or an sc-domain: property.' }, { status: 400 });
  const endDate = typeof body.end_date === 'string' && DATE.test(body.end_date) ? body.end_date : dateOffset(2);
  const startDate = typeof body.start_date === 'string' && DATE.test(body.start_date) ? body.start_date : dateOffset(29);
  if (startDate > endDate) return NextResponse.json({ error: 'The start date must be on or before the end date.' }, { status: 400 });
  if (action === 'keyword_history') {
    const query = typeof body.query === 'string' ? body.query.trim() : '';
    if (!query || query.length > 120) return NextResponse.json({ error: 'Provide a search query of 1–120 characters.' }, { status: 400 });
    if (RESTRICTED_QUERY_TOPIC.test(query)) return NextResponse.json({ error: 'This search topic is not supported.' }, { status: 400 });
    try {
      const report = await getSearchConsoleKeywordHistory(siteUrl, startDate, endDate, query);
      return NextResponse.json({ status: 'completed', ...report }, { headers: { 'Cache-Control': 'private, no-store' } });
    } catch {
      return NextResponse.json({
        error: 'Historical keyword performance is unavailable. Confirm that the configured Google service account can access this Search Console property.',
        code: 'search_console_keyword_history_unavailable',
      }, { status: 503 });
    }
  }
  const dimension = typeof body.dimension === 'string' && DIMENSIONS.has(body.dimension as SearchConsoleDimension)
    ? body.dimension as SearchConsoleDimension : 'query';
  try {
    const report = await getSearchConsolePerformance(siteUrl, startDate, endDate, dimension, 100);
    const safeReport = dimension === 'query'
      ? { ...report, rows: report.rows.filter(row => !RESTRICTED_QUERY_TOPIC.test(row.key)) }
      : report;
    return NextResponse.json({ status: 'completed', ...safeReport }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return NextResponse.json({
      error: 'Search Console data is unavailable for this property. Confirm that the configured Braverton Google service account has access to this exact Search Console property.',
      code: 'search_console_property_unavailable',
    }, { status: 503 });
  }
}
