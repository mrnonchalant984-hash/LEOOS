import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  getOpenNextVersionForNext,
  getStaticRobotsTextFromLegacySource,
  getSupportedNextVersionForPreview,
  WORKER_WRANGLER_VERSION,
} from './cloudflare-preview-versions.mjs';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const MAX_FILES = 250;
const MAX_FILE_BYTES = 256_000;
const MAX_TOTAL_BYTES = 2_000_000;
const SUPPORTED_EXTENSIONS = new Set([
  '.css', '.scss', '.sass', '.html', '.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs',
  '.json', '.md', '.mdx', '.svg', '.txt', '.xml', '.webmanifest', '.yaml', '.yml', '.toml',
]);
const SECRET_PATTERNS = [
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/,
  /\b(?:sk|rk)_(?:live|prod)_[A-Za-z0-9_-]{16,}\b/,
  /\bsk-proj-[A-Za-z0-9_-]{20,}\b/,
  /\bAIza[0-9A-Za-z_-]{30,}\b/,
  /\b(?:SUPABASE_SERVICE_ROLE_KEY|GEMINI_API_KEY|GOOGLE_API_KEY|OPENAI_API_KEY|ANTHROPIC_API_KEY|CLOUDFLARE_API_TOKEN)\s*[:=]\s*["']?[^"' \r\n]{12,}/i,
];

function requiredEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error('Missing required worker configuration: ' + name);
  return value;
}

function validateProjectName(value) {
  return typeof value === 'string' && /^[a-z0-9](?:[a-z0-9-]{0,56}[a-z0-9])?$/.test(value);
}

function getWorkerName(prefix, projectId) {
  const safePrefix = prefix.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'braverton-preview';
  return (safePrefix + '-' + projectId.replaceAll('-', '').toLowerCase().slice(0, 16)).slice(0, 63);
}

