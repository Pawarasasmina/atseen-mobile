import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import './register-api-loader.mjs';

const source = await readFile(new URL('../src/services/api.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText.replace("import('./worldCoverFileUpload')", 'Promise.resolve({ uploadWorldCoverFile: (...args) => globalThis.__worldCoverUpload(...args) })');
const { api } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);

test('World cover upload preserves image/video files and submits the selected crop', async () => {
  const previousFetch = globalThis.fetch, previousFormData = globalThis.FormData;
  const uploads = [];
  class MobileFormData { fields = new Map(); append(key, value) { this.fields.set(key, value); } }
  globalThis.FormData = MobileFormData;
  globalThis.fetch = async (url, options) => { uploads.push({ url, options }); return Response.json({ data: { publication: { id: 'world' } } }); };
  globalThis.__worldCoverUpload = globalThis.fetch;
  const crop = { x: .1, y: .2, width: .8, height: .5 };
  try {
    for (const type of ['image/jpeg', 'video/quicktime']) {
      const file = { uri: 'file:///world-cover', name: type === 'image/jpeg' ? 'cover.jpg' : 'cover.mov', type };
      const trim = type.startsWith('video/') ? { start: 60, end: 85 } : undefined;
      await api.uploadWorldCover('world', file, 3, crop, trim);
      const { url, options } = uploads.at(-1);
      assert.ok(url.endsWith('/publications/mine/world/world-management/cover'));
      assert.equal(options.method, 'POST');
      assert.deepEqual(options.body.fields.get('file'), file);
      assert.deepEqual(JSON.parse(options.body.fields.get('coverCrop')), crop);
      assert.equal(options.body.fields.get('statusVersion'), '3');
      if (trim) assert.deepEqual(JSON.parse(options.body.fields.get('coverTrim')), trim);
      else assert.equal(options.body.fields.has('coverTrim'), false);
    }
  } finally { globalThis.fetch = previousFetch; globalThis.FormData = previousFormData; }
});
