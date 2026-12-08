import assert from 'node:assert/strict';
import test from 'node:test';
import { RequestTimeoutError, withRequestTimeout } from './requestTimeout.ts';

test('a stalled native request times out even when networking ignores abort', async () => {
  let requestSignal;
  await assert.rejects(withRequestTimeout(signal => { requestSignal = signal; return new Promise(() => {}); }, 15), RequestTimeoutError);
  assert.equal(requestSignal.aborted, true);
});
test('successful responses and server errors retain their results', async () => {
  assert.equal(await withRequestTimeout(async () => 42), 42);
  const failure = new Error('Server rejected request');
  await assert.rejects(withRequestTimeout(async () => { throw failure; }), error => error === failure);
});
test('external cancellation stops an in-flight operation', async () => {
  const controller = new AbortController();
  const result = withRequestTimeout(() => new Promise(() => {}), 1000, controller.signal);
  controller.abort();
  await assert.rejects(result);
});
test('an already cancelled request never starts networking', async () => {
  const controller = new AbortController(); controller.abort();
  let started = false;
  await assert.rejects(withRequestTimeout(async () => { started = true; }, 1000, controller.signal));
  assert.equal(started, false);
});