function validateJob(value, expectedPrefix) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid preview job.');
  const { id, workerId, branchName, projectName, projectId, files } = value;
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) throw new Error('Invalid preview job ID.');
  if (typeof workerId !== 'string' || !/^gha-[0-9a-f-]{36}$/i.test(workerId)) throw new Error('Invalid preview lease.');
  if (typeof projectId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)) throw new Error('Invalid preview project ID.');
  const expectedBranchName = 'braverton-preview-' + projectId.replaceAll('-', '').toLowerCase();
  if (typeof branchName !== 'string' || branchName !== expectedBranchName) throw new Error('Invalid preview job branch.');
  if (projectName !== expectedPrefix || !validateProjectName(projectName)) throw new Error('Preview project prefix does not match worker configuration.');
  if (!files || typeof files !== 'object' || Array.isArray(files)) throw new Error('Invalid preview source file map.');

  const entries = Object.entries(files);
  if (entries.length === 0 || entries.length > MAX_FILES) throw new Error('Preview file count is outside allowed limits.');
  let totalBytes = 0;
  const seenPaths = new Set();
  for (const [filePath, content] of entries) {
    if (typeof filePath !== 'string' || !filePath || filePath.length > 240
      || filePath.includes('\\') || filePath.startsWith('/') || /^[a-zA-Z]:/.test(filePath)
      || filePath.split('/').some(part => !part || part === '.' || part === '..' || part.startsWith('.')
        || part === '__proto__' || part === 'constructor' || part === 'prototype')
      || /[\u0000-\u001f]/.test(filePath)) {
      throw new Error('Preview source path is invalid.');
    }
    const extension = path.posix.extname(filePath).toLowerCase();
    if (!SUPPORTED_EXTENSIONS.has(extension)) throw new Error('Preview bundle contains an unsupported source file type.');
    const normalized = filePath.toLowerCase();
    if (seenPaths.has(normalized)) throw new Error('Preview bundle contains duplicate paths.');
    seenPaths.add(normalized);
    if (typeof content !== 'string') throw new Error('Preview source file contents must be text.');
    const bytes = Buffer.byteLength(content, 'utf8');
    if (bytes > MAX_FILE_BYTES) throw new Error('A preview source file exceeds the per-file size limit.');
    if (SECRET_PATTERNS.some(pattern => pattern.test(content))) throw new Error('Preview source contains a recognizable credential pattern.');
    totalBytes += bytes;
    if (totalBytes > MAX_TOTAL_BYTES) throw new Error('Preview source exceeds the total size limit.');
  }

  // Prefer a valid Next.js app even when an old static index.html remains at
  // the workspace root; otherwise the worker can publish stale HTML instead
  // of building the current application source.
  let framework = 'static';
  let packageJson = null;
  try { packageJson = JSON.parse(files['package.json'] || ''); } catch { packageJson = null; }
  let previewRuntime = null;
  try { previewRuntime = JSON.parse(files['braverton-preview-runtime.json'] || ''); } catch { previewRuntime = null; }
  const dependencies = {
    ...(packageJson?.dependencies && typeof packageJson.dependencies === 'object' ? packageJson.dependencies : {}),
    ...(packageJson?.devDependencies && typeof packageJson.devDependencies === 'object' ? packageJson.devDependencies : {}),
  };
  const hasNext = typeof dependencies.next === 'string' && dependencies.next.length > 0;
  const hasAppPage = ['app/page.tsx', 'app/page.jsx', 'app/page.js', 'src/app/page.tsx', 'src/app/page.jsx', 'src/app/page.js'].some(file => Object.hasOwn(files, file));
  const hasAppLayout = ['app/layout.tsx', 'app/layout.jsx', 'app/layout.js', 'src/app/layout.tsx', 'src/app/layout.jsx', 'src/app/layout.js'].some(file => Object.hasOwn(files, file));
  const hasPagesIndex = ['pages/index.tsx', 'pages/index.jsx', 'pages/index.js', 'src/pages/index.tsx', 'src/pages/index.jsx', 'src/pages/index.js'].some(file => Object.hasOwn(files, file));
  if (previewRuntime?.framework === 'react' && previewRuntime?.version === 1 && Object.hasOwn(files, 'index.html')) framework = 'react';
  else if (hasNext && ((hasAppPage && hasAppLayout) || hasPagesIndex)) framework = 'nextjs';
  else if (!Object.hasOwn(files, 'index.html')) {
    throw new Error('A root index.html or supported Next.js application entry is required.');
  }

  return { id, workerId, branchName, projectId, projectName, workerName: getWorkerName(projectName, projectId), framework, files };
}

function validateClaimIdentity(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid claimed preview job.');
  const { id, workerId } = value;
  if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error('Invalid preview job ID.');
  }
  if (typeof workerId !== 'string' || !/^gha-[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(workerId)) {
    throw new Error('Invalid preview lease.');
  }
  return { id, workerId };
}

