import { transform } from 'esbuild';
import { BRAM_ESBUILD_LOADER_BY_EXTENSION, getBramEsbuildLoader } from './esbuild-loader-map.ts';

export { BRAM_ESBUILD_LOADER_BY_EXTENSION, getBramEsbuildLoader };
export type { BramEsbuildLoader } from './esbuild-loader-map.ts';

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
