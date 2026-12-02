import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

// Exercise the real HTTP client without loading the native telemetry runtime.
const source = (await readFile(new URL('../src/services/api.ts', import.meta.url), 'utf8')).replace("import { monitorApiRequest } from './monitoring';", 'const monitorApiRequest = (_path: string, task: () => unknown) => task();');
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
const { api } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);

test('note story uploads preserve audience and editable shared-note metadata', async () => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return Response.json({ data: { story: { id: 'story' } } }); };
  const metadata = { flattened: true, sharedCard: { kind: 'note', destinationRoute: '/posts/original', title: 'Original note', x: 50, y: 40, scale: 1 }, questionSticker: { prompt: 'What do you think?', x: 50, y: 72 } };
  try {
    await api.createStory({ uri: 'file:///cache/story.png', name: 'wall-story.png', type: 'image/png' }, 'Caption', metadata, 'token', { audience: 'close_circle' });
    assert.ok(calls[0].url.endsWith('/stories'));
    assert.equal(calls[0].options.method, 'POST');
    assert.equal(calls[0].options.headers.Authorization, 'Bearer token');
    assert.equal(calls[0].options.body.get('audience'), 'close_circle');
    assert.equal(calls[0].options.body.get('mediaType'), 'image');
    assert.deepEqual(JSON.parse(calls[0].options.body.get('editorMetadata')), metadata);
    await api.createStory({ uri: 'file:///cache/story.png', name: 'story.png', type: 'image/png' }, '', {}, 'token');
    assert.equal(calls[1].options.body.get('audience'), 'everyone');
  } finally { globalThis.fetch = original; }
});

test('note engagement uses shared reaction, repost and threaded reply endpoints', async () => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ path: new URL(url).pathname, ...options }); return Response.json({ data: { post: { id: 'original', supportCount: 3 }, reactions: [], total: 0 } }); };
  try {
    await api.reactToFeedPost('original/id', 'see_you');
    await api.reactToFeedPost('original/id', '');
    await api.getWallReactors('original/id');
    await api.shareFeedPost('original/id');
    await api.commentOnFeedPost('original/id', 'A threaded reply', 'parent/id');
    await api.reactToWallComment('original/id', 'reply/id', 'love');
    await api.repostWallComment('reply/id');
    await api.deleteWallComment('original/id', 'reply/id');
    assert.deepEqual(calls.map(call => [call.path, call.method || 'GET']), [
      ['/api/posts/original%2Fid/reaction', 'PUT'], ['/api/posts/original%2Fid/reaction', 'PUT'],
      ['/api/posts/original%2Fid/reactions', 'GET'], ['/api/posts/original%2Fid/share', 'PUT'],
      ['/api/posts/original%2Fid/comments', 'POST'], ['/api/posts/original%2Fid/comments/reply%2Fid/reaction', 'PUT'],
      ['/api/reposts/cm/reply%2Fid', 'PUT'], ['/api/posts/original%2Fid/comments/reply%2Fid', 'DELETE'],
    ]);
    assert.deepEqual(JSON.parse(calls[0].body), { reaction: 'see_you' });
    assert.deepEqual(JSON.parse(calls[1].body), { reaction: '' });
    assert.deepEqual(JSON.parse(calls[3].body), { caption: '' });
    assert.deepEqual(JSON.parse(calls[4].body), { text: 'A threaded reply', parentCommentId: 'parent/id' });
    assert.deepEqual(JSON.parse(calls[6].body), { targetModel: 'FeedPost' });
    globalThis.fetch = async () => Response.json({ message: 'Posting is temporarily restricted' }, { status: 403 });
    await assert.rejects(api.commentOnFeedPost('note', 'test'), /Posting is temporarily restricted/);
  } finally { globalThis.fetch = original; }
});

test('private note sends preserve the note content type and partial delivery result', async () => {
  const original = globalThis.fetch;
  let captured;
  const result = { sent: [{ recipientId: 'a' }], failed: [{ recipientId: 'b', message: 'Unavailable' }] };
  globalThis.fetch = async (url, options) => { captured = { url, options }; return Response.json({ data: result }); };
  try {
    assert.deepEqual(await api.sendSharedWallNote('note', ['a', 'b'], ' hello '), result);
    assert.ok(captured.url.endsWith('/messages/share'));
    assert.deepEqual(JSON.parse(captured.options.body), { recipientIds: ['a', 'b'], text: 'hello', sharedContent: { contentType: 'feed_post', contentId: 'note' } });
  } finally { globalThis.fetch = original; }
});