async function requestJson(url, secret, body) {
  const response = await fetch(url, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      authorization: 'Bearer ' + secret,
      'cache-control': 'no-store',
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error('Braverton preview API returned HTTP ' + response.status + '.');
  return response.json();
}

async function getWorkersSubdomain(accountId, token) {
  const url = new URL('/client/v4/accounts/' + accountId + '/workers/subdomain', 'https://api.cloudflare.com');
  const response = await fetch(url, {
    headers: { authorization: 'Bearer ' + token },
    signal: AbortSignal.timeout(20_000),
  });
  const result = await response.json().catch(() => null);
  const subdomain = result?.result?.subdomain;
  if (!response.ok || result?.success !== true || typeof subdomain !== 'string' || !/^[a-z0-9-]{1,63}$/.test(subdomain)) {
    throw Object.assign(new Error('Cloudflare Workers subdomain could not be verified.'), { code: 'preview_worker_configuration_failed' });
  }
  return subdomain;
}

function buildEnvironment() {
  const env = { ...process.env };
  for (const name of [
    'CRON_SECRET', 'LEONARDX_BASE_URL', 'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID',
    'CLOUDFLARE_PAGES_PROJECT', 'CLOUDFLARE_WORKER_PREFIX', 'GITHUB_TOKEN', 'VERCEL_TOKEN',
    'SUPABASE_SERVICE_ROLE_KEY', 'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'OPENAI_API_KEY',
    'ANTHROPIC_API_KEY', 'NPM_TOKEN', 'NODE_AUTH_TOKEN',
  ]) delete env[name];
  env.CI = 'true';
  env.NODE_ENV = 'production';
  env.NEXT_TELEMETRY_DISABLED = '1';
  return env;
}

function deployEnvironment(token, accountId) {
  const env = {
    PATH: process.env.PATH || '',
    HOME: process.env.HOME || '',
    CI: 'true',
    CLOUDFLARE_API_TOKEN: token,
    CLOUDFLARE_ACCOUNT_ID: accountId,
  };
  for (const name of ['TMPDIR', 'TEMP', 'TMP', 'LANG', 'SYSTEMROOT']) {
    if (process.env[name]) env[name] = process.env[name];
  }
  return env;
}

async function writeProjectFiles(directory, files) {
  for (const [filePath, content] of Object.entries(files)) {
    const destination = path.resolve(directory, ...filePath.split('/'));
    if (!destination.startsWith(directory + path.sep)) throw new Error('Preview source path escaped its workspace.');
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, content, { encoding: 'utf8', flag: 'wx' });
  }
}

async function writeWranglerConfig(directory, workerName, framework) {
  const config = {
    '$schema': './node_modules/wrangler/config-schema.json',
    name: workerName,
    main: framework === 'nextjs' ? '.open-next/worker.js' : 'worker.mjs',
    compatibility_date: '2026-11-22',
    compatibility_flags: ['nodejs_compat'],
    assets: {
      directory: framework === 'nextjs' ? '.open-next/assets' : 'preview-assets',
      binding: 'ASSETS',
    },
    workers_dev: true,
    observability: { enabled: true },
  };
  await writeFile(path.join(directory, 'wrangler.jsonc'), JSON.stringify(config, null, 2), 'utf8');
}

async function normalizeLegacyRobotsTextRoute(directory) {
  for (const relativePath of ['app/robots.ts', 'src/app/robots.ts']) {
    const routePath = path.join(directory, relativePath);
    let source;
    try {
      source = await readFile(routePath, 'utf8');
    } catch {
      continue;
    }

    const robotsText = getStaticRobotsTextFromLegacySource(source);
    if (robotsText === null) continue;

    const publicDirectory = path.join(directory, 'public');
    const publicRobotsPath = path.join(publicDirectory, 'robots.txt');
    try {
      await readFile(publicRobotsPath);
      console.log(
        'Preview compatibility: removed a legacy string-returning ' + relativePath +
        ' because public/robots.txt already defines the robots response.'
      );
    } catch {
      await mkdir(publicDirectory, { recursive: true });
      await writeFile(publicRobotsPath, robotsText, 'utf8');
      console.log(
        'Preview compatibility: converted legacy string-returning ' + relativePath +
        ' into public/robots.txt for the isolated build copy.'
      );
    }
    await rm(routePath, { force: true });
  }
}

