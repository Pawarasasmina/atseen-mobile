import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const timeout = ts.transpileModule(await readFile(new URL('../src/utils/requestTimeout.ts', import.meta.url), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const inlineTimeout = source => source.replace("'../utils/requestTimeout'", JSON.stringify(`data:text/javascript;base64,${Buffer.from(timeout).toString('base64')}`));
const source = await readFile(new URL('../src/services/api.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(inlineTimeout(source), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const { api, setAccessTokenProvider } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

test('fan preview reads published covers and the authoritative fan number without creating a follow', async () => {
  const original = globalThis.fetch;
  const calls = [];
  const payload = { code: 'c-max-123456789', inviter: { name: 'Max Carter', avatar: '/uploads/max.png' }, joinedCount: 1284, fanNumber: 1301, previews: [{ id: 'seen1', title: 'Moving to Dubai', coverUrl: 'https://media.example/dubai.jpg', resourceType: 'image' }, { id: 'seen2', title: 'Morning Espresso Ritual', coverUrl: 'https://media.example/coffee.jpg', resourceType: 'image' }] };
  setAccessTokenProvider(() => 'creator-session');
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return Response.json({ data: payload }); };
  try {
    const result = await api.getCreatorInvitationLanding(payload.code);
    assert.deepEqual(result, payload);
    assert.equal(result.fanNumber, 1301); // Do not infer a fan number from the join count.
    assert.equal(calls.length, 1);
    assert.match(calls[0].url, /\/creator\/referrals\/c-max-123456789\/landing$/);
    assert.ok(!calls[0].options.method || calls[0].options.method === 'GET');
    assert.equal(calls[0].options.body, undefined);
    assert.equal(calls[0].options.headers.Authorization, 'Bearer creator-session');
    await api.getCreatorInvitationLanding('a/b');
    assert.match(calls[1].url, /\/referrals\/a%2Fb\/landing$/);
    globalThis.fetch = async () => Response.json({ message: 'Invitation not found' }, { status: 404 });
    await assert.rejects(api.getCreatorInvitationLanding('missing'), error => error.status === 404 && error.message === 'Invitation not found');
  } finally { globalThis.fetch = original; setAccessTokenProvider(null); }
});
