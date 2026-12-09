'use client';

import { useCallback, useEffect, useState } from 'react';
import { Activity, CheckCircle2, CircleAlert, LoaderCircle, Play, RefreshCw } from 'lucide-react';

const operations = [
  { id: 'inspect', label: 'Inspect' },
  { id: 'install', label: 'Install dependencies' },
  { id: 'test', label: 'Run tests' },
  { id: 'typecheck', label: 'TypeScript' },
  { id: 'lint', label: 'Lint' },
  { id: 'build', label: 'Node production build' },
  { id: 'framework_build', label: 'Framework build' },
  { id: 'framework_test', label: 'Framework tests' },
  { id: 'framework_check', label: 'Framework checks' },
] as const;

type RuntimeJob = {
  id: string;
  kind: string;
  operation: string;
  status: string;
  error?: string | null;
  result?: unknown;
  created_at?: string;
  completed_at?: string | null;
};

function terminalStatus(status: string) {
  return ['succeeded', 'completed', 'failed', 'cancelled'].includes(status);
}

function outputText(result: unknown) {
  if (typeof result === 'string') return result;
  if (!result || typeof result !== 'object') return '';
  const value = result as Record<string, unknown>;
  const parts = [
    typeof value.stdout === 'string' ? value.stdout : '',
    typeof value.stderr === 'string' && value.stderr ? 'STDERR\n' + value.stderr : '',
    typeof value.exit_code === 'number' ? 'Exit code: ' + value.exit_code : '',
  ].filter(Boolean);
  return (parts.join('\n\n') || JSON.stringify(result, null, 2)).slice(0, 12000);
}

export function WorkspaceRuntimePanel({ workspaceId }: { workspaceId: string }) {
  const [job, setJob] = useState<RuntimeJob | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [browserTask, setBrowserTask] = useState('Check the deployed preview title, main navigation, responsive layout and browser console. Do not sign in, submit forms or change data.');

  const poll = useCallback(async (jobId: string) => {
    const response = await fetch(`/api/runtime/jobs/${encodeURIComponent(jobId)}`, { cache: 'no-store' });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || !body.job) throw new Error(body.error || 'Runtime job status could not be loaded.');
    setJob(body.job as RuntimeJob);
    return body.job as RuntimeJob;
  }, []);

  const jobId = job?.id;
  const jobStatus = job?.status;
  const active = Boolean(job && !terminalStatus(job.status));
  useEffect(() => {
    if (!jobId || !jobStatus || terminalStatus(jobStatus)) return;
    let active = true;
    const tick = async () => {
      try { const updated = await poll(jobId); if (!active || terminalStatus(updated.status)) return; }
      catch (cause) { if (active) setError(cause instanceof Error ? cause.message : 'Runtime job polling failed.'); }
    };
    const timer = window.setInterval(() => { if (active) void tick(); }, 1800);
    void tick();
    return () => { active = false; window.clearInterval(timer); };
  }, [jobId, jobStatus, poll]);

  async function run(operation: string) {
    if (busy || (job && !terminalStatus(job.status))) return;
    setBusy(true); setError(''); setNotice('Submitting a real isolated runtime job…');
    try {
      const response = await fetch(`/api/workspaces/${encodeURIComponent(workspaceId)}/runtime`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operation }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || 'Runtime job could not be queued.');
      setJob({ id: body.data.job_id, kind: body.data.kind, operation: body.data.operation, status: body.data.status });
      setNotice('Queued on Braverton’s private runtime workflow. The isolated runner is temporary; successful builds do not mean a server is hosted.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Runtime job could not be queued.');
      setNotice('');
    } finally { setBusy(false); }
  }

  async function runBrowserTask() {
    if (busy || active || !browserTask.trim()) return;
    setBusy(true); setError(''); setNotice('Submitting a bounded read-only browser job…');
    try {
      const response = await fetch('/api/agents/computer-use', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ task: browserTask.trim(), projectId: workspaceId }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || 'Browser check could not be queued. Create a successful hosted preview first.');
      setJob({ id: body.job_id, kind: 'browser', operation: 'computer_use', status: body.status || 'queued' });
      setNotice('Browser job queued on the private ephemeral runtime. It is read-only and limited to the deployed public preview.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Browser check could not be queued.');
      setNotice('');
    } finally { setBusy(false); }
  }

  const succeeded = job?.status === 'succeeded' || job?.status === 'completed';
  const output = job ? outputText(job.result) : '';

  return (
    <section aria-label="Workspace execution runtime" className="mx-auto mb-4 max-w-[1600px] rounded-xl border border-white/10 bg-[#101114] p-4 text-white sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="flex items-center gap-2 font-semibold"><Activity size={16}/> Real execution runtime</h2><p className="mt-1 max-w-3xl text-xs leading-5 text-white/50">Run Node, Python, Django, PHP/Laravel, Java/Spring, Go, Rust and .NET checks on a fresh GitHub-hosted runner. These are finite build/test jobs—not persistent application hosting or a terminal.</p></div>
        <button type="button" onClick={() => job && void poll(job.id).catch(cause => setError(cause instanceof Error ? cause.message : 'Refresh failed.'))} disabled={!job} className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs text-white/65 disabled:opacity-40"><RefreshCw size={13}/> Refresh job</button>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {operations.map(operation => <button key={operation.id} type="button" onClick={() => void run(operation.id)} disabled={busy || active} className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-white/80 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-35"><Play size={11}/>{operation.label}</button>)}
      </div>
      <div className="mt-4 rounded-lg border border-white/10 bg-black/20 p-3">
        <label className="block text-xs font-semibold text-white/75" htmlFor="workspace-browser-task">Read-only browser check</label>
        <textarea id="workspace-browser-task" value={browserTask} onChange={event => setBrowserTask(event.target.value)} rows={2} maxLength={4000} className="mt-2 w-full resize-y rounded-md border border-white/10 bg-black/30 p-2 text-xs leading-5 text-white outline-none focus:border-cyan-300/50" />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><span className="text-[10px] text-white/40">Requires a successful deployed preview · max 5 browser jobs/hour · no login or form submission</span><button type="button" onClick={() => void runBrowserTask()} disabled={busy || active || !browserTask.trim()} className="inline-flex items-center gap-2 rounded-lg border border-cyan-300/25 px-3 py-2 text-xs font-semibold text-cyan-100 disabled:opacity-40"><Play size={11}/>Run browser check</button></div>
      </div>
      {notice && <p role="status" className="mt-3 text-xs text-cyan-200">{notice}</p>}
      {error && <p role="alert" className="mt-3 text-xs text-red-300">{error}</p>}
      {job && <div className="mt-4 rounded-lg border border-white/10 bg-black/25 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold"><span>{job.operation.replace(/_/g, ' ')}</span><span className="text-white/35">·</span><span className="font-mono text-white/45">{job.id.slice(0, 8)}</span></div>
          <span className={succeeded ? 'inline-flex items-center gap-1 text-xs text-emerald-300' : job.status === 'failed' ? 'inline-flex items-center gap-1 text-xs text-red-300' : 'inline-flex items-center gap-1 text-xs text-amber-200'}>{active ? <LoaderCircle size={12} className="animate-spin"/> : succeeded ? <CheckCircle2 size={12}/> : <CircleAlert size={12}/>} {job.status}</span>
        </div>
        {job.error && <p className="mt-2 whitespace-pre-wrap text-xs text-red-300">{job.error}</p>}
        {output && <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-md bg-black/50 p-3 font-mono text-[11px] leading-5 text-white/75">{output}</pre>}
      </div>}
    </section>
  );
}
