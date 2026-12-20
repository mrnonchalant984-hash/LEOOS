import { isIP } from 'node:net';
import { NextRequest, NextResponse } from 'next/server';
import { getProfile, adminSupabase } from '@/lib/auth';
import { enforceUserRateLimit } from '@/lib/rate-limit';
import { runSeoAudit } from '@/lib/agents/seo-audit';
import { runPageSpeedAudit, PageSpeedInsightsError } from '@/lib/page-speed-insights';
import { getSearchConsoleKeywordHistory, getSearchConsolePerformance, type SearchConsoleDimension } from '@/lib/google';
import { getWorkspaceManifest, getWorkspacePreviewFiles, mergeWorkspaceFiles } from '@/lib/workspace-source';
import { buildSafeSeoFixPlan, applyApprovedSeoFixes } from '@/lib/agents/seo-fixes';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DIMENSIONS = new Set<SearchConsoleDimension>(['query', 'page', 'country', 'device', 'date']);
const RESTRICTED_QUERY_TOPIC = /\b(weapon|firearm|knife|knives|self[- ]defen[sc]e|controlled substance|drug|intoxicant|casino|gambling|sports bet|betting|prediction market|nicotine|alcohol|dangerous challenge|stunt)\b/i;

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
  if (!['seo_audit', 'lighthouse', 'search_console', 'keyword_history', 'competitor_comparison', 'seo_fix_plan', 'seo_apply_fixes'].includes(action)) {
    return NextResponse.json({ error: 'Choose seo_audit, lighthouse, search_console, keyword_history, competitor_comparison, seo_fix_plan, or seo_apply_fixes.' }, { status: 400 });
  }
  if (!UUID.test(projectId)) return NextResponse.json({ error: 'A valid website project ID is required.' }, { status: 400 });

  const db = adminSupabase();
  let ownedProject = await db.from('website_projects').select('*').eq('id', projectId).eq('owner_user_id', context.user.id).maybeSingle();
  if (ownedProject.error) return NextResponse.json({ error: 'Website project ownership could not be verified.' }, { status: 503 });
  if (!ownedProject.data) {
    ownedProject = await db.from('website_projects').select('*').eq('source_project_id', projectId).eq('owner_user_id', context.user.id).maybeSingle();
    if (ownedProject.error) return NextResponse.json({ error: 'Website project ownership could not be verified.' }, { status: 503 });
  }
  if (!ownedProject.data) return NextResponse.json({ error: 'Website project not found.' }, { status: 404 });

  if (action === 'seo_fix_plan' || action === 'seo_apply_fixes') {
    const url = typeof body.url === 'string' ? body.url.trim() : '';
    if (!isPublicHttpUrl(url)) return NextResponse.json({ error: 'Provide a public project URL.' }, { status: 400 });
    const targetOrigin = new URL(url).origin;
    const projectRow = ownedProject.data as Record<string, unknown>;
    const domainCandidates = Object.entries(projectRow)
      .filter(([key, value]) => /url|domain|host|deploy|preview|production/i.test(key) && typeof value === 'string')
      .map(([, value]) => String(value).trim())
      .filter(Boolean);
    const ownsTargetOrigin = domainCandidates.some(value => {
      try {
        const candidate = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : 'https://' + value);
        return candidate.origin === targetOrigin;
      } catch { return false; }
    });
    if (!ownsTargetOrigin) {
      return NextResponse.json({
        error: 'The URL host could not be matched to a public URL or domain saved on this project. No source files were changed.',
        code: 'project_domain_not_verified',
      }, { status: 409 });
    }

    const workspaceProjectId = typeof projectRow.source_project_id === 'string' && UUID.test(projectRow.source_project_id)
      ? projectRow.source_project_id : projectId;
    try {
      const manifest = await getWorkspaceManifest(context.user.id, workspaceProjectId);
      const files = await getWorkspacePreviewFiles(context.user.id, workspaceProjectId);
      const latestManifest = await getWorkspaceManifest(context.user.id, workspaceProjectId);
      if (latestManifest.revision !== manifest.revision) {
        return NextResponse.json({ error: 'The workspace changed while the SEO fix plan was being prepared. Request a fresh plan.' }, { status: 409 });
      }
      if (!files || !Object.keys(files).length) {
        return NextResponse.json({ error: 'This project has no readable source files to fix. No changes were made.' }, { status: 404 });
      }
      const report = await runSeoAudit('Audit ' + url);
      if (report.status !== 'completed') {
        return NextResponse.json({ error: 'A fresh SEO audit must complete before source fixes can be prepared.', audit: report }, { status: 422 });
      }
      if (new URL(report.url).origin !== targetOrigin) {
        return NextResponse.json({ error: 'The audited page redirected to a different host. No source files were changed.' }, { status: 409 });
      }
      if (report.http_status < 200 || report.http_status >= 300) {
        return NextResponse.json({ error: 'The audited project page did not return a successful HTTP status. No source files were changed.', audit: report }, { status: 422 });
      }
      const projectName = String(projectRow.project_name || projectRow.name || 'Website').slice(0, 120);
      const plan = buildSafeSeoFixPlan(files, report.page, report.url, projectName);
      if (action === 'seo_fix_plan') {
        const [mobile, desktop] = await Promise.allSettled([
          runPageSpeedAudit(url, 'mobile', process.env.PAGESPEED_INSIGHTS_API_KEY),
          runPageSpeedAudit(url, 'desktop', process.env.PAGESPEED_INSIGHTS_API_KEY),
        ]);
        const summarizeLighthouse = (result: PromiseSettledResult<Awaited<ReturnType<typeof runPageSpeedAudit>>>) =>
          result.status === 'fulfilled'
            ? { status: 'completed', scores: result.value.scores, metrics: result.value.metrics, recommendations: result.value.recommendations.map(item => ({ ...item, auto_fix_supported: false, reason: 'This opportunity needs source-specific inspection; a generic code change could regress the site.' })) }
            : { status: 'unavailable', message: result.reason instanceof Error ? result.reason.message : 'Lighthouse could not complete.' };
        return NextResponse.json({
          status: 'plan_ready',
          project_id: workspaceProjectId,
          url: report.url,
          workspace_revision: manifest.revision,
          fixes: plan.map(({ id, file, summary }) => ({ id, file, summary })),
          manual_review: report.findings.filter(item => ['image_alt', 'page_noindex', 'robots_unavailable', 'sitemap_unavailable', 'broken_internal_links'].includes(item.code)),
          lighthouse_review: { mobile: summarizeLighthouse(mobile), desktop: summarizeLighthouse(desktop) },
          note: 'Only deterministic metadata changes to the matching source page are eligible for automatic application. Lighthouse opportunities are measured and prioritized but are not rewritten automatically without source-specific evidence. Image alt text, indexing directives, content and dependencies are never guessed or changed by this workflow.',
        }, { headers: { 'Cache-Control': 'private, no-store' } });
      }

      if (body.confirm !== true) {
        return NextResponse.json({ error: 'Explicit confirm=true and approved_fix_ids are required. No files were changed.' }, { status: 400 });
      }
      const expectedRevision = Number(body.expected_revision);
      if (!Number.isInteger(expectedRevision) || expectedRevision !== manifest.revision) {
        return NextResponse.json({ error: 'The workspace changed after the fix plan was prepared. Request a fresh plan before applying changes.' }, { status: 409 });
      }
      const approvedIds = Array.isArray(body.approved_fix_ids) ? body.approved_fix_ids : [];
      if (!approvedIds.length || approvedIds.length > 5 || approvedIds.some(id => typeof id !== 'string')) {
        return NextResponse.json({ error: 'Approve one or more exact fix IDs from the latest plan. No files were changed.' }, { status: 400 });
      }
      const applied = applyApprovedSeoFixes(files, plan, approvedIds);
      if (!applied.applied.length || applied.skipped.length) {
        return NextResponse.json({ error: 'The approved plan is stale or contains unsupported fix IDs. No files were changed.', skipped: applied.skipped }, { status: 409 });
      }
      const changedFiles = Object.fromEntries(applied.applied.map(id => {
        const fix = plan.find(item => item.id === id)!;
        return [fix.file, applied.files[fix.file]];
      }));
      const saved = await mergeWorkspaceFiles(context.user.id, workspaceProjectId, changedFiles, manifest.revision);
      const readback = await Promise.all(Object.entries(changedFiles).map(async ([file, expected]) => {
        const current = await getWorkspacePreviewFiles(context.user.id, workspaceProjectId);
        return { file, verified: current?.[file] === expected };
      }));
      if (readback.some(item => !item.verified)) {
        return NextResponse.json({ error: 'The source update was saved but read-back verification did not pass for every file.', saved, readback }, { status: 503 });
      }
      const [seoVerification, mobileResult, desktopResult] = await Promise.allSettled([
        runSeoAudit('Audit ' + url),
        runPageSpeedAudit(url, 'mobile', process.env.PAGESPEED_INSIGHTS_API_KEY),
        runPageSpeedAudit(url, 'desktop', process.env.PAGESPEED_INSIGHTS_API_KEY),
      ]);
      return NextResponse.json({
        status: 'applied',
        project_id: workspaceProjectId,
        saved,
        applied_fix_ids: applied.applied,
        readback,
        verification: {
          seo: seoVerification.status === 'fulfilled' ? seoVerification.value : { status: 'unavailable', message: 'SEO re-audit failed.' },
          lighthouse_mobile: mobileResult.status === 'fulfilled' ? mobileResult.value : { status: 'unavailable', message: mobileResult.reason instanceof Error ? mobileResult.reason.message : 'Mobile Lighthouse verification failed.' },
          lighthouse_desktop: desktopResult.status === 'fulfilled' ? desktopResult.value : { status: 'unavailable', message: desktopResult.reason instanceof Error ? desktopResult.reason.message : 'Desktop Lighthouse verification failed.' },
        },
        note: 'Source persistence and file read-back are verified separately from live SEO and Lighthouse results. A saved fix is not represented as a performance or ranking improvement unless the new measurements show it.',
      }, { headers: { 'Cache-Control': 'private, no-store' } });
    } catch (error) {
      const status = typeof error === 'object' && error && 'status' in error && typeof (error as { status?: unknown }).status === 'number'
        ? (error as { status: number }).status : 503;
      return NextResponse.json({ error: error instanceof Error ? error.message : 'SEO source fix workflow failed.' }, { status });
    }
  }

  if (action === 'seo_audit') {
    const url = typeof body.url === 'string' ? body.url.trim() : '';
    if (!isPublicHttpUrl(url)) return NextResponse.json({ error: 'Provide a public website URL.' }, { status: 400 });
    const report = await runSeoAudit('Audit ' + url);
    return NextResponse.json(report, { headers: { 'Cache-Control': 'private, no-store' } });
  }

  if (action === 'competitor_comparison') {
    const url = typeof body.url === 'string' ? body.url.trim() : '';
    const competitorUrl = typeof body.competitor_url === 'string' ? body.competitor_url.trim() : '';
    if (!isPublicHttpUrl(url) || !isPublicHttpUrl(competitorUrl) || new URL(url).origin === new URL(competitorUrl).origin) {
      return NextResponse.json({ error: 'Provide two different public website URLs.' }, { status: 400 });
    }
    const [primary, competitor] = await Promise.all([
      runSeoAudit('Audit ' + url),
      runSeoAudit('Audit ' + competitorUrl),
    ]);
    if (primary.status !== 'completed' || competitor.status !== 'completed') {
      return NextResponse.json({ error: 'Both public pages must pass the supported technical SEO audit before comparison.' }, { status: 422 });
    }
    type CompletedSeoAudit = Extract<Awaited<ReturnType<typeof runSeoAudit>>, { status: 'completed' }>;
    const signals = (report: CompletedSeoAudit) => ({
      url: report.url,
      http_status: report.http_status,
      title_length: report.page.title_length,
      description_length: report.page.description_length,
      h1_count: report.page.h1.length,
      internal_links_checked: report.page.internal_links_checked,
      broken_internal_links: report.page.broken_internal_links.length,
      images_missing_alt: report.page.images_missing_alt,
      valid_json_ld_scripts: report.page.valid_json_ld_scripts,
      critical_findings: report.summary.critical,
      high_findings: report.summary.high,
      medium_findings: report.summary.medium,
      low_findings: report.summary.low,
    });
    const a = signals(primary);
    const b = signals(competitor);
    return NextResponse.json({
      status: 'completed',
      comparison: { primary: a, competitor: b },
      differences: {
        title_length: a.title_length - b.title_length,
        description_length: a.description_length - b.description_length,
        h1_count: a.h1_count - b.h1_count,
        broken_internal_links: a.broken_internal_links - b.broken_internal_links,
        images_missing_alt: a.images_missing_alt - b.images_missing_alt,
        valid_json_ld_scripts: a.valid_json_ld_scripts - b.valid_json_ld_scripts,
        high_findings: a.high_findings - b.high_findings,
      },
      note: 'This compares sampled public technical SEO signals only. It does not estimate search rankings, traffic, or competitor performance.',
    }, { headers: { 'Cache-Control': 'private, no-store' } });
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
