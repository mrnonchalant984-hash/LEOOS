import type { Metadata } from 'next';
import { JsonLd } from '@/components/JsonLd';
import BravertonLandingExperience from '@/components/BravertonLandingExperience';
import { SITE_NAME, SITE_ORIGIN, SOCIAL_IMAGE_ALT, SOCIAL_IMAGE_PATH } from '@/lib/seo';

export const metadata: Metadata = {
  title: { absolute: 'Braverton | AI Software Workspace' },
  description: 'Plan, build and review software in one workspace with Bram, Braverton’s AI Software Architect.',
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    siteName: SITE_NAME,
    title: 'Braverton | AI Software Workspace',
    description: 'An AI software workspace for founders, creators, students and small businesses.',
    url: SITE_ORIGIN + '/',
    images: [{ url: SOCIAL_IMAGE_PATH, width: 1200, height: 630, alt: SOCIAL_IMAGE_ALT }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Braverton | AI Software Workspace',
    description: 'Turn your idea into a website or app with Bram. Plan your project, create it, review your work and publish through supported services.',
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
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        url: SITE_ORIGIN + '/app',
        description: 'An AI-assisted software workspace for planning, building, testing and improving digital products.',
        image: SITE_ORIGIN + SOCIAL_IMAGE_PATH,
        publisher: { '@id': SITE_ORIGIN + '/#organization' },
      }} />
      <JsonLd data={{
        '@context': 'https://schema.org',
        '@type': 'Person',
        '@id': SITE_ORIGIN + '/about#leonard-udoh',
        name: 'Leonard Udoh',
        jobTitle: 'Founder of Braverton',
        url: SITE_ORIGIN + '/about',
        worksFor: { '@id': SITE_ORIGIN + '/#organization' },
      }} />
      <JsonLd data={{
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: [
          { '@type': 'Question', name: 'What is Braverton?', acceptedAnswer: { '@type': 'Answer', text: 'Braverton helps people turn ideas into websites, apps and digital products with AI.' } },
          { '@type': 'Question', name: 'What does Bram do?', acceptedAnswer: { '@type': 'Answer', text: 'Bram is the AI Software Architect that helps coordinate project planning and authorized engineering tasks.' } },
          { '@type': 'Question', name: 'Can I connect my own tools?', acceptedAnswer: { '@type': 'Answer', text: 'Supported integrations can connect source control, data, hosting, preview and payment workflows.' } },
          { '@type': 'Question', name: 'Does a preview mean my app is live?', acceptedAnswer: { '@type': 'Answer', text: 'No. Preview, build verification and production deployment are distinct steps with separate evidence.' } },
        ],
      }} />
      <BravertonLandingExperience />
    </>
  );
}
