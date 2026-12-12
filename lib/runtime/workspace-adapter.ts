export type WorkspaceRuntimeId = 'node' | 'python' | 'php' | 'java' | 'dotnet' | 'go' | 'rust' | 'static' | 'unknown';

export type WorkspaceRuntime = {
  id: WorkspaceRuntimeId;
  manifest: string | null;
};

export type WorkspaceRuntimeOperation = {
  supported: boolean;
  operation: string;
  note?: string;
  reason?: string;
};

const ROOT_MANIFESTS = new Set([
  'package.json', 'pyproject.toml', 'requirements.txt', 'composer.json',
  'pom.xml', 'build.gradle', 'build.gradle.kts', 'go.mod', 'cargo.toml',
  'global.json', 'directory.build.props', 'index.html',
]);

/**
 * Match the same root-level manifest precedence used by the isolated
 * LEOOSRUNTIME framework runner. Nested examples and vendored manifests must
 * not accidentally select a runtime for the project root.
 */
export function detectWorkspaceRuntime(paths: string[]): WorkspaceRuntime {
  const rootFiles = new Set(
    paths
      .filter((path) => typeof path === 'string' && path.length > 0 && !path.includes('/'))
      .map((path) => path.toLowerCase()),
  );
  const first = (...names: string[]) => names.find((name) => rootFiles.has(name)) || null;

  const manifest = first(
    'package.json',
    'pyproject.toml',
    'requirements.txt',
    'composer.json',
    'pom.xml',
    'build.gradle',
    'build.gradle.kts',
    'go.mod',
    'cargo.toml',
    'global.json',
    'directory.build.props',
  );
  if (manifest === 'package.json') return { id: 'node', manifest };
  if (manifest === 'pyproject.toml' || manifest === 'requirements.txt') return { id: 'python', manifest };
  if (manifest === 'composer.json') return { id: 'php', manifest };
  if (manifest === 'pom.xml' || manifest === 'build.gradle' || manifest === 'build.gradle.kts') return { id: 'java', manifest };
  if (manifest === 'go.mod') return { id: 'go', manifest };
  if (manifest === 'cargo.toml') return { id: 'rust', manifest };
  if (manifest === 'global.json' || manifest === 'directory.build.props' ||
      [...rootFiles].some((path) => path.endsWith('.sln') || path.endsWith('.csproj'))) {
    return { id: 'dotnet', manifest: manifest || [...rootFiles].find((path) => path.endsWith('.sln') || path.endsWith('.csproj')) || null };
  }
  if (rootFiles.has('index.html')) return { id: 'static', manifest: 'index.html' };
  return { id: 'unknown', manifest: null };
}

/**
 * Translate the app's stable operation vocabulary to the isolated runner's
 * framework adapter operations. Unsupported operations fail closed instead
 * of running npm against a Python, PHP, Java, Go, Rust, or .NET project.
 */
export function resolveWorkspaceRuntimeOperation(
  runtime: WorkspaceRuntimeId,
  requested: 'install' | 'test' | 'typecheck' | 'lint' | 'build',
): WorkspaceRuntimeOperation {
  if (runtime === 'node') return { supported: true, operation: requested };
  if (runtime === 'static') {
    return requested === 'build'
      ? { supported: true, operation: 'build', note: 'Static HTML validation runs on the isolated workspace runner.' }
      : { supported: false, operation: requested, reason: 'Static HTML workspaces support build validation only; no package runtime is present.' };
  }
  if (runtime === 'unknown') {
    return { supported: false, operation: requested, reason: 'No supported root project manifest was found. Add a supported manifest or a root index.html before running this operation.' };
  }
  if (requested === 'build') return { supported: true, operation: 'framework_build', note: 'The language-specific build adapter installs/resolves dependencies as required by the detected toolchain.' };
  if (requested === 'test') return { supported: true, operation: 'framework_test', note: 'The language-specific test adapter runs the detected framework or test command when available.' };
  if (requested === 'typecheck') return { supported: true, operation: 'framework_check', note: 'The language-specific check adapter runs the available compiler, syntax, or framework validation; it is not a universal static type checker.' };
  return {
    supported: false,
    operation: requested,
    reason: requested === 'install'
      ? 'A standalone install operation is not yet exposed for this language. Use its framework build or test operation, which resolves dependencies in the isolated runner.'
      : 'A generic lint command is not configured for this language. No lint result will be fabricated.',
  };
}