async function buildNextProject(directory, workerName, usesTypeScript, reportStage) {
  const packagePath = path.join(directory, 'package.json');
  const packageJson = JSON.parse(await readFile(packagePath, 'utf8'));
  const currentDependencies = packageJson.dependencies && typeof packageJson.dependencies === 'object'
    ? packageJson.dependencies
    : {};
  const currentDevDependencies = packageJson.devDependencies && typeof packageJson.devDependencies === 'object'
    ? packageJson.devDependencies
    : {};
  packageJson.dependencies = { ...currentDependencies };
  // These libraries are part of the Braverton-generated Next.js preview runtime.
  // Preserve project-pinned versions and only add defaults when not declared in
  // either dependency section. npm install below resolves them inside the
  // isolated preview project, not from the Braverton host application's node_modules.
  if (!currentDependencies['framer-motion'] && !currentDevDependencies['framer-motion']) {
    packageJson.dependencies['framer-motion'] = '^11.18.2';
  }
  if (!currentDependencies['lucide-react'] && !currentDevDependencies['lucide-react']) {
    packageJson.dependencies['lucide-react'] = '^0.468.0';
  }
  packageJson.scripts = packageJson.scripts && typeof packageJson.scripts === 'object' ? packageJson.scripts : {};
  if (!packageJson.scripts.build) packageJson.scripts.build = 'next build';
  if (usesTypeScript) {
    const currentDevDependencies = packageJson.devDependencies && typeof packageJson.devDependencies === 'object'
      ? packageJson.devDependencies
      : {};
    packageJson.devDependencies = {
      ...currentDevDependencies,
      typescript: currentDevDependencies.typescript || '^5.9.3',
      '@types/node': currentDevDependencies['@types/node'] || '^22.0.0',
      '@types/react': currentDevDependencies['@types/react'] || '^19.2.0',
      '@types/react-dom': currentDevDependencies['@types/react-dom'] || '^19.2.0',
    };
  }
  const nextDependencySection = packageJson.dependencies?.next
    ? 'dependencies'
    : packageJson.devDependencies?.next
      ? 'devDependencies'
      : null;
  if (!nextDependencySection) throw new Error('A Next.js dependency must be declared in package.json.');
  const declaredNext = packageJson[nextDependencySection].next;
  const normalizedDeclaredNext = String(declaredNext).replace(/^[~^<>=\s]*/, '');
  const targetNext = getSupportedNextVersionForPreview(normalizedDeclaredNext);
  if (targetNext !== normalizedDeclaredNext) {
    packageJson[nextDependencySection].next = targetNext;
    console.log(
      'Preview build copy: upgrading Next.js ' + normalizedDeclaredNext + ' to ' + targetNext +
      ' because current OpenNext releases no longer support the older Next.js line. ' +
      'The submitted workspace files are not modified.'
    );
  }
  await writeFile(packagePath, JSON.stringify(packageJson, null, 2), 'utf8');
  await normalizeLegacyRobotsTextRoute(directory);

  const nextConfigPath = path.join(directory, 'next.config.js');
  try {
    await (await import('node:fs/promises')).access(nextConfigPath);
  } catch {
    const newline = String.fromCharCode(10);
    const defaultConfig = packageJson.type === 'module' ? 'export default {};' + newline : 'module.exports = {};' + newline;
    await writeFile(nextConfigPath, defaultConfig, 'utf8');
  }

  const openNextConfig = path.join(directory, 'open-next.config.ts');
  try {
    await (await import('node:fs/promises')).access(openNextConfig);
  } catch {
    await writeFile(openNextConfig,
      'import { defineCloudflareConfig } from "@opennextjs/cloudflare";\nexport default defineCloudflareConfig();\n',
      'utf8');
  }

  const env = buildEnvironment();
  const installEnv = { ...env, NODE_ENV: 'development', npm_config_production: 'false', npm_config_prefer_offline: 'true' };
  try {
    await reportStage('installing_packages');
    await execFileAsync('npm', ['install', '--include=dev', '--prefer-offline', '--no-audit', '--no-fund'], {
      cwd: directory, env: installEnv, timeout: 600_000, windowsHide: true, maxBuffer: 4_000_000,
    });
    const installedNext = JSON.parse(await readFile(path.join(directory, 'node_modules', 'next', 'package.json'), 'utf8')).version;
    const openNextVersion = getOpenNextVersionForNext(installedNext);
    console.log('Using Next.js ' + installedNext + ', OpenNext ' + openNextVersion + ', Wrangler ' + WORKER_WRANGLER_VERSION + '.');
    await execFileAsync('npm', ['install', '--include=dev', '--no-save', '--prefer-offline', '--no-audit', '--no-fund', '@opennextjs/cloudflare@' + openNextVersion, 'wrangler@' + WORKER_WRANGLER_VERSION], {
      cwd: directory, env: installEnv, timeout: 600_000, windowsHide: true, maxBuffer: 4_000_000,
    });
    await reportStage('starting_preview_server');
    await writeWranglerConfig(directory, workerName, 'nextjs');
    await execFileAsync('npx', ['opennextjs-cloudflare', 'build'], {
      cwd: directory, env, timeout: 600_000, windowsHide: true, maxBuffer: 4_000_000,
    });
    const staticDirectory = path.join(directory, '.open-next', 'assets', '_next', 'static');
    const staticAssets = await readdir(staticDirectory, { recursive: true });
    if (!staticAssets.some(file => /\.(?:js|css)$/i.test(String(file)))) {
      throw Object.assign(new Error('OpenNext build did not emit JavaScript or CSS under .open-next/assets/_next/static.'), { code: 'preview_build_failed' });
    }
    const cssAssets = staticAssets.map(String).filter(file => /\.css$/i.test(file));
    if (!cssAssets.length) throw Object.assign(new Error('OpenNext build emitted no CSS files under .open-next/assets/_next/static/css.'), { code: 'preview_build_failed' });
    let nonEmptyCssCount = 0;
    for (const asset of cssAssets.slice(0, 100)) {
      const css = await readFile(path.join(staticDirectory, asset), 'utf8');
      if (!css.trim()) throw Object.assign(new Error('OpenNext emitted an empty CSS asset: ' + asset.slice(0, 180) + '.'), { code: 'preview_build_failed' });
      nonEmptyCssCount += 1;
    }
    if (!nonEmptyCssCount) throw Object.assign(new Error('OpenNext build did not emit a non-empty compiled CSS asset.'), { code: 'preview_build_failed' });
    console.log('OpenNext emitted ' + nonEmptyCssCount + ' non-empty CSS asset(s).');
    const wrangler = JSON.parse(await readFile(path.join(directory, 'wrangler.jsonc'), 'utf8'));
    if (wrangler.assets?.directory !== '.open-next/assets' || wrangler.assets?.binding !== 'ASSETS') {
      throw Object.assign(new Error('Cloudflare Worker static asset directory or ASSETS binding is misconfigured.'), { code: 'preview_worker_configuration_failed' });
    }
  } catch (error) {
    const record = error && typeof error === 'object' ? error : {};
    const detail = typeof record.stderr === 'string' ? record.stderr.slice(-4000) : '';
    if (detail) console.error('Next.js preview build diagnostics (no credentials were passed to this process):\n' + detail);
    const message = typeof record.message === 'string' && record.message.startsWith('OpenNext')
      ? record.message.slice(0, 400)
      : 'Next.js preview build failed. Review the Cloudflare preview worker build log.';
    throw Object.assign(new Error(message), { code: typeof record.code === 'string' ? record.code : 'preview_build_failed' });
  }
}

