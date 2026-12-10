import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const timeout = ts.transpileModule(await readFile(new URL('../src/utils/requestTimeout.ts', import.meta.url), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const inlineTimeout = source => source.replace("'../utils/requestTimeout'", JSON.stringify(`data:text/javascript;base64,${Buffer.from(timeout).toString('base64')}`));
const load = async path => {
  const source = await readFile(new URL(path, import.meta.url), 'utf8');
  const compiled = ts.transpileModule(inlineTimeout(source), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
};
const { growShareMessage, growSharePreview, growStoryRoute } = await load('../src/utils/growShare.ts');
const { api, setAccessTokenProvider } = await load('../src/services/api.ts');
test('chat messages preserve creator attribution and gift destinations, including long messages', () => {
  const invite = 'https://atseen.example/invite/c-max-ab1234567';
  assert.equal(growShareMessage('', invite), invite);
  assert.equal(growShareMessage('  Join me  ', invite), `Join me\n\n${invite}`);
  const gift = 'https://atseen.example/profile/max?sendGift=1';
  const long = growShareMessage('a'.repeat(3000), gift);
  assert.equal(long.length, 2000);
  assert.ok(long.endsWith(`\n\n${gift}`));
  assert.deepEqual(growSharePreview('Max Carter', false), { title: 'Max is on @seen', description: 'Step into my world — the first chapter of everything is free.' });
  assert.equal(growSharePreview('Max Carter', true).title, 'Send Max a gift');
});
test('recipient lookup and sending use the existing authenticated sharing API and keep partial delivery results', async () => {
  const original = globalThis.fetch; const calls = [];
  setAccessTokenProvider(() => 'grow-owner');
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return Response.json({ data: options.method === 'POST' ? { sent: [{ recipientId: 'one' }], failed: [{ recipientId: 'two', message: 'Unavailable' }] } : { people: [{ id: 'one', username: 'lina' }] } });
  };
  try {
    await api.listShareRecipients(' lina ');
    assert.match(calls[0].url, /\/messages\/share\/recipients\?q=lina&limit=30$/);
    const url = 'https://atseen.example/invite/c-max-ab1234567';
    const result = await api.sendSharedProfile('owner', ['one', 'two'], growShareMessage('Join me', url));
    assert.deepEqual(JSON.parse(calls[1].options.body), { recipientIds: ['one', 'two'], text: `Join me\n\n${url}`, sharedContent: { contentType: 'profile', contentId: 'owner' } });
    assert.equal(result.failed[0].recipientId, 'two');
    assert.ok(calls.every(call => call.options.headers.Authorization === 'Bearer grow-owner'));
  } finally { globalThis.fetch = original; setAccessTokenProvider(null); }
});
test('story links accept only local Grow destinations', () => {
  assert.equal(growStoryRoute({ kind: 'profile', destinationRoute: '/invite/c-max-ab1234567' }), '/invite/c-max-ab1234567');
  assert.equal(growStoryRoute({ kind: 'profile', destinationRoute: '/profile/max?sendGift=1' }), '/profile/max?sendGift=1');
  for (const destinationRoute of ['https://evil.example', '//evil.example', '/settings', '/invite/c-max?next=evil']) assert.equal(growStoryRoute({ kind: 'profile', destinationRoute }), '');
  assert.equal(growStoryRoute(null), '');
});
