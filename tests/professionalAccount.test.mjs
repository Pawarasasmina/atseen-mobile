import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile(new URL('../src/utils/professionalAccount.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ES2022 } }).outputText;
const { professionalAccount } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

test('new Creator and Business accounts expose setup tools before approval', () => {
  for (const type of ['creator', 'business']) {
    assert.equal(professionalAccount({ profileAccountType: type, profileType: 'personal', isCreator: false, role: 'fan', creatorApprovalStatus: null }), true);
    assert.equal(professionalAccount({ profileType: type }), true);
  }
});
test('explicit Personal type wins over legacy approval and stale session', () => {
  assert.equal(professionalAccount({ profileAccountType: 'personal', isCreator: true, creatorApprovalStatus: 'approved' }, { profileType: 'creator' }), false);
});
test('missing type supports legacy accounts and onboarding session fallback', () => {
  assert.equal(professionalAccount({ isCreator: true }), true);
  assert.equal(professionalAccount({}, { profileType: 'creator' }), true);
  assert.equal(professionalAccount({ role: 'fan' }), false);
});
