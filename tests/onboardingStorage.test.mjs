import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

test('remembered accounts survive sign-out without retaining their session tokens, and can be forgotten', async () => {
  const values = new Map();
  globalThis.__onboardingSecureStore = {
    getItemAsync: async key => values.get(key) || null,
    setItemAsync: async (key, value) => { values.set(key, value); },
    deleteItemAsync: async key => { values.delete(key); },
  };
  const source = (await readFile(new URL('../src/services/authStorage.ts', import.meta.url), 'utf8'))
    .replace("import * as SecureStore from 'expo-secure-store';", 'const SecureStore = globalThis.__onboardingSecureStore;');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
  const { authStorage } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
  const session = { accessToken: 'private-access', refreshToken: 'private-refresh', user: { id: 'max', name: 'Max', username: 'max', avatar: '/max.jpg' } };
  try {
    await authStorage.write(session);
    assert.deepEqual(await authStorage.read(), session);
    await authStorage.clear();
    assert.equal(await authStorage.read(), null);
    assert.equal((await authStorage.readLastUser()).username, 'max');
    assert.ok([...values.values()].every(value => !value.includes('private-access') && !value.includes('private-refresh')));
    await authStorage.forgetLastUser();
    assert.equal(await authStorage.readLastUser(), null);
    await authStorage.write(session);
    await authStorage.forgetLastUser();
    assert.deepEqual(await authStorage.read(), session, 'forgetting the suggestion does not invalidate an active session');
  } finally { delete globalThis.__onboardingSecureStore; }
});
