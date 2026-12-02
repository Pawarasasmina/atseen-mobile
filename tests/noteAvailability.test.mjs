import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile(new URL('../src/utils/noteAvailability.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ES2022 } });
const { noteAvailability } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
test('author verification failures do not instruct readers to verify or retry', () => {
  const result = noteAvailability({ code: 'BUSINESS_VERIFICATION_REQUIRED', message: 'Verify your business with a current trade licence or local equivalent before publishing offers or accepting bookings' });
  assert.equal(result.retryable, false);
  assert.match(result.message, /author/);
  assert.doesNotMatch(result.message, /publishing offers/);
});
test('unavailable notes cannot be retried but network errors can', () => {
  assert.equal(noteAvailability({ status: 404 }).retryable, false);
  assert.equal(noteAvailability(new Error('Network request failed')).retryable, true);
});
