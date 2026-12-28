'use client';

import { useState } from 'react';
import Link from 'next/link';

export function DemoPreviewBar({ demoTitle, demoPrompt }: { demoTitle: string; demoPrompt: string }) {
  const [visible, setVisible] = useState(true);
  if (!visible) return null;
  return (
    <div className="sticky top-0 z-[60] border-b border-white/10 bg-neutral-950/90 text-white shadow-lg backdrop-blur-md">
      <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-3 px-3 py-2 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/" aria-label="Braverton home" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-300 text-lg font-black text-neutral-950">B</Link>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold sm:text-sm">Live demo built with Braverton</p>
            <Link href="/" className="text-[11px] text-zinc-400 hover:text-white">← Back to Braverton</Link>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link href={`/app?prompt=${encodeURIComponent(demoPrompt)}`} className="inline-flex min-h-10 items-center justify-center rounded-full bg-amber-300 px-3 text-[11px] font-bold text-neutral-950 transition hover:bg-yellow-300 sm:px-4 sm:text-xs">
            <span className="hidden sm:inline">Customize with Bram →</span>
            <span className="sm:hidden">Customize →</span>
          </Link>
          <button type="button" onClick={() => setVisible(false)} aria-label={`Dismiss ${demoTitle} demo banner`} className="flex h-9 w-9 items-center justify-center rounded-full text-xl text-zinc-400 hover:bg-white/10 hover:text-white">×</button>
        </div>
      </div>
    </div>
  );
}
