import { createHmac } from 'node:crypto';
import JSZip from 'jszip';

export type LivePreviewRuntime = 'python' | 'php' | 'java' | 'dotnet' | 'go' | 'rust';
export type LivePreviewConfig = {
  enabled: boolean;
  workerUrl: string;
  secret: string;
  requiredEnvironment: string[];
};

const RUNTIMES = new Set<LivePreviewRuntime>(['python', 'php', 'java', 'dotnet', 'go', 'rust']);
const EXCLUDED_DIRS = new Set(['.git', 'node_modules', 'vendor', 'target', 'dist', '.next', '.venv', 'venv', '__pycache__', 'bin', 'obj']);
const SAFE_HIDDEN_FILES = new Set(['.gitignore', '.dockerignore', '.env.example']);
const SECRET_PATTERNS = [
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/,
  /\b(?:sk|rk)_(?:live|prod)_[A-Za-z0-9_-]{16,}\b/,
  /\bAIza[0-9A-Za-z_-]{30,}\b/,
  /\b(?:SUPABASE_SERVICE_ROLE_KEY|GEMINI_API_KEY|GOOGLE_API_KEY|CLOUDFLARE_API_TOKEN)\s*[:=]\s*["']?[^"' \r\n]{12,}/i,
];

export function getCloudflareLivePreviewConfig(): LivePreviewConfig {
  const rawWorkerUrl = (process.env.BRAVERTON_LIVE_PREVIEW_WORKER_URL || '').trim();
  let workerUrl = '';
  try { workerUrl = new URL(rawWorkerUrl).origin; } catch { workerUrl = ''; }
  const secret = process.env.BRAVERTON_LIVE_PREVIEW_CONTROL_SECRET || '';
  const validUrl = /^https:\/\//i.test(workerUrl);
  return {
    enabled: validUrl && secret.length >= 32,
    workerUrl,
    secret,
    requiredEnvironment: ['BRAVERTON_LIVE_PREVIEW_WORKER_URL', 'BRAVERTON_LIVE_PREVIEW_CONTROL_SECRET'],
  };
}

export function signLivePreviewRequest(
  secret: string,
  method: 'POST' | 'GET' | 'DELETE',
  projectId: string,
  runtime: LivePreviewRuntime,
  revision: number,
  previewToken: string,
  timestamp: string,
  bodyHash: string,
): string {
  return createHmac('sha256', secret)
    .update([method, projectId, runtime, String(revision), previewToken, timestamp, bodyHash].join('.'))
    .digest('hex');
}

export function detectLivePreviewRuntime(paths: string[]): LivePreviewRuntime | null {
  const root = new Set(paths.filter(path => !path.includes('/')).map(path => path.toLowerCase()));
  if (root.has('artisan') && root.has('composer.json')) return 'php';
  if ([...root].some(path => path.endsWith('.csproj') || path.endsWith('.sln'))) return 'dotnet';
  if (root.has('pom.xml') || root.has('build.gradle') || root.has('build.gradle.kts')) return 'java';
  if (root.has('go.mod')) return 'go';
  if (root.has('cargo.toml')) return 'rust';
  if (root.has('pyproject.toml') || root.has('requirements.txt')) return 'python';
  return null;
}

export async function sanitizeLivePreviewArchive(input: Buffer): Promise<
  | { ok: true; runtime: LivePreviewRuntime; archive: Buffer; fileCount: number; totalBytes: number }
  | { ok: false; status: number; error: string }
> {
  if (!Buffer.isBuffer(input) || input.length === 0 || input.length > 8 * 1024 * 1024) {
    return { ok: false, status: 413, error: 'The source archive must be between 1 byte and 8 MB.' };
  }
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(input, { checkCRC32: true, createFolders: false });
  } catch {
    return { ok: false, status: 422, error: 'The saved workspace archive is not a valid ZIP file.' };
  }
  const entries = Object.values(zip.files).filter(entry => !entry.dir);
  if (!entries.length || entries.length > 250) return { ok: false, status: 422, error: 'The project must contain between 1 and 250 source files.' };

  const topLevels = new Set(entries.map(entry => String(entry.name).split('/')[0]).filter(Boolean));
  const possibleWrapper = topLevels.size === 1 ? [...topLevels][0] : '';
  const manifestNames = new Set(['artisan', 'composer.json', 'pyproject.toml', 'requirements.txt', 'pom.xml', 'build.gradle', 'build.gradle.kts', 'go.mod', 'cargo.toml', 'package.json']);
  const hasWrapperManifest = possibleWrapper && entries.some(entry => {
    const relative = String(entry.name).slice(possibleWrapper.length + 1).toLowerCase();
    return relative.split('/').length === 1 &&
      (manifestNames.has(relative) || relative.endsWith('.csproj') || relative.endsWith('.sln'));
  });
  const wrapper = hasWrapperManifest ? possibleWrapper : '';
  const safeZip = new JSZip();
  const paths: string[] = [];
  let totalBytes = 0;

  for (const entry of entries) {
    const original = String(entry.name);
    if (!original || original.includes('\\') || original.startsWith('/') || /^[a-zA-Z]:/.test(original) ||
        /[\u0000-\u001f]/.test(original)) {
      return { ok: false, status: 422, error: 'The project archive contains an invalid source path.' };
    }
    const relative = wrapper ? original.slice(wrapper.length + 1) : original;
    const parts = relative.split('/');
    if (!relative || parts.some(part => !part || part === '.' || part === '..')) {
      return { ok: false, status: 422, error: 'The project archive contains a path traversal entry.' };
    }
    if (parts.some(part => EXCLUDED_DIRS.has(part.toLowerCase()))) continue;
    if (parts.some(part => part.startsWith('.') && !SAFE_HIDDEN_FILES.has(part))) continue;
    if (parts.at(-1) === '.env' || (parts.at(-1)?.startsWith('.env.') && parts.at(-1) !== '.env.example')) continue;
    const mode = typeof entry.unixPermissions === 'number' ? entry.unixPermissions : 0;
    if ((mode & 0o170000) === 0o120000) return { ok: false, status: 422, error: 'Symbolic links are not accepted in live preview source.' };

    const bytes = await entry.async('nodebuffer');
    if (bytes.length > 1_000_000) return { ok: false, status: 413, error: 'A project source file exceeds the 1 MB live preview limit.' };
    totalBytes += bytes.length;
    if (totalBytes > 8 * 1024 * 1024) return { ok: false, status: 413, error: 'Uncompressed project source exceeds the 8 MB live preview limit.' };
    if (relative !== '.env.example' && !bytes.includes(0)) {
      const text = bytes.toString('utf8');
      if (SECRET_PATTERNS.some(pattern => pattern.test(text))) {
        return { ok: false, status: 422, error: 'Project source contains a recognizable secret. Remove credentials before starting a live preview.' };
      }
    }
    safeZip.file(relative, bytes);
    paths.push(relative);
  }

  const runtime = detectLivePreviewRuntime(paths);
  if (!runtime || !RUNTIMES.has(runtime)) {
    return { ok: false, status: 422, error: 'A supported Python, Laravel, Java/Spring, .NET, Go, or Rust project manifest was not found at the project root.' };
  }
  const rootFiles = new Set(paths.filter(path => !path.includes('/')).map(path => path.toLowerCase()));
  const entrypointValid =
    (runtime === 'python' && (rootFiles.has('manage.py') || rootFiles.has('main.py') || rootFiles.has('app.py'))) ||
    (runtime === 'php' && rootFiles.has('artisan')) ||
    (runtime === 'java' && (rootFiles.has('pom.xml') || rootFiles.has('build.gradle') || rootFiles.has('build.gradle.kts'))) ||
    (runtime === 'dotnet' && [...rootFiles].some(path => path.endsWith('.csproj'))) ||
    (runtime === 'go' && rootFiles.has('go.mod')) ||
    (runtime === 'rust' && rootFiles.has('cargo.toml'));
  if (!entrypointValid) return { ok: false, status: 422, error: 'The project manifest was found, but its supported application entry point is missing.' };

  const archive = await safeZip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  if (!archive.length || archive.length > 8 * 1024 * 1024) return { ok: false, status: 413, error: 'The sanitized live preview archive exceeds the 8 MB compressed limit.' };
  return { ok: true, runtime, archive, fileCount: paths.length, totalBytes };
}
