import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile(new URL('../src/services/api.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const { api, setAccessTokenProvider } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
test('Your things uses the existing authenticated library and invitation endpoints', async () => {
  const original = globalThis.fetch, calls = [];
  setAccessTokenProvider(() => 'owner-token');
  globalThis.fetch = async (url, options) => { calls.push({ url: new URL(url), options }); return Response.json({ data: { items: [], code: 'friend-code', joinedCount: 2, friends: [], ringEarned: false } }); };
  try {
    await api.getOwnerEntitlements(); const invitations = await api.getOwnerInvitations();
    assert.deepEqual(calls.map(call => call.url.pathname), ['/api/entitlements/worlds', '/api/settings/invitations']);
    assert.ok(calls.every(call => call.options.headers.Authorization === 'Bearer owner-token'));
    assert.equal(invitations.joinedCount, 2);
  } finally { globalThis.fetch = original; setAccessTokenProvider(null); }
});
test('archive count includes both archived publications and notes, using server totals', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async url => Response.json({ data: { items: [{}], pagination: { total: new URL(url).pathname.endsWith('/posts/mine') ? 7 : 4 } } });
  try { assert.equal(await api.getOwnerArchiveCount(), 11); } finally { globalThis.fetch = original; }
});
test('Thanks appends dedicated endpoint pages without loading general activity', async () => {
  const original = globalThis.fetch, queries = [];
  globalThis.fetch = async url => {
    assert.equal(new URL(url).pathname, '/api/fan/gift-thanks');
    const query = new URL(url).searchParams; queries.push(query);
    const first = { id: 'thanks-1', type: 'gift_thanks' };
    return Response.json({ data: query.get('page') === '1' ? { items: [first], pageInfo: { hasMore: true } } : { items: [{ id: 'thanks-2', type: 'gift_thanks' }], pageInfo: { hasMore: false } } });
  };
  try {
    assert.deepEqual((await api.getOwnerGiftThanks()).map(item => item.id), ['thanks-1', 'thanks-2']);
    assert.equal(queries.length, 2); assert.ok(queries.every(query => query.get('limit') === '100'));
  } finally { globalThis.fetch = original; }
});
test('Thanks surfaces backend failures instead of showing a fake empty list', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ message: 'Activity unavailable' }, { status: 503 });
  try { await assert.rejects(api.getOwnerGiftThanks(), /Activity unavailable/); } finally { globalThis.fetch = original; }
});
