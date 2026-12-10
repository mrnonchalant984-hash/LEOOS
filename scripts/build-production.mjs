import { spawnSync } from 'node:child_process';

// Type safety is enforced by the dedicated GitHub Actions typecheck step.
// Platform builders run the already-validated build without repeating the
// memory-intensive TypeScript pass. Local builds keep the check by default.
const skipBuildTypecheck =
  process.env.BRAVERTON_SKIP_BUILD_TYPECHECK === '1'
  || process.env.VERCEL === '1'
  || process.env.WORKERS_CI === '1';

// Vercel's standard 8 GB build machine was exhausting V8's ~3.4 GB default
// heap during Next's production compilation. Reserve headroom for webpack workers
// and native processes while allowing the compiler a larger bounded heap.
const requestedHeapMb = process.env.VERCEL === '1' ? 5120 : 4096;
const heapFlag = `--max-old-space-size=${requestedHeapMb}`;
const existingNodeOptions = process.env.NODE_OPTIONS?.trim() ?? '';
const nodeOptions = existingNodeOptions.includes('--max-old-space-size')
  ? existingNodeOptions
  : [existingNodeOptions, heapFlag].filter(Boolean).join(' ');
const npmCli = process.env.npm_execpath;

const commands = [
  ...(!skipBuildTypecheck ? [['run', 'typecheck']] : []),
  ['run', 'clean'],
  ['exec', '--', 'next', 'build', '--webpack'],
  // Vercel serves the standalone Next.js output and does not use the OpenNext
  // Worker artifact. Avoid running a second compiler/bundler in the same build.
  // Cloudflare Workers Builds still generate their OpenNext bundle as before.
  ...(!process.env.VERCEL ? [['exec', '--', 'opennextjs-cloudflare', 'build', '--skipNextBuild']] : []),
];

for (const command of commands) {
  const executable = npmCli ? process.execPath : 'npm';
  const args = npmCli ? [npmCli, ...command] : command;
  const result = spawnSync(executable, args, {
    stdio: 'inherit',
    env: { ...process.env, NODE_OPTIONS: nodeOptions },
  });

  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