test('dedicated Wall search matches web type, sort, limit and cursor contract', async () => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url: new URL(url), options });
    return Response.json({ data: { items: [{ id: 'note', type: 'wall_notes', title: 'Coffee' }], nextCursor: 'page+2=' } });
  };
  try {
    const result = await api.searchWallNotes('café & Wi-Fi');
    assert.equal(calls[0].url.pathname, '/api/search');
    assert.deepEqual(Object.fromEntries(calls[0].url.searchParams), { q: 'café & Wi-Fi', cursor: '', type: 'wall_notes', limit: '30', sort: 'newest' });
    await api.searchWallNotes('café & Wi-Fi', result.nextCursor);
    assert.equal(calls[1].url.searchParams.get('cursor'), 'page+2=');
    assert.equal(result.items[0].id, 'note');
    globalThis.fetch = async () => Response.json({ message: 'Search is unavailable' }, { status: 503 });
    await assert.rejects(api.searchWallNotes('coffee'), /Search is unavailable/);
  } finally { globalThis.fetch = original; }
});

test('Wall needs request shared activity with encoded location and authentication', async () => {
  const original = globalThis.fetch;
  const calls = [];
  const activity = { counts: { need_help: 2 }, topicCounts: { meet_people: 1 }, previews: { need_help: [{ text: 'Help', author: { _id: 'a', name: 'Ana' } }] } };
  globalThis.fetch = async (url, options) => { calls.push({ url: new URL(url), options }); return Response.json({ data: activity }); };
  try {
    assert.deepEqual(await api.getWallNeedCounts('Colombo & Galle', 'token'), activity);
    assert.equal(calls[0].url.pathname, '/api/posts/need-counts');
    assert.deepEqual(Object.fromEntries(calls[0].url.searchParams), { scope: 'custom', location: 'Colombo & Galle' });
    assert.equal(calls[0].options.headers.Authorization, 'Bearer token');
    await api.getWallNeedCounts('', 'token');
    assert.equal(calls[1].url.searchParams.get('scope'), 'worldwide');
    const body = new FormData(); body.append('text', 'Coffee in a public place'); body.append('postType', 'Company');
    await api.publishWallNote(body, 'stable-key', 'token');
    assert.equal(calls[2].options.body, body);
    assert.equal(calls[2].options.headers['Idempotency-Key'], 'stable-key');
    globalThis.fetch = async () => Response.json({ message: 'Activity unavailable' }, { status: 503 });
    await assert.rejects(api.getWallNeedCounts('', 'token'), /Activity unavailable/);
  } finally { globalThis.fetch = original; }
});

test('area search and reverse lookup use the web location endpoint', async () => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url: new URL(url), options });
    return Response.json({ data: { items: [{ name: 'Colombo', label: 'Colombo, Sri Lanka', latitude: 6.93, longitude: 79.86, kind: 'city' }] } });
  };
  try {
    const result = await api.searchWallLocations({ q: 'Colombo & Galle', language: 'en' });
    assert.equal(calls[0].url.pathname, '/api/search/locations');
    assert.equal(calls[0].url.searchParams.get('q'), 'Colombo & Galle');
    assert.equal(result.items[0].label, 'Colombo, Sri Lanka');
    await api.searchWallLocations({ latitude: '6.93', longitude: '79.86', language: 'en' });
    assert.deepEqual(Object.fromEntries(calls[1].url.searchParams), { latitude: '6.93', longitude: '79.86', language: 'en' });
    assert.equal(calls[1].url.searchParams.has('q'), false);
    globalThis.fetch = async () => Response.json({ message: 'Location search unavailable' }, { status: 503 });
    await assert.rejects(api.searchWallLocations({ q: 'Colombo' }), /Location search unavailable/);
  } finally { globalThis.fetch = original; }
});
