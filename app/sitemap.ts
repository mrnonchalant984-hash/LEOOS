import type { MetadataRoute } from 'next';
import { big12Projects } from '@/data/site';
import { LEO_TEMPLATES } from '@/data/website-templates';
import { SITE_ORIGIN } from '@/lib/seo';
import { getVerifiedStoreSellerIds } from '@/lib/store/seller-access';
import { adminSupabase } from '@/lib/auth';

type SitemapPage = {
  path: string;
  priority: number;
  changeFrequency: 'weekly' | 'monthly' | 'yearly';
};

const publicPages: SitemapPage[] = [
  { path: '/', priority: 1, changeFrequency: 'weekly' },
  { path: '/coda', priority: 0.9, changeFrequency: 'monthly' },
  { path: '/services', priority: 0.85, changeFrequency: 'monthly' },
  { path: '/pricing', priority: 0.9, changeFrequency: 'monthly' },
  { path: '/ai', priority: 0.9, changeFrequency: 'monthly' },
  { path: '/developers', priority: 0.85, changeFrequency: 'monthly' },
  { path: '/academy', priority: 0.85, changeFrequency: 'monthly' },
  { path: '/research', priority: 0.8, changeFrequency: 'monthly' },
  { path: '/community', priority: 0.8, changeFrequency: 'weekly' },
  { path: '/ventures', priority: 0.7, changeFrequency: 'monthly' },
  { path: '/business', priority: 0.7, changeFrequency: 'monthly' },
  { path: '/developers/docs', priority: 0.8, changeFrequency: 'monthly' },
  { path: '/developers/pricing', priority: 0.75, changeFrequency: 'monthly' },
  { path: '/docs', priority: 0.8, changeFrequency: 'monthly' },
  ...['getting-started','create-your-first-project','working-with-bram','projects-and-builds','preview-deployment-verification','developer-api-v1','integrations-and-mcp','deployments','billing-and-plans','security-and-permissions','teams'].map((slug): SitemapPage => ({ path: `/docs/${slug}`, priority: 0.7, changeFrequency: 'monthly' })),
  { path: '/cli', priority: 0.7, changeFrequency: 'monthly' },
  { path: '/integrations', priority: 0.7, changeFrequency: 'monthly' },
  { path: '/templates', priority: 0.8, changeFrequency: 'weekly' },
  { path: '/tutorials', priority: 0.7, changeFrequency: 'monthly' },
  { path: '/resources', priority: 0.7, changeFrequency: 'monthly' },
  { path: '/webhooks', priority: 0.65, changeFrequency: 'monthly' },
  { path: '/plugins', priority: 0.55, changeFrequency: 'monthly' },
  { path: '/about', priority: 0.6, changeFrequency: 'yearly' },
  { path: '/contact', priority: 0.6, changeFrequency: 'yearly' },
  { path: '/complaints', priority: 0.5, changeFrequency: 'yearly' },
  { path: '/support', priority: 0.55, changeFrequency: 'yearly' },
  { path: '/blog', priority: 0.8, changeFrequency: 'weekly' },
  { path: '/blog/building-braverton', priority: 0.8, changeFrequency: 'weekly' },
  { path: '/blog/freelancers-ai-10x', priority: 0.7, changeFrequency: 'monthly' },
  { path: '/blog/leo-vs-chatgpt', priority: 0.7, changeFrequency: 'monthly' },
  { path: '/blog/build-website-10-minutes-5000', priority: 0.7, changeFrequency: 'monthly' },
  { path: '/projects', priority: 0.7, changeFrequency: 'monthly' },
  { path: '/team', priority: 0.55, changeFrequency: 'yearly' },
  { path: '/wall-of-love', priority: 0.55, changeFrequency: 'monthly' },
  { path: '/terms', priority: 0.3, changeFrequency: 'yearly' },
  { path: '/privacy', priority: 0.3, changeFrequency: 'yearly' },
  { path: '/refund-policy', priority: 0.3, changeFrequency: 'yearly' },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = [
    ...publicPages,
    ...LEO_TEMPLATES.map(({ id }): SitemapPage => ({
      path: `/templates/${id}`,
      priority: 0.55,
      changeFrequency: 'monthly',
    })),
    ...big12Projects.map(({ id }): SitemapPage => ({
      path: `/projects/${id}`,
      priority: 0.55,
      changeFrequency: 'monthly',
    })),
    ...big12Projects.map(({ id }): SitemapPage => ({
      path: `/demos/${id}`,
      priority: 0.65,
      changeFrequency: 'monthly',
    })),
  ];

  let products: { slug: string; published_at: string }[] = [];
  try {
    const verifiedSellerIds = await getVerifiedStoreSellerIds();
    if (verifiedSellerIds?.length) {
      const { data, error } = await adminSupabase()
        .from('marketplace_products')
        .select('slug,published_at')
        .eq('status', 'active')
        .in('seller_id', verifiedSellerIds)
        .order('published_at', { ascending: false })
        .limit(5000);
      if (!error) products = data ?? [];
      else console.error('Could not load public store pages for sitemap:', error.message);
    }
  } catch {
    // Keep the rest of the site's sitemap available before Store is configured.
  }

  return [
    ...pages.map(({ path, ...page }) => ({
    url: `${SITE_ORIGIN}${path === '/' ? '/' : path}`,
    ...page,
    })),
    { url: `${SITE_ORIGIN}/store`, changeFrequency: 'daily' as const, priority: 0.8 },
    ...products.map((product) => ({
      url: `${SITE_ORIGIN}/store/product/${product.slug}`,
      lastModified: product.published_at,
      changeFrequency: 'weekly' as const,
      priority: 0.6,
    })),
  ];
}
