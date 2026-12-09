import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = (await readFile(new URL('../src/services/onboardingContacts.ts', import.meta.url), 'utf8'))
  .replace("import * as Contacts from 'expo-contacts/legacy';", 'const Contacts = globalThis.__contacts;')
  .replace("import { api } from './api';", 'const api = globalThis.__contactApi;');
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
test('contact permission denial sends nothing; granted access pages phone-only requests and deduplicates matches', async () => {
  let granted = false, reads = 0, calls = [];
  globalThis.__contacts = { Fields: { PhoneNumbers: 'phoneNumbers' }, requestPermissionsAsync: async () => ({ granted }), getContactsAsync: async () => { reads++; return { data: [{ name: 'Never upload this', phoneNumbers: [{ number: '+94771234567' }, { number: '+94771234567' }] }], hasNextPage: false }; } };
  globalThis.__contactApi = { matchOnboardingContacts: async phones => { calls.push(phones); return { suggestions: [{ id: 'friend', username: 'friend' }] }; } };
  try {
    const { findOnboardingContacts } = await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));
    await assert.rejects(findOnboardingContacts(), /not allowed/);
    assert.equal(reads, 0); assert.equal(calls.length, 0);
    granted = true;
    assert.deepEqual(await findOnboardingContacts(), [{ id: 'friend', username: 'friend' }]);
    assert.deepEqual(calls, [['+94771234567']]);
  } finally { delete globalThis.__contacts; delete globalThis.__contactApi; }
});
