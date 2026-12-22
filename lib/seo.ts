import type { Metadata } from 'next';

export const SITE_ORIGIN = (process.env.NEXT_PUBLIC_SITE_URL || 'https://leoos-omega.vercel.app').replace(/\/+$/, '');
export const SITE_NAME = 'Braverton';
export const SITE_TITLE = 'Braverton — Global AI & Technology Company';
export const SITE_DESCRIPTION =
  'Braverton is a global AI and technology company building intelligent products, developer tools and learning opportunities that empower people and businesses.';
export const SOCIAL_IMAGE_PATH = '/braverton-og.svg';
export const SOCIAL_IMAGE_ALT = 'Braverton — Build What You Imagine';

type PublicMetadataOptions = {
  title: string;
  description: string;
  path: string;
  type?: 'website' | 'article';
};

export function createPublicMetadata({
  title,
  description,
  path,
  type = 'website',
}: PublicMetadataOptions): Metadata {
  const fullTitle = `${title} | ${SITE_NAME}`;

  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type,
      siteName: SITE_NAME,
      title: fullTitle,
      description,
      url: SITE_ORIGIN + path,
      images: [{
        url: SOCIAL_IMAGE_PATH,
        width: 1200,
        height: 630,
        alt: SOCIAL_IMAGE_ALT,
      }],
    },
    twitter: {
      card: 'summary_large_image',
      title: fullTitle,
      description,
      images: [SOCIAL_IMAGE_PATH],
    },
  };
}

export function createNoIndexMetadata(): Metadata {
  return { robots: { index: false, follow: false, noarchive: true } };
}

export function serializeJsonLd(value: Record<string, unknown>): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
