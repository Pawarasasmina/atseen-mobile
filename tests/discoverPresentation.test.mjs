import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/utils/discoverPresentation.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
const { discoverId, discoverImages, discoverReason, discoverFollowing, uniqueDiscoverPeople, discoverLive } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);

test('API slide identifiers resolve to the real user for stories, chat and hiding', () => {
  assert.equal(discoverId({ id: 'discover:123', creator: { id: '123' } }), '123');
  assert.equal(discoverId({ id: 'discover:123' }), '123');
  assert.equal(uniqueDiscoverPeople([{ id: 'discover:123', creator: { id: '123' } }, { id: '123' }, { id: '456' }]).length, 2);
});
test('portrait fallback never treats a video URL as an image', () => {
  assert.deepEqual(discoverImages({ avatar: '/portrait.jpg', coverImage: '/movie.mp4', media: { type: 'video', url: '/movie.mp4', poster: '/poster.jpg' } }), ['/portrait.jpg', '/poster.jpg']);
  assert.deepEqual(discoverImages({ avatar: '/portrait.jpg', coverImage: '/portrait.jpg' }), ['/portrait.jpg']);
});
test('recommendation reasons use the same server-selected reason as the web app', () => {
  assert.equal(discoverReason({ cardReason: { code: 'FOLLOWED_BY', name: 'Mia' } }), 'Followed by Mia');
  assert.equal(discoverReason({ cardReason: { code: 'SEEN_SAVED', count: 2100 } }), 'Seen saved 2.1K');
  assert.equal(discoverReason({ cardReason: { code: 'DREAM', title: 'Start a studio' } }), 'Dreams of: Start a studio');
  assert.equal(discoverReason({ reason: { code: 'SAME_CITY' }, city: 'Colombo' }), 'Also in Colombo');
  assert.equal(discoverReason({}), 'Discover their profile');
});
test('followed creators are recognized in every shared API shape', () => {
  for (const person of [{ isFollowing: true }, { following: true }, { actions: { following: true } }, { creator: { isFollowing: true } }]) assert.equal(discoverFollowing(person), true);
  assert.equal(discoverFollowing({}), false);
});
test('live ordering respects actual status rather than unrelated online flags', () => {
  assert.equal(discoverLive({ activeStatus: { label: 'At seen' } }), true);
  assert.equal(discoverLive({ creator: { status: 'At seen' } }), true);
  assert.equal(discoverLive({ activeStatus: { label: 'At the gym' } }), false);
});
