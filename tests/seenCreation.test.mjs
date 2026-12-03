import test from 'node:test';
import assert from 'node:assert/strict';
import { paidSeenChapterError, seenChapterIsPreview, seenChapterVideoLimitSeconds, seenMaxChapters, seenPricing } from '../src/utils/seenCreation.ts';

test('Free Seen keeps every chapter open and uses the free pricing contract', () => {
  assert.equal(seenChapterIsPreview('FREE', 0), true);
  assert.equal(seenChapterIsPreview('FREE', 4), true);
  assert.deepEqual(seenPricing('FREE', 190), { mode: 'FREE', starsAmount: null, presetId: null });
  assert.equal(seenChapterVideoLimitSeconds('FREE'), 60);
  assert.equal(seenMaxChapters('FREE'), 5);
});

test('Paid Seen supports creator-selected previews and a single preview chapter', () => {
  assert.equal(seenChapterIsPreview('ONE_TIME', 0), true);
  assert.equal(seenChapterIsPreview('ONE_TIME', 1), false);
  assert.equal(seenChapterIsPreview('ONE_TIME', 0, false), false);
  assert.equal(seenChapterIsPreview('ONE_TIME', 3, true), true);
  assert.equal(seenChapterVideoLimitSeconds('ONE_TIME'), 120);
  assert.equal(seenMaxChapters('ONE_TIME'), 10);
  assert.equal(paidSeenChapterError('ONE_TIME', 1), '');
  assert.equal(paidSeenChapterError('ONE_TIME', 2), '');
  assert.deepEqual(seenPricing('ONE_TIME', 190), { mode: 'ONE_TIME', starsAmount: 190, presetId: 'paid-seen-190' });
});
