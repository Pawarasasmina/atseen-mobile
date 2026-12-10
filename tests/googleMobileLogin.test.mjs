import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = (await readFile(new URL('../src/services/googleMobileLogin.ts', import.meta.url), 'utf8'))
  .replace("import * as Crypto from 'expo-crypto';", 'const Crypto = globalThis.__googleCrypto;')
  .replace("import * as WebBrowser from 'expo-web-browser';", 'const WebBrowser = globalThis.__googleBrowser;')
  .replace("import { api, API_BASE_URL } from './api';", "const api = globalThis.__googleApi; const API_BASE_URL = 'https://api.example.com/api';");
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
test('Google login binds code exchange to local verifier, validates redirect and handles cancellation', async () => {
  let result = { type: 'success', url: 'onlyme://auth/google?code=server-code' }, exchanges = [], startUrl;
  globalThis.__googleCrypto = { CryptoDigestAlgorithm: { SHA256: 'SHA256' }, getRandomBytesAsync: async () => new Uint8Array(32).fill(10), digestStringAsync: async (_algorithm, verifier) => { assert.equal(verifier, '0a'.repeat(32)); return 'challenge'; } };
  globalThis.__googleBrowser = { openAuthSessionAsync: async (url, redirect) => { startUrl = new URL(url); assert.equal(redirect, 'onlyme://auth/google'); return result; } };
  globalThis.__googleApi = { exchangeMobileGoogle: async (...args) => { exchanges.push(args); return { accessToken: 'access' }; } };
  try {
    const { googleMobileLogin } = await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));
    assert.equal((await googleMobileLogin()).accessToken, 'access');
    assert.equal(startUrl.searchParams.get('challenge'), 'challenge');
    assert.deepEqual(exchanges, [['server-code', '0a'.repeat(32)]]);
    result = { type: 'cancel' }; assert.equal(await googleMobileLogin(), null);
    result = { type: 'success', url: 'onlyme://other/google?code=stolen' }; await assert.rejects(googleMobileLogin(), /verified/);
    result = { type: 'success', url: 'onlyme://auth/google?error=Google%20denied' }; await assert.rejects(googleMobileLogin(), /Google denied/);
    assert.equal(exchanges.length, 1);
  } finally { delete globalThis.__googleCrypto; delete globalThis.__googleBrowser; delete globalThis.__googleApi; }
});
