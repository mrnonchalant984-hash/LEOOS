'use client';

import { useEffect } from 'react';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[Braverton /app runtime error]', { message: error.message, digest: error.digest, stack: error.stack });
    void fetch('/api/observability', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        route: typeof window !== 'undefined' ? window.location.pathname : '/app',
        message: error.message || 'Unknown /app runtime error',
        stack: error.stack || '',
        digest: error.digest || '',
        boundary: 'app-route',
      }),
    }).then((response) => { if (!response.ok) console.error('[Braverton /app error report rejected]', response.status); }).catch((reportError) => console.error('[Braverton /app error report failed]', reportError));
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[100dvh] max-w-xl flex-col justify-center bg-[#070707] px-6 py-16 text-zinc-100">
      <p className="text-xs font-semibold uppercase tracking-[.2em] text-violet-300">BRAVERTON</p>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">Something went wrong.</h1>
      <p className="mt-3 text-sm leading-6 text-zinc-400">Bram could not finish loading this page. Your account and project data have not been changed by this error.</p>
      <details className="mt-4 rounded-xl border border-white/10 bg-white/[.03] p-3 text-xs text-zinc-300">
        <summary className="cursor-pointer select-none font-medium text-zinc-300">Technical details</summary>
        <div className="mt-3 space-y-2">
          <p className="break-words"><strong>Message:</strong> {error.message || 'Unknown error'}</p>
          <p className="break-all font-mono text-zinc-400"><strong>Digest:</strong> {error.digest || 'Not provided by Next.js'}</p>
          {error.stack && <><p className="text-zinc-500">Stack trace</p><pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-black/30 p-2 text-[10px] leading-5">{error.stack}</pre></>}
          <button type="button" onClick={() => { void navigator.clipboard?.writeText(`Message: ${error.message}\nDigest: ${error.digest || 'none'}\nStack: ${error.stack || 'unavailable'}`).catch((copyError) => console.error('[Braverton diagnostic copy failed]', copyError)); }} className="rounded-md border border-white/15 px-3 py-2 font-medium text-zinc-200">Copy diagnostic</button>
        </div>
      </details>
      <button type="button" onClick={reset} className="mt-7 w-fit rounded-lg bg-violet-300 px-4 py-2.5 text-sm font-semibold text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300">Try again</button>
    </main>
  );
}
