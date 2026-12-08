import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile(new URL('../src/utils/creatorPreview.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ES2022 } }).outputText;
const { creatorPreviewSession } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
test('preview flag survives screen remounts and is isolated per account', () => {
  assert.equal(creatorPreviewSession.read('creator-a'), false);
  creatorPreviewSession.write('creator-a', true);
  assert.equal(creatorPreviewSession.read('creator-a'), true);
  assert.equal(creatorPreviewSession.read('creator-b'), false);
  creatorPreviewSession.write('creator-a', false);
  assert.equal(creatorPreviewSession.read('creator-a'), false);
});
test('settings navigation and profile rendering follow the web setting', async () => {
  const profile = await readFile(new URL('../src/screens/ProfileScreen.tsx', import.meta.url), 'utf8');
  const settings = await readFile(new URL('../src/screens/SettingsScreen.tsx', import.meta.url), 'utf8');
  assert.match(profile, /if \(enabled\) \{ setSettingsOpen\(false\); setPreviewNotice\(true\); \}/);
  assert.match(profile, /2800/);
  assert.match(settings, /See the onboarding and earning examples/);
  assert.match(settings, /accessibilityRole="switch"/);
  assert.doesNotMatch(profile, /seens: \[\], series: \[\], planets: \[\]/);
});
