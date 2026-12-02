import test from 'node:test';
import assert from 'node:assert/strict';
import { sharedNoteId, sharedNoteFrame } from './sharedNoteStory.ts';

test('shared stories open only the original internal Wall note route', () => {
  assert.equal(sharedNoteId({ kind: 'note', destinationRoute: '/posts/original_123' }), 'original_123');
  for (const destinationRoute of ['https://other.example/posts/id', '/posts/id/extra', '/posts/id?delete=true', '/profile/id', 'javascript:alert(1)']) assert.equal(sharedNoteId({ kind: 'note', destinationRoute }), null);
  assert.equal(sharedNoteId({ kind: 'seen', destinationRoute: '/posts/id' }), null);
  assert.equal(sharedNoteId(), null);
});
test('shared note tap region follows saved card position, scale and image letterboxing', () => {
  const original = sharedNoteFrame({ x: 50, y: 40, scale: 1, title: 'A shared note' }, 360, 640);
  assert.equal(original.width, 260);
  assert.equal(original.left + original.width / 2, 180);
  assert.equal(original.top + original.height / 2, 256);
  const moved = sharedNoteFrame({ x: 60, y: 50, scale: 2 }, 360, 640);
  assert.equal(moved.width, 520);
  assert.equal(moved.left + moved.width / 2, 216);
  const letterboxed = sharedNoteFrame({ x: 50, y: 50 }, 360, 800, 9 / 16);
  assert.equal(letterboxed.top + letterboxed.height / 2, 400);
});
