import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = (await readFile(new URL('../src/services/wallNoteFileUpload.ts', import.meta.url), 'utf8'))
  .replace("import { File } from 'expo-file-system';", 'const File = globalThis.__voiceUploadFile;')
  .replace("import { fetch as expoFetch } from 'expo/fetch';", 'const expoFetch = (...args) => globalThis.__voiceUploadFetch(...args);');
globalThis.__voiceUploadFile = class {
  constructor(uri) { this.exists = uri !== 'missing'; this.size = this.exists ? 8 : 0; this.invalid = uri === 'invalid'; }
  async bytes() { return this.invalid ? new Uint8Array([65, 66, 67]) : new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]); }
};
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
const { uploadWallNoteFile } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
const form = uri => ({ getParts: () => [{ fieldName: 'media', uri, name: 'wall-photo.jpg', type: 'image/jpeg' }, { fieldName: 'media', uri, name: 'wall-photo-two.jpg', type: 'image/jpeg' }, { fieldName: 'voice', uri, name: 'voice-comment.m4a', type: 'audio/mp4' }, { fieldName: 'parentCommentId', string: 'parent-id' }, { fieldName: 'caption', string: 'Café ☕' }, { fieldName: 'waveform', string: '[0.2,0.8]' }] });
test('Wall note upload includes photos and binary audio, fields, authentication and cookies', async () => {
  let captured;
  globalThis.__voiceUploadFetch = async (url, options) => { captured = { url, options }; return Response.json({ data: { story: { id: 'story' } } }); };
  const result = await uploadWallNoteFile('http://backend/api/posts', { method: 'POST', body: form('valid'), headers: { authorization: 'Bearer stale-token', accept: 'application/json', 'x-requested-with': 'XMLHttpRequest', Origin: 'https://atseen.example', 'Idempotency-Key': 'wall-test-key' } }, 'token');
  assert.equal(result.status, 200);
  assert.equal(captured.options.credentials, 'include');
  assert.equal(captured.options.headers.authorization, 'Bearer token');
  const keys = Object.keys(captured.options.headers).map(key => key.toLowerCase());
  assert.equal(new Set(keys).size, keys.length, 'headers must not contain case-variant duplicates rejected by Cloudflare');
  assert.equal(captured.options.headers['x-onlyme-client'], 'mobile');
  assert.equal(captured.options.headers.origin, 'https://atseen.example');
  assert.equal(captured.options.headers['x-requested-with'], 'XMLHttpRequest');
  assert.equal(captured.options.headers['idempotency-key'], 'wall-test-key');
  const boundary = captured.options.headers['content-type'].split('boundary=')[1];
  const body = Buffer.from(captured.options.body);
  assert.ok(body.includes(Buffer.from([0, 0, 0, 24, 102, 116, 121, 112])));
  assert.ok(body.toString().includes('name="voice"; filename="voice-comment.m4a"'));
  assert.ok(body.toString().includes('Café ☕'));
  assert.ok(body.toString().includes('parent-id'));
  assert.ok(body.toString().includes('[0.2,0.8]'));
  assert.ok(body.toString().includes('Content-Type: audio/mp4'));
  assert.ok(body.toString().includes('filename="wall-photo.jpg"'));
  assert.ok(body.toString().includes('filename="wall-photo-two.jpg"'));
  assert.ok(body.toString().endsWith(`--${boundary}--\r\n`));
});
test('missing recording fails before a network request', async () => {
  globalThis.__voiceUploadFetch = async () => { throw new Error('Network should not run'); };
  await assert.rejects(uploadWallNoteFile('url', { body: form('missing') }, ''), error => error.code === 'WALL_NOTE_UPLOAD_FILE' && /could not be read/.test(error.message));
});