async function deployWorker(directory, token, accountId) {
  const deployment = await execFileAsync('npx', ['--yes', 'wrangler@' + WORKER_WRANGLER_VERSION, 'deploy', '--config', 'wrangler.jsonc'], {
    cwd: directory,
    env: deployEnvironment(token, accountId),
    timeout: 300_000,
    windowsHide: true,
    maxBuffer: 2_000_000,
  });
  if (deployment.stdout) console.log('Wrangler deployment output (no credentials):\\n' + deployment.stdout.slice(-4000));
  if (deployment.stderr) console.log('Wrangler deployment diagnostics (no credentials):\\n' + deployment.stderr.slice(-2000));
}

async function captureWorkerRuntimeLogs(directory, workerName, token, accountId, url) {
  let diagnosticStatus = null;
  const tailPromise = execFileAsync('npx', ['--yes', 'wrangler@' + WORKER_WRANGLER_VERSION, 'tail', workerName, '--format', 'json'], {
    cwd: directory,
    env: deployEnvironment(token, accountId),
    timeout: 10_000,
    windowsHide: true,
    maxBuffer: 2_000_000,
  }).then(result => result.stdout + result.stderr).catch(error =>
    String(error.stdout || '') + String(error.stderr || '') + '\\nTail command ended: ' + (error instanceof Error ? error.message : 'unknown error')
  );
  await new Promise(resolve => setTimeout(resolve, 1_500));
  try {
    const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(10_000) });
    diagnosticStatus = response.status;
    console.log('Worker runtime diagnostic request returned HTTP ' + response.status + '.');
    await response.body?.cancel();
  } catch (error) {
    console.log('Worker runtime diagnostic request failed: ' + (error instanceof Error ? error.message.slice(0, 240) : 'network error'));
  }
  const rawOutput = (await tailPromise).slice(-12_000);
  const eventStart = rawOutput.indexOf('\"event\": {');
  const output = (eventStart >= 0 ? rawOutput.slice(0, eventStart) + '\"event\": \"[redacted]\"\\n' : rawOutput).slice(-6_000);
  if (output) console.log('Cloudflare Worker runtime logs (diagnostic excerpt; request metadata redacted):\\n' + output);
  return diagnosticStatus;
}

