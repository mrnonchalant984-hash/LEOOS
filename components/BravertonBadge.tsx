import Link from 'next/link';

export function BravertonBadge() {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://braverton.com.ng';
  const href = new URL(siteUrl);
  href.pathname = '/';
  href.hash = '';
  href.searchParams.set('ref', 'badge');
  return (
    <Link
      href={href.toString()}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Built with Braverton"
      className="fixed bottom-4 right-4 z-50 inline-flex items-center gap-2 rounded-full border border-white/15 bg-neutral-950/85 px-3 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-md transition hover:border-white/30 hover:bg-neutral-900"
    >
      <span className="grid h-6 w-6 place-items-center rounded-md bg-[#F2D36B] text-sm font-black text-neutral-950">B</span>
      <span>Built with Braverton</span>
    </Link>
  );
}
