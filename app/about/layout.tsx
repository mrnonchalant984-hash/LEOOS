import { createPublicMetadata } from '@/lib/seo';

export const metadata = createPublicMetadata({
  title: 'About Braverton — Built by Leonard Udoh',
  description: 'Why I built Braverton, how Bram coordinates software work, and the principles behind an honest AI-assisted development workspace.',
  path: '/about',
  type: 'website',
});

export default function PublicPageLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
