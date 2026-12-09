import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile(new URL('../src/utils/onboardingRoute.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const { hasFinishedOnboarding } = await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));
test('returning completed and skipped accounts bypass onboarding while unknown and unfinished accounts are checked', () => {
  for (const status of ['completed', 'skipped']) assert.equal(hasFinishedOnboarding({ onboarding: { status } }), true);
  for (const status of ['in_progress', 'not_started', undefined]) assert.equal(hasFinishedOnboarding({ onboarding: { status } }), false);
  assert.equal(hasFinishedOnboarding({}), false);
  assert.equal(hasFinishedOnboarding({ onboarding: null }), false);
});
