import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
async function load(path) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
}
const { validateStoryVideo, storyAudiences } = await load('../src/utils/storyEditor.ts');
const { api, setAccessTokenProvider } = await load('../src/services/api.ts');

test('story videos must have a readable duration within the shared 15-second limit', () => {
  validateStoryVideo(15000); validateStoryVideo(100);
  for (const duration of [null, undefined, 0, NaN, Infinity, -1]) assert.throws(() => validateStoryVideo(duration), /Could not read/);
  assert.throws(() => validateStoryVideo(15001), /15 seconds/);
  assert.deepEqual(Object.keys(storyAudiences), ['everyone', 'close_circle', 'world']);
});

test('story publishing preserves multipart media, interactive metadata, audience and retry key', async () => {
  const fetchBefore = globalThis.fetch, FormDataBefore = globalThis.FormData;
  class MobileFormData { fields = new Map(); append(name, value) { this.fields.set(name, value); } }
  globalThis.FormData = MobileFormData;
  setAccessTokenProvider(() => 'story-owner');
  const calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url: new URL(url), options }); return Response.json({ data: { story: { id: 'posted' } } }); };
  const metadata = { flattened: true, textOverlays: [{ id: 'text', text: 'Hello', x: 50, y: 40 }], mentions: [{ userId: '507f1f77bcf86cd799439011', x: 50, y: 55 }], questionSticker: { prompt: 'Where next?', x: 50, y: 63 }, drawing: [] };
  try {
    for (const audience of Object.keys(storyAudiences)) await api.createStory({ uri: 'file:///story.jpg', type: 'image/jpeg', name: 'story.jpg' }, 'Hello', metadata, undefined, { audience, publishKey: 'same-draft-retry' });
    await api.createStory({ uri: 'file:///story.mp4', type: 'video/mp4', name: 'story.mp4' }, 'Clip', { ...metadata, flattened: false }, undefined, { audience: 'followers', publishKey: 'video-key' });
    for (const [i, call] of calls.entries()) {
      assert.equal(call.url.pathname, '/api/stories'); assert.equal(call.options.method, 'POST');
      assert.equal(call.options.headers.Authorization, 'Bearer story-owner');
      const fields = call.options.body.fields;
      assert.equal(fields.get('publishKey'), i < Object.keys(storyAudiences).length ? 'same-draft-retry' : 'video-key');
      assert.equal(fields.get('audience'), i < Object.keys(storyAudiences).length ? Object.keys(storyAudiences)[i] : 'followers');
      assert.equal(fields.get('allowReplies'), 'true');
      assert.deepEqual(JSON.parse(fields.get('editorMetadata')).questionSticker, metadata.questionSticker);
      assert.equal(fields.get('mediaType'), i < Object.keys(storyAudiences).length ? 'image' : 'video');
      assert.equal(fields.get('image').type, i < Object.keys(storyAudiences).length ? 'image/jpeg' : 'video/mp4');
    }
    globalThis.fetch = async () => Response.json({ message: 'Could not upload story' }, { status: 503 });
    await assert.rejects(api.createStory({ uri: 'file:///story.jpg', type: 'image/jpeg' }, '', metadata, undefined, { publishKey: 'same-draft-retry' }), /Could not upload story/);
  } finally { globalThis.fetch = fetchBefore; globalThis.FormData = FormDataBefore; setAccessTokenProvider(null); }
});

test('mention search uses the same story people endpoint as web, including initial suggestions', async () => {
  const before = globalThis.fetch, calls = [];
  setAccessTokenProvider(() => 'mention-owner');
  globalThis.fetch = async (url, options) => { calls.push({ url: new URL(url), options }); return Response.json({ data: { people: [{ id: 'person', username: 'lina' }] } }); };
  try {
    assert.equal((await api.searchStoryPeople('')).people[0].username, 'lina');
    await api.searchStoryPeople('@lina & friends');
    assert.ok(calls.every(call => call.url.pathname === '/api/stories/people' && call.options.headers.Authorization === 'Bearer mention-owner'));
    assert.equal(calls[0].url.searchParams.get('q'), '');
    assert.equal(calls[1].url.searchParams.get('q'), '@lina & friends');
  } finally { globalThis.fetch = before; setAccessTokenProvider(null); }
});