async function verifyNextStaticAssets(url) {
  const pageResponse = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15_000) });
  if (!pageResponse.ok) throw new Error('Deployed Next.js Worker root returned HTTP ' + pageResponse.status + '.');
  const html = await pageResponse.text();
  const assets = [];
  for (const match of html.matchAll(/<(?:script|link)\b[^>]*>/gi)) {
    const attribute = match[0].match(/\b(?:src|href)=["']([^"']+)["']/i);
    if (attribute && attribute[1].includes('/_next/static/')) assets.push(attribute[1].replaceAll('&amp;', '&'));
  }
  const uniqueAssets = [...new Set(assets)];
  const isScript = asset => {
    const pathname = new URL(asset, url).pathname.toLowerCase();
    return pathname.endsWith('.js') || pathname.endsWith('.mjs');
  };
  const isStyle = asset => new URL(asset, url).pathname.toLowerCase().endsWith('.css');
  const scripts = uniqueAssets.filter(isScript);
  const styles = uniqueAssets.filter(isStyle);
  const assetsToVerify = [...styles, ...scripts.slice(0, 16)];
  if (!scripts.length) throw new Error('Deployed Worker HTML did not reference any /_next/static JavaScript chunks; the response may be a blank preview shell.');
  if (!styles.length) throw new Error('Deployed Worker HTML did not reference any /_next/static CSS chunks.');
  for (const asset of assetsToVerify) {
    const assetUrl = new URL(asset, url);
    if (assetUrl.origin !== new URL(url).origin || !assetUrl.pathname.startsWith('/_next/static/')) throw new Error('Next.js static asset URL escaped the deployed Worker origin.');
    const response = await fetch(assetUrl, { redirect: 'manual', signal: AbortSignal.timeout(12_000) });
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (response.status !== 200) {
      await response.body?.cancel();
      throw new Error('Cloudflare static asset ' + assetUrl.pathname.slice(0, 180) + ' returned HTTP ' + response.status + '.');
    }
    if (isScript(asset) && !contentType.includes('javascript') && !contentType.includes('ecmascript')) {
      await response.body?.cancel();
      throw new Error('Cloudflare JavaScript chunk was served with an invalid content type: ' + contentType.slice(0, 100) + '.');
    }
    if (isStyle(asset) && !contentType.includes('text/css')) {
      await response.body?.cancel();
      throw new Error('Cloudflare stylesheet was served with an invalid content type: ' + contentType.slice(0, 100) + '.');
    }
    if (isStyle(asset)) {
      const css = await response.text();
      if (!css.trim()) throw new Error('Cloudflare stylesheet was served empty: ' + assetUrl.pathname.slice(0, 180) + '.');
    } else {
      await response.body?.cancel();
    }
  }
  console.log('Cloudflare Worker static asset verification passed (' + uniqueAssets.length + ' referenced assets; JS and non-empty CSS returned HTTP 200).');
}

