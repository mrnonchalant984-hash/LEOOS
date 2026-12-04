import { spawnSync } from 'node:child_process';

// Vercel's standard 8 GB build machine OOMs at the previous 3 GB V8 heap cap
// during the explicit TypeScript check. Keep typechecking enabled and allow 4 GB.
const requestedHeapMb = 4096;
const heapFlag = `--max-old-space-size=${requestedHeapMb}`;
const existingNodeOptions = process.env.NODE_OPTIONS?.trim() ?? '';
const nodeOptions = existingNodeOptions.includes('--max-old-space-size')
  ? existingNodeOptions
  : [existingNodeOptions, heapFlag].filter(Boolean).join(' ');
const npmCli = process.env.npm_execpath;

for (const command of [
  ['run', 'typecheck'],
  ['run', 'clean'],
  ['exec', '--', 'next', 'build'],
  // Workers Builds runs `npm run build` followed by `wrangler preview`.
  // Generate the OpenNext Worker bundle here so Wrangler's configured entrypoint exists.
  ['exec', '--', 'opennextjs-cloudflare', 'build', '--skipNextBuild'],
]) {
  const executable = npmCli ? process.execPath : 'npm';
  const args = npmCli ? [npmCli, ...command] : command;
  const result = spawnSync(executable, args, {
    stdio: 'inherit',
    env: { ...process.env, NODE_OPTIONS: nodeOptions },
  });

  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
