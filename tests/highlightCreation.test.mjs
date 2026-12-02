import test from 'node:test';
import assert from 'node:assert/strict';
import { highlightAge, highlightCoverId, highlightPayload, toggleHighlightStory } from '../src/utils/highlightCreation.ts';

test('archive selection preserves tap order and renumbers after deselection', () => {
  let selected = [];
  for (const id of ['gym', 'coffee', 'beach']) selected = toggleHighlightStory(selected, id);
  assert.deepEqual(selected, ['gym', 'coffee', 'beach']);
  selected = toggleHighlightStory(selected, 'coffee');
  assert.deepEqual(selected, ['gym', 'beach']);
  assert.deepEqual(toggleHighlightStory(selected, 'coffee'), ['gym', 'beach', 'coffee']);
});

test('Back and Next preserve the cover unless its story was deselected', () => {
  assert.equal(highlightCoverId(['gym', 'coffee'], 'coffee'), 'coffee');
  assert.equal(highlightCoverId(['gym', 'beach'], 'coffee'), 'gym');
  assert.equal(highlightCoverId([], 'coffee'), '');
});

test('selection cannot exceed backend limits but removal remains possible at the limit', () => {
  const selected = Array.from({ length: 100 }, (_, index) => `story-${index}`);
  assert.deepEqual(toggleHighlightStory(selected, 'extra'), selected);
  assert.equal(toggleHighlightStory(selected, 'story-1').length, 99);
});

test('creation uses the chosen cover without reordering stories and accepts the prototype default name', () => {
  assert.deepEqual(highlightPayload(' morning ', ['gym', 'coffee'], 'coffee'), { name: 'morning', storyIds: ['gym', 'coffee'], coverStoryId: 'coffee' });
  assert.equal(highlightPayload('  ', ['gym'], 'gym').name, 'Highlights');
  assert.equal(highlightPayload('a'.repeat(30), ['gym'], 'gym').name.length, 16);
  assert.equal(highlightPayload('morning', [], ''), null);
  assert.equal(highlightPayload('morning', ['gym'], 'removed-story'), null);
});

test('archive dates match the prototype and web age labels without invented dates', () => {
  const now = Date.parse('2026-12-01T00:00:00Z'), day = 86400000;
  for (const [days, expected] of [[0, 'Today'], [2, '2d'], [7, '1w'], [21, '3w'], [30, '1mo'], [65, '2mo']]) assert.equal(highlightAge(new Date(now - days * day).toISOString(), now), expected);
  assert.equal(highlightAge(undefined, now), '');
  assert.equal(highlightAge('invalid', now), '');
});