async function waitForWorker(url, directory, workerName, token, accountId, framework) {
  let lastStatus = 'no response';
  let diagnosticsCaptured = false;
  for (let attempt = 0; attempt < 24; attempt++) {
    try {
      const response = await fetch(url, {
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
      });
      lastStatus = 'HTTP ' + response.status;
      if (response.status >= 200 && response.status < 400) {
        await response.body?.cancel();
        if (framework === 'nextjs') await verifyNextStaticAssets(url);
        console.log('Cloudflare Worker preview health' + (framework === 'nextjs' ? ' and static assets' : '') + ' passed (' + lastStatus + ').');
        return url;
      }
      console.log('Cloudflare Worker preview health check ' + (attempt + 1) + '/24 returned ' + lastStatus + '.');
      if (response.status >= 500 && !diagnosticsCaptured) {
        await response.body?.cancel();
        diagnosticsCaptured = true;
        const diagnosticStatus = await captureWorkerRuntimeLogs(directory, workerName, token, accountId, url);
        if (diagnosticStatus !== null && diagnosticStatus >= 200 && diagnosticStatus < 400) {
          console.log('Cloudflare Worker became healthy after warm-up (HTTP ' + diagnosticStatus + ').');
          return url;
        }
        lastStatus += '; diagnostic request ' + (diagnosticStatus === null ? 'had no response' : 'returned HTTP ' + diagnosticStatus);
      }
      await response.body?.cancel();
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'preview_not_ready') throw error;
      lastStatus = error instanceof Error ? error.message.slice(0, 240) : 'network error';
      console.log('Cloudflare Worker preview health check ' + (attempt + 1) + '/24 failed: ' + lastStatus);
    }
    await new Promise(resolve => setTimeout(resolve, 5_000));
  }
  throw Object.assign(new Error('Cloudflare Worker preview did not become ready; last result: ' + lastStatus), { code: 'preview_not_ready' });
}

