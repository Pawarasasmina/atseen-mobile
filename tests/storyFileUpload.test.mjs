import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = (await readFile(new URL('../src/services/storyFileUpload.ts', import.meta.url), 'utf8'))
  .replace("import { File } from 'expo-file-system';", 'const File = globalThis.__storyUploadFile;')
  .replace("import { fetch as expoFetch } from 'expo/fetch';", 'const expoFetch = (...args) => globalThis.__storyUploadFetch(...args);');
globalThis.__storyUploadFile = class {
  constructor(uri) { this.exists = uri !== 'missing'; this.size = this.exists ? 8 : 0; this.invalid = uri === 'invalid'; }
  async bytes() { return this.invalid ? new Uint8Array([65, 66, 67]) : new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]); }
};
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
const { uploadStoryFile } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
const form = uri => ({ getParts: () => [{ fieldName: 'image', uri, name: 'wall-story.png', type: 'image/png' }, { fieldName: 'audience', string: 'close_circle' }, { fieldName: 'caption', string: 'Café ☕' }, { fieldName: 'editorMetadata', string: '{"sharedCard":{"kind":"note"}}' }] });
test('generated story upload includes binary image, fields, authentication and cookies', async () => {
  let captured;
  globalThis.__storyUploadFetch = async (url, options) => { captured = { url, options }; return Response.json({ data: { story: { id: 'story' } } }); };
  const result = await uploadStoryFile('http://backend/api/stories', { method: 'POST', body: form('valid'), headers: { authorization: 'Bearer stale-token', accept: 'application/json', 'x-requested-with': 'XMLHttpRequest', Origin: 'https://atseen.example' } }, 'token');
  assert.equal(result.status, 200);
  assert.equal(captured.options.credentials, 'include');
  assert.equal(captured.options.headers.authorization, 'Bearer token');
  const keys = Object.keys(captured.options.headers).map(key => key.toLowerCase());
  assert.equal(new Set(keys).size, keys.length, 'headers must not contain case-variant duplicates rejected by Cloudflare');
  assert.equal(captured.options.headers['x-onlyme-client'], 'mobile');
  assert.equal(captured.options.headers.origin, 'https://atseen.example');
  assert.equal(captured.options.headers['x-requested-with'], 'XMLHttpRequest');
  const boundary = captured.options.headers['content-type'].split('boundary=')[1];
  const body = Buffer.from(captured.options.body);
  assert.ok(body.includes(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])));
  assert.ok(body.toString().includes('name="image"; filename="wall-story.png"'));
  assert.ok(body.toString().includes('Café ☕'));
  assert.ok(body.toString().includes('close_circle'));
  assert.ok(body.toString().endsWith(`--${boundary}--\r\n`));
});
test('missing and invalid generated files fail before a network request', async () => {
  globalThis.__storyUploadFetch = async () => { throw new Error('Network should not run'); };
  await assert.rejects(uploadStoryFile('url', { body: form('missing') }, ''), error => error.code === 'STORY_UPLOAD_FILE' && /could not be read/.test(error.message));
  await assert.rejects(uploadStoryFile('url', { body: form('invalid') }, ''), error => error.code === 'STORY_UPLOAD_FILE' && /not generated correctly/.test(error.message));
});
