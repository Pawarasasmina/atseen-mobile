import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

// Exercise the real HTTP client without loading the native telemetry runtime.
const source = (await readFile(new URL('../src/services/api.ts', import.meta.url), 'utf8')).replace("import { monitorApiRequest } from './monitoring';", 'const monitorApiRequest = (_path: string, task: () => unknown) => task();');
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
const { api, setAccessTokenProvider, setSessionUpdater, setUnauthorizedHandler } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);

test('Discover requests the shared slide API with topic, cursor and session continuity', async () => {
  const original = globalThis.fetch;
  let captured;
  globalThis.fetch = async (url, options) => { captured = { url, options }; return Response.json({ data: { recommendations: [], following: [], pagination: { nextCursor: '40', hasMore: true } } }); };
  try {
    const result = await api.discover('for_you', 'test-token', { topic: 'Travel & food', cursor: '20', sessionId: 'session:one', refreshToken: 'refresh:one' });
    const url = new URL(captured.url);
    assert.equal(url.pathname, '/api/discover');
    assert.deepEqual(Object.fromEntries(url.searchParams), { filter: 'for_you', view: 'slides', limit: '20', topic: 'Travel & food', cursor: '20', sessionId: 'session:one', refreshToken: 'refresh:one' });
    assert.equal(captured.options.headers.Authorization, 'Bearer test-token');
    assert.equal(result.pagination.nextCursor, '40');
    await api.discover('nearby', 'test-token');
    assert.equal(new URL(captured.url).searchParams.has('topic'), false);
    assert.equal(new URL(captured.url).searchParams.has('cursor'), false);
  } finally { globalThis.fetch = original; }
});
test('story and hide actions use existing authenticated endpoints', async () => {
  const original = globalThis.fetch, calls = [];
  setAccessTokenProvider(() => 'test-token');
  globalThis.fetch = async (url, options) => { calls.push({ path: new URL(url).pathname, method: options.method || 'GET', body: options.body, auth: options.headers.Authorization }); return Response.json({ data: { items: [] } }); };
  try {
    await api.discoverStories('user-id'); await api.hideDiscoverPerson('user-id'); await api.reactDiscoverStory('story-id', '❤️'); await api.replyDiscoverStory('story-id', 'Hello');
    assert.deepEqual(calls.map(call => [call.path, call.method]), [['/api/stories/creators/user-id', 'GET'], ['/api/discover/hidden-creators/user-id', 'POST'], ['/api/stories/story-id/reactions', 'POST'], ['/api/stories/story-id/replies', 'POST']]);
    assert.equal(JSON.parse(calls[3].body).body, 'Hello');
    assert.ok(calls.every(call => call.auth === 'Bearer test-token'));
  } finally { globalThis.fetch = original; setAccessTokenProvider(null); }
});
test('story likes and removal preserve the server reaction and authenticated cookie session', async () => {
  const original = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, options) => {
    const reaction = JSON.parse(options.body).reaction;
    calls.push({ url, options });
    return Response.json({ data: { reaction: reaction || null } });
  };
  try {
    assert.equal((await api.reactDiscoverStory('story/one', '❤️')).reaction, '❤️');
    assert.equal((await api.reactDiscoverStory('story/one', '')).reaction, null);
    assert.ok(calls.every(call => call.url.endsWith('/stories/story%2Fone/reactions') && call.options.credentials === 'include'));
    globalThis.fetch = async () => Response.json({ message: 'Reactions are disabled.' }, { status: 403 });
    await assert.rejects(api.reactDiscoverStory('story/one', '❤️'), /Reactions are disabled/);
  } finally { globalThis.fetch = original; }
});

test('backend failures remain actionable to the Discover UI', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ message: 'Please wait a moment.' }, { status: 429 });
  try { await assert.rejects(api.discover('for_you', 'test-token'), /Please wait a moment/); }
  finally { globalThis.fetch = original; }
});

test('native public profiles use existing profile routes and the selected owner for highlights', async () => {
  const original = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url: new URL(url), options }); return Response.json({ data: {} }); };
  try {
    await api.getPublicProfile('lina.moreau'); await api.getPublicProfilePhotos('lina.moreau');
    await api.getPublicProfileHighlights('owner-id'); await api.getPublicProfileConnections('lina.moreau', 'followers', 2);
    await api.signalPublicProfile('lina.moreau');
    assert.deepEqual(calls.map(call => call.url.pathname), ['/api/profiles/lina.moreau', '/api/profiles/lina.moreau/media', '/api/stories/creators/owner-id/highlights', '/api/profiles/lina.moreau/connections', '/api/profiles/lina.moreau/see-signal']);
    assert.equal(calls[0].url.searchParams.get('source'), 'discover');
    assert.equal(calls[3].url.searchParams.get('page'), '2');
    assert.equal(calls[4].options.method, 'PUT');
    assert.ok(calls.every(call => call.options.credentials === 'include'));
  } finally { globalThis.fetch = original; }
});

