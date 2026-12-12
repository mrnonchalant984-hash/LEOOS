import { spawnSync } from 'node:child_process';

// Type safety is enforced by the dedicated GitHub Actions typecheck step.
// Platform builders run the already-validated build without repeating the
// memory-intensive TypeScript pass. Local builds keep the check by default.
const skipBuildTypecheck =
  process.env.BRAVERTON_SKIP_BUILD_TYPECHECK === '1'
  || process.env.VERCEL === '1'
  || process.env.WORKERS_CI === '1';

// Vercel's standard build container was OOM-killed with a 5 GB V8 heap while
// webpack workers and native processes were also active. Use a smaller bounded
// heap and cap webpack concurrency in next.config.js to leave system headroom.
const requestedHeapMb = process.env.VERCEL === '1' ? 4096 : 4096;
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
