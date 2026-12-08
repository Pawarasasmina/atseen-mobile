import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const compile = source => ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const dataUrl = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const timeout = dataUrl(compile(await readFile(new URL('../src/utils/requestTimeout.ts', import.meta.url), 'utf8')));
const source = (await readFile(new URL('../src/services/api.ts', import.meta.url), 'utf8')).replace("'../utils/requestTimeout'", JSON.stringify(timeout));
const { api, setAccessTokenProvider, setRefreshTokenProvider, setSessionUpdater } = await import(dataUrl(compile(source)));

test('live username checks use the same public endpoint as web without trying to refresh a guest session', async () => {
  const original = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url: new URL(url), options }); return Response.json({ data: { username: 'max.smith', available: true } }); };
  try {
    assert.deepEqual(await api.checkUsername('max.smith'), { username: 'max.smith', available: true });
    assert.equal(calls[0].url.pathname, '/api/profile/username-availability');
    assert.equal(calls[0].url.searchParams.get('username'), 'max.smith');
    assert.equal(calls[0].options.method || 'GET', 'GET');
    globalThis.fetch = async url => { calls.push({ url: new URL(url) }); return Response.json({ message: 'Unavailable' }, { status: 401 }); };
    await assert.rejects(api.checkUsername('max.smith'), /Unavailable/);
    assert.equal(calls.length, 2);
    assert.ok(calls.every(call => call.url.pathname === '/api/profile/username-availability'));
  } finally { globalThis.fetch = original; }
});

test('registration and every onboarding step use the mobile API contract and surface validation errors', async () => {
  const original = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ path: new URL(url).pathname, options }); return Response.json({ data: { user: { id: 'new' }, accessToken: 'access', refreshToken: 'refresh' } }); };
  try {
    const payload = { firstName: 'Max', lastName: 'Member', username: 'max', identifier: 'max@example.test', password: 'Password123!', dateOfBirth: '1995-02-03', preferredLanguage: 'en' };
    assert.equal((await api.register(payload)).refreshToken, 'refresh');
    assert.deepEqual(JSON.parse(calls[0].options.body), payload);
    assert.equal(calls[0].options.headers['X-OnlyMe-Client'], 'mobile');
    await api.getOnboarding('restored-token');
    assert.equal(calls[1].options.headers.Authorization, 'Bearer restored-token');
    setAccessTokenProvider(() => 'access');
    for (const [action, body] of [['welcome', {}], ['interests', { interestIds: ['Food', 'Travel', 'Music'] }], ['account-type', { profileType: 'business', category: 'Shop', contactButtons: ['website'] }], ['show-your-face', {}], ['people', { targetUserIds: ['person'] }], ['ticket', {}], ['complete', {}]]) {
      await api.saveOnboarding(action, body);
      const call = calls.at(-1);
      assert.equal(call.path, `/api/onboarding/${action}`);
      assert.equal(call.options.method, action === 'complete' ? 'POST' : 'PUT');
      assert.deepEqual(JSON.parse(call.options.body), body);
      assert.equal(call.options.headers.Authorization, 'Bearer access');
    }
    globalThis.fetch = async () => Response.json({ message: 'Choose at least 3 interests' }, { status: 400 });
    await assert.rejects(api.saveOnboarding('interests', { interestIds: [] }), /Choose at least 3/);
  } finally { globalThis.fetch = original; setAccessTokenProvider(null); }
});

test('profile updates preserve the refresh token needed to restore the new account', async () => {
  const original = globalThis.fetch; let session;
  setAccessTokenProvider(() => 'access'); setRefreshTokenProvider(() => 'refresh'); setSessionUpdater(value => { session = value; });
  globalThis.fetch = async url => Response.json({ data: new URL(url).pathname === '/api/auth/me' ? { user: { id: 'new', avatar: '/new.jpg' } } : {} });
  try { await api.updateProfileStatus({ status: 'At seen' }); assert.equal(session.refreshToken, 'refresh'); assert.equal(session.user.avatar, '/new.jpg'); }
  finally { globalThis.fetch = original; setAccessTokenProvider(null); setRefreshTokenProvider(null); setSessionUpdater(null); }
});
