import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile(new URL('../src/utils/libraryPresentation.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const { activeLibraryMembership, libraryMembershipDetail } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
test('library shows only active or cancelling memberships with remaining access', () => {
  const now = Date.parse('2026-12-03T12:00:00Z');
  assert.equal(activeLibraryMembership({ status: 'ACTIVE', currentPeriodEnd: '2026-12-12' }, now), true);
  assert.equal(activeLibraryMembership({ status: 'CANCEL_AT_PERIOD_END', currentPeriodEnd: '2026-12-12' }, now), true);
  assert.equal(activeLibraryMembership({ status: 'REFUNDED', currentPeriodEnd: '2026-12-12' }, now), false);
  assert.equal(activeLibraryMembership({ status: 'ACTIVE', currentPeriodEnd: '2026-12-01' }, now), false);
});
test('library subtitles show the real member number and end date for cancelled renewal', () => {
  const item = { status: 'ACTIVE', currentPeriodEnd: '2026-12-12T12:00:00Z', memberNumber: 2 };
  assert.equal(libraryMembershipDetail(item), '#2 · renews Dec 12');
  assert.equal(libraryMembershipDetail({ ...item, cancelAtPeriodEnd: true }), '#2 · ends Dec 12');
  assert.equal(libraryMembershipDetail({ ...item, status: 'CANCEL_AT_PERIOD_END', memberNumber: null }), '#— · ends Dec 12');
});
