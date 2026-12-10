import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import ts from 'typescript';
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const require = createRequire(import.meta.url), storage = new Map();
let storageFails = false, screenActive = true, appState;
const secure = { getItemAsync: async key => { if (storageFails) throw Error('Storage unavailable'); return storage.get(key) || null; }, setItemAsync: async (key, value) => { if (storageFails) throw Error('Storage unavailable'); storage.set(key, value); } };
const modules = {
  react: React, 'react/jsx-runtime': require('react/jsx-runtime'), 'expo-secure-store': secure,
  'react-native': { View: 'View', Text: 'Text', StyleSheet: { create: value => value }, useWindowDimensions: () => ({ width: 390, height: 844 }), AppState: { currentState: 'active', addEventListener: (_, callback) => { appState = callback; return { remove() {} }; } } },
  'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 24, bottom: 20 }) },
  './RetainedTabs': { useScreenActive: () => screenActive },
};
function compile(file) {
  const js = ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const exports = {}; new Function('require', 'exports', js)(key => { if (!modules[key]) throw Error(key); return modules[key]; }, exports); return exports;
}
const store = compile('../src/utils/firstTimeHints.ts'); modules['../utils/firstTimeHints'] = store;
const { FirstTimeHintsProvider, HintAnchor, useFirstTimeHintsBlocked } = compile('../src/components/FirstTimeHints.tsx');
const options = { createNodeMock: element => element.props.testID ? { measureInWindow: callback => callback(30, 180, 240, 44) } : null };
const has = (renderer, id) => renderer.root.findAllByType('Text').some(node => node.props.children === store.firstTimeHints[id]);
const anchor = id => React.createElement(HintAnchor, { id, testID: id, key: id }, React.createElement('Text', null, 'Control ' + id));
const render = (userId, route, children, enabled = true) => React.createElement(FirstTimeHintsProvider, { userId, route, enabled }, children);

test('all eight tips persist per account, including when secure storage is temporarily unavailable', async () => {
  assert.equal(Object.keys(store.firstTimeHints).length, 8);
  await store.rememberFirstHint('account-one', 'ask');
  assert.ok((await store.readFirstHints('account-one')).has('ask'));
  assert.equal((await store.readFirstHints('account-two')).has('ask'), false);
  storageFails = true;
  try { await store.rememberFirstHint('offline-account', 'save'); assert.ok((await store.readFirstHints('offline-account')).has('save')); }
  finally { storageFails = false; }
});

test('one tip appears after 1.1s, expires after 4.5s, and does not repeat after remount', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] }); let renderer;
  try {
    await act(async () => { renderer = TestRenderer.create(render('timing-account', 'wall', anchor('ask')), options); });
    assert.equal(has(renderer, 'ask'), false);
    await act(async () => context.mock.timers.tick(1100)); assert.equal(has(renderer, 'ask'), true);
    await act(async () => context.mock.timers.tick(4499)); assert.equal(has(renderer, 'ask'), true);
    await act(async () => context.mock.timers.tick(1)); assert.equal(has(renderer, 'ask'), false);
    await act(async () => renderer.unmount());
    await act(async () => { renderer = TestRenderer.create(render('timing-account', 'wall', anchor('ask')), options); });
    await act(async () => context.mock.timers.tick(5000)); assert.equal(has(renderer, 'ask'), false);
  } finally { if (renderer) await act(async () => renderer.unmount()); context.mock.timers.reset(); }
});

test('touch dismissal and page changes allow one new eligible tip per visit', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] }); let renderer;
  try {
    await act(async () => { renderer = TestRenderer.create(render('visit-account', 'wall', [anchor('wall'), anchor('ask')]), options); });
    await act(async () => context.mock.timers.tick(1100)); assert.equal(has(renderer, 'wall'), true); assert.equal(has(renderer, 'ask'), false);
    await act(async () => renderer.root.findAllByType('View').find(node => node.props.onTouchStart).props.onTouchStart());
    await act(async () => context.mock.timers.tick(5000)); assert.equal(has(renderer, 'ask'), false);
    await act(async () => renderer.update(render('visit-account', 'profile', anchor('highlights'))));
    await act(async () => context.mock.timers.tick(1100)); assert.equal(has(renderer, 'highlights'), true);
    await act(async () => renderer.update(render('visit-account', 'wall', [anchor('wall'), anchor('ask')])));
    await act(async () => context.mock.timers.tick(1100)); assert.equal(has(renderer, 'wall'), false); assert.equal(has(renderer, 'ask'), true);
  } finally { if (renderer) await act(async () => renderer.unmount()); context.mock.timers.reset(); }
});

test('creation, inactive tabs, blocking sheets and backgrounding suppress tips', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] }); let renderer;
  function Blocker({ blocked }) { useFirstTimeHintsBlocked(blocked); return null; }
  const content = blocked => [React.createElement(Blocker, { key: 'blocker', blocked }), anchor('gift')];
  try {
    await act(async () => { renderer = TestRenderer.create(render('blocked-account', 'messages', content(false), false), options); });
    await act(async () => context.mock.timers.tick(2000)); assert.equal(has(renderer, 'gift'), false);
    screenActive = false;
    await act(async () => renderer.update(render('blocked-account', 'messages', content(false))));
    await act(async () => context.mock.timers.tick(2000)); assert.equal(has(renderer, 'gift'), false);
    screenActive = true;
    await act(async () => renderer.update(render('blocked-account', 'messages', content(true))));
    await act(async () => context.mock.timers.tick(2000)); assert.equal(has(renderer, 'gift'), false);
    await act(async () => renderer.update(render('blocked-account', 'messages', content(false))));
    await act(async () => context.mock.timers.tick(1100)); assert.equal(has(renderer, 'gift'), true);
    await act(async () => appState('background')); assert.equal(has(renderer, 'gift'), false);
  } finally { screenActive = true; if (renderer) await act(async () => renderer.unmount()); context.mock.timers.reset(); }
});
