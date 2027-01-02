export const BRAM_ESBUILD_LOADER_BY_EXTENSION = {
  '.tsx': 'tsx',
  '.ts': 'ts',
  '.jsx': 'jsx',
  '.js': 'jsx',
  '.css': 'css',
  '.json': 'json',
} as const;

export type BramEsbuildLoader =
  typeof BRAM_ESBUILD_LOADER_BY_EXTENSION[keyof typeof BRAM_ESBUILD_LOADER_BY_EXTENSION];

export function getBramEsbuildLoader(path: string): BramEsbuildLoader | null {
  const extension = path.slice(path.lastIndexOf('.')).toLowerCase() as keyof typeof BRAM_ESBUILD_LOADER_BY_EXTENSION;
  return BRAM_ESBUILD_LOADER_BY_EXTENSION[extension] ?? null;
}