async function main() {
  const baseUrl = new URL(requiredEnv('LEONARDX_BASE_URL'));
  if (baseUrl.protocol !== 'https:' || baseUrl.username || baseUrl.password || baseUrl.pathname !== '/' || baseUrl.search || baseUrl.hash) {
    throw new Error('LEONARDX_BASE_URL must be a clean HTTPS origin.');
  }
  const secret = requiredEnv('CRON_SECRET');
  const cloudflareToken = requiredEnv('CLOUDFLARE_API_TOKEN');
  const accountId = requiredEnv('CLOUDFLARE_ACCOUNT_ID');
  if (!/^[0-9a-f]{32}$/i.test(accountId)) throw new Error('CLOUDFLARE_ACCOUNT_ID is invalid.');
  const expectedPrefix = requiredEnv('CLOUDFLARE_WORKER_PREFIX');
  if (!validateProjectName(expectedPrefix)) throw new Error('CLOUDFLARE_WORKER_PREFIX must be a valid Worker name prefix.');

  const payload = await requestJson(new URL('/api/internal/previews/worker', baseUrl), secret);
  if (!payload || typeof payload !== 'object' || !Object.hasOwn(payload, 'job')) {
    throw new Error('Braverton returned an invalid preview queue response.');
  }
  if (payload.job === null) {
    console.log('No Cloudflare Worker preview job is queued.');
    return;
  }

  // The queue claim is already leased at this point. Validate the minimal
  // result identity first, then report all subsequent validation/build errors
  // through the result endpoint so malformed jobs do not remain leased.
  const claim = validateClaimIdentity(payload.job);
  let job;
  let heartbeatTimer;
  let currentStage = 'starting_preview_server';
  let directory;
  let status = 'failed';
  let result;
  try {
    job = validateJob(payload.job, expectedPrefix);
    const heartbeatUrl = new URL('/api/internal/previews/worker', baseUrl);
    const reportStage = async (stage) => {
      currentStage = stage;
      await requestJson(heartbeatUrl, secret, { id: job.id, workerId: job.workerId, stage });
      console.log('Preview progress: ' + stage);
    };
    heartbeatTimer = setInterval(() => {
      requestJson(heartbeatUrl, secret, { id: job.id, workerId: job.workerId, stage: currentStage }).catch(error => {
        console.error('Cloudflare preview worker heartbeat failed: ' + (error instanceof Error ? error.message.slice(0, 240) : 'unknown error'));
      });
    }, 15_000);
    heartbeatTimer.unref?.();
    await reportStage('installing_packages');
    directory = await mkdtemp(path.join(os.tmpdir(), 'braverton-cloudflare-worker-preview-'));
    const subdomain = await getWorkersSubdomain(accountId, cloudflareToken);
    if (job.framework === 'nextjs') {
      await writeProjectFiles(directory, job.files);
      const usesTypeScript = Object.keys(job.files).some(filePath => filePath.endsWith('.ts') || filePath.endsWith('.tsx') || filePath === 'tsconfig.json');
      await buildNextProject(directory, job.workerName, usesTypeScript, reportStage);
    } else {
      const assetsDirectory = path.join(directory, 'preview-assets');
      const staticFiles = { ...job.files };
      delete staticFiles['braverton-preview-runtime.json'];
      await writeProjectFiles(assetsDirectory, staticFiles);
      await writeFile(path.join(directory, 'worker.mjs'),
        'export default { async fetch(request, env) { const response = await env.ASSETS.fetch(request); if (response.status !== 404) return response; const url = new URL(request.url); url.pathname = "/index.html"; return env.ASSETS.fetch(new Request(url.toString(), request)); } };\n',
        'utf8');
      await writeWranglerConfig(directory, job.workerName, 'static');
    }
    await reportStage('deploying_preview');
    await deployWorker(directory, cloudflareToken, accountId);
    const url = 'https://' + job.workerName + '.' + subdomain + '.workers.dev';
    console.log('Checking deployed Worker preview URL: ' + url);
    await reportStage('verifying_preview');
    const verifiedUrl = await waitForWorker(url, directory, job.workerName, cloudflareToken, accountId, job.framework);
    status = 'deployed';
    result = { id: job.id, workerId: job.workerId, status, url: verifiedUrl };
  } catch (error) {
    const allowedCodes = new Set(['preview_build_failed', 'preview_not_ready', 'preview_worker_configuration_failed']);
    const code = error && typeof error === 'object' && typeof error.code === 'string' && allowedCodes.has(error.code)
      ? error.code
      : error && typeof error === 'object' && (error.killed || error.signal)
        ? 'preview_worker_timeout'
        : 'preview_deploy_failed';
    console.error('Cloudflare Worker preview failed with code: ' + code);
    const errorMessage = error instanceof Error ? error.message.slice(0, 1000) : 'Unexpected preview deployment failure.';
    console.error('Cloudflare Worker preview diagnostic: ' + errorMessage);
    result = { id: claim.id, workerId: claim.workerId, status, errorCode: code, errorMessage };
  } finally {
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    if (directory) await rm(directory, { recursive: true, force: true });
  }

  await requestJson(new URL('/api/internal/previews/result', baseUrl), secret, result);
  console.log('Cloudflare Worker preview ' + status + ' for job ' + job.id + '.');
}

main().catch(error => {
  const message = error instanceof Error ? error.message : 'Unexpected Cloudflare Worker preview error.';
  console.error(message);
  process.exitCode = 1;
});
