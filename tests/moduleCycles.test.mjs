import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

test('mobile runtime imports contain no circular dependencies', async () => {
  const root = fileURLToPath(new URL('../src/', import.meta.url)), files = [];
  async function walk(directory) { for (const item of await readdir(directory, { withFileTypes: true })) { const full = path.join(directory, item.name); if (item.isDirectory()) await walk(full); else if (/\.(tsx?|jsx?)$/.test(item.name) && !/\.test\.|\.d\.ts$/.test(item.name)) files.push(full); } }
  await walk(root);
  const graph = new Map();
  for (const file of files) {
    const source = ts.createSourceFile(file, await readFile(file, 'utf8'), ts.ScriptTarget.Latest, true), edges = [];
    for (const node of source.statements) {
      if (!ts.isImportDeclaration(node) && !ts.isExportDeclaration(node)) continue;
      if (!node.moduleSpecifier || !ts.isStringLiteral(node.moduleSpecifier) || node.isTypeOnly || node.importClause?.isTypeOnly) continue;
      const clause = node.importClause;
      if (clause?.namedBindings && ts.isNamedImports(clause.namedBindings) && !clause.name && clause.namedBindings.elements.every(item => item.isTypeOnly)) continue;
      const value = node.moduleSpecifier.text;
      if (!value.startsWith('.')) continue;
      const base = path.resolve(path.dirname(file), value);
      for (const candidate of [base, ...['.ts', '.tsx', '.js', '.jsx'].map(ext => base + ext), path.join(base, 'index.ts'), path.join(base, 'index.tsx')]) {
        if (files.includes(candidate)) { edges.push(candidate); break; }
      }
    }
    graph.set(file, edges);
  }
  const done = new Set(), visiting = new Set(), stack = [], cycles = [];
  function visit(file) {
    if (visiting.has(file)) { cycles.push([...stack.slice(stack.indexOf(file)), file].map(item => path.relative(root, item)).join(' -> ')); return; }
    if (done.has(file)) return;
    visiting.add(file); stack.push(file);
    for (const next of graph.get(file) || []) visit(next);
    stack.pop(); visiting.delete(file); done.add(file);
  }
  for (const file of files) visit(file);
  assert.deepEqual(cycles, [], `Circular imports:\n${cycles.join('\n')}`);
});
