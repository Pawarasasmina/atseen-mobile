import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile(new URL('../src/utils/searchPresentation.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
const { directorySearchHits, includeOfficialSeen, filterSearchDefaults, normalizeSearch, isPaidSeen, mergeSearchResults, searchSection, searchTabs, searchTabsFor, chapterTitle } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
test('search tabs map prototype labels to existing backend types', () => {
  assert.deepEqual(searchTabs, [['all', 'Top'], ['people', 'People'], ['seens', 'Seen'], ['wall_notes', 'Wall'], ['worlds', 'Worlds']]);
  assert.equal(normalizeSearch('  morning   routine\n'), 'morning routine');
  assert.equal(normalizeSearch('x'.repeat(120)).length, 100);
  assert.deepEqual(searchTabsFor('Discover').map(([, label]) => label), ['Top', 'People', 'Seen', 'Wall']);
  assert.equal(searchTabsFor('Seen'), searchTabs);
});
test('Paid Seens are separated using actual pricing, without inventing prices', () => {
  assert.equal(isPaidSeen({ metadata: { price: 290, free: false } }), true);
  assert.equal(isPaidSeen({ metadata: { price: 290, free: true } }), false);
  assert.equal(isPaidSeen({ metadata: { price: 0 } }), false);
  assert.equal(isPaidSeen({}), false);
});
test('Top sections and typed results use the same API items', () => {
  const people = { items: [{ id: 'one', type: 'person' }] };
  assert.equal(searchSection({ sections: { people } }, 'all', 'people'), people);
  assert.equal(searchSection(people, 'people', 'people'), people);
  assert.equal(searchSection(people, 'people', 'wall_notes'), null);
  assert.equal(searchSection(null, 'all', 'seens'), null);
});
test('pagination appends unique hits without confusing profile and publication IDs', () => {
  const merged = mergeSearchResults({ items: [{ id: 'same', type: 'person' }] }, { items: [{ id: 'same', type: 'person' }, { id: 'same', type: 'seen' }], nextCursor: '36', total: 40 });
  assert.equal(merged.items.length, 2); assert.equal(merged.nextCursor, '36'); assert.equal(merged.total, 40);
});
test('chapter previews support shared web and legacy result shapes', () => {
  for (const value of ['Foundations', { title: 'Foundations' }, { preview: 'Foundations' }, { p: 'Foundations' }]) assert.equal(chapterTitle(value), 'Foundations');
  assert.equal(chapterTitle({}), '');
});

test('single-letter searches filter existing public results across all tabs without a server cursor', () => {
  const result = filterSearchDefaults({ sections: { people: { items: [{ id: '1', type: 'person', title: 'Anna', metadata: { username: 'anna' } }, { id: '2', type: 'person', title: 'Bob' }] }, seens: { items: [{ id: '3', type: 'seen', title: 'Health' }] } } }, 'h');
  assert.equal(result.sections.people.items.length, 0);
  assert.equal(result.sections.seens.items[0].id, '3');
  assert.equal(result.nextCursor, null);
  assert.equal(filterSearchDefaults({}, 'h').items.length, 0);
});

test('live people results retain database IDs, status and profile routes beyond the six defaults', () => {
  const people = Array.from({ length: 20 }, (_, i) => ({ id: `user-${i}`, username: `person${i}`, name: `Person ${i}`, activeStatus: i === 1 ? { presetKey: 'at_gym' } : null }));
  const hits = directorySearchHits(people);
  assert.equal(hits.length, 20);
  assert.equal(hits[19].route, '/profile/person19');
  assert.equal(hits[1].metadata.activeStatus.presetKey, 'at_gym');
});
test('official account is discoverable and deduplicates the real seen account', () => {
  const hits = directorySearchHits([{ id: 'real-seen', username: 'seen' }, { id: 'user', username: 'ethan' }]);
  assert.equal(includeOfficialSeen(hits)[0].type, 'official');
  assert.equal(includeOfficialSeen(hits).length, 2);
  assert.equal(includeOfficialSeen([], 'seen')[0].route, '/profile/seen');
  assert.equal(includeOfficialSeen([], 'unrelated').length, 0);
});
