'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createBrowserClient } from '@supabase/ssr';
import { ExternalLink, FlaskConical, History, Monitor, RefreshCw, Smartphone } from 'lucide-react';
import { buildInstantTsxPreview } from '@/lib/ide/tsx-browser-preview';

type SelectedElement = { selector: string; tag: string; id: string; classes: string; text: string; color: string; backgroundColor: string; fontSize: string; fontFamily: string; margin: string; padding: string; width: string; height: string; textAlign: string; borderRadius: string; display: string; alignItems: string; justifyContent: string; gap: string; opacity: string; objectFit: string };
type BrowserHistoryRow = { id: string; status: string; task_summary: string; created_at: string; result: { summary?: string; assertions?: { total: number; passed: number; failed: number }; diagnostics?: { console_errors?: unknown[]; page_errors?: unknown[]; http_errors?: unknown[] } } | null; screenshot: { url: string; created_at: string } | null; steps: Array<{ step: number; action: string; status: string; url: string; title?: string }>; project_id: string | null };
type PreviewJob = {
  id: string;
  status: 'queued' | 'running' | 'deployed' | 'failed';
  branch_name?: string;
  deployment_url?: string | null;
  error_code?: string | null;
  created_at?: string;
  started_at?: string;
  updated_at?: string;
  completed_at?: string | null;
  worker_progress?: { stage?: string; last_seen_at?: string } | null;
};

async function getAccessToken() {
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token || '';
}

