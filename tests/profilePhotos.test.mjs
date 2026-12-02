import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { profilePhotos, photoAfterDeletion, movePhotoCrop, photoShareUrl } from '../src/utils/profilePhotos.ts';

const source = (await readFile(new URL('../src/services/api.ts', import.meta.url), 'utf8')).replace("import { monitorApiRequest } from './monitoring';", 'const monitorApiRequest = (_path: string, task: () => unknown) => task();');
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
const { api, setAccessTokenProvider } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);

test('Photos strip excludes legacy videos and shows newly added photos first without mutating profile records', () => {
  const items = [{ id: 'old', createdAt: '2026-10-01' }, { id: 'video', type: 'video', createdAt: '2026-12-01' }, { id: 'new', createdAt: '2026-11-30' }, { id: 'other-video', mediaType: 'VIDEO' }];
  assert.deepEqual(profilePhotos(items).map(item => item.id), ['new', 'old']);
  assert.equal(items[0].id, 'old');
});
test('deleting a photo selects its next neighbor or previous last photo and closes an empty viewer', () => {
  const items = ['a', 'b', 'c'].map(id => ({ id }));
  assert.equal(photoAfterDeletion(items, 'b').activeId, 'c');
  assert.equal(photoAfterDeletion(items, 'c').activeId, 'b');
  assert.equal(photoAfterDeletion([{ id: 'a' }], 'a').activeId, '');
});
test('crop dragging and pinch zoom keep the content under the fingers fixed and allow prototype zoom-out', () => {
  assert.deepEqual(movePhotoCrop({ x: 0, y: 0, scale: 1 }, 1, 40, -20, 0, 0), { x: 40, y: -20, scale: 1 });
  assert.deepEqual(movePhotoCrop({ x: 0, y: 0, scale: 1 }, 2, 0, 0, 50, 25), { x: -50, y: -25, scale: 2 });
  assert.equal(movePhotoCrop({ x: 0, y: 0, scale: 1 }, .1, 0, 0, 0, 0).scale, .4);
  assert.equal(movePhotoCrop({ x: 0, y: 0, scale: 1 }, 20, 0, 0, 0, 0).scale, 4);
});
test('photo links target the web app photo deep link', () => {
  assert.equal(photoShareUrl('https://atseen.com/', 'max', 'photo/id'), 'https://atseen.com/profile/max?photo=photo%2Fid');
});
test('photo reactions and deletion use authenticated existing backend contracts, including reaction removal', async () => {
  const original = globalThis.fetch, calls = [];
  setAccessTokenProvider(() => 'owner-token');
  globalThis.fetch = async (url, options) => { calls.push({ path: new URL(url).pathname, options }); return Response.json({ data: { reactionCount: 2, reactionBreakdown: { '❤️': 2 }, viewerReaction: '❤️', reactionPreview: [], reactors: [] } }); };
  try {
    assert.equal((await api.getPhotoReactions('max', 'photo/id')).reactionCount, 2);
    await api.setPhotoReaction('max', 'photo/id', '❤️');
    await api.setPhotoReaction('max', 'photo/id', null);
    await api.removeProfilePhoto('photo/id');
    assert.deepEqual(calls.map(call => [call.path, call.options.method || 'GET']), [['/api/profiles/max/media/photo%2Fid/reactions', 'GET'], ['/api/profiles/max/media/photo%2Fid/reaction', 'PUT'], ['/api/profiles/max/media/photo%2Fid/reaction', 'PUT'], ['/api/profiles/me/media/photo%2Fid', 'DELETE']]);
    assert.deepEqual(JSON.parse(calls[1].options.body), { reaction: '❤️' });
    assert.deepEqual(JSON.parse(calls[2].options.body), { reaction: null });
    assert.ok(calls.every(call => call.options.headers.Authorization === 'Bearer owner-token' && call.options.credentials === 'include'));
  } finally { globalThis.fetch = original; setAccessTokenProvider(null); }
});
test('failed deletion surfaces the backend rejection so the viewer can keep the photo', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ message: 'Photo could not be removed' }, { status: 500 });
  try { await assert.rejects(api.removeProfilePhoto('photo'), /could not be removed/); }
  finally { globalThis.fetch = original; }
});
