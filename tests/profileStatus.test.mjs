import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile(new URL('../src/utils/profileStatus.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } });
const { hydrateProfileStatuses } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
test('share recipients read actual public profile status and preserve identity and order', async () => {
  const people = [{ id: 'ethan', username: 'ethancarter', atSeenActive: true }, { id: 'amara', username: 'amara', activeStatus: { emoji: 'old' } }];
  const result = await hydrateProfileStatuses(people, async username => ({ profile: { ownerUserId: username === 'ethancarter' ? 'ethan' : 'amara', username, activeStatus: username === 'ethancarter' ? { presetKey: 'at_gym', label: 'At the gym' } : null } }));
  assert.equal(result[0].activeStatus.presetKey, 'at_gym');
  assert.equal(result[1].activeStatus, null);
  assert.equal(result[0].atSeenActive, false);
  assert.deepEqual(result.map(person => person.id), ['ethan', 'amara']);
  assert.equal(people[1].activeStatus.emoji, 'old');
});
test('failed or mismatched profiles cannot erase another user status', async () => {
  const people = [{ id: 'one', username: 'one', activeStatus: { emoji: 'saved' } }];
  assert.deepEqual(await hydrateProfileStatuses(people, async () => { throw new Error('offline'); }), people);
  assert.deepEqual(await hydrateProfileStatuses(people, async () => ({ profile: { ownerUserId: 'other', activeStatus: null } })), people);
});
