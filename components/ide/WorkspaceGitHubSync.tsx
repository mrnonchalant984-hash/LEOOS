'use client';

import { useEffect, useState } from 'react';
import { GitBranch, LoaderCircle, RefreshCw, Upload, Download } from 'lucide-react';

type Connection = {
  repository_full_name: string;
  repository_url: string;
  default_branch: string;
  sync_branch: string;
  last_commit_sha: string | null;
  last_synced_revision: number | null;
  last_synced_at: string | null;
};

export function WorkspaceGitHubSync({ workspaceId, disabled = false }: { workspaceId: string; disabled?: boolean }) {
  const [connection, setConnection] = useState<Connection | null>(null);
  const [repository, setRepository] = useState('');
  const [branch, setBranch] = useState('');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function refresh() {
    const response = await fetch(`/api/workspaces/${encodeURIComponent(workspaceId)}/github-sync`, { cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'GitHub sync status could not be loaded.');
    setConnection(data.connection || null);
  }

  useEffect(() => {
    let active = true;
    fetch(`/api/workspaces/${encodeURIComponent(workspaceId)}/github-sync`, { cache: 'no-store' })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'GitHub sync status could not be loaded.');
        if (active) setConnection(data.connection || null);
      })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'GitHub sync status could not be loaded.'); });
    return () => { active = false; };
  }, [workspaceId]);

  async function run(action: 'connect' | 'push' | 'pull') {
    if (busy || disabled) return;
    const prompt = action === 'connect'
      ? 'Connect this project to the specified GitHub repository and create a protected feature branch? The default branch will not be overwritten.'
      : action === 'push'
        ? 'Push the latest saved workspace files to the linked GitHub feature branch?'
        : 'Pull the linked GitHub feature branch into this workspace? Local unpushed changes will block the pull.';
    if (!window.confirm(prompt)) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const response = await fetch(`/api/workspaces/${encodeURIComponent(workspaceId)}/github-sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, confirm: true, ...(action === 'connect' ? { repository: repository.trim(), ...(branch.trim() ? { branch: branch.trim() } : {}) } : {}) }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || `GitHub ${action} failed.`);
      await refresh();
      setMessage(data.message || (action === 'connect' ? 'GitHub repository connected.' : action === 'push' ? 'Workspace pushed to GitHub.' : 'GitHub changes pulled into the workspace.'));
      if (action === 'connect') { setRepository(''); setBranch(''); }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'GitHub sync failed.');
    } finally { setBusy(false); }
  }

  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen(value => !value)} disabled={disabled} className="inline-flex items-center gap-2 rounded-md border border-white/15 px-3 py-2 text-sm text-white hover:bg-white/5 disabled:opacity-40">
        <GitBranch size={15}/> GitHub sync
      </button>
      {open && <section aria-label="GitHub two-way sync" className="absolute right-0 top-12 z-50 w-[min(92vw,420px)] rounded-xl border border-white/15 bg-[#17191d] p-4 text-white shadow-2xl">
        <div className="flex items-center justify-between gap-3"><h2 className="font-semibold">Two-way GitHub sync</h2><button type="button" onClick={() => void refresh().catch(cause => setError(cause instanceof Error ? cause.message : 'Refresh failed.'))} aria-label="Refresh GitHub connection"><RefreshCw size={14}/></button></div>
        {connection ? <>
          <p className="mt-3 text-sm font-semibold">{connection.repository_full_name}</p>
          <p className="mt-1 break-all text-[11px] text-white/45">Feature branch: {connection.sync_branch}</p>
          <p className="mt-1 text-[11px] text-white/45">Default branch: {connection.default_branch} · Last synced workspace revision: {connection.last_synced_revision ?? '—'}</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => void run('push')} disabled={busy || disabled} className="inline-flex items-center justify-center gap-2 rounded-lg bg-white px-3 py-2.5 text-xs font-bold text-black disabled:opacity-50">{busy ? <LoaderCircle size={13} className="animate-spin"/> : <Upload size={13}/>}Push changes</button>
            <button type="button" onClick={() => void run('pull')} disabled={busy || disabled} className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/20 px-3 py-2.5 text-xs font-bold disabled:opacity-50">{busy ? <LoaderCircle size={13} className="animate-spin"/> : <Download size={13}/>}Pull changes</button>
          </div>
        </> : <>
          <p className="mt-2 text-xs leading-5 text-white/55">Connect a repository owned by the GitHub account linked in Braverton Integrations. Sync uses a protected feature branch; it never pushes directly to main or master.</p>
          <label className="mt-3 block text-xs text-white/65">GitHub repository<input value={repository} onChange={event => setRepository(event.target.value)} placeholder="owner/repository" className="mt-1.5 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300/60"/></label>
          <label className="mt-3 block text-xs text-white/65">Feature branch (optional)<input value={branch} onChange={event => setBranch(event.target.value)} placeholder={`braverton/project-${workspaceId.slice(0,8)}`} className="mt-1.5 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-300/60"/></label>
          <button type="button" onClick={() => void run('connect')} disabled={busy || disabled || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository.trim())} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-2.5 text-xs font-bold text-black disabled:opacity-50">{busy ? <LoaderCircle size={13} className="animate-spin"/> : <GitBranch size={13}/>}Connect repository</button>
        </>}
        {error && <p role="alert" className="mt-3 text-xs text-red-300">{error}</p>}
        {message && <p role="status" className="mt-3 text-xs text-emerald-200">{message}</p>}
      </section>}
    </div>
  );
}
