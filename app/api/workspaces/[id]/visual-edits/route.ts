import { NextRequest, NextResponse } from 'next/server';
import { getProfile } from '@/lib/auth';
import { getProjectAccess } from '@/lib/project-access';
import { enforceUserRateLimit } from '@/lib/rate-limit';
import { getWorkspaceManifest, readWorkspaceTextFile, mergeWorkspaceFiles, WorkspaceSourceError } from '@/lib/workspace-source';
import { buildVisualEditRule, validateVisualEditSelector, validateVisualEditStyles } from '@/lib/workspace-visual-edits';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };

function addGlobalStyleImport(source: string, importLine: string) {
  const trimmed = source.trimStart();
  if (trimmed.startsWith("'use client'") || trimmed.startsWith('"use client"')) {
    const lineEnd = source.indexOf('\n');
    if (lineEnd >= 0) return source.slice(0, lineEnd + 1) + importLine + '\n' + source.slice(lineEnd + 1);
  }
  return importLine + '\n' + source;
}

export async function POST(req: NextRequest, { params }: Context) {
  const auth = await getProfile(req);
  if (!auth) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const { id } = await params;
  const access = await getProjectAccess(auth.user.id, auth.profile, id, 'write');
  if (!access) return NextResponse.json({ error: 'Workspace edit access required.' }, { status: 403 });
  const limited = await enforceUserRateLimit(auth.user.id, 'workspace-visual-edit', 30, 3600);
  if (limited) return limited;

  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!body || !Number.isInteger(body.expected_revision) || Number(body.expected_revision) < 0) {
    return NextResponse.json({ error: 'A valid source revision is required.' }, { status: 400 });
  }
  if (!validateVisualEditSelector(body.selector)) {
    return NextResponse.json({ error: 'The selected element selector is not supported for persistent editing.' }, { status: 400 });
  }
  const styles = validateVisualEditStyles(body.styles);
  if (!styles) return NextResponse.json({ error: 'One or more visual style values are invalid or unsupported.' }, { status: 400 });

  try {
    const manifest = await getWorkspaceManifest(access.user_id, id);
    if (manifest.revision !== Number(body.expected_revision)) {
      return NextResponse.json({ error: 'The workspace changed since this visual edit was opened. Reload before saving.' }, { status: 409 });
    }
    const paths = new Set(manifest.files.map(file => file.path));
    const readIfPresent = async (path: string) => paths.has(path) ? (await readWorkspaceTextFile(access.user_id, id, path)).content : '';

    let cssPath = '';
    let importerPath = '';
    let importerContent = '';
    let importerUpdate = '';
    const appLayout = [
      'app/layout.tsx', 'app/layout.jsx', 'app/layout.js',
      'src/app/layout.tsx', 'src/app/layout.jsx', 'src/app/layout.js',
    ].find(path => paths.has(path));

    if (appLayout) {
      const directory = appLayout.slice(0, appLayout.lastIndexOf('/'));
      cssPath = directory + '/braverton-visual-edits.css';
      importerPath = appLayout;
      importerContent = await readIfPresent(appLayout);
      if (!importerContent.includes("from './braverton-visual-edits.css'") && !importerContent.includes("import './braverton-visual-edits.css'")) {
        importerUpdate = addGlobalStyleImport(importerContent, "import './braverton-visual-edits.css';");
      }
    } else {
      const pagesApp = [
        'pages/_app.tsx', 'pages/_app.jsx', 'pages/_app.js',
        'src/pages/_app.tsx', 'src/pages/_app.jsx', 'src/pages/_app.js',
      ].find(path => paths.has(path));
      if (pagesApp) {
        const sourceRoot = pagesApp.startsWith('src/') ? 'src/' : '';
        cssPath = sourceRoot + 'styles/braverton-visual-edits.css';
        importerPath = pagesApp;
        importerContent = await readIfPresent(pagesApp);
        if (!importerContent.includes('braverton-visual-edits.css')) {
          importerUpdate = addGlobalStyleImport(importerContent, "import '../styles/braverton-visual-edits.css';");
        }
      } else if (paths.has('index.html')) {
        cssPath = 'braverton-visual-edits.css';
        importerPath = 'index.html';
        importerContent = await readIfPresent('index.html');
        const link = '<link rel="stylesheet" href="/braverton-visual-edits.css" data-braverton-visual-edits>';
        if (!importerContent.includes('data-braverton-visual-edits')) {
          const headEnd = importerContent.toLowerCase().lastIndexOf('</head>');
          importerUpdate = headEnd >= 0
            ? importerContent.slice(0, headEnd) + link + importerContent.slice(headEnd)
            : link + importerContent;
        }
      } else {
        return NextResponse.json({ error: 'Persistent visual edits currently require a Next.js root layout, Pages Router _app, or root index.html.' }, { status: 422 });
      }
    }

    const existingCss = await readIfPresent(cssPath);
    const rule = buildVisualEditRule(body.selector, styles);
    const updates: Record<string, string> = { [cssPath]: existingCss + rule };
    if (importerUpdate) updates[importerPath] = importerUpdate;
    const saved = await mergeWorkspaceFiles(access.user_id, id, updates, body.expected_revision);
    return NextResponse.json({
      saved: true,
      persisted: true,
      revision: saved.revision,
      selector: body.selector,
      styles,
      stylesheet: cssPath,
      preview_refresh_required: true,
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const status = error instanceof WorkspaceSourceError ? error.status : 503;
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Visual edit could not be saved.' }, { status });
  }
}
