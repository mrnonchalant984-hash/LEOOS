'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Github, LoaderCircle, UploadCloud } from 'lucide-react';

type Connection = { id: string; provider: string; status: string };

export function ProjectImportCard({ onImported }: { onImported: (project: { id: string; name: string }) => void }) {
  const [source, setSource] = useState<'github' | 'zip'>('github');
  const [repositoryUrl, setRepositoryUrl] = useState('');
  const [projectName, setProjectName] = useState('');
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [connectionId, setConnectionId] = useState('');
  const [connectionsReady, setConnectionsReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/integrations/connections', { cache: 'no-store' })
      .then(async response => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || 'GitHub connections could not be loaded.');
        const verified = (Array.isArray(body.connections) ? body.connections : [])
          .filter((item: Connection) => item.provider === 'github' && item.status === 'verified');
        if (active) setConnectionId(verified[0]?.id || '');
      })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'GitHub connections could not be loaded.'); })
      .finally(() => { if (active) setConnectionsReady(true); });
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      let response: Response;
      if (source === 'zip') {
        if (!zipFile) throw new Error('Choose a ZIP archive first.');
        const form = new FormData();
        form.set('source', 'zip');
        form.set('project_name', projectName);
        form.set('zip', zipFile);
        response = await fetch('/api/workspaces/import', { method: 'POST', body: form });
      } else {
        if (!repositoryUrl.trim()) throw new Error('Enter a GitHub repository URL.');
        if (!connectionId) throw new Error('Connect and verify GitHub in Integrations before importing a repository.');
        response = await fetch('/api/workspaces/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ source: 'github', project_name: projectName, upgrade_goal: 'modernize_ui', repository_url: repositoryUrl.trim(), github_connection_id: connectionId }),
        });
      }
      const body = await response.json();
      if (!response.ok || !body.project?.id) throw new Error(body.error || 'The project import could not be verified.');
      onImported({ id: body.project.id, name: body.project.project_name || projectName || 'Imported project' });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The project import failed.');
    } finally {
      setBusy(false);
    }
  }

  return <form onSubmit={submit} className="mb-3 rounded-2xl border border-[var(--gold)]/30 bg-[#171717] p-4">
    <div className="flex items-center gap-2 text-sm font-semibold text-white"><UploadCloud size={16} className="text-[var(--gold)]"/> Import into this Bram workspace</div>
    <p className="mt-1 text-xs leading-5 text-zinc-500">Import a repository or ZIP archive. The imported files will open in this chat’s project workspace.</p>
    <div className="mt-3 flex gap-2">
      <button type="button" onClick={() => setSource('github')} aria-pressed={source === 'github'} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${source === 'github' ? 'border-[var(--gold)] text-white' : 'border-white/10 text-zinc-400'}`}><Github size={13}/> GitHub</button>
      <button type="button" onClick={() => setSource('zip')} aria-pressed={source === 'zip'} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${source === 'zip' ? 'border-[var(--gold)] text-white' : 'border-white/10 text-zinc-400'}`}><UploadCloud size={13}/> ZIP file</button>
    </div>
    <input value={projectName} onChange={event => setProjectName(event.target.value)} placeholder="Project name (optional)" maxLength={100} className="mt-3 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2.5 text-xs text-white outline-none focus:border-[var(--gold)]"/>
    {source === 'github' ? <input value={repositoryUrl} onChange={event => setRepositoryUrl(event.target.value)} placeholder="https://github.com/owner/repository" className="mt-2 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2.5 text-xs text-white outline-none focus:border-[var(--gold)]"/> : <input type="file" accept=".zip,application/zip" onChange={event => setZipFile(event.target.files?.[0] || null)} className="mt-2 w-full text-xs text-zinc-400 file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-xs file:text-white"/>}
    {source === 'github' && connectionsReady && !connectionId && <p className="mt-2 text-xs text-amber-200">GitHub is not connected yet. Connect it from Integrations; return here afterward.</p>}
    {error && <p role="alert" className="mt-2 text-xs text-red-300">{error}</p>}
    <button type="submit" disabled={busy || (source === 'zip' ? !zipFile : !repositoryUrl.trim() || !connectionsReady || !connectionId)} className="mt-3 inline-flex items-center gap-2 rounded-lg bg-[var(--gold)] px-3 py-2.5 text-xs font-bold text-black disabled:opacity-40">{busy && <LoaderCircle size={13} className="animate-spin"/>}{busy ? 'Importing…' : 'Import project into Bram'}</button>
  </form>;
}
