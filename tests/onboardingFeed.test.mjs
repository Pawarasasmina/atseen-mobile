import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import ts from 'typescript';
import React from 'react';
import Renderer, { act } from 'react-test-renderer';
const require = createRequire(import.meta.url);
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const source = await readFile(new URL('../src/screens/OnboardingFeedScreen.tsx', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const exports = {};
new Function('require', 'exports', compiled)(id => {
  if (id === 'react-native') return { ...Object.fromEntries(['ActivityIndicator','Image','KeyboardAvoidingView','Pressable','ScrollView','Text','TextInput','View'].map(name => [name, name])), Platform: { OS: 'ios' }, StyleSheet: { create: x => x } };
  if (id === 'react-native-safe-area-context') return { SafeAreaView: 'SafeAreaView' };
  if (id === '@expo/vector-icons') return { Feather: 'Feather' };
  if (id === '../services/onboardingContacts') return { findOnboardingContacts: async () => [] };
  if (id === '../services/api') return { resolveMediaUrl: x => x };
  return require(id);
}, exports);
const { OnboardingFeedScreen } = exports;

test('suggested people, follows, five-person progress and skip use real callbacks', async () => {
  let tree, followed, continued = 0, skipped = 0;
  const people = Array.from({ length: 6 }, (_, i) => ({ id: String(i), username: 'person' + i, categories: ['Artist'], location: { city: 'Colombo' } }));
  const props = { people, selected: [], busy: false, loading: false, error: '', onFollow: person => { followed = person.id; }, onContinue: () => continued++, onSkip: () => skipped++, onRetry: () => {} };
  await act(async () => { tree = Renderer.create(React.createElement(OnboardingFeedScreen, props)); });
  const button = text => tree.root.findAllByType('Pressable').find(node => node.findAllByType('Text').some(t => t.props.children === text));
  assert.equal(button('5 more to go').props.disabled, true);
  await act(async () => button('Follow').props.onPress()); assert.equal(followed, '0');
  await act(async () => button('Not now').props.onPress()); assert.equal(skipped, 1);
  await act(async () => tree.update(React.createElement(OnboardingFeedScreen, { ...props, selected: ['0','1','2','3','4'] })));
  assert.equal(button('Continue').props.disabled, false);
  await act(async () => button('Continue').props.onPress()); assert.equal(continued, 1);
  assert.ok(button('Following'));
  await act(async () => tree.update(React.createElement(OnboardingFeedScreen, { ...props, people: [], error: 'Connection failed' })));
  assert.ok(button('Retry suggestions'));
  await act(async () => tree.unmount());
});
