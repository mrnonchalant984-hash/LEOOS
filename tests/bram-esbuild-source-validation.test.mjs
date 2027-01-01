import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BRAM_ESBUILD_LOADER_BY_EXTENSION,
  getBramEsbuildLoader,
  validateBramSourceSyntax,
} from '../lib/ide/esbuild-source-validation.ts';

test('Bram preview and pre-save validation share explicit extension loaders', () => {
  assert.deepEqual(BRAM_ESBUILD_LOADER_BY_EXTENSION, {
    '.tsx': 'tsx',
    '.ts': 'ts',
    '.jsx': 'jsx',
    '.js': 'jsx',
    '.css': 'css',
    '.json': 'json',
  });
  for (const [path, loader] of Object.entries({
    'app/page.tsx': 'tsx',
    'lib/types.ts': 'ts',
    'components/Card.jsx': 'jsx',
    'components/Card.js': 'jsx',
    'app/globals.css': 'css',
    'data/config.json': 'json',
  })) assert.equal(getBramEsbuildLoader(path), loader);
});

test('pre-save esbuild validation accepts JSX in TSX and JS virtual workspace files', async () => {
  const diagnostics = await validateBramSourceSyntax({
    'app/page.tsx': 'export default function Page(){ return <main><h1>Expenses</h1></main> }',
    'components/ExpenseList.js': 'export default function ExpenseList(){ return <ul><li>Rent</li></ul> }',
    'components/ExpenseForm.jsx': 'export default function ExpenseForm(){ return <form><input /></form> }',
    'lib/types.ts': 'export type Expense = { id: string; amount: number };',
    'app/globals.css': 'body { margin: 0; }',
    'data/config.json': '{"currency":"NGN"}',
  });
  assert.deepEqual(diagnostics, []);
});

test('pre-save esbuild validation blocks malformed JSX with the exact source path', async () => {
  const diagnostics = await validateBramSourceSyntax({
    'app/page.tsx': 'export default function Page(){ return <main><h1>Expenses</main> }',
  });
  assert.equal(diagnostics.length, 1);
  assert.match(diagnostics[0], /^app\/page\.tsx:/);
  assert.match(diagnostics[0], /Expected|closing|Unexpected|JSX/i);
});
