import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile(new URL('../src/utils/videoCoverTrim.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText;
const { adjustCoverTrim } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);

test('trim handles and moving the selection stay inside the source and 30-second limit', () => {
  for (const duration of [.2, 2, 30, 90, 300]) for (const mode of ['start', 'end', 'move']) for (const value of [-100, 0, 5, 40, 1000]) {
    const result = adjustCoverTrim(duration, { start: 0, end: Math.min(30, duration) }, mode, value);
    assert.ok(result.start >= 0 && result.end <= duration && result.end > result.start);
    assert.ok(result.end - result.start <= 30.000001);
  }
});
test('a later segment can be selected and shortened', () => {
  const moved = adjustCoverTrim(180, { start: 0, end: 30 }, 'move', 80);
  assert.deepEqual(moved, { start: 80, end: 110 });
  assert.deepEqual(adjustCoverTrim(180, moved, 'end', 95), { start: 80, end: 95 });
});
