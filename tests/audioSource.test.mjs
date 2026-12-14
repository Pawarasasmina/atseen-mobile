import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile(new URL('../src/utils/audioSource.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
const { audioSourceUri } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
test('recording previews preserve device URIs without adding the backend origin', () => {
  for (const uri of ['file:///data/user/0/com.atseen/cache/recording.m4a', 'file:///var/mobile/Containers/Data/recording.m4a', 'content://media/external/audio/12', 'blob:https://atseen.example/recording', 'data:audio/mp4;base64,AAAA']) {
    assert.equal(audioSourceUri(uri, () => { throw new Error('Local recording reached remote resolver'); }), uri);
  }
});
test('published voice notes still use the normal server media resolver', () => {
  const resolve = value => /^https?:/.test(value) ? value : `https://api.atseen.example${value}`;
  assert.equal(audioSourceUri('/uploads/voice.m4a', resolve), 'https://api.atseen.example/uploads/voice.m4a');
  assert.equal(audioSourceUri('https://cdn.example/voice.m4a', resolve), 'https://cdn.example/voice.m4a');
});
