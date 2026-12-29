'use client';

import * as Sentry from '@sentry/nextjs';
import { useEffect } from 'react';

type GlobalErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    console.error('[Braverton global runtime error]', error, { digest: error.digest });
    Sentry.captureException(error, {
      tags: { boundary: 'global', route: 'app-shell' },
      extra: error.digest ? { errorDigest: error.digest } : undefined,
    });
    void fetch('/api/observability', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        route: typeof window !== 'undefined' ? window.location.pathname : '/',
        message: error.message || 'Unknown client runtime error',
        stack: error.stack || '',
        digest: error.digest || '',
        boundary: 'global',
      }),
    }).catch((reportError) => console.error('[Braverton error report failed]', reportError));
  }, [error]);

  return <html lang="en"><body className="min-h-screen bg-[#070707] text-zinc-100">
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-6 py-16">
      <p className="text-xs font-semibold uppercase tracking-[.2em] text-amber-100/70">BRAVERTON</p>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">Something went wrong.</h1>
      <p className="mt-3 text-sm leading-6 text-zinc-400">The page could not finish loading. Your account and project data have not been changed by this error.</p>
      <details className="mt-4 rounded-xl border border-white/10 bg-white/[.03] p-3 text-xs text-zinc-300">
        <summary className="cursor-pointer select-none font-medium text-zinc-300">Technical details</summary>
        <div className="mt-3 space-y-2">
          <p className="break-words"><strong>Message:</strong> {error.message || 'Unknown error'}</p>
          <p className="break-all font-mono text-zinc-400"><strong>Digest:</strong> {error.digest || 'Not provided by Next.js'}</p>
          {error.stack && <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-black/30 p-2 text-[10px] leading-5">{error.stack}</pre>}
        </div>
      </details>
      <button type="button" onClick={reset} className="mt-7 w-fit rounded-lg bg-amber-100 px-4 py-2.5 text-sm font-semibold text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300">Try again</button>
    </main>
  </body></html>;
}
