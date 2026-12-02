import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile(new URL('../src/utils/publicProfile.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
const { publicProfilePerson, publicProfileUsername } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
test('About this account resolves the selected story creator handle', () => {
  assert.equal(publicProfileUsername({ username: 'lina.moreau', creator: { username: 'other' } }), 'lina.moreau');
  assert.equal(publicProfileUsername({ creator: { username: 'lina.moreau' } }), 'lina.moreau');
  assert.equal(publicProfileUsername({ profileUrl: '/profile/lina%2Emoreau' }), 'lina.moreau');
  assert.equal(publicProfileUsername({ id: 'discover:owner' }), '');
  assert.equal(publicProfileUsername({ profileUrl: '/profile/%broken' }), '');
});
test('public profile interactions use the owner user ID rather than the role-profile ID', () => {
  const person = publicProfilePerson({ profile: { id: 'role-profile-id', ownerUserId: 'owner-id', username: 'lina', displayName: 'Lina Moreau', hasActiveStories: true }, viewerRelationship: { following: true }, profileStories: [{ id: 'story-id' }] });
  assert.equal(person.id, 'owner-id'); assert.equal(person.userId, 'owner-id');
  assert.equal(person.name, 'Lina Moreau'); assert.equal(person.isFollowing, true);
  assert.equal(person.stories[0].id, 'story-id'); assert.equal(person.storyAvailable, true);
});
