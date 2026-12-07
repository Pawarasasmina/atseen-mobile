import test from 'node:test';
import assert from 'node:assert/strict';
import { profileSeenTiles } from './profileContent.ts';
test('profile grid groups series first and combines free and paid Seens without legacy Experiences', () => {
  const items = [
    { id: 'paid', kind: 'SEEN', status: 'PUBLISHED', pricing: { mode: 'ONE_TIME' } },
    { id: 'free', kind: 'SEEN', status: 'PUBLISHED', pricing: { mode: 'FREE' } },
    { id: 'grouped', kind: 'SEEN', status: 'PUBLISHED', seriesId: 'series' },
    { id: 'old', kind: 'EXPERIENCE', status: 'PUBLISHED' },
    { id: 'draft', kind: 'SEEN', status: 'DRAFT' },
    { id: 'secret', kind: 'SEEN', status: 'PUBLISHED', visibility: 'LINK_ONLY' },
  ];
  const tiles = profileSeenTiles(items, [{ id: 'empty', name: 'Empty' }, { id: 'series', name: 'Paris' }]);
  assert.deepEqual(tiles.map(tile => tile.key), ['series-series', 'paid', 'free']);
  assert.equal(tiles[0].series.seenCount, 1);
  assert.equal(tiles[0].series.previewSeens[0].id, 'grouped');
});
test('Seens referencing a missing series stay visible as individual cards', () => {
  const tiles = profileSeenTiles([{ id: 'one', kind: 'SEEN', series: { id: 'missing', name: 'Missing' } }]);
  assert.equal(tiles[0].item.id, 'one');
});
