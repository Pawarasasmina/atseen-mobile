import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile(new URL('../src/services/api.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const { api, setAccessTokenProvider } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
test('membership recap and content previews come from the authenticated membership library endpoint', async () => {
  const original = globalThis.fetch, calls = [];
  setAccessTokenProvider(() => 'world-member');
  globalThis.fetch = async (url, options) => { calls.push({ url: new URL(url), options }); return Response.json({ data: { recap: { stories: 3, chapters: 2, messages: 4 }, items: [{ id: 'chapter', title: 'Real chapter', kind: 'chapter', image: '/cover.jpg' }] } }); };
  try {
    const data = await api.getWorldMembershipLibrary('member/id');
    assert.equal(calls[0].url.pathname, '/api/memberships/member%2Fid/library');
    assert.equal(calls[0].options.headers.Authorization, 'Bearer world-member');
    assert.equal(data.recap.chapters, 2); assert.equal(data.items[0].title, 'Real chapter');
  } finally { globalThis.fetch = original; setAccessTokenProvider(null); }
});
test('cancel retries retain the caller key and expose the actual paid access end and email receipt result', async () => {
  const original = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ path: new URL(url).pathname, payload: JSON.parse(options.body) });
    if (calls.length === 1) return Response.json({ message: 'Please retry' }, { status: 503 });
    return Response.json({ data: { membership: { id: 'member', status: 'ACTIVE', cancelAtPeriodEnd: true, currentPeriodEnd: '2026-12-12T12:00:00Z' }, receiptEmailSent: false } });
  };
  try {
    await assert.rejects(api.setMembershipRenewal('member', false, 'same-cancel-command'));
    const result = await api.setMembershipRenewal('member', false, 'same-cancel-command');
    assert.deepEqual(calls[0], calls[1]); assert.equal(calls[1].path, '/api/premium-memberships/member/cancel');
    assert.equal(result.membership.currentPeriodEnd, '2026-12-12T12:00:00Z'); assert.equal(result.receiptEmailSent, false);
  } finally { globalThis.fetch = original; }
});
test('restart uses the resume endpoint without purchasing a second membership', async () => {
  const original = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ path: new URL(url).pathname, body: JSON.parse(options.body) }); return Response.json({ data: { membership: { status: 'ACTIVE', cancelAtPeriodEnd: false } } }); };
  try {
    const result = await api.setMembershipRenewal('member', true, 'resume-command');
    assert.deepEqual(calls, [{ path: '/api/premium-memberships/member/resume', body: { idempotencyKey: 'resume-command' } }]);
    assert.equal(result.membership.cancelAtPeriodEnd, false);
  } finally { globalThis.fetch = original; }
});
