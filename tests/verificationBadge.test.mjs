import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

async function load(file) {
  const { outputText } = ts.transpileModule(await readFile(new URL(file, import.meta.url), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
}
const { verificationBadgeCopy, verifiedSealPath } = await load('../src/utils/verificationBadge.ts');
const { api, setAccessTokenProvider } = await load('../src/services/api.ts');
test('owner badge details reflect real payout readiness rather than the prototype sample state', () => {
  const base = { owner: true, verified: true };
  assert.equal(verificationBadgeCopy({ ...base, status: { status: 'verified', bankReady: false } }).detail, 'Your badge is on. Add a bank to withdraw.');
  assert.equal(verificationBadgeCopy({ ...base, status: { status: 'verified', bankReady: true } }).detail, 'Your badge is on. Your bank is ready for payouts.');
  assert.match(verificationBadgeCopy({ ...base, status: { status: 'verified', bankStatus: 'PENDING_REVIEW' } }).detail, /under review/);
  assert.equal(verificationBadgeCopy({ ...base, status: { status: 'verified', bankAvailable: false } }).action, null);
  assert.equal(verificationBadgeCopy({ ...base, status: { status: 'not_started' } }).action, 'verification');
});
test('public badge copy does not reveal bank readiness or suggest the profile belongs to the viewer', () => {
  const copy = verificationBadgeCopy({ owner: false, verified: true, status: { status: 'verified', bankReady: true } });
  assert.deepEqual(copy, { title: 'Verified account', detail: 'This account has a verified badge.', action: null });
});
test('loading, backend failures and revoked badges never claim that payouts are ready', () => {
  assert.match(verificationBadgeCopy({ owner: true, verified: true, loading: true }).detail, /Checking payout setup/);
  assert.equal(verificationBadgeCopy({ owner: true, verified: true, error: true }).title, 'Verification');
  const revoked = verificationBadgeCopy({ owner: true, verified: false, status: { status: 'verified', bankReady: true } });
  assert.equal(revoked.title, 'Verification status updated');
  assert.match(revoked.detail, /no longer active/);
  assert.equal(verifiedSealPath.startsWith('M12.0 1.5'), true);
  assert.equal(verifiedSealPath.endsWith('Z'), true);
});
test('badge status uses the existing authenticated read-only identity endpoint', async () => {
  const original = globalThis.fetch, calls = [];
  setAccessTokenProvider(() => 'owner-token');
  globalThis.fetch = async (url, options) => { calls.push({ url: new URL(url), options }); return Response.json({ data: { status: 'verified', bankReady: true } }); };
  try {
    const result = await api.getVerificationBadgeStatus();
    assert.equal(result.bankReady, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url.pathname, '/api/identity');
    assert.equal(calls[0].options.method || 'GET', 'GET');
    assert.equal(calls[0].options.headers.Authorization, 'Bearer owner-token');
    assert.equal(calls[0].options.credentials, 'include');
  } finally { globalThis.fetch = original; setAccessTokenProvider(null); }
});

test('unverified settings entry offers verification without claiming a revoked or active badge', () => {
  const copy = verificationBadgeCopy({ owner: true, verified: false, settingsEntry: true });
  assert.equal(copy.title, 'Verification');
  assert.equal(copy.action, 'verification');
  assert.match(copy.detail, /Complete identity verification/);
  assert.equal(verificationBadgeCopy({ owner: true, verified: false, settingsEntry: true, loading: true }).title, 'Verification');
});
