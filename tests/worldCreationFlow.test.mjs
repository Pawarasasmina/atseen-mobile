import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = (await readFile(new URL('../src/services/worldCreationFlow.ts', import.meta.url), 'utf8')).replace("import { api, type PickedUpload } from './api';", 'const api = globalThis.__worldCreationApi;');
const fake = {}; globalThis.__worldCreationApi = fake;
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText;
const { saveWorldCreation } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);

test('failed first cover upload retries the same draft with current settings and version', async () => {
  let creates = 0, uploads = 0; const updates = [], stages = [], pending = { current: null }, cover = { uri: 'file:///cover.jpg', crop: { x: 0, y: 0, width: 1, height: 1 } };
  fake.createWorldDraft = async () => { creates++; return { publication: { id: 'same-world', statusVersion: 1 } }; };
  fake.getWorldManagement = async () => ({ publication: { id: 'same-world', statusVersion: 4 }, management: {} });
  fake.updateWorldDraft = async (...args) => { updates.push(args); return { publication: { id: args[0], statusVersion: 5 } }; };
  fake.uploadWorldCover = async (id) => { uploads++; assert.equal(id, 'same-world'); if (uploads === 1) throw Error('Upload interrupted'); return { publication: { id, statusVersion: 6 } }; };
  await assert.rejects(saveWorldCreation({ pending, payload: { title: 'First' }, cover, onStage: value => stages.push(value) }), /Upload interrupted/);
  assert.equal(pending.current.publication.id, 'same-world');
  await saveWorldCreation({ pending, payload: { title: 'Edited' }, cover, onStage() {} });
  assert.equal(creates, 1); assert.equal(uploads, 2);
  assert.deepEqual(updates[0], ['same-world', 4, { title: 'Edited' }]);
  assert.deepEqual(stages, ['Saving World details', 'Uploading World cover']);
});
test('retry after opening the saved World fails does not re-upload a successful cover', async () => {
  let creates = 0, uploads = 0, reads = 0; const pending = { current: null }, cover = { uri: 'file:///cover.jpg' };
  fake.createWorldDraft = async () => { creates++; return { publication: { id: 'world' } }; };
  fake.uploadWorldCover = async () => { uploads++; return { publication: { id: 'world', statusVersion: 2 } }; };
  fake.getWorldManagement = async () => { if (++reads === 1) throw Error('Read failed'); return { publication: { id: 'world', statusVersion: 2 }, management: {} }; };
  fake.updateWorldDraft = async () => ({ publication: { id: 'world', statusVersion: 3 } });
  await assert.rejects(saveWorldCreation({ pending, payload: {}, cover, onStage() {} }), /Read failed/);
  await saveWorldCreation({ pending, payload: {}, cover, onStage() {} });
  assert.equal(creates, 1); assert.equal(uploads, 1);
});
