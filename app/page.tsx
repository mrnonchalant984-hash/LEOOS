import type { Metadata } from 'next';
import { JsonLd } from '@/components/JsonLd';
import BravertonLandingExperience from '@/components/BravertonLandingExperience';
import { SITE_NAME, SITE_ORIGIN, SOCIAL_IMAGE_ALT, SOCIAL_IMAGE_PATH } from '@/lib/seo';

export const metadata: Metadata = {
  title: { absolute: 'Braverton — AI Software Creation & Developer Workspace' },
  description: 'Plan, build, test and deploy software in one connected workspace with Bram, specialist agents, persistent project files, browser checks and real integrations.',
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    siteName: SITE_NAME,
    title: 'Braverton — AI Software Creation & Developer Workspace',
    description: 'Turn a product idea into real software with Bram, specialist agents and a connected development workspace.',
    url: SITE_ORIGIN + '/',
    images: [{ url: SOCIAL_IMAGE_PATH, width: 1200, height: 630, alt: SOCIAL_IMAGE_ALT }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Braverton — AI Software Creation & Developer Workspace',
    description: 'Turn a product idea into real software with Bram, specialist agents and a connected development workspace.',
    images: [SOCIAL_IMAGE_PATH],
  },
};

export default function Home() {
  return (
    <>
      <JsonLd data={{
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        '@id': SITE_ORIGIN + '/#software',
        name: SITE_NAME,
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'Web',
        url: SITE_ORIGIN + '/app',
        description: 'AI software creation and developer workspace for planning, building, testing and managing software projects.',
        image: SITE_ORIGIN + SOCIAL_IMAGE_PATH,
        publisher: { '@id': SITE_ORIGIN + '/#organization' },
      }} />
      <BravertonLandingExperience />
    </>
  );
}
