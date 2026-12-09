import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = (await readFile(new URL('../src/services/avatarFileUpload.ts', import.meta.url), 'utf8'))
  .replace("import { File } from 'expo-file-system';", 'const File = globalThis.__avatarUploadFile;')
  .replace("import { fetch as expoFetch } from 'expo/fetch';", 'const expoFetch = (...args) => globalThis.__avatarUploadFetch(...args);');
globalThis.__avatarUploadFile = class {
  constructor(uri) { this.exists = uri !== 'missing'; this.size = this.exists ? 8 : 0; this.invalid = uri === 'invalid'; }
  async bytes() { return this.invalid ? new Uint8Array([65, 66, 67]) : new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]); }
};
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
const { uploadAvatarFile } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
const form = uri => ({ getParts: () => [{ fieldName: 'avatar', uri, name: 'avatar.png', type: 'image/png' }, { fieldName: 'audience', string: 'close_circle' }, { fieldName: 'caption', string: 'Café ☕' }, { fieldName: 'editorMetadata', string: '{"sharedCard":{"kind":"note"}}' }] });
test('avatar upload includes binary image, fields, authentication and cookies', async () => {
  let captured;
  globalThis.__avatarUploadFetch = async (url, options) => { captured = { url, options }; return Response.json({ data: { story: { id: 'story' } } }); };
  const result = await uploadAvatarFile('http://backend/api/profile/me/avatar', { method: 'POST', body: form('valid') }, 'token');
  assert.equal(result.status, 200);
  assert.equal(captured.options.credentials, 'include');
  assert.equal(captured.options.headers.Authorization, 'Bearer token');
  const boundary = captured.options.headers['Content-Type'].split('boundary=')[1];
  const body = Buffer.from(captured.options.body);
  assert.ok(body.includes(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])));
  assert.ok(body.toString().includes('name="avatar"; filename="avatar.png"'));
  assert.ok(body.toString().includes('Café ☕'));
  assert.ok(body.toString().includes('close_circle'));
  assert.ok(body.toString().endsWith(`--${boundary}--\r\n`));
});
test('missing and invalid avatar files fail before a network request', async () => {
  globalThis.__avatarUploadFetch = async () => { throw new Error('Network should not run'); };
  await assert.rejects(uploadAvatarFile('url', { body: form('missing') }, ''), error => error.code === 'AVATAR_UPLOAD_FILE' && /could not be read/.test(error.message));
  await assert.rejects(uploadAvatarFile('url', { body: form('invalid') }, ''), error => error.code === 'AVATAR_UPLOAD_FILE' && /not generated correctly/.test(error.message));
});
