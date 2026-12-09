'use client';

import { useCallback, useState } from 'react';
import { History, LoaderCircle, RotateCcw, X } from 'lucide-react';

type Revision = { revision: number; file_count: number; total_bytes: number; created_at: string | null; current: boolean };
type HistoryResponse = { currentRevision: number; revisions: Revision[] };

function formatBytes(value: number) {
  if (value < 1024) return value + ' B';
  if (value < 1024 * 1024) return (value / 1024).toFixed(1) + ' KB';
  return (value / (1024 * 1024)).toFixed(1) + ' MB';
}

export function WorkspaceRevisionHistory({ workspaceId, onRestored }: {
  workspaceId: string;
  onRestored: () => void | Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState<HistoryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState<number | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`/api/workspaces/${encodeURIComponent(workspaceId)}/history`, { cache: 'no-store' });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || 'Workspace history could not be loaded.');
      setHistory(body as HistoryResponse);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Workspace history could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  async function showHistory() {
    setOpen(true);
    await load();
  }

  async function restore(revision: Revision) {
    if (revision.current || restoring !== null || !history) return;
    const accepted = window.confirm(`Restore the whole workspace to revision ${revision.revision}? The current version will remain in history.`);
    if (!accepted) return;
    setRestoring(revision.revision);
    setError('');
    try {
      const response = await fetch(`/api/workspaces/${encodeURIComponent(workspaceId)}/history`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ revision: revision.revision, expected_revision: history.currentRevision }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || 'Workspace revision could not be restored.');
      await onRestored();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Workspace revision could not be restored.');
    } finally {
      setRestoring(null);
    }
  }

  return (
    <>
      <button type="button" onClick={() => void showHistory()} className="inline-flex items-center gap-2 rounded-md border border-white/15 px-3 py-2 text-sm text-white hover:bg-white/5">
        <History size={15}/> Version history
      </button>
      {open && (
        <div className="fixed inset-0 z-[90] flex justify-end bg-black/70" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="workspace-history-title" className="flex h-full w-full max-w-lg flex-col border-l border-white/10 bg-[#101114] text-white shadow-2xl">
            <header className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div><h2 id="workspace-history-title" className="font-semibold">Workspace versions</h2><p className="mt-1 text-xs text-white/45">Restore a complete saved project snapshot.</p></div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close version history" className="rounded-lg p-2 hover:bg-white/10"><X size={17}/></button>
            </header>
            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {error && <p role="alert" className="rounded-lg border border-red-400/20 bg-red-950/30 p-3 text-xs text-red-200">{error}</p>}
              {loading && <p className="flex items-center gap-2 text-sm text-white/60"><LoaderCircle size={15} className="animate-spin"/> Loading versions…</p>}
              {!loading && history?.revisions.map(revision => (
                <article key={revision.revision} className="rounded-xl border border-white/10 bg-white/[.03] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div><p className="text-sm font-semibold">Revision {revision.revision} {revision.current && <span className="ml-1 text-emerald-300">Current</span>}</p><p className="mt-1 text-xs text-white/45">{revision.created_at ? new Date(revision.created_at).toLocaleString() : 'Timestamp unavailable'}</p></div>
                    {!revision.current && <button type="button" onClick={() => void restore(revision)} disabled={restoring !== null} className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold hover:bg-white/10 disabled:opacity-50">{restoring === revision.revision ? <LoaderCircle size={13} className="animate-spin"/> : <RotateCcw size={13}/>} Restore</button>}
                  </div>
                  <p className="mt-3 text-xs text-white/55">{revision.file_count} files · {formatBytes(revision.total_bytes)}</p>
                </article>
              ))}
              {!loading && history?.revisions.length === 0 && <p className="text-sm text-white/50">No saved versions are available yet.</p>}
            </div>
            <footer className="border-t border-white/10 p-4"><button type="button" onClick={() => void load()} disabled={loading} className="w-full rounded-lg border border-white/15 px-3 py-2 text-sm hover:bg-white/5 disabled:opacity-50">Refresh history</button></footer>
          </section>
        </div>
      )}
    </>
  );
}
