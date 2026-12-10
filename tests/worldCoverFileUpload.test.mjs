import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
let requests = [], fetchResult;
globalThis.__worldCoverFile = class {
  constructor(uri) { this.uri = uri; this.exists = uri !== 'missing'; this.size = this.exists ? 4 : 0; }
  async bytes() { if (this.uri === 'unreadable') throw Error('Cannot read'); return new Uint8Array([1, 2, 3, 4]); }
};
globalThis.__worldCoverFetch = (...args) => { requests.push(args); return fetchResult(...args); };
const source = (await readFile(new URL('../src/services/worldCoverFileUpload.ts', import.meta.url), 'utf8'))
  .replace("import { File } from 'expo-file-system';", 'const File = globalThis.__worldCoverFile;')
  .replace("import { fetch as expoFetch } from 'expo/fetch';", 'const expoFetch = (...args) => globalThis.__worldCoverFetch(...args);');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText;
const { uploadWorldCoverFile } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
const form = (uri, type = 'video/quicktime') => ({ getParts: () => [{ fieldName: 'file', uri, name: type.startsWith('video/') ? 'cover.mov' : 'cover.jpg', type }, { fieldName: 'statusVersion', string: '3' }, { fieldName: 'coverCrop', string: '{"x":0,"y":0,"width":1,"height":1}' }, { fieldName: 'coverTrim', string: '{"start":60,"end":85}' }] });

test('World image and video covers upload binary multipart with auth, crop and trim metadata', async () => {
  requests = []; fetchResult = async () => Response.json({ data: { publication: { id: 'world' } } }, { status: 201 });
  for (const type of ['image/jpeg', 'video/quicktime']) {
    const response = await uploadWorldCoverFile('https://backend/api/cover', { body: form('file:///cover', type) }, 'token');
    assert.equal(response.status, 201);
    const [url, options] = requests.at(-1), body = Buffer.from(options.body), text = body.toString();
    assert.equal(url, 'https://backend/api/cover'); assert.equal(options.headers.Authorization, 'Bearer token');
    assert.match(options.headers['Content-Type'], /^multipart\/form-data; boundary=/);
    assert.ok(body.includes(Buffer.from([1, 2, 3, 4])));
    assert.ok(text.includes('name="file"; filename="cover.'));
    assert.ok(text.includes('Content-Type: ' + type));
    assert.ok(text.includes('name="coverTrim"') && text.includes('{"start":60,"end":85}'));
    assert.ok(text.includes('name="coverCrop"') && text.includes('name="statusVersion"'));
    const boundary = options.headers['Content-Type'].split('boundary=')[1];
    assert.ok(text.endsWith('--' + boundary + '--\r\n'));
  }
});
test('missing and unreadable local covers fail before starting an upload', async () => {
  requests = [];
  for (const uri of ['missing', 'unreadable']) await assert.rejects(uploadWorldCoverFile('url', { body: form(uri) }, ''), error => error.code === 'WORLD_COVER_UPLOAD_FILE');
  assert.equal(requests.length, 0);
});
test('server validation errors are preserved and cancellation is passed to fetch', async () => {
  requests = []; const controller = new AbortController();
  fetchResult = async () => Response.json({ message: 'Cover too large' }, { status: 413 });
  const response = await uploadWorldCoverFile('url', { body: form('valid'), signal: controller.signal }, '');
  assert.equal(response.status, 413); assert.equal((await response.json()).message, 'Cover too large');
  assert.equal(requests[0][1].signal, controller.signal);
  controller.abort();
  await assert.rejects(uploadWorldCoverFile('url', { body: form('valid'), signal: controller.signal }, ''));
  assert.equal(requests.length, 1);
  fetchResult = async () => { throw Error('Network down'); };
  await assert.rejects(uploadWorldCoverFile('url', { body: form('valid') }, ''), error => error.code === 'WORLD_COVER_UPLOAD_NETWORK');
});
