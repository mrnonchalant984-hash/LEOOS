import { fetchPublicHtml, fetchPublicText, PublicSiteFetchError } from '../public-site-fetch.ts';

type FetchResult = {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  html: string;
  url: string;
};
type Fetchers = {
  fetchHtml: (url: string) => Promise<FetchResult>;
  fetchText: (url: string) => Promise<FetchResult>;
  measurePageSpeed?: (url: string) => Promise<SeoPerformanceReport>;
};
type Finding = { severity: 'critical' | 'high' | 'medium' | 'low' | 'info'; code: string; finding: string; evidence: string };

export type SeoAuditCompletedReport = {
  status: 'completed';
  audit_type: string;
  audited_at: string;
  url: string;
  http_status: number;
  page: {
    title: string; title_length: number; description: string; description_length: number;
    canonical: string | null; robots_meta: string | null; x_robots_tag: string | null;
    h1: string[]; h2_count: number; internal_link_count: number; internal_links_checked: number;
    broken_internal_links: Array<{ url: string; status: number }>;
    image_count: number; images_missing_alt: number; json_ld_scripts: number; valid_json_ld_scripts: number;
    og_title: string | null; og_description: string | null; twitter_card: string | null;
  };
  crawl: {
    robots_url: string; robots_http_status: number | null; robots_sitemap_directive: string | null;
    sitemap_url: string | null; sitemap_http_status: number | null; sitemap_url_count: number;
  };
  adsense: { publisher_meta_present: boolean; ads_script_present: boolean; status: 'tag_detected' | 'not_detected'; note: string };
  performance:
    | { status: 'measured'; strategy: 'mobile'; scores: { performance: number | null; seo: number | null; accessibility: number | null; best_practices: number | null }; metrics: { lcp_ms: number | null; cls: number | null; inp_ms: number | null; fcp_ms: number | null; speed_index_ms: number | null; total_blocking_time_ms: number | null } }
    | { status: 'not_measured'; reason: string };
  search_console: { status: 'not_accessible'; reason: string };
  repository: { status: 'not_read'; reason: string };
  findings: Finding[];
  summary: { finding_count: number; critical: number; high: number; medium: number; low: number };
};
export type SeoAuditFailedReport = { status: 'failed'; error_code: string; message: string; url?: string };
export type SeoAuditReport = SeoAuditCompletedReport | SeoAuditFailedReport;

function cleanText(value: string) {
  return value.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/\s+/g, ' ').trim();
}

function meta(html: string, key: string, attribute: 'name' | 'property' = 'name') {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`<meta\\b(?=[^>]*\\b${attribute}\\s*=\\s*["']${escaped}["'])[^>]*\\bcontent\\s*=\\s*["']([^"']*)["'][^>]*>`, 'i');
  const match = html.match(pattern);
  return match ? cleanText(match[1]) : '';
}

function header(headers: FetchResult['headers'], name: string) {
  const value = headers[name.toLowerCase()];
  return Array.isArray(value) ? value.join(', ') : value || '';
}

function urlsFromSitemap(xml: string) {
  return [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)].map(match => cleanText(match[1])).slice(0, 5000);
}

type SeoPerformanceReport = SeoAuditCompletedReport['performance'];

async function measurePageSpeedInsights(url: string): Promise<SeoPerformanceReport> {
  try {
    const endpoint = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed');
    endpoint.searchParams.set('url', url);
    endpoint.searchParams.set('strategy', 'mobile');
    for (const category of ['performance', 'seo', 'accessibility', 'best-practices']) endpoint.searchParams.append('category', category);
    if (process.env.GOOGLE_PAGESPEED_API_KEY) endpoint.searchParams.set('key', process.env.GOOGLE_PAGESPEED_API_KEY);
    const response = await fetch(endpoint, { cache: 'no-store', signal: AbortSignal.timeout(25000) });
    if (!response.ok) return { status: 'not_measured', reason: 'Google PageSpeed Insights returned HTTP ' + response.status + '.' };
    const payload = await response.json() as { lighthouseResult?: { categories?: Record<string, { score?: number | null }>; audits?: Record<string, { numericValue?: number | null }> } };
    const lighthouse = payload.lighthouseResult;
    if (!lighthouse?.categories || !lighthouse.audits) return { status: 'not_measured', reason: 'PageSpeed Insights did not return a complete Lighthouse report.' };
    const score = (key: string) => {
      const value = lighthouse.categories?.[key]?.score;
      return typeof value === 'number' ? Math.round(value * 100) : null;
    };
    const metric = (key: string) => {
      const value = lighthouse.audits?.[key]?.numericValue;
      return typeof value === 'number' && Number.isFinite(value) ? Number(value.toFixed(2)) : null;
    };
    return {
      status: 'measured',
      strategy: 'mobile',
      scores: {
        performance: score('performance'),
        seo: score('seo'),
        accessibility: score('accessibility'),
        best_practices: score('best-practices'),
      },
      metrics: {
        lcp_ms: metric('largest-contentful-paint'),
        cls: metric('cumulative-layout-shift'),
        inp_ms: metric('interaction-to-next-paint'),
        fcp_ms: metric('first-contentful-paint'),
        speed_index_ms: metric('speed-index'),
        total_blocking_time_ms: metric('total-blocking-time'),
      },
    };
  } catch (error) {
    const reason = error instanceof Error && error.name === 'TimeoutError'
      ? 'PageSpeed Insights timed out after 25 seconds.'
      : 'PageSpeed Insights could not be reached for this audit.';
    return { status: 'not_measured', reason };
  }
}

