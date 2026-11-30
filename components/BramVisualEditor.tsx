'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createBrowserClient } from '@supabase/ssr';

type SourceFile = { path: string; kind: string };
type Revision = { revision: number; file_count: number; total_bytes: number; created_at?: string | null; current?: boolean };

async function accessToken() {
  const supabase = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token || '';
}

export function BramVisualEditor({ projectId }: { projectId: string }) {
  const [files, setFiles] = useState<SourceFile[]>([]);
  const [path, setPath] = useState('');
  const [source, setSource] = useState('');
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<{ id: string; tag: string; text: string } | null>(null);
  const [text, setText] = useState('');
  const [color, setColor] = useState('#111827');
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<Revision[]>([]);
  const [message, setMessage] = useState('');
  const frame = useRef<HTMLIFrameElement>(null);

  const loadFile = useCallback(async (filePath: string) => {
    const token = await accessToken();
    const response = await fetch('/api/workspaces/' + encodeURIComponent(projectId) + '/source?path=' + encodeURIComponent(filePath), {
      headers: token ? { Authorization: 'Bearer ' + token } : {}, cache: 'no-store',
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'HTML source could not be opened.');
    setPath(result.data.path);
    setSource(result.data.content);
    setRevision(result.data.revision);
    setSelected(null);
  }, [projectId]);

  const loadHistory = useCallback(async () => {
    const token = await accessToken();
    const response = await fetch('/api/workspaces/' + encodeURIComponent(projectId) + '/history', {
      headers: token ? { Authorization: 'Bearer ' + token } : {}, cache: 'no-store',
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'Version history could not be loaded.');
    setHistory(result.revisions || []);
  }, [projectId]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const token = await accessToken();
        const response = await fetch('/api/workspaces/' + encodeURIComponent(projectId) + '/source', {
          headers: token ? { Authorization: 'Bearer ' + token } : {}, cache: 'no-store',
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'Workspace files could not be loaded.');
        const available = (result.data?.files || []).filter((file: SourceFile) => file.kind === 'text' && /\.html?$/i.test(file.path));
        if (!active) return;
        setFiles(available);
        if (available.length) await loadFile(available.find((file: SourceFile) => file.path === 'index.html')?.path || available[0].path);
        else setMessage('No HTML source file is available. You can still ask Bram to edit React, TSX, or other project files in chat.');
        await loadHistory();
      } catch (error) { if (active) setMessage(error instanceof Error ? error.message : 'Visual editor could not load.'); }
    })();
    return () => { active = false; };
  }, [projectId, loadFile, loadHistory]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || event.data?.type !== 'braverton:visual-select') return;
      const next = { id: String(event.data.id || ''), tag: String(event.data.tag || 'element'), text: String(event.data.text || '') };
      setSelected(next);
      setText(next.text);
      window.dispatchEvent(new CustomEvent('bram:visual-selection', { detail: { projectId, ...next } }));
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [projectId]);

  const script = '<script>(function(){document.addEventListener("click",function(event){var el=event.target&&event.target.nodeType===1?event.target:event.target&&event.target.parentElement;if(!el||el===document.body||el===document.documentElement)return;event.preventDefault();event.stopPropagation();var id="braverton-"+Math.random().toString(36).slice(2);el.setAttribute("data-braverton-node-id",id);window.parent.postMessage({type:"braverton:visual-select",id:id,tag:el.tagName.toLowerCase(),text:(el.innerText||el.textContent||"").trim().slice(0,500)},"*");},true);})();</script>';
  const previewDocument = source
    ? (/<\/body>/i.test(source) ? source.replace(/<\/body>/i, script + '</body>') : source + script)
    : '<!doctype html><html><body><p>Choose an HTML file to edit.</p></body></html>';

  async function save() {
    if (!selected || !path || busy) return;
    setBusy(true); setMessage('');
    try {
      const doc = new DOMParser().parseFromString(source, 'text/html');
      const element = doc.querySelector('[data-braverton-node-id="' + CSS.escape(selected.id) + '"]');
      if (!element) throw new Error('Select the element again before applying this edit.');
      element.textContent = text;
      element.style.color = color;
      doc.querySelectorAll('[data-braverton-node-id]').forEach(node => node.removeAttribute('data-braverton-node-id'));
      const updated = '<!doctype html>\n' + doc.documentElement.outerHTML;
      const token = await accessToken();
      const response = await fetch('/api/workspaces/' + encodeURIComponent(projectId) + '/source', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
        body: JSON.stringify({ path, content: updated, revision }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'The source file could not be saved.');
      setSource(updated);
      setRevision(result.data.revision);
      setSelected(null);
      await loadHistory();
      window.dispatchEvent(new CustomEvent('bram:workspace-saved', { detail: { projectId, savedAt: new Date().toISOString() } }));
      setMessage('Saved to the project source. The workspace revision has advanced.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'The visual edit could not be saved.'); }
    finally { setBusy(false); }
  }

  async function restore(targetRevision: number) {
    if (busy || targetRevision >= revision) return;
    if (!window.confirm('Restore revision ' + targetRevision + '? The current source will be retained as a new revision.')) return;
    setBusy(true); setMessage('');
    try {
      const token = await accessToken();
      const response = await fetch('/api/workspaces/' + encodeURIComponent(projectId) + '/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
        body: JSON.stringify({ revision: targetRevision, expected_revision: revision }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Revision restore failed.');
      await loadFile(path);
      await loadHistory();
      window.dispatchEvent(new CustomEvent('bram:workspace-saved', { detail: { projectId, savedAt: new Date().toISOString() } }));
      setMessage('Revision restored to the active project source.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Revision restore failed.'); }
    finally { setBusy(false); }
  }

  return (
    <section className="flex min-h-[420px] flex-col gap-3 rounded-xl border border-slate-300 bg-slate-50 p-3 text-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><p className="text-xs font-bold">Visual editor · Revision {revision}</p><p className="text-[11px] text-slate-500">Select an element in the preview, then edit its text and colour.</p></div>
        <select value={path} onChange={event => void loadFile(event.target.value).catch(error => setMessage(error instanceof Error ? error.message : 'File could not be opened.'))} className="max-w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs" disabled={!files.length}>
          {files.map(file => <option key={file.path} value={file.path}>{file.path}</option>)}
        </select>
      </div>
      {files.length > 0 ? <div className="min-h-[300px] overflow-hidden rounded-lg border border-slate-300 bg-white"><iframe ref={frame} title="Braverton visual source preview" srcDoc={previewDocument} sandbox="allow-scripts" className="h-[420px] w-full bg-white" /></div> : <p className="rounded-lg bg-white p-4 text-xs text-slate-600">{message || 'No editable HTML file found.'}</p>}
      {selected && <div className="grid gap-2 rounded-lg border border-slate-300 bg-white p-3">
        <p className="text-xs font-semibold">Selected element: {selected.tag}</p>
        <label className="text-[11px] text-slate-600">Text</label>
        <textarea value={text} onChange={event => setText(event.target.value)} rows={2} className="w-full rounded-lg border border-slate-300 p-2 text-sm" />
        <label className="text-[11px] text-slate-600">Text colour</label>
        <input type="color" value={color} onChange={event => setColor(event.target.value)} className="h-9 w-16 rounded border border-slate-300" />
        <button type="button" onClick={() => void save()} disabled={busy} className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{busy ? 'Saving…' : 'Apply changes to source'}</button>
      </div>}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold text-slate-600">Recent versions</span>
        {history.filter(item => !item.current).slice(0, 5).map(item => <button key={item.revision} type="button" disabled={busy} onClick={() => void restore(item.revision)} className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[10px] text-slate-700 disabled:opacity-50">Restore r{item.revision}</button>)}
      </div>
      {message && <p role="status" className="text-xs text-slate-600">{message}</p>}
    </section>
  );
}
