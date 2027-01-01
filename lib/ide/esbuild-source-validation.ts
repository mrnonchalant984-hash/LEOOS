import { transform } from 'esbuild';

export const BRAM_ESBUILD_LOADER_BY_EXTENSION = {
  '.tsx': 'tsx',
  '.ts': 'ts',
  '.jsx': 'jsx',
  '.js': 'jsx',
  '.css': 'css',
  '.json': 'json',
} as const;

export type BramEsbuildLoader = typeof BRAM_ESBUILD_LOADER_BY_EXTENSION[keyof typeof BRAM_ESBUILD_LOADER_BY_EXTENSION];

export function getBramEsbuildLoader(path: string): BramEsbuildLoader | null {
  const extension = path.slice(path.lastIndexOf('.')).toLowerCase() as keyof typeof BRAM_ESBUILD_LOADER_BY_EXTENSION;
  return BRAM_ESBUILD_LOADER_BY_EXTENSION[extension] ?? null;
}

export async function validateBramSourceSyntax(files: Record<string, string>): Promise<string[]> {
  const results = await Promise.all(Object.entries(files).map(async ([path, source]) => {
    const loader = getBramEsbuildLoader(path);
    if (!loader || typeof source !== 'string') return null;
    try {
      await transform(source, {
        loader,
        sourcefile: path,
        jsx: 'automatic',
        target: 'es2020',
        logLevel: 'silent',
      });
      return null;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return path + ': ' + message.split(/\\r?\\n/).slice(0, 4).join(' ').slice(0, 700);
    }
  }));
  return results.filter((diagnostic): diagnostic is string => Boolean(diagnostic));
}
