import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

async function load(path) {
  let source = await readFile(new URL(path, import.meta.url), 'utf8');
  if (path.endsWith('api.ts')) {
    const timeout = ts.transpileModule(await readFile(new URL('../src/utils/requestTimeout.ts', import.meta.url), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
    source = source.replace("'../utils/requestTimeout'", JSON.stringify(`data:text/javascript;base64,${Buffer.from(timeout).toString('base64')}`));
  }
  const result = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
  return import(`data:text/javascript;base64,${Buffer.from(result.outputText).toString('base64')}`);
}
const { api, setAccessTokenProvider } = await load('../src/services/api.ts');
const { activityAmount, mergeActivity } = await load('../src/utils/activityPresentation.ts');

test('activity uses shared authenticated filters, local-day summary, cumulative page and acknowledgement endpoints', async () => {
  const original = globalThis.fetch, calls = [];
  setAccessTokenProvider(() => 'shared-token');
  globalThis.fetch = async (url, options) => { calls.push({ url: new URL(url), options }); return Response.json({ data: { items: [], pageInfo: { hasMore: false } } }); };
  try {
    await api.getSeenActivity(undefined, 'received', 'all', 2);
    const now = new Date();
    assert.equal(calls[0].url.searchParams.get('todayStart'), new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString());
    assert.equal(calls[0].url.searchParams.get('page'), '2');
    assert.equal(calls[0].url.searchParams.get('limit'), '30');
    await api.getSeenActivity(undefined, 'sent', 'saves', 3);
    assert.deepEqual(Object.fromEntries(calls[1].url.searchParams), { direction: 'sent', filter: 'saves', page: '3', limit: '30' });
    await api.getActivityLedger(2);
    assert.equal(calls[2].url.pathname, '/api/wallet/ledger');
    assert.equal(calls[2].url.searchParams.get('page'), '2');
    await api.acknowledgeActivity('notification/id');
    await api.acknowledgeAllActivity();
    assert.equal(calls[3].url.pathname, '/api/fan/activity/notification%2Fid/acknowledge');
    assert.equal(calls[4].url.pathname, '/api/fan/activity/acknowledge-all');
    assert.equal(calls[4].options.method, 'POST');
    assert.ok(calls.every(call => call.options.headers.Authorization === 'Bearer shared-token'));
  } finally { globalThis.fetch = original; setAccessTokenProvider(null); }
});

const date = '2026-12-09T01:00:00.000Z';
const notification = { id: 'notice', type: 'chat_gift', direction: 'received', filterKeys: ['support'], title: 'Lina sent you a gift', createdAt: date, reference: { id: 'gift-1' } };
const ledger = { id: 'money', event: 'CHAT_GIFT_EARNING', starsChange: 100, createdAt: date, reference: { id: 'gift-1' }, counterparty: { id: 'lina', name: 'Lina' }, metadata: { giftImageUrl: '/gift.png' } };
test('gift notifications merge one-to-one with ledger rows and retain finance filters', () => {
  const rows = mergeActivity([notification], [ledger, { ...ledger, id: 'money-2', reference: { id: 'gift-2' } }], 'received', 'all');
  assert.equal(rows.length, 2);
  assert.equal(rows.find(row => row.id === 'notice').starsChange, 100);
  assert.equal(rows.find(row => row.id === 'notice').metadata.giftImageUrl, '/gift.png');
  assert.equal(mergeActivity([notification], [ledger], 'received', 'earnings').length, 1);
  assert.equal(mergeActivity([notification], [ledger], 'sent', 'all').length, 0);
});
test('repeated same gifts and refunds remain separate events', () => {
  const second = { ...notification, id: 'second', reference: { id: 'gift-2' } };
  assert.equal(mergeActivity([notification, second], [ledger], 'received', 'support').length, 2);
  const refund = { ...notification, id: 'refund', type: 'gift_refund' };
  assert.equal(mergeActivity([refund], [ledger], 'received', 'all').length, 2);
});
test('sent paid content routes to native content and appears under purchases', () => {
  const entry = { id: 'buy', event: 'WORLD_PURCHASE_DEBIT', starsChange: -290, createdAt: date, publication: { id: 'world-1', kind: 'WORLD', title: 'Sofia’s World' } };
  const [row] = mergeActivity([], [entry], 'sent', 'purchases');
  assert.equal(row.route, '/world/world-1');
  assert.equal(row.starsChange, -290);
  assert.equal(mergeActivity([], [entry], 'received', 'earnings').length, 0);
});
test('received amounts match web USD conversion and prefer recorded transaction amounts', () => {
  assert.equal(activityAmount({ direction: 'received', starsChange: 290 }), '+$29.00');
  assert.equal(activityAmount({ direction: 'received', starsChange: 290, usdAmount: 12.3 }), '+$12.30');
  assert.equal(activityAmount({ direction: 'sent', starsChange: -290 }), '');
});
