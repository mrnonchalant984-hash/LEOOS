'use client';
import { useEffect, useState } from 'react';

type Project = { id: string; title: string; summary: string; project_url: string | null; repository_url: string | null; status: 'pending_review' | 'published' };

export default function CommunityProjectBoard() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [projectUrl, setProjectUrl] = useState('');
  const [repositoryUrl, setRepositoryUrl] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [contributingTo, setContributingTo] = useState('');
  const [contributionType, setContributionType] = useState('code');
  const [contributionDescription, setContributionDescription] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [contributionBusy, setContributionBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/community/projects', { cache: 'no-store' }).then(async response => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Project listings are unavailable.');
      if (active) setProjects(body.projects || []);
    }).catch(error => { if (active) setMessage(error instanceof Error ? error.message : 'Project listings are unavailable.'); });
    return () => { active = false; };
  }, []);

  async function publish(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/community/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, summary, project_url: projectUrl || null, repository_url: repositoryUrl || null }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Project could not be published.');
      setProjects(current => [body.project, ...current]);
      setTitle(''); setSummary(''); setProjectUrl(''); setRepositoryUrl('');
      setShowForm(false);
      setMessage('Project submitted for moderation. It will appear publicly after approval.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Project could not be published.');
    } finally { setBusy(false); }
  }

  async function submitContribution(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!contributingTo) return;
    setContributionBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/community/contributions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project_id: contributingTo, contribution_type: contributionType, description: contributionDescription, evidence_url: evidenceUrl || null }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Contribution could not be submitted.');
      setContributionDescription(''); setEvidenceUrl(''); setContributingTo('');
      setMessage('Contribution submitted for project-owner review.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Contribution could not be submitted.');
    } finally { setContributionBusy(false); }
  }

  return <section className="mt-14">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-cyan-200">Community projects</p><h2 className="mt-3 text-2xl font-semibold">What the community is building</h2><p className="mt-2 text-sm text-slate-400">Real projects shared by signed-in members.</p></div>
      <button type="button" onClick={() => setShowForm(value => !value)} className="rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-slate-950">Share a project</button>
    </div>
    {message && <p role="status" className="mt-4 rounded-xl border border-white/10 bg-white/[.04] p-3 text-xs text-slate-300">{message}</p>}
    {showForm && <form onSubmit={publish} className="mt-5 grid gap-3 rounded-2xl border border-white/10 bg-white/[.035] p-5">
      <label className="text-xs text-slate-300">Project title<input required minLength={3} maxLength={120} value={title} onChange={event => setTitle(event.target.value)} className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm text-white"/></label>
      <label className="text-xs text-slate-300">Project summary<textarea required minLength={20} maxLength={2000} value={summary} onChange={event => setSummary(event.target.value)} className="mt-2 min-h-24 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm text-white"/></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs text-slate-300">Project URL<input type="url" value={projectUrl} onChange={event => setProjectUrl(event.target.value)} className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm text-white"/></label>
        <label className="text-xs text-slate-300">Repository URL<input type="url" value={repositoryUrl} onChange={event => setRepositoryUrl(event.target.value)} className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm text-white"/></label>
      </div>
      <button disabled={busy} className="w-fit rounded-lg bg-cyan-200 px-4 py-2 text-xs font-bold text-slate-950 disabled:opacity-50">{busy ? 'Publishing…' : 'Publish project'}</button>
    </form>}
    <div className="mt-6 grid gap-3 md:grid-cols-2">
      {projects.map(project => <article key={project.id} className="rounded-2xl border border-white/10 bg-white/[.035] p-5"><div className="flex items-center justify-between gap-2"><h3 className="text-lg font-semibold">{project.title}</h3><span className="text-[10px] uppercase tracking-wider text-cyan-200">{project.status === 'pending_review' ? 'Pending review' : 'Published'}</span></div><p className="mt-3 text-sm leading-6 text-slate-400">{project.summary}</p><div className="mt-5 flex flex-wrap items-center gap-4">{project.status === 'published' && project.project_url && <a href={project.project_url} target="_blank" rel="noreferrer" className="text-xs font-semibold text-cyan-200">Open project ↗</a>}{project.status === 'published' && project.repository_url && <a href={project.repository_url} target="_blank" rel="noreferrer" className="text-xs font-semibold text-cyan-200">Repository ↗</a>}{project.status === 'published' && <button type="button" onClick={() => setContributingTo(current => current === project.id ? '' : project.id)} className="text-xs font-semibold text-white underline underline-offset-4">Contribute</button>}</div>{contributingTo === project.id && <form onSubmit={submitContribution} className="mt-5 grid gap-3 border-t border-white/10 pt-4"><label className="text-xs text-slate-300">Contribution type<select value={contributionType} onChange={event => setContributionType(event.target.value)} className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-sm text-white"><option value="code">Code</option><option value="design">Design</option><option value="research">Research</option><option value="documentation">Documentation</option><option value="testing">Testing</option><option value="mentoring">Mentoring</option><option value="other">Other</option></select></label><label className="text-xs text-slate-300">Describe your contribution<textarea required minLength={10} maxLength={2000} value={contributionDescription} onChange={event => setContributionDescription(event.target.value)} className="mt-2 min-h-20 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm text-white"/></label><label className="text-xs text-slate-300">Evidence URL (optional)<input type="url" value={evidenceUrl} onChange={event => setEvidenceUrl(event.target.value)} className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm text-white"/></label><button disabled={contributionBusy} className="w-fit rounded-lg bg-cyan-200 px-4 py-2 text-xs font-bold text-slate-950 disabled:opacity-50">{contributionBusy ? 'Submitting…' : 'Submit contribution'}</button></form>}</article>)}
    </div>
    {projects.length === 0 && <p className="mt-6 rounded-xl border border-dashed border-white/10 p-6 text-sm text-slate-500">No community projects have been published yet.</p>}
  </section>;
}