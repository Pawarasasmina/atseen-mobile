import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile(new URL('../src/utils/contentPreferences.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText;
const { toggleContentPurpose, toggleWatchLanguage, cycleContentTopic, contentDiscoveryPreferences } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
test('purpose selection matches web last-two selection and deselection', () => {
  const current = ['watch','learn'];
  assert.deepEqual(toggleContentPurpose(current, 'nearby'), ['learn','nearby']);
  assert.deepEqual(toggleContentPurpose(current, 'watch'), ['learn']);
  assert.deepEqual(current, ['watch','learn']);
});
test('watch languages always retain at least one choice', () => {
  assert.deepEqual(toggleWatchLanguage(['en'], 'en'), ['en']);
  assert.deepEqual(toggleWatchLanguage(['en'], 'ar'), ['en','ar']);
  assert.deepEqual(toggleWatchLanguage(['en','ar'], 'en'), ['ar']);
});
test('topics cycle through more, less and neutral', () => {
  assert.equal(cycleContentTopic(0), 1);
  assert.equal(cycleContentTopic(1), -1);
  assert.equal(cycleContentTopic(-1), 0);
});
test('backend discovery payload preserves existing choices and web purpose priority', () => {
  const current = { contentDepth: 'deep', creatorStyle: 'personal', discoveryRange: 'country', other: 'keep' };
  assert.deepEqual(contentDiscoveryPreferences(current, ['watch','learn']), { ...current, contentDepth:'quick', creatorStyle:'educational' });
  assert.deepEqual(contentDiscoveryPreferences(current, ['build','nearby']), { ...current, creatorStyle:'practical', discoveryRange:'city' });
  assert.deepEqual(contentDiscoveryPreferences({}, []), { contentDepth:'both', creatorStyle:'any', discoveryRange:'global' });
  assert.equal(current.creatorStyle, 'personal');
});
