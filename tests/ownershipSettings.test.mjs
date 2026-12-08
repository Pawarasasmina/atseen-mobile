import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

async function compiled(file) {
  const source = await readFile(new URL(file, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
}
const { checkedOwnership, canRequestPayout, nextAutomaticPayout } = await compiled('../src/utils/ownershipPresentation.ts');
const { api, setAccessTokenProvider } = await compiled('../src/services/api.ts');

test('account deletion requires a valid server earnings result, including exact zero', () => {
  for (const unwithdrawnUsd of [-1, NaN, Infinity, undefined, null, '0']) assert.throws(() => checkedOwnership({ unwithdrawnUsd }), /verify your earnings/);
  assert.throws(() => checkedOwnership(null), /verify your earnings/);
  assert.equal(checkedOwnership({ unwithdrawnUsd: 0 }).unwithdrawnUsd, 0);
  assert.equal(checkedOwnership({ unwithdrawnUsd: 0.001 }).unwithdrawnUsd > 0, true);
});

test('withdrawal requires cleared earnings, bank approval, a known minimum and a valid fee', () => {
  const wallet = { availableIncomeUsd: 184.2, availableIncomeStars: 18420, pendingIncomeUsd: 893, withdrawalMinimumUsd: 50, payouts: { bankReady: true, standard: { enabled: true, feeUsd: 0 } } };
  assert.equal(canRequestPayout(wallet), true);
  for (const changes of [{ availableIncomeUsd: 49.99 }, { availableIncomeStars: 0 }, { availableIncomeStars: 18420.5 }, { availableIncomeUsd: NaN }, { withdrawalMinimumUsd: undefined }, { withdrawalMinimumUsd: -1 }, { payouts: { ...wallet.payouts, bankReady: false } }, { payouts: { ...wallet.payouts, standard: { enabled: false, feeUsd: 0 } } }, { payouts: { ...wallet.payouts, standard: { enabled: true, feeUsd: -1 } } }, { payouts: { ...wallet.payouts, standard: { enabled: true } } }]) assert.equal(canRequestPayout({ ...wallet, ...changes }), false);
});

test('monthly automatic payout date uses the backend day and crosses the year boundary', () => {
  assert.equal(nextAutomaticPayout(1, new Date('2026-12-02T06:00:00Z')), 'January 1');
  assert.equal(nextAutomaticPayout(15, new Date('2026-12-02T06:00:00Z')), 'December 15');
  assert.equal(nextAutomaticPayout(undefined), null);
  assert.equal(nextAutomaticPayout(35), null);
});

test('ownership and payout requests reuse the web contracts, authenticated with stable withdrawal retry keys', async () => {
  const original = globalThis.fetch, calls = [];
  setAccessTokenProvider(() => 'owner-token');
  globalThis.fetch = async (url, options) => {
    calls.push({ path: new URL(url).pathname.replace(/^\/api/, ''), method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null, options });
    return Response.json({ data: { unwithdrawnUsd: 184.2, graceDays: 30, automaticPayout: false, withdrawal: { id: 'payout', status: 'PENDING', usdAmount: 184.2, starsAmount: 18420 } } });
  };
  try {
    await api.getAccountOwnership(); await api.getPayoutWallet();
    await api.setAutomaticPayout(false);
    await api.withdrawPayout(18420, 'withdraw-retry-key'); await api.withdrawPayout(18420, 'withdraw-retry-key');
    await api.deactivateAccount(); await api.requestAccountDeletion();
    assert.deepEqual(calls.map(({ path, method, body }) => ({ path, method, body })), [
      { path: '/auth/account/ownership', method: 'GET', body: null }, { path: '/wallet', method: 'GET', body: null },
      { path: '/identity/bank/automatic-payout', method: 'PUT', body: { active: false } },
      ...Array.from({ length: 2 }, () => ({ path: '/wallet/withdraw', method: 'POST', body: { starsAmount: 18420, idempotencyKey: 'withdraw-retry-key', method: 'standard' } })),
      { path: '/auth/account/deactivate', method: 'POST', body: null }, { path: '/auth/account', method: 'DELETE', body: null },
    ]);
    assert.ok(calls.every(call => call.options.headers.Authorization === 'Bearer owner-token' && call.options.credentials === 'include'));
  } finally { globalThis.fetch = original; setAccessTokenProvider(null); }
});