export async function runSeoAudit(task: string, fetchers?: Fetchers): Promise<SeoAuditReport> {
  const customFetchers = Boolean(fetchers);
  const activeFetchers: Fetchers = fetchers || {
    fetchHtml: fetchPublicHtml as Fetchers['fetchHtml'],
    fetchText: fetchPublicText as Fetchers['fetchText'],
  };
  const candidates = [...task.matchAll(/https?:\/\/[^\s<>"')]+/gi)].map(match => match[0].replace(/[.,;]+$/, ''));
  const target = candidates.find(candidate => {
    try { return !/github\.com$/i.test(new URL(candidate).hostname) && !/github\.com\//i.test(candidate); }
    catch { return false; }
  });
  if (!target) {
    return { status: 'failed', error_code: 'seo_target_missing', message: 'Include a public website URL in the task.' };
  }

  try {
    const page = await activeFetchers.fetchHtml(target);
    const html = page.html;
    const performance = activeFetchers.measurePageSpeed ? await activeFetchers.measurePageSpeed(page.url) : customFetchers ? { status: 'not_measured' as const, reason: 'The supplied audit fetcher did not include a PageSpeed Insights provider.' } : await measurePageSpeedInsights(page.url);
    const restrictedTopic = /\b(weapon|firearm|knife|knives|self[- ]defen[sc]e|controlled substance|drug|intoxicant|casino|gambling|sports bet|betting|prediction market|nicotine|alcohol|dangerous challenge|stunt)\b/i;
    if (restrictedTopic.test(target + ' ' + html.slice(0, 30000))) return { status: 'failed', error_code: 'unsupported_site_topic', message: 'This website audit topic is not supported.' };
    const title = cleanText(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '');
    const description = meta(html, 'description');
    const canonical = html.match(/<link\b(?=[^>]*\brel\s*=\s*["'][^"']*canonical[^"']*["'])[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/i)?.[1] || '';
    const robotsMeta = meta(html, 'robots');
    const xRobotsTag = header(page.headers, 'x-robots-tag');
    const h1 = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map(match => cleanText(match[1]));
    const h2Count = [...html.matchAll(/<h2\b/gi)].length;
    const images = [...html.matchAll(/<img\b[^>]*>/gi)].map(match => match[0]);
    const imagesMissingAlt = images.filter(image => !/\balt\s*=\s*["'][^"']*["']/i.test(image)).length;
    const origin = new URL(page.url).origin;
    const internalLinkUrls = [...new Set([...html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["']/gi)]
      .map(match => {
        try {
          const link = new URL(match[1], page.url);
          return link.origin === origin && ['http:', 'https:'].includes(link.protocol) ? link.toString() : '';
        } catch { return ''; }
      }).filter(Boolean))].slice(0, 12);
    const internalLinkChecks = await Promise.all(internalLinkUrls.map(async url => {
      try {
        const response = await activeFetchers.fetchText(url);
        return { url, status: response.status };
      } catch {
        return { url, status: 0 };
      }
    }));
    const brokenInternalLinks = internalLinkChecks.filter(item => item.status === 0 || item.status >= 400);
    const jsonLdBlocks = [...html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
      .map(match => match[1].trim());
    const parsedJsonLd = jsonLdBlocks.map(block => {
      try { return { valid: true, value: JSON.parse(block) as unknown }; }
      catch { return { valid: false, value: null }; }
    });
    const hasSchemaType = (value: unknown): boolean => {
      if (!value || typeof value !== 'object') return false;
      if (Array.isArray(value)) return value.some(hasSchemaType);
      const item = value as Record<string, unknown>;
      return Boolean(item['@type']) || (Array.isArray(item['@graph']) && item['@graph'].some(hasSchemaType));
    };
    const jsonLdCount = jsonLdBlocks.length;
    const validJsonLdCount = parsedJsonLd.filter(item => item.valid && hasSchemaType(item.value)).length;
    const ogTitle = meta(html, 'og:title', 'property');
    const ogDescription = meta(html, 'og:description', 'property');
    const twitterCard = meta(html, 'twitter:card');
    const adsenseMeta = meta(html, 'google-adsense-account');
    const adsenseScript = /(?:pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js|adsbygoogle\.js)/i.test(html);

    let robotsStatus: number | null = null;
    let robotsText = '';
    try {
      const robots = await activeFetchers.fetchText(new URL('/robots.txt', origin).toString());
      robotsStatus = robots.status;
      robotsText = robots.html;
    } catch (error) {
      robotsText = error instanceof PublicSiteFetchError ? error.message : 'Fetch failed';
    }

    const sitemapDirective = robotsText.match(/^\s*Sitemap:\s*(\S+)/im)?.[1];
    const sitemapUrl = sitemapDirective || new URL('/sitemap.xml', origin).toString();
    let sitemapStatus: number | null = null;
    let sitemapCount = 0;
    let sitemapError = '';
    try {
      const sitemap = await activeFetchers.fetchText(sitemapUrl);
      sitemapStatus = sitemap.status;
      sitemapCount = urlsFromSitemap(sitemap.html).length;
    } catch (error) {
      sitemapError = error instanceof PublicSiteFetchError ? error.message : 'Fetch failed';
    }

    const findings: Finding[] = [];
    if (page.status < 200 || page.status >= 300) findings.push({ severity: 'high', code: 'page_http_status', finding: 'The audited page did not return a successful HTTP status.', evidence: `HTTP ${page.status}` });
    if (!title) findings.push({ severity: 'high', code: 'missing_title', finding: 'The page has no HTML title.', evidence: 'No <title> element was found.' });
    else if (title.length > 60) findings.push({ severity: 'low', code: 'long_title', finding: 'The title may be truncated in search results.', evidence: `Title length: ${title.length} characters.` });
    if (!description) findings.push({ severity: 'high', code: 'missing_description', finding: 'The page has no meta description.', evidence: 'No meta description was found.' });
    else if (description.length < 70 || description.length > 160) findings.push({ severity: 'low', code: 'description_length', finding: 'The meta description length is outside a common preview target.', evidence: `Description length: ${description.length} characters.` });
    if (!canonical) findings.push({ severity: 'medium', code: 'missing_canonical', finding: 'The page has no canonical link.', evidence: 'No rel=canonical link was found.' });
    if (h1.length !== 1) findings.push({ severity: 'medium', code: 'h1_count', finding: 'The page should have one clear primary H1 heading.', evidence: `Found ${h1.length} H1 headings.` });
    if (!ogTitle || !ogDescription) findings.push({ severity: 'low', code: 'open_graph_metadata', finding: 'Open Graph title or description is missing.', evidence: `og:title=${Boolean(ogTitle)}; og:description=${Boolean(ogDescription)}.` });
    if (!twitterCard) findings.push({ severity: 'low', code: 'twitter_card', finding: 'Twitter card metadata is missing.', evidence: 'No twitter:card meta tag was found.' });
    if (imagesMissingAlt) findings.push({ severity: 'medium', code: 'image_alt', finding: 'Some images lack an explicit alt attribute.', evidence: `${imagesMissingAlt} of ${images.length} img elements lack alt.` });
    if (robotsMeta && /noindex/i.test(robotsMeta) || /noindex/i.test(xRobotsTag)) findings.push({ severity: 'critical', code: 'page_noindex', finding: 'The audited page has a noindex directive.', evidence: `meta robots=${robotsMeta || '(none)'}; X-Robots-Tag=${xRobotsTag || '(none)'}.` });
    if (robotsStatus === null || robotsStatus < 200 || robotsStatus >= 300) findings.push({
      severity: 'medium', code: 'robots_unavailable', finding: 'robots.txt did not return a successful HTTP response.',
      evidence: robotsStatus === null ? (robotsText || 'No response received.') : `HTTP ${robotsStatus}.`,
    });
    if (sitemapStatus === null || sitemapStatus < 200 || sitemapStatus >= 300) findings.push({
      severity: 'medium', code: 'sitemap_unavailable', finding: 'The sitemap did not return a successful HTTP response.',
      evidence: sitemapStatus === null ? (sitemapError || 'No response received.') : `HTTP ${sitemapStatus}.`,
    });
    else if (sitemapCount === 0) findings.push({ severity: 'medium', code: 'sitemap_empty', finding: 'The sitemap response contained no <loc> URLs.', evidence: `HTTP ${sitemapStatus}; 0 URLs parsed.` });
    if (!jsonLdCount) findings.push({ severity: 'low', code: 'structured_data', finding: 'No JSON-LD structured data script was found on this page.', evidence: '0 application/ld+json scripts.' });
    else if (validJsonLdCount < jsonLdCount) findings.push({ severity: 'medium', code: 'structured_data_invalid', finding: 'Some JSON-LD blocks are invalid or missing a schema type.', evidence: validJsonLdCount + ' of ' + jsonLdCount + ' JSON-LD blocks passed basic syntax and @type checks.' });
    if (brokenInternalLinks.length) findings.push({ severity: 'medium', code: 'broken_internal_links', finding: 'Some sampled internal links returned an error or could not be reached.', evidence: brokenInternalLinks.length + ' of ' + internalLinkChecks.length + ' sampled internal links failed.' });
    if (performance.status === 'measured') {
      if (performance.scores.performance !== null && performance.scores.performance < 50) findings.push({ severity: 'high', code: 'mobile_performance_low', finding: 'The mobile Lighthouse performance score is low.', evidence: 'Mobile performance score: ' + performance.scores.performance + '/100.' });
      else if (performance.scores.performance !== null && performance.scores.performance < 90) findings.push({ severity: 'medium', code: 'mobile_performance_improvable', finding: 'The mobile Lighthouse performance score has room for improvement.', evidence: 'Mobile performance score: ' + performance.scores.performance + '/100.' });
      if (performance.metrics.lcp_ms !== null && performance.metrics.lcp_ms > 2500) findings.push({ severity: 'high', code: 'slow_lcp', finding: 'Largest Contentful Paint is slower than the recommended good threshold.', evidence: 'LCP: ' + Math.round(performance.metrics.lcp_ms) + ' ms.' });
      if (performance.metrics.cls !== null && performance.metrics.cls > 0.1) findings.push({ severity: 'medium', code: 'high_cls', finding: 'The page has layout shift beyond the recommended good threshold.', evidence: 'CLS: ' + performance.metrics.cls + '.' });
      if (performance.metrics.inp_ms !== null && performance.metrics.inp_ms > 200) findings.push({ severity: 'medium', code: 'slow_inp', finding: 'Interaction to Next Paint is slower than the recommended good threshold.', evidence: 'INP: ' + Math.round(performance.metrics.inp_ms) + ' ms.' });
    }

    return {
      status: 'completed',
      audit_type: 'read_only_live_http_seo',
      audited_at: new Date().toISOString(),
      url: page.url,
      http_status: page.status,
      page: { title, title_length: title.length, description, description_length: description.length, canonical, robots_meta: robotsMeta || null, x_robots_tag: xRobotsTag || null, h1, h2_count: h2Count, internal_link_count: internalLinkUrls.length, internal_links_checked: internalLinkChecks.length, broken_internal_links: brokenInternalLinks.slice(0, 10), image_count: images.length, images_missing_alt: imagesMissingAlt, json_ld_scripts: jsonLdCount, valid_json_ld_scripts: validJsonLdCount, og_title: ogTitle || null, og_description: ogDescription || null, twitter_card: twitterCard || null },
      crawl: { robots_url: new URL('/robots.txt', origin).toString(), robots_http_status: robotsStatus, robots_sitemap_directive: sitemapDirective || null, sitemap_url: sitemapUrl, sitemap_http_status: sitemapStatus, sitemap_url_count: sitemapCount },
      adsense: { publisher_meta_present: Boolean(adsenseMeta), ads_script_present: adsenseScript, status: adsenseMeta || adsenseScript ? 'tag_detected' : 'not_detected', note: 'No AdSense approval, account status, or monetization eligibility can be inferred from page tags alone.' },
      performance,
      search_console: { status: 'not_accessible', reason: 'No authorized Search Console connector or exported report was supplied to this run.' },
      repository: { status: 'not_read', reason: 'This executor audits public HTTP resources only; it does not claim repository file access.' },
      findings,
      summary: { finding_count: findings.length, critical: findings.filter(f => f.severity === 'critical').length, high: findings.filter(f => f.severity === 'high').length, medium: findings.filter(f => f.severity === 'medium').length, low: findings.filter(f => f.severity === 'low').length },
    };
  } catch (error) {
    const message = error instanceof PublicSiteFetchError ? error.message : 'The public website audit could not be completed.';
    return { status: 'failed', error_code: error instanceof PublicSiteFetchError ? `http_${error.statusCode}` : 'seo_audit_failed', url: target, message };
  }
}
