import { NextRequest, NextResponse } from 'next/server';
import { getProfile } from '@/lib/auth';
import { enforceUserRateLimit } from '@/lib/rate-limit';
import { fetchPublicHtml, PublicSiteFetchError, validatePublicSiteUrl } from '@/lib/public-site-fetch';
import { PageSpeedInsightsError, runPageSpeedAudit } from '@/lib/page-speed-insights';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type CachedAudit = { expiresAt: number; payload: Record<string, unknown> };
const auditCache = new Map<string, CachedAudit>();
const AUDIT_CACHE_TTL_MS = 12 * 60 * 1000;

function normalizeAuditUrl(value: string) {
  const url = new URL(value);
  url.hash = '';
  url.hostname = url.hostname.toLowerCase();
  if ((url.protocol === 'https:' && url.port === '443') || (url.protocol === 'http:' && url.port === '80')) url.port = '';
  url.pathname = url.pathname.replace(/\/{2,}/g, '/');
  return url.toString();
}

function failedStrategy(strategy: 'mobile' | 'desktop', error: unknown) {
  return {
    strategy,
    lighthouseVersion: null,
    scores: { performance: null, accessibility: null, bestPractices: null, seo: null },
    metrics: [],
    recommendations: [],
    error: error instanceof PageSpeedInsightsError ? error.message : 'This Lighthouse strategy could not complete. You can still use the available audit results.',
  };
}

export async function POST(req: NextRequest) {
  const ctx = await getProfile(req);
  if (!ctx) return NextResponse.json({ error: 'Sign in to audit a website.' }, { status: 401 });

  const contentLength = Number(req.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > 4096) return NextResponse.json({ error: 'The request is too large.' }, { status: 413 });

  const limited = await enforceUserRateLimit(ctx.user.id, 'website-audit', 5, 60);
  if (limited) return limited;

  const body = await req.json().catch(() => null);
  const rawUrl = typeof body?.url === 'string' ? body.url.trim() : '';
  if (!rawUrl) return NextResponse.json({ error: 'Enter a website URL.' }, { status: 400 });

  try {
    const validatedUrl = validatePublicSiteUrl(rawUrl);
    const requestCacheKey = normalizeAuditUrl(validatedUrl.toString());
    const cached = auditCache.get(requestCacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return NextResponse.json(cached.payload, { headers: { 'Cache-Control': 'private, max-age=720', 'X-Audit-Cache': 'HIT' } });
    }
    if (cached) auditCache.delete(requestCacheKey);
    const result = await fetchPublicHtml(validatedUrl.toString(), 4_000);
    const cacheKey = normalizeAuditUrl(result.url);

    const { html, headers } = result;
    const [mobileResult, desktopResult, headerResult] = await Promise.allSettled([
      runPageSpeedAudit(result.url, 'mobile', process.env.PAGESPEED_INSIGHTS_API_KEY),
      runPageSpeedAudit(result.url, 'desktop', process.env.PAGESPEED_INSIGHTS_API_KEY),
      Promise.resolve().then(() => {
        const findings: string[] = [];
        const headerChecks: Array<[string, string]> = [
          ['content-security-policy', 'CSP'],
          ['strict-transport-security', 'HSTS'],
          ['x-content-type-options', 'X-Content-Type-Options'],
          ['referrer-policy', 'Referrer-Policy'],
        ];
        for (const [name, label] of headerChecks) if (!headers[name]) findings.push(`Missing ${label} response header.`);
        return findings;
      }),
    ]);

    const findings = headerResult.status === 'fulfilled' ? headerResult.value : ['Response-header checks could not complete.'];
    const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').trim().slice(0, 160);
    const scripts = (html.match(/<script\b/gi) || []).length;
    const images = (html.match(/<img\b/gi) || []).length;
    const insecure = (html.match(/http:\/\//gi) || []).length;
    const forms = (html.match(/<form\b/gi) || []).length;
    const risky = (html.match(/(?:eval\s*\(|document\.write\s*\(|innerHTML\s*=)/gi) || []).length;

    const mobile = mobileResult.status === 'fulfilled' ? mobileResult.value : failedStrategy('mobile', mobileResult.reason);
    const desktop = desktopResult.status === 'fulfilled' ? desktopResult.value : failedStrategy('desktop', desktopResult.reason);
    const payload = {
      ok: true,
      url: result.url,
      status: result.status,
      title,
      metrics: { scripts, images, forms, insecureReferences: insecure },
      security: { https: new URL(result.url).protocol === 'https:', riskyPatterns: risky, findings },
      lighthouse: { provider: 'Google PageSpeed Insights', mobile, desktop },
      note: 'Performance, accessibility, best-practices, and SEO scores are from Google Lighthouse. Security checks are heuristics, not a penetration test or malware scan.',
    };
    const cacheEntry = { expiresAt: Date.now() + AUDIT_CACHE_TTL_MS, payload };
    auditCache.set(cacheKey, cacheEntry);
    auditCache.set(requestCacheKey, cacheEntry);
    if (auditCache.size > 200) {
      const now = Date.now();
      for (const [key, entry] of auditCache) if (entry.expiresAt <= now) auditCache.delete(key);
      while (auditCache.size > 200) auditCache.delete(auditCache.keys().next().value!);
    }
    return NextResponse.json(payload, { headers: { 'Cache-Control': 'private, max-age=720', 'X-Audit-Cache': 'MISS' } });
  } catch (error) {
    if (error instanceof PageSpeedInsightsError) return NextResponse.json({ error: error.message }, { status: error.statusCode, headers: { 'Cache-Control': 'no-store' } });
    const status = error instanceof PublicSiteFetchError ? error.statusCode : 502;
    const message = error instanceof PublicSiteFetchError ? error.message : 'The website could not be audited.';
    return NextResponse.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } });
  }
}