test('story menu actions match the web backend and preserve gift privacy and retry keys', async () => {
  const original = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ path: new URL(url).pathname, query: new URL(url).searchParams, options }); return Response.json({ data: { gifts: [], sent: [], failed: [{ recipientId: 'recipient', message: 'Recipient unavailable' }] } }); };
  try {
    await api.muteDiscoverStories('story-id'); await api.reportDiscoverStory('story-id');
    const shared = await api.sendSharedStory('story-id', ['recipient'], 'Look at this');
    await api.getStoryGifts('creator-id');
    await api.sendStoryGift('creator-id', 'gift-id', 'stable-retry-key', 'Thank you', 'RECIPIENT_ONLY');
    assert.deepEqual(calls.map(call => call.path), ['/api/stories/story-id/hide-creator', '/api/stories/story-id/reports', '/api/messages/share', '/api/messages/gifts', '/api/messages/conversations/creator-id/gifts']);
    assert.equal(JSON.parse(calls[0].options.body).reason, 'HIDDEN_FROM_STORY');
    assert.equal(JSON.parse(calls[1].options.body).reason, 'OTHER');
    assert.deepEqual(JSON.parse(calls[2].options.body).sharedContent, { contentType: 'story', contentId: 'story-id' });
    assert.equal(calls[3].query.get('recipientId'), 'creator-id');
    assert.deepEqual(JSON.parse(calls[4].options.body), { giftId: 'gift-id', idempotencyKey: 'stable-retry-key', disappearAfterSeconds: null, sourceType: 'STORY', message: 'Thank you', visibility: 'RECIPIENT_ONLY' });
    assert.equal(shared.failed[0].recipientId, 'recipient');
    assert.ok(calls.every(call => call.options.credentials === 'include'));
  } finally { globalThis.fetch = original; }
});

test('search uses shared backend types, encoded queries, cookies and pagination', async () => {
  const original = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url: new URL(url), options }); return Response.json({ data: { items: [], nextCursor: '36' } }); };
  try {
    await api.searchDefaults(); await api.search('fitness & travel', 'wall_notes', '18');
    assert.equal(calls[0].url.pathname, '/api/search/defaults');
    assert.deepEqual(Object.fromEntries(calls[1].url.searchParams), { q: 'fitness & travel', type: 'wall_notes', limit: '18', sort: 'relevant', cursor: '18' });
    assert.ok(calls.every(call => call.options.credentials === 'include'));
  } finally { globalThis.fetch = original; }
});

test('cookie-only login and Discover explicitly include the native cookie jar', async () => {
  const original = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push(options);
    return Response.json({ data: new URL(url).pathname.endsWith('/login') ? { user: { id: 'viewer' } } : { recommendations: [], following: [] } });
  };
  try {
    const session = await api.login('viewer@example.com', 'test-password');
    assert.equal(session.accessToken, '');
    await api.discover('for_you', session.accessToken);
    assert.equal(calls.length, 2);
    assert.ok(calls.every(call => call.credentials === 'include'));
    assert.ok(calls.every(call => !call.headers.Authorization));
  } finally { globalThis.fetch = original; }
});
test('expired cookie sessions refresh and retry without requiring a body access token', async () => {
  const original = globalThis.fetch, calls = []; let updated;
  setSessionUpdater(session => { updated = session; });
  globalThis.fetch = async (url, options) => {
    const path = new URL(url).pathname; calls.push({ path, options });
    if (calls.length === 1) return Response.json({ message: 'Authentication token is required' }, { status: 401 });
    return Response.json({ data: path.endsWith('/refresh') ? {} : path.endsWith('/me') ? { user: { id: 'viewer' } } : { recommendations: [], following: [] } });
  };
  try {
    await api.discover('for_you');
    assert.deepEqual(calls.map(call => call.path), ['/api/discover', '/api/auth/refresh', '/api/auth/me', '/api/discover']);
    assert.ok(calls.every(call => call.options.credentials === 'include'));
    assert.deepEqual(updated, { user: { id: 'viewer' }, accessToken: '' });
  } finally { globalThis.fetch = original; setSessionUpdater(null); }
});
test('an unrecoverable cookie session triggers sign-in instead of retrying forever', async () => {
  const original = globalThis.fetch; let unauthorized = 0, count = 0;
  setUnauthorizedHandler(() => { unauthorized++; });
  globalThis.fetch = async () => { count++; return Response.json({ message: 'Authentication token is required' }, { status: 401 }); };
  try {
    await assert.rejects(api.discover('for_you'), /Authentication token is required/);
    assert.equal(unauthorized, 1); assert.equal(count, 2);
  } finally { globalThis.fetch = original; setUnauthorizedHandler(null); }
});
