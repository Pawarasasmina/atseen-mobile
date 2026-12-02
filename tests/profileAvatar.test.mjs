import test from 'node:test';
import assert from 'node:assert/strict';
import { profileAvatarWorld } from '../src/utils/profileAvatar.ts';

test('avatar planet opens the first World eligible on the current web profile', () => {
  const published = { id: 'published', status: 'PUBLISHED', title: 'Morning Discipline' };
  assert.equal(profileAvatarWorld([{ id: 'draft', status: 'DRAFT' }, { id: 'archive', status: 'ARCHIVED' }, published]), published);
  assert.equal(profileAvatarWorld([{ id: 'removed', status: 'REMOVED' }]), null);
  assert.equal(profileAvatarWorld(), null);
});

test('avatar never shows a planet that cannot be opened and supports backend legacy IDs', () => {
  assert.equal(profileAvatarWorld([{ status: 'PUBLISHED', title: 'Missing ID' }]), null);
  const legacy = { _id: 'world-id', status: 'PUBLISHED' };
  assert.equal(profileAvatarWorld([legacy]), legacy);
});

test('World moderation states use the same owner navigation eligibility as the web', () => {
  for (const status of ['CHANGES_REQUESTED', 'PENDING_REVIEW', 'REJECTED']) {
    const world = { id: status, status };
    assert.equal(profileAvatarWorld([world]), world);
  }
});
