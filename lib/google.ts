import { google } from 'googleapis';

function credentials() {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error('Google service account is not configured.');
  const parsed = JSON.parse(raw);
  return new google.auth.GoogleAuth({ credentials: parsed, scopes: [
    'https://www.googleapis.com/auth/webmasters',
    'https://www.googleapis.com/auth/analytics.readonly',
  ]});
}

export async function submitSitemap(siteUrl: string, sitemapUrl: string) {
  const auth = credentials();
  const searchconsole = google.searchconsole({ version: 'v1', auth });
  await searchconsole.sitemaps.submit({ siteUrl, feedpath: sitemapUrl });
  return { submitted: true, siteUrl, sitemapUrl };
}

export async function getSearchConsoleSitemaps(siteUrl: string) {
  const auth = credentials();
  const searchconsole = google.searchconsole({ version: 'v1', auth });
  const result = await searchconsole.sitemaps.list({ siteUrl });
  return result.data.sitemap || [];
}

export async function getAnalyticsReport(propertyId: string, startDate = '30daysAgo', endDate = 'today') {
  const auth = credentials();
  const analytics = google.analyticsdata({ version: 'v1beta', auth });
  const result = await analytics.properties.runReport({
    property: propertyId.startsWith('properties/') ? propertyId : `properties/${propertyId}`,
    requestBody: {
      dateRanges: [{ startDate, endDate }],
      dimensions: [{ name: 'date' }],
      metrics: [{ name: 'activeUsers' }, { name: 'screenPageViews' }, { name: 'conversions' }],
      orderBys: [{ dimension: { dimensionName: 'date' } }],
    },
  });
  return result.data;
}


export type SearchConsoleDimension = 'query' | 'page' | 'country' | 'device' | 'date';

export async function getSearchConsolePerformance(
  siteUrl: string,
  startDate: string,
  endDate: string,
  dimension: SearchConsoleDimension = 'query',
  rowLimit = 100,
) {
  const auth = credentials();
  const searchconsole = google.searchconsole({ version: 'v1', auth });
  const result = await searchconsole.searchanalytics.query({
    siteUrl,
    requestBody: {
      startDate,
      endDate,
      dimensions: [dimension],
      rowLimit: Math.min(25000, Math.max(1, Math.trunc(rowLimit))),
      dataState: 'final',
    },
  });
  const rows = (result.data.rows || []).map(row => ({
    key: Array.isArray(row.keys) ? row.keys[0] || '' : '',
    clicks: Number(row.clicks || 0),
    impressions: Number(row.impressions || 0),
    ctr: Number(row.ctr || 0),
    average_position: typeof row.position === 'number' ? row.position : null,
  }));
  return {
    site_url: siteUrl,
    start_date: startDate,
    end_date: endDate,
    dimension,
    rows,
    note: 'Average position is an aggregate Search Console metric, not a guaranteed live keyword rank.',
  };
}
