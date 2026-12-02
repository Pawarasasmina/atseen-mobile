import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { dreamFormPayload, dreamShareUrl, dreamSupporters } from '../src/utils/dreamPresentation.ts';

const source = (await readFile(new URL('../src/services/api.ts', import.meta.url), 'utf8')).replace("import { monitorApiRequest } from './monitoring';", 'const monitorApiRequest = (_path: string, task: () => unknown) => task();');
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
const { api, setAccessTokenProvider } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);

test('Dream actions preserve authentication, endpoint verbs, and optimistic versions', async () => {
  const original = globalThis.fetch, calls = [];
  setAccessTokenProvider(() => 'owner-token');
  globalThis.fetch = async (url, options) => { calls.push({ path: new URL(url).pathname, options }); return Response.json({ data: { dream: { id: 'dream', status: 'COMPLETED', version: 8 } } }); };
  try {
    await api.saveDream(dreamFormPayload('Road trip', 'Explore together', '🚗', 900, { status: 'ACTIVE', version: 7 }));
    assert.equal((await api.completeDream('dream', 7)).dream.version, 8);
    await api.removeDream('dream', 8);
    assert.deepEqual(calls.map(call => [call.path, call.options.method]), [['/api/dreams/mine', 'PUT'], ['/api/dreams/mine/dream/complete', 'POST'], ['/api/dreams/mine/dream', 'DELETE']]);
    assert.equal(JSON.parse(calls[0].options.body).version, 7);
    assert.deepEqual(JSON.parse(calls[1].options.body), { version: 7 });
    assert.deepEqual(JSON.parse(calls[2].options.body), { version: 8 });
    assert.ok(calls.every(call => call.options.credentials === 'include' && call.options.headers.Authorization === 'Bearer owner-token'));
  } finally { globalThis.fetch = original; setAccessTokenProvider(null); }
});

test('Dream photo uses the existing multipart photo endpoint and supports removal', async () => {
  const original = globalThis.fetch, OriginalFormData = globalThis.FormData, calls = [];
  class NativeFormData { fields = []; append(...args) { this.fields.push(args); } }
  globalThis.FormData = NativeFormData;
  globalThis.fetch = async (url, options) => { calls.push({ path: new URL(url).pathname, options }); return Response.json({ data: { photo: { url: '/dream.jpg' } } }); };
  try {
    const file = { uri: 'file:///dream.jpg', name: 'dream.jpg', type: 'image/jpeg' };
    await api.uploadDreamPhoto('dream/id', file);
    await api.removeDreamPhoto('dream/id');
    assert.equal(calls[0].path, '/api/dreams/mine/dream%2Fid/photo');
    assert.equal(calls[0].options.method, 'POST');
    assert.deepEqual(calls[0].options.body.fields, [['photo', file]]);
    assert.equal(calls[0].options.headers['Content-Type'], undefined);
    assert.equal(calls[1].options.method, 'DELETE');
    assert.equal(calls[1].path, calls[0].path);
  } finally { globalThis.fetch = original; globalThis.FormData = OriginalFormData; }
});

test('concurrent Dream changes surface backend conflict instead of reporting completion', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ message: 'Active Dream not found or changed' }, { status: 409 });
  try { await assert.rejects(api.completeDream('dream', 3), error => error.status === 409 && /changed/.test(error.message)); }
  finally { globalThis.fetch = original; }
});

test('Dream form validates backend goals and sends a version only when editing an active Dream', () => {
  assert.throws(() => dreamFormPayload(' ', 'reason', '', 900), /required/);
  assert.throws(() => dreamFormPayload('title', 'reason', '', 123), /supported/);
  assert.equal(dreamFormPayload(' title ', ' reason ', '', 900, { status: 'ACTIVE', version: 5 }).version, 5);
  assert.equal(dreamFormPayload('title', 'reason', '', 900, { status: 'COMPLETED', version: 5 }).version, undefined);
  assert.deepEqual(dreamFormPayload('title', 'reason', '', 500), { title: 'title', reason: 'reason', emoji: '✨', goalStars: 500 });
});

test('Dream card uses real unique supporters and shares a resolvable profile Dream URL', () => {
  assert.deepEqual(dreamSupporters({ supporters: [{ username: 'a' }, { username: 'a' }, { username: 'b' }, { username: 'c' }, { username: 'd' }] }).map(person => person.username), ['a', 'b', 'c']);
  assert.deepEqual(dreamSupporters({ supporterCount: 10 }), []);
  assert.equal(dreamShareUrl('https://atseen.com/', 'max name'), 'https://atseen.com/profile/max%20name?dream=1');
});