export function BramWorkspacePreview({ projectId, projectName, onRequestEdit, onSelectElement }: { projectId: string; projectName: string; onRequestEdit?: (prompt: string, element: SelectedElement) => void; onSelectElement?: (element: SelectedElement | null) => void }) {
  const [preview, setPreview] = useState<PreviewJob | null>(null);
  const [workspaceFiles, setWorkspaceFiles] = useState<Record<string, string>>({});
  const [failedInstantDocument, setFailedInstantDocument] = useState<string | null>(null);
  const [instantPreviewAttempt, setInstantPreviewAttempt] = useState(0);
  const instantPreview = useMemo(() => buildInstantTsxPreview(workspaceFiles), [workspaceFiles]);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [selectedElement, setSelectedElement] = useState<SelectedElement | null>(null);
  const [editText, setEditText] = useState('');
  const [editColor, setEditColor] = useState('#111827');
  const [editPadding, setEditPadding] = useState('');
  const [editFont, setEditFont] = useState('');
  const [editFontSize, setEditFontSize] = useState('');
  const [editWidth, setEditWidth] = useState('');
  const [editHeight, setEditHeight] = useState('');
  const [editTextAlign, setEditTextAlign] = useState('');
  const [editBorderRadius, setEditBorderRadius] = useState('');
  const [editDisplay, setEditDisplay] = useState('');
  const [editGap, setEditGap] = useState('');
  const [editOpacity, setEditOpacity] = useState('1');
  const [editImageUrl, setEditImageUrl] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [previewClock, setPreviewClock] = useState(Date.now());
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [shareUrl, setShareUrl] = useState('');
  const [shareBusy, setShareBusy] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [historyRows, setHistoryRows] = useState<Array<{ revision: number; created_at: string | null; current: boolean }>>([]);
  const [browserHistoryOpen, setBrowserHistoryOpen] = useState(false);
  const [browserHistoryBusy, setBrowserHistoryBusy] = useState(false);
  const [browserHistoryRows, setBrowserHistoryRows] = useState<BrowserHistoryRow[]>([]);
  const [redoStack, setRedoStack] = useState<number[]>([]);
  const [visualEditBusy, setVisualEditBusy] = useState(false);
  const [githubBusy, setGithubBusy] = useState(false);
  const [githubResult, setGithubResult] = useState<{ repository: string; url: string; branch: string; commit: string } | null>(null);
  const [githubConnection, setGithubConnection] = useState<{ repository_full_name: string; repository_url: string; default_branch: string; sync_branch?: string | null; last_synced_revision: number | null } | null>(null);
  const autoCreateAfterRef = useRef('');
  const [autoCreateVersion, setAutoCreateVersion] = useState(0);

  useEffect(() => {
    setPreview(null);
    setWorkspaceFiles({});
    setFailedInstantDocument(null);
    setInstantPreviewAttempt(0);
    setSelectedElement(null);
    setEditText('');
    setError('');
    setBusy(false);
    setShareUrl('');
    setHistoryRows([]);
    setBrowserHistoryRows([]);
    setGithubResult(null);
    setGithubConnection(null);
    autoCreateAfterRef.current = '';
    onSelectElement?.(null);
  }, [projectId, onSelectElement]);

  const loadSavedFiles = useCallback(async () => {
    const accessToken = await getAccessToken();
    const response = await fetch(`/api/workspaces/${encodeURIComponent(projectId)}/files`, {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      cache: 'no-store',
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Saved project source could not be loaded.');
    const files = data.data?.files;
    if (!files || typeof files !== 'object' || Array.isArray(files)) throw new Error('Saved project source was not returned.');
    setWorkspaceFiles(current => JSON.stringify(current) === JSON.stringify(files) ? current : files as Record<string,string>);
  }, [projectId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadSavedFiles().catch(() => {
        // The hosted preview remains available if the source endpoint is temporarily unavailable.
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadSavedFiles]);

  useEffect(() => {
    const handleSelection = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      if (event.data?.type === 'braverton-preview-retry') {
        setError('');
        setFailedInstantDocument(null);
        setInstantPreviewAttempt(attempt => attempt + 1);
        return;
      }
      if (event.data?.type === 'braverton-preview-error' && typeof event.data.message === 'string') {
        setError(event.data.message.slice(0, 240));
        if (instantPreview.supported) setFailedInstantDocument(instantPreview.document);
        return;
      }
      if (!event.data || event.data.type !== 'braverton:preview-select' || !event.data.payload || typeof event.data.payload !== 'object') return;
      const raw = event.data.payload as Record<string, unknown>;
      const text = (value: unknown, max: number) => typeof value === 'string' ? value.slice(0, max) : '';
      const selected: SelectedElement = {
        selector: text(raw.selector, 300), tag: text(raw.tag, 40), id: text(raw.id, 100),
        classes: text(raw.classes, 240), text: text(raw.text, 500), color: text(raw.color, 80),
        backgroundColor: text(raw.backgroundColor, 80), fontSize: text(raw.fontSize, 40),
        fontFamily: text(raw.fontFamily, 120), margin: text(raw.margin, 80), padding: text(raw.padding, 80),
        width: text(raw.width, 40), height: text(raw.height, 40), textAlign: text(raw.textAlign, 24),
        borderRadius: text(raw.borderRadius, 40), display: text(raw.display, 24),
        alignItems: text(raw.alignItems, 24), justifyContent: text(raw.justifyContent, 24),
        gap: text(raw.gap, 40), opacity: text(raw.opacity, 12), objectFit: text(raw.objectFit, 24),
      };
      if (!selected.selector || /[\u0000-\u001f]/.test(selected.selector)) return;
      setSelectedElement(selected);
      onSelectElement?.(selected);
      setEditText(selected.text);
      const rgb = selected.color.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/i);
      if (rgb) setEditColor('#' + rgb.slice(1).map(v => Number(v).toString(16).padStart(2, '0')).join(''));
      setEditPadding(selected.padding);
      setEditFont(selected.fontFamily);
      setEditFontSize(selected.fontSize);
      setEditWidth(selected.width);
      setEditHeight(selected.height);
      setEditTextAlign(selected.textAlign);
      setEditBorderRadius(selected.borderRadius);
      setEditDisplay(selected.display);
      setEditGap(selected.gap);
      setEditOpacity(selected.opacity || '1');
    };
    window.addEventListener('message', handleSelection);
    return () => window.removeEventListener('message', handleSelection);
  }, [onSelectElement, instantPreview]);

  const sendPreviewDataCapability = useCallback(async () => {
    if (preview?.status !== 'deployed' || !preview.deployment_url || !iframeRef.current?.contentWindow) return;
    try {
      const accessToken = await getAccessToken();
      if (!accessToken) return;
      const response = await fetch(`/api/workspaces/${encodeURIComponent(projectId)}/preview/data-token`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: 'no-store',
      });
      if (!response.ok) return;
      const capability = await response.json().catch(() => null) as { token?: string; previewOrigin?: string; apiBase?: string } | null;
      if (!capability?.token || !capability.previewOrigin || !capability.apiBase) return;
      const deploymentOrigin = new URL(preview.deployment_url).origin;
      if (deploymentOrigin !== capability.previewOrigin) return;
      // The preview iframe is sandboxed without allow-same-origin, so its
      // browsing context has an opaque origin. Target only this exact iframe
      // window; the token endpoint has already verified the provider origin.
      iframeRef.current?.contentWindow?.postMessage({
        type: 'braverton:preview-data-capability',
        token: capability.token,
        projectId,
        apiBase: capability.apiBase,
      }, '*');
    } catch {
      // Preview data access is optional; never block preview rendering.
    }
  }, [projectId, preview?.status, preview?.deployment_url]);

  useEffect(() => {
    void sendPreviewDataCapability();
  }, [sendPreviewDataCapability]);

  function previewStyle(property: string, value: string) {
    if (!iframeRef.current?.contentWindow || !selectedElement) return;
    iframeRef.current.contentWindow.postMessage({ type: 'braverton:preview-style', styles: { [property]: value } }, '*');
  }

  async function saveVisualStyle(property: string, value: string) {
    if (!selectedElement || visualEditBusy) return;
    setVisualEditBusy(true);
    setError('');
    try {
      const accessToken = await getAccessToken();
      const headers = { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) };
      const manifestResponse = await fetch(`/api/workspaces/${encodeURIComponent(projectId)}/source`, { headers, cache: 'no-store' });
      const manifestData = await manifestResponse.json().catch(() => ({}));
      if (!manifestResponse.ok || !Number.isInteger(manifestData.data?.revision)) throw new Error(manifestData.error || 'The current source revision could not be loaded.');
      const response = await fetch(`/api/workspaces/${encodeURIComponent(projectId)}/visual-edits`, {
        method: 'POST', headers,
        body: JSON.stringify({ selector: selectedElement.selector, styles: { [property]: value }, expected_revision: manifestData.data.revision }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'The visual edit could not be saved.');
      window.dispatchEvent(new CustomEvent('bram:workspace-saved', { detail: { projectId, savedAt: new Date().toISOString() } }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The visual edit could not be saved.');
    } finally {
      setVisualEditBusy(false);
    }
  }

  function askBram(prompt: string) {
    if (!selectedElement || !onRequestEdit) return;
    onRequestEdit(`Edit the selected element in the real project source files. Target: ${selectedElement.selector} (<${selectedElement.tag}>). Current text: ${selectedElement.text || '(none)'}. Current styles: color ${selectedElement.color}; background ${selectedElement.backgroundColor}; font ${selectedElement.fontFamily} / ${selectedElement.fontSize}; margin ${selectedElement.margin}; padding ${selectedElement.padding}. Requested change: ${prompt}. Inspect the actual source, modify the correct project file(s), save the change, and refresh the preview. Do not merely alter the preview DOM.`, selectedElement);
  }


  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const accessToken = await getAccessToken();
        const response = await fetch(`/api/workspaces/${encodeURIComponent(projectId)}/github`, {
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}, cache: 'no-store',
        });
        const data = await response.json().catch(() => ({}));
        if (active && response.ok) setGithubConnection(data.connection || null);
      } catch { /* GitHub is optional until connected. */ }
    })();
    return () => { active = false; };
  }, [projectId]);

  async function syncGithub() {
    if (githubBusy) return;
    if (!window.confirm(githubConnection
      ? 'Push the latest workspace files to the linked GitHub feature branch? Remote changes since the last sync will be reported as a conflict.'
      : 'Connect this workspace to GitHub and create a protected feature branch? The default branch will not be overwritten.')) return;
    setGithubBusy(true);
    setError('');
    try {
      const accessToken = await getAccessToken();
      const headers = { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) };
      const response = githubConnection
        ? await fetch(`/api/workspaces/${encodeURIComponent(projectId)}/github-sync`, {
            method: 'POST', headers, body: JSON.stringify({ action: 'push', confirm: true }),
          })
        : await fetch(`/api/workspaces/${encodeURIComponent(projectId)}/github`, {
            method: 'POST', headers, body: JSON.stringify({ confirm: true }),
          });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'GitHub synchronization failed.');
      const statusResponse = await fetch(`/api/workspaces/${encodeURIComponent(projectId)}/github`, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}, cache: 'no-store',
      });
      const statusData = await statusResponse.json().catch(() => ({}));
      if (statusResponse.ok && statusData.connection) setGithubConnection(statusData.connection);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'GitHub synchronization failed.'); }
    finally { setGithubBusy(false); }
  }

  async function pullGithub() {
    if (githubBusy || !githubConnection) return;
    if (!window.confirm('Pull the linked GitHub feature branch into this workspace? Braverton will first verify that there are no unpushed local edits.')) return;
    setGithubBusy(true);
    setError('');
    try {
      const accessToken = await getAccessToken();
      const response = await fetch(`/api/workspaces/${encodeURIComponent(projectId)}/github-sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
        body: JSON.stringify({ action: 'pull', confirm: true }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'GitHub changes could not be pulled.');
      const statusResponse = await fetch(`/api/workspaces/${encodeURIComponent(projectId)}/github`, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}, cache: 'no-store',
      });
      const statusData = await statusResponse.json().catch(() => ({}));
      if (statusResponse.ok && statusData.connection) setGithubConnection(statusData.connection);
      window.dispatchEvent(new CustomEvent('bram:workspace-saved', { detail: { projectId, savedAt: new Date().toISOString() } }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'GitHub changes could not be pulled.');
    } finally {
      setGithubBusy(false);
    }
  }

  async function loadHistory() {
    setHistoryBusy(true);
    setError('');
    try {
      const accessToken = await getAccessToken();
      const response = await fetch(`/api/workspaces/${encodeURIComponent(projectId)}/source?history=1`, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}, cache: 'no-store',
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Version history could not be loaded.');
      setHistoryRows(Array.isArray(data.data?.revisions) ? data.data.revisions : []);
      setHistoryOpen(true);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Version history could not be loaded.'); }
    finally { setHistoryBusy(false); }
  }

  function undoHistoryRevision() {
    const currentRevision = historyRows.find(row => row.current)?.revision;
    const previous = historyRows.filter(row => !row.current && (currentRevision === undefined || row.revision < currentRevision))
      .sort((a, b) => b.revision - a.revision)[0];
    if (previous) void restoreHistoryRevision(previous.revision, 'undo');
  }

  function redoHistoryRevision() {
    const target = redoStack[redoStack.length - 1];
    if (target) void restoreHistoryRevision(target, 'redo');
  }

  async function restoreHistoryRevision(revision: number, operation: 'undo' | 'redo' | 'restore' = 'restore') {
    if (!window.confirm(`${operation === 'undo' ? 'Undo to' : operation === 'redo' ? 'Redo to' : 'Restore'} workspace revision ${revision}? Your current source will be saved as a new revision first.`)) return;
    setHistoryBusy(true);
    setError('');
    try {
      const accessToken = await getAccessToken();
      const headers = { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) };
      const manifestResponse = await fetch(`/api/workspaces/${encodeURIComponent(projectId)}/source`, { headers, cache: 'no-store' });
      const manifest = await manifestResponse.json().catch(() => ({}));
      if (!manifestResponse.ok) throw new Error(manifest.error || 'Current workspace revision could not be loaded.');
      const response = await fetch(`/api/workspaces/${encodeURIComponent(projectId)}/source`, {
        method: 'PUT', headers,
        body: JSON.stringify({ action: 'restore', restore_revision: revision, revision: manifest.data.revision }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Workspace revision could not be restored.');
      if (operation === 'undo') setRedoStack(stack => [...stack, Number(manifest.data.revision)]);
      else if (operation === 'redo') setRedoStack(stack => stack.slice(0, -1));
      else setRedoStack([]);
      await loadHistory();
      window.dispatchEvent(new CustomEvent('bram:workspace-saved', { detail: { projectId, savedAt: new Date().toISOString(), historyOperation: operation } }));
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Workspace revision could not be restored.'); }
    finally { setHistoryBusy(false); }
  }

  const refresh = useCallback(async () => {
    const accessToken = await getAccessToken();
    const response = await fetch(`/api/workspaces/${encodeURIComponent(projectId)}/preview`, {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      cache: 'no-store',
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Preview status could not be loaded.');
    setPreview(data.preview || null);
    setError('');
  }, [projectId]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const accessToken = await getAccessToken();
        const response = await fetch(`/api/workspaces/${encodeURIComponent(projectId)}/preview`, {
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
          cache: 'no-store',
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Preview status could not be loaded.');
        if (active) {
          setPreview(data.preview || null);
          setError('');
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : 'Preview status could not be loaded.');
      }
    })();
    return () => { active = false; };
  }, [projectId]);

  useEffect(() => {
    const handleWorkspaceSaved = (event: Event) => {
      const detail = (event as CustomEvent<{ projectId?: string; savedAt?: string }>).detail;
      if (detail?.projectId !== projectId) return;
      autoCreateAfterRef.current = detail.savedAt || new Date().toISOString();
      setAutoCreateVersion(current => current + 1);
      void loadSavedFiles().catch(cause => setError(cause instanceof Error ? cause.message : 'Saved project source could not be refreshed.'));
    };
    window.addEventListener('bram:workspace-saved', handleWorkspaceSaved);
    return () => window.removeEventListener('bram:workspace-saved', handleWorkspaceSaved);
  }, [projectId, loadSavedFiles]);

  useEffect(() => {
    const clearRedoAfterEdit = (event: Event) => {
      const detail = (event as CustomEvent<{ projectId?: string; historyOperation?: string }>).detail;
      if (detail?.projectId === projectId && !detail.historyOperation) setRedoStack([]);
    };
    window.addEventListener('bram:workspace-saved', clearRedoAfterEdit);
    return () => window.removeEventListener('bram:workspace-saved', clearRedoAfterEdit);
  }, [projectId]);

  const previewStartedAtRef = useRef<number>(Date.now());
  useEffect(() => {
    if (preview?.status !== 'queued' && preview?.status !== 'running') return;
    if (preview.status === 'queued') previewStartedAtRef.current = preview.created_at ? Date.parse(preview.created_at) : Date.now();
    let active = true;
    let timer: number | undefined;
    let inFlight = false;
    const poll = async () => {
      if (!active || inFlight) return;
      inFlight = true;
      try { await refresh(); }
      catch (cause) { if (active) setError(cause instanceof Error ? cause.message : 'Preview status could not be loaded.'); }
      finally {
        inFlight = false;
        if (active) {
          const elapsed = Date.now() - previewStartedAtRef.current;
          timer = window.setTimeout(poll, elapsed < 30_000 ? 1_500 : 3_000);
        }
      }
    };
    timer = window.setTimeout(poll, 1_500);
    return () => { active = false; if (timer) window.clearTimeout(timer); };
  }, [preview?.status, preview?.created_at, refresh]);

  async function loadBrowserHistory() {
    setBrowserHistoryBusy(true);
    try {
      const accessToken = await getAccessToken();
      const response = await fetch(`/api/runtime/jobs?limit=30&project_id=${encodeURIComponent(projectId)}`, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        cache: 'no-store',
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Browser test history could not be loaded.');
      setBrowserHistoryRows(Array.isArray(data.jobs) ? data.jobs as BrowserHistoryRow[] : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Browser test history could not be loaded.');
    } finally {
      setBrowserHistoryBusy(false);
    }
  }

  async function createShare() {
    if (shareBusy || !url) return;
    setShareBusy(true);
    setError('');
    try {
      const accessToken = await getAccessToken();
      const response = await fetch(`/api/workspaces/${encodeURIComponent(projectId)}/preview/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
        body: JSON.stringify({ title: projectName }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Share link could not be created.');
      setShareUrl(data.share.url);
      try { await navigator.clipboard.writeText(data.share.url); } catch { /* Keep the URL visible for manual copying. */ }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Share link could not be created.');
    } finally { setShareBusy(false); }
  }

  const createPreview = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const accessToken = await getAccessToken();
      const response = await fetch(`/api/workspaces/${encodeURIComponent(projectId)}/preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
        body: JSON.stringify({}),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Preview could not be created.');
      setPreview(data.preview || null);
      setPreviewClock(Date.now());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Preview could not be created.');
    } finally {
      setBusy(false);
    }
  }, [busy, projectId]);

  const pending = preview?.status === 'queued' || preview?.status === 'running';
  const previewElapsedSeconds = preview?.created_at ? Math.max(0, Math.floor((previewClock - Date.parse(preview.created_at)) / 1000)) : 0;
  const previewStage = preview?.status === 'queued' ? 'Queued' : ({ installing_packages: 'Installing packages', starting_preview_server: 'Building the Next.js preview', deploying_preview: 'Deploying preview', verifying_preview: 'Checking preview is ready' } as Record<string, string>)[preview?.worker_progress?.stage || ''] || 'Starting preview worker';
  useEffect(() => {
    if (!pending) return;
    const timer = window.setInterval(() => setPreviewClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [pending, preview?.id]);
  const url = preview?.status === 'deployed' && preview.deployment_url ? (() => {
    try {
      const candidate = new URL(preview.deployment_url);
      return candidate.protocol === 'https:' && candidate.hostname.endsWith('.workers.dev') ? candidate.toString() : null;
    } catch { return null; }
  })() : null;
  const showInstantPreview = !url && instantPreview.supported && failedInstantDocument !== instantPreview.document;
  const showInstantPreviewError = !url && instantPreview.supported && failedInstantDocument === instantPreview.document;
  const onInstantPreviewError = (message: string) => { setError(message); setFailedInstantDocument(instantPreview.supported ? instantPreview.document : null); };
  const retryInstantPreview = () => { setError(''); setFailedInstantDocument(null); setInstantPreviewAttempt(attempt => attempt + 1); };
  useEffect(() => {
    const autoCreateAfter = autoCreateAfterRef.current;
    if (!autoCreateAfter || busy || pending) return;
    const savedAt = Date.parse(autoCreateAfter);
    const previewAt = preview?.created_at ? Date.parse(preview.created_at) : 0;
    autoCreateAfterRef.current = '';
    if (Number.isFinite(savedAt) && previewAt >= savedAt) return;
    void createPreview();
  }, [autoCreateVersion, busy, pending, preview?.created_at, createPreview]);

  return (
    <aside className="h-full min-h-0 min-w-0 flex-col flex w-full border-l border-white/10 bg-[#0F1320] text-zinc-200">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0F1320] px-3 py-3 text-zinc-200">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[.14em] text-indigo-500">Live workspace</p>
          <h2 className="truncate text-sm font-semibold">{projectName} · Preview</h2>

        </div>
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-1">
          <button type="button" onClick={() => setViewport('desktop')} aria-pressed={viewport === 'desktop'} aria-label="Desktop preview" className={'whitespace-nowrap shrink-0 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs ' + (viewport === 'desktop' ? 'text-zinc-100' : 'text-zinc-400')}><Monitor size={15}/></button>
          <button type="button" onClick={() => setViewport('mobile')} aria-pressed={viewport === 'mobile'} aria-label="Mobile preview" className={'whitespace-nowrap shrink-0 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs ' + (viewport === 'mobile' ? 'text-zinc-100' : 'text-zinc-400')}><Smartphone size={15}/></button>
          <button type="button" onClick={() => void loadHistory()} disabled={historyBusy} aria-label="Workspace version history" className="whitespace-nowrap shrink-0 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-zinc-300 disabled:opacity-50"><History size={15}/></button>
          <button type="button" onClick={() => { const next = !browserHistoryOpen; setBrowserHistoryOpen(next); if (next) void loadBrowserHistory(); }} disabled={browserHistoryBusy} aria-label="Browser test history" className="whitespace-nowrap shrink-0 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-zinc-300 disabled:opacity-50"><FlaskConical size={15}/></button>
          <button type="button" onClick={() => void refresh().catch(cause => setError(cause instanceof Error ? cause.message : 'Preview status could not be loaded.'))} aria-label="Refresh preview status" className="whitespace-nowrap shrink-0 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-zinc-300"><RefreshCw size={15}/></button>
          {url && <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Open preview in a new tab" className="whitespace-nowrap shrink-0 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-zinc-300"><ExternalLink size={15}/></a>}
          {url && <button type="button" onClick={() => void createShare()} disabled={shareBusy} className="whitespace-nowrap shrink-0 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-zinc-200 disabled:opacity-50">{shareBusy ? 'Sharing…' : 'Share preview'}</button>}
          {githubConnection && <button type="button" onClick={() => void pullGithub()} disabled={githubBusy} className="whitespace-nowrap shrink-0 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-zinc-200 disabled:opacity-50">{githubBusy ? 'Syncing…' : 'Pull GitHub'}</button>}
          <button type="button" onClick={() => void syncGithub()} disabled={githubBusy} className="whitespace-nowrap shrink-0 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-zinc-200 disabled:opacity-50">{githubBusy ? 'Syncing…' : 'Push GitHub'}</button>

        </div>
      </header>
      {browserHistoryOpen && <section className="max-h-64 overflow-y-auto border-b border-white/10 bg-[#111827] px-3 py-3 text-zinc-200">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Browser test history</p>
          <button type="button" onClick={() => void loadBrowserHistory()} disabled={browserHistoryBusy} className="text-[10px] font-semibold text-indigo-600 disabled:opacity-50">{browserHistoryBusy ? 'Refreshing…' : 'Refresh'}</button>
        </div>
        {browserHistoryRows.length ? <div className="space-y-2">{browserHistoryRows.slice(0, 8).map(row => <article key={row.id} className="rounded-lg border border-white/10 bg-[#151B2B] p-2">
          <div className="flex items-center justify-between gap-2"><span className="truncate text-[11px] font-semibold text-zinc-200">{row.task_summary || 'Browser test'}</span><span className={'shrink-0 text-[10px] font-semibold ' + (row.status === 'completed' ? 'text-emerald-700' : row.status === 'failed' ? 'text-rose-700' : 'text-amber-700')}>{row.status}</span></div>
          <p className="mt-1 text-[10px] text-zinc-500">{row.result?.assertions ? `${row.result.assertions.passed}/${row.result.assertions.total} assertions passed` : 'No explicit assertions'} · {new Date(row.created_at).toLocaleString()}</p>
          {row.result?.summary && <p className="mt-1 text-[10px] text-zinc-400">{row.result.summary}</p>}
          {row.steps?.length > 0 && <p className="mt-1 line-clamp-2 text-[10px] text-zinc-500">Steps: {row.steps.slice(0, 4).map(step => step.action).join(' · ')}{row.steps.length > 4 ? ' …' : ''}</p>}
          {row.screenshot?.url && <a href={row.screenshot.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-[10px] font-semibold text-indigo-600 underline">Open screenshot evidence</a>}
        </article>)}</div> : <p className="text-[11px] text-zinc-500">{browserHistoryBusy ? 'Loading browser test runs…' : 'No browser tests recorded for this project yet.'}</p>}
      </section>}
      {historyOpen && <section className="border-b border-white/10 bg-[#111827] px-3 py-3 text-zinc-200"><div className="mb-2 flex items-center justify-between"><p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Workspace versions</p><button type="button" onClick={() => setHistoryOpen(false)} className="text-xs text-zinc-500">Close</button></div><div className="mb-2 flex gap-2"><button type="button" onClick={undoHistoryRevision} disabled={historyBusy || historyRows.filter(row => !row.current).length === 0} className="rounded-md border border-white/10 px-3 py-1.5 text-[10px] font-semibold disabled:opacity-40">Undo</button><button type="button" onClick={redoHistoryRevision} disabled={historyBusy || redoStack.length === 0} className="rounded-md border border-white/10 px-3 py-1.5 text-[10px] font-semibold disabled:opacity-40">Redo</button></div>{historyRows.length ? <div className="max-h-32 space-y-1 overflow-auto">{historyRows.map(row => <div key={row.revision} className="flex items-center justify-between gap-2 rounded-md bg-white/[.03] px-2 py-1.5 text-[11px]"><span className="text-zinc-400">Revision {row.revision}{row.current ? ' · Current' : ''}</span>{!row.current && <button type="button" disabled={historyBusy} onClick={() => void restoreHistoryRevision(row.revision)} className="font-semibold text-indigo-600 disabled:opacity-50">Restore</button>}</div>)}</div> : <p className="text-xs text-zinc-500">No saved revisions yet.</p>}</section>}
      {githubResult && <div className="border-b border-emerald-400/20 bg-emerald-500/10 px-3 py-2 text-[10px] text-emerald-200"><p className="font-semibold">GitHub sync verified</p><a href={githubResult.url} target="_blank" rel="noreferrer" className="underline">{githubResult.repository}</a><p>Branch: {githubResult.branch} · Commit: {githubResult.commit}</p></div>}
      {selectedElement && <section className="border-b border-violet-400/20 bg-violet-500/10 px-3 py-3 text-zinc-200">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-wider text-violet-700">Selected element</p><p className="truncate text-xs font-semibold">{selectedElement.selector}</p><p className="mt-1 line-clamp-2 text-[11px] text-zinc-400">{selectedElement.text || `<${selectedElement.tag}> · no visible text`}</p></div>
          <button type="button" onClick={() => { setSelectedElement(null); onSelectElement?.(null); }} className="rounded-md px-2 py-1 text-xs text-zinc-500 hover:bg-violet-100">Clear</button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <label className="text-[10px] font-semibold text-zinc-400">Text
            <input value={editText} onChange={e => setEditText(e.target.value)} className="mt-1 w-full rounded-md border border-white/10 bg-[#151B2B] px-2 py-2 text-xs font-normal"/>
            <button type="button" onClick={() => askBram(`Change the selected element's visible text to: ${editText}`)} className="mt-1 rounded-md bg-violet-700 px-2 py-1.5 text-[10px] font-semibold text-white">Apply text via Bram</button>
          </label>
          <label className="text-[10px] font-semibold text-zinc-400">Text colour
            <input type="color" value={editColor} onChange={e => { setEditColor(e.target.value); previewStyle('color', e.target.value); }} className="mt-1 h-9 w-full rounded-md border border-white/10 bg-[#151B2B] p-1"/>
            <button type="button" onClick={() => void saveVisualStyle('color', editColor)} disabled={visualEditBusy} className="mt-1 rounded-md bg-violet-700 px-2 py-1.5 text-[10px] font-semibold text-white disabled:opacity-50">{visualEditBusy ? 'Saving…' : 'Save colour to source'}</button>
          </label>
          <label className="text-[10px] font-semibold text-zinc-400">Padding / spacing
            <input value={editPadding} onChange={e => { setEditPadding(e.target.value); previewStyle('padding', e.target.value); }} placeholder="e.g. 16px 24px" className="mt-1 w-full rounded-md border border-white/10 bg-[#151B2B] px-2 py-2 text-xs font-normal"/>
            <button type="button" onClick={() => void saveVisualStyle('padding', editPadding)} disabled={visualEditBusy} className="mt-1 rounded-md bg-violet-700 px-2 py-1.5 text-[10px] font-semibold text-white disabled:opacity-50">{visualEditBusy ? 'Saving…' : 'Save spacing to source'}</button>
          </label>
          <label className="text-[10px] font-semibold text-zinc-400">Font family
            <input value={editFont} onChange={e => { setEditFont(e.target.value); previewStyle('font-family', e.target.value); }} placeholder="e.g. Inter, sans-serif" className="mt-1 w-full rounded-md border border-white/10 bg-[#151B2B] px-2 py-2 text-xs font-normal"/>
            <button type="button" onClick={() => void saveVisualStyle('font-family', editFont)} disabled={visualEditBusy} className="mt-1 rounded-md bg-violet-700 px-2 py-1.5 text-[10px] font-semibold text-white disabled:opacity-50">{visualEditBusy ? 'Saving…' : 'Save font to source'}</button>
          </label>
          <label className="text-[10px] font-semibold text-zinc-400">Font size
            <input value={editFontSize} onChange={e => { setEditFontSize(e.target.value); previewStyle('font-size', e.target.value); }} placeholder="e.g. 24px" className="mt-1 w-full rounded-md border border-white/10 bg-[#151B2B] px-2 py-2 text-xs font-normal"/>
            <button type="button" onClick={() => void saveVisualStyle('font-size', editFontSize)} disabled={visualEditBusy} className="mt-1 rounded-md bg-violet-700 px-2 py-1.5 text-[10px] font-semibold text-white disabled:opacity-50">Save font size</button>
          </label>
          <label className="text-[10px] font-semibold text-zinc-400">Width
            <input value={editWidth} onChange={e => { setEditWidth(e.target.value); previewStyle('width', e.target.value); }} placeholder="e.g. 100%" className="mt-1 w-full rounded-md border border-white/10 bg-[#151B2B] px-2 py-2 text-xs font-normal"/>
            <button type="button" onClick={() => void saveVisualStyle('width', editWidth)} disabled={visualEditBusy} className="mt-1 rounded-md bg-violet-700 px-2 py-1.5 text-[10px] font-semibold text-white disabled:opacity-50">Save width</button>
          </label>
          <label className="text-[10px] font-semibold text-zinc-400">Height
            <input value={editHeight} onChange={e => { setEditHeight(e.target.value); previewStyle('height', e.target.value); }} placeholder="e.g. auto or 240px" className="mt-1 w-full rounded-md border border-white/10 bg-[#151B2B] px-2 py-2 text-xs font-normal"/>
            <button type="button" onClick={() => void saveVisualStyle('height', editHeight)} disabled={visualEditBusy} className="mt-1 rounded-md bg-violet-700 px-2 py-1.5 text-[10px] font-semibold text-white disabled:opacity-50">Save height</button>
          </label>
          <label className="text-[10px] font-semibold text-zinc-400">Text alignment
            <select value={editTextAlign} onChange={e => { setEditTextAlign(e.target.value); previewStyle('text-align', e.target.value); }} className="mt-1 w-full rounded-md border border-white/10 bg-[#151B2B] px-2 py-2 text-xs font-normal">
              <option value="">Choose alignment</option><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option><option value="justify">Justify</option>
            </select>
            <button type="button" onClick={() => void saveVisualStyle('text-align', editTextAlign)} disabled={visualEditBusy || !editTextAlign} className="mt-1 rounded-md bg-violet-700 px-2 py-1.5 text-[10px] font-semibold text-white disabled:opacity-50">Save alignment</button>
          </label>
          <label className="text-[10px] font-semibold text-zinc-400">Border radius
            <input value={editBorderRadius} onChange={e => { setEditBorderRadius(e.target.value); previewStyle('border-radius', e.target.value); }} placeholder="e.g. 12px" className="mt-1 w-full rounded-md border border-white/10 bg-[#151B2B] px-2 py-2 text-xs font-normal"/>
            <button type="button" onClick={() => void saveVisualStyle('border-radius', editBorderRadius)} disabled={visualEditBusy} className="mt-1 rounded-md bg-violet-700 px-2 py-1.5 text-[10px] font-semibold text-white disabled:opacity-50">Save radius</button>
          </label>
          <label className="text-[10px] font-semibold text-zinc-400">Layout display
            <select value={editDisplay} onChange={e => { setEditDisplay(e.target.value); previewStyle('display', e.target.value); }} className="mt-1 w-full rounded-md border border-white/10 bg-[#151B2B] px-2 py-2 text-xs font-normal">
              <option value="">Choose layout</option><option value="block">Block</option><option value="flex">Flex</option><option value="grid">Grid</option><option value="inline-block">Inline block</option>
            </select>
            <button type="button" onClick={() => void saveVisualStyle('display', editDisplay)} disabled={visualEditBusy || !editDisplay} className="mt-1 rounded-md bg-violet-700 px-2 py-1.5 text-[10px] font-semibold text-white disabled:opacity-50">Save layout</button>
          </label>
          <label className="text-[10px] font-semibold text-zinc-400">Gap
            <input value={editGap} onChange={e => { setEditGap(e.target.value); previewStyle('gap', e.target.value); }} placeholder="e.g. 12px" className="mt-1 w-full rounded-md border border-white/10 bg-[#151B2B] px-2 py-2 text-xs font-normal"/>
            <button type="button" onClick={() => void saveVisualStyle('gap', editGap)} disabled={visualEditBusy} className="mt-1 rounded-md bg-violet-700 px-2 py-1.5 text-[10px] font-semibold text-white disabled:opacity-50">Save gap</button>
          </label>
          <label className="text-[10px] font-semibold text-zinc-400">Opacity
            <input value={editOpacity} onChange={e => { setEditOpacity(e.target.value); previewStyle('opacity', e.target.value); }} placeholder="0 to 1" className="mt-1 w-full rounded-md border border-white/10 bg-[#151B2B] px-2 py-2 text-xs font-normal"/>
            <button type="button" onClick={() => void saveVisualStyle('opacity', editOpacity)} disabled={visualEditBusy} className="mt-1 rounded-md bg-violet-700 px-2 py-1.5 text-[10px] font-semibold text-white disabled:opacity-50">Save opacity</button>
          </label>
          <label className="col-span-2 text-[10px] font-semibold text-zinc-400">Image replacement URL or description
            <input value={editImageUrl} onChange={e => setEditImageUrl(e.target.value)} placeholder="Paste an image URL or describe the image" className="mt-1 w-full rounded-md border border-white/10 bg-[#151B2B] px-2 py-2 text-xs font-normal"/>
            <button type="button" onClick={() => askBram(`Update the selected image or image-bearing element using this source or description: ${editImageUrl}`)} className="mt-1 rounded-md bg-violet-700 px-2 py-1.5 text-[10px] font-semibold text-white">Apply image change via Bram</button>
          </label>
        </div>
        <p className="mt-2 text-[10px] text-zinc-500">Style changes preview immediately. Saving writes a revisioned CSS override into the project source and queues a fresh preview; text and image edits still go through Bram.</p>
      </section>}
      {error && <div role="alert" className="border-b border-amber-400/20 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">{error}</div>}
      {pending && <div className="border-b border-violet-400/20 bg-violet-500/[.06] px-3 py-2.5">
        <div className="flex items-center justify-between gap-3 text-[11px]">
          <span className="font-semibold text-violet-200">{previewStage}</span>
          <span className="shrink-0 tabular-nums text-zinc-400">{Math.floor(previewElapsedSeconds / 60)}:{String(previewElapsedSeconds % 60).padStart(2, '0')} elapsed</span>
        </div>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-violet-400 transition-all" style={{ width: preview?.status === 'queued' ? '12%' : preview?.worker_progress?.stage === 'installing_packages' ? '32%' : preview?.worker_progress?.stage === 'starting_preview_server' ? '58%' : preview?.worker_progress?.stage === 'deploying_preview' ? '78%' : '92%' }}/></div>
        {showInstantPreview && <p className="mt-1.5 text-[10px] text-emerald-300">Instant interactive preview is available while the hosted build finishes.</p>}
      </div>}
      {shareUrl && <div className="border-b border-emerald-400/20 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200"><span className="font-semibold">Share link created:</span> <a className="break-all underline" href={shareUrl} target="_blank" rel="noreferrer">{shareUrl}</a></div>}
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-3 sm:p-4">
        {url ? (
          <div className={'h-full min-h-[180px] overflow-hidden rounded-xl border border-slate-300 bg-white shadow-lg ' + (viewport === 'mobile' ? 'w-[390px] max-w-full' : 'w-full')}>
            <iframe key={url} ref={iframeRef} title={projectName + ' live preview'} src={url} loading="eager" onLoad={() => void sendPreviewDataCapability()} sandbox="allow-scripts allow-forms" referrerPolicy="no-referrer" className="h-full min-h-[180px] w-full bg-white"/>
          </div>
        ) : showInstantPreview ? (
          <div className={'h-full min-h-[180px] overflow-hidden rounded-xl border border-slate-300 bg-white shadow-lg ' + (viewport === 'mobile' ? 'w-[390px] max-w-full' : 'w-full')}>
            <iframe key={instantPreviewAttempt} ref={iframeRef} title={projectName + ' instant live preview'} srcDoc={instantPreview.document} sandbox="allow-scripts allow-forms" referrerPolicy="no-referrer" className="h-full min-h-[180px] w-full bg-white" onError={() => onInstantPreviewError('The instant browser preview failed to load.')}/>
          </div>
        ) : showInstantPreviewError ? (
          <div className="w-full max-w-lg rounded-2xl border border-red-400/30 bg-red-500/10 p-6 text-center text-zinc-200">
            <h3 className="text-sm font-semibold">Instant preview needs attention</h3>
            <p className="mt-2 text-xs leading-5 text-zinc-400">{error || 'The browser compiler stopped before the app could render.'}</p>
            <button type="button" onClick={retryInstantPreview} className="mt-4 rounded-full bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-violet-500">Retry instant preview</button>
          </div>
        ) : (
          <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#0F1320] p-6 text-center text-zinc-200">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-white/[.06] text-zinc-300"><Monitor size={22}/></div>
            <h3 className="mt-4 text-sm font-semibold text-zinc-200">{pending ? (showInstantPreview ? 'Instant preview ready' : previewStage) : preview?.status === 'failed' ? 'Preview build failed' : showInstantPreview ? 'Instant preview ready' : 'Preview your project here'}</h3>
            <p className="mt-2 text-xs leading-5 text-zinc-400">
              {pending
                ? (showInstantPreview ? 'Your saved TSX project is running locally in this sandbox while the hosted preview worker continues in the background.' : `${previewStage}. The hosted preview is building in the background (${Math.floor(previewElapsedSeconds / 60)}:${String(previewElapsedSeconds % 60).padStart(2, '0')} elapsed).`)
                : preview?.error_code === 'preview_worker_timeout'
                  ? 'Preview worker timed out after 3 minutes without progress. Your saved project files are safe. Retry the preview; if it times out again, the GitHub Actions worker or its configuration needs attention.'
                  : preview?.status === 'failed'
                    ? 'The preview worker reported a build or deployment failure. Your saved project files are still available; review the worker logs before retrying.'
                    : 'The preview service supports static projects and Next.js builds deployed as isolated Cloudflare Workers. Server-side routes and database integrations still depend on configured runtime bindings and staging verification.'}
            </p>
            {!pending && <button type="button" onClick={() => void createPreview()} disabled={busy} className="mt-4 rounded-full border border-white/10 bg-white/10 px-4 py-2.5 text-xs font-semibold text-zinc-100 hover:bg-white/15 disabled:opacity-50">{busy ? 'Queueing…' : preview?.status === 'failed' ? 'Retry preview' : 'Create project preview'}</button>}
          </div>
        )}
      </div>
      <footer className="border-t border-white/10 bg-[#0F1320] px-3 py-2 text-[10px] text-zinc-500">
        {showInstantPreview ? 'Instant browser preview · ' + (pending ? 'hosted build status: ' + preview?.status : preview?.status ? 'hosted build status: ' + preview.status : 'sandboxed local source') : pending ? 'Build status: ' + preview?.status : preview?.status ? 'Build status: ' + preview.status : 'Preview runs in a sandboxed frame without same-origin access.'}
      </footer>
    </aside>
  );
}
