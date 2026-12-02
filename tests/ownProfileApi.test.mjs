import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = (await readFile(new URL('../src/services/api.ts', import.meta.url), 'utf8')).replace("import { monitorApiRequest } from './monitoring';", 'const monitorApiRequest = (_path: string, task: () => unknown) => task();');
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
const { api, setAccessTokenProvider } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);

test('owner highlights use the existing archive and highlight contracts with authenticated requests', async () => {
  const original = globalThis.fetch, calls = [];
  setAccessTokenProvider(() => 'owner-token');
  globalThis.fetch = async (url, options) => {
    calls.push({ path: new URL(url).pathname, options });
    return Response.json({ data: { items: [] } });
  };
  try {
    await api.getOwnStoryArchive();
    await api.createProfileHighlight('Coffee', ['story-1', 'story-2'], 'story-2');
    await api.renameProfileHighlight('highlight/id', 'Morning coffee');
    await api.deleteProfileHighlight('highlight/id');
    assert.deepEqual(calls.map(call => [call.path, call.options.method || 'GET']), [
      ['/api/stories/archive', 'GET'], ['/api/stories/highlights', 'POST'],
      ['/api/stories/highlights/highlight%2Fid', 'PATCH'], ['/api/stories/highlights/highlight%2Fid', 'DELETE'],
    ]);
    assert.deepEqual(JSON.parse(calls[1].options.body), { name: 'Coffee', storyIds: ['story-1', 'story-2'], coverStoryId: 'story-2' });
    assert.deepEqual(JSON.parse(calls[2].options.body), { name: 'Morning coffee' });
    assert.ok(calls.every(call => call.options.headers.Authorization === 'Bearer owner-token' && call.options.credentials === 'include'));
  } finally { globalThis.fetch = original; setAccessTokenProvider(null); }
});

test('profile badges use the received activity count and note closure uses the shared resolution contract', async () => {
  const original = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url: new URL(url), options }); return Response.json({ data: { unreadCount: 11, post: { id: 'note', resolvedAt: '2026-12-01' } } }); };
  try {
    assert.equal((await api.getProfileActivityCount()).unreadCount, 11);
    assert.deepEqual(Object.fromEntries(calls[0].url.searchParams), { direction: 'received', filter: 'all', limit: '1', page: '1' });
    const result = await api.wallPostAction('note', 'resolution', { solved: true });
    assert.ok(result.post.resolvedAt);
    assert.equal(calls[1].url.pathname, '/api/posts/note/resolution');
    assert.equal(calls[1].options.method, 'PUT');
    assert.deepEqual(JSON.parse(calls[1].options.body), { solved: true });
  } finally { globalThis.fetch = original; }
});

test('highlight creation returns the saved profile entry and surfaces backend errors for retry', async () => {
  const original = globalThis.fetch;
  const highlight = { id: 'new-highlight', name: 'morning', coverUrl: '/coffee.jpg', stories: [{ id: 'coffee' }] };
  try {
    globalThis.fetch = async () => Response.json({ data: { highlight } });
    assert.deepEqual((await api.createProfileHighlight('morning', ['gym', 'coffee'], 'coffee')).highlight, highlight);
    globalThis.fetch = async () => Response.json({ message: 'One or more archived stories are unavailable' }, { status: 404 });
    await assert.rejects(api.createProfileHighlight('morning', ['gym', 'coffee'], 'coffee'), /archived stories are unavailable/);
  } finally { globalThis.fetch = original; }
});

test('draft covers are obtained from the authenticated owner detail endpoint with signed media intact', async () => {
  const original = globalThis.fetch;
  const signedUrl = 'https://res.cloudinary.com/example/image/authenticated/s--signed--/v1/draft-cover.jpg';
  setAccessTokenProvider(() => 'owner-token');
  let captured;
  globalThis.fetch = async (url, options) => { captured = { url, options }; return Response.json({ data: { publication: { id: 'draft', status: 'DRAFT', coverMedia: { mediaType: 'IMAGE', secureUrl: signedUrl } } } }); };
  try {
    const result = await api.getMyPublication('draft');
    assert.equal(new URL(captured.url).pathname, '/api/publications/mine/draft');
    assert.equal(captured.options.headers.Authorization, 'Bearer owner-token');
    assert.equal(result.publication.coverMedia.secureUrl, signedUrl);
  } finally { globalThis.fetch = original; setAccessTokenProvider(null); }
});
