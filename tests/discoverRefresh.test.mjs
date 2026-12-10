import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import ts from 'typescript';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const require = createRequire(import.meta.url);
const noop = () => null;
const calls = [], pending = [];
const tracking = [];
const person = (id, live = false) => ({ id, username: id, name: id, status: live ? 'At seen' : '', recommendationBatchId: 'batch' });
const response = (recommendations, nextCursor = null) => ({ recommendations, following: [], pagination: { nextCursor, hasMore: Boolean(nextCursor) } });
const native = Object.fromEntries(['ActivityIndicator', 'Pressable', 'RefreshControl', 'ScrollView', 'Image', 'Modal', 'Text', 'View'].map(key => [key, key]));
native.StyleSheet = { create: value => value, absoluteFill: {} };
native.FlatList = React.forwardRef((props, ref) => { React.useImperativeHandle(ref, () => ({ scrollToOffset() {} })); return React.createElement('FlatList', props, props.data.map((item, index) => React.createElement(React.Fragment, { key: item?.id || 'invite' }, props.renderItem({ item, index })))); });
const modules = {
  react: React, 'react/jsx-runtime': require('react/jsx-runtime'), 'react-native': native,
  'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' },
  '../components/RetainedTabs': { useScreenActive: () => true },
  '../components/useSeenRecommendationTracking': { useSeenRecommendationTracking: (item, active) => tracking.push({ id: item.id, active }) },
  '../theme': { colors: {} },
  '../services/api': { resolveMediaUrl: value => value, WEB_BASE_URL: 'https://example.test', api: { discover: async (filter, token, options) => { calls.push({ filter, token, ...options }); return pending.length ? pending.shift() : response([person('first'), person('second', true)], '18'); } } },
};
function compile(file) {
  const code = ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const exports = {};
  new Function('require', 'exports', code)(key => modules[key] || new Proxy({ __esModule: true, default: noop }, { get: (target, name) => target[name] ?? noop }), exports);
  return exports;
}
modules['../utils/discoverPresentation'] = compile('../src/utils/discoverPresentation.ts');
const { DiscoverScreen } = compile('../src/screens/DiscoverScreen.tsx');

test('mobile Discover keeps backend order, pages with one token and ignores stale refresh responses', async () => {
  calls.length = 0;
  let tree;
  await act(async () => { tree = Renderer.create(React.createElement(DiscoverScreen, { session: { accessToken: 'account-token', user: { id: 'viewer' } }, onNavigate() {} })); });
  const list = () => tree.root.findByType('FlatList');
  assert.deepEqual(list().props.data.filter(Boolean).map(item => item.id), ['first', 'second']);
  assert.ok(calls[0].refreshToken);
  pending.push(response([person('third')], null));
  await act(async () => list().props.onEndReached());
  assert.equal(calls[1].refreshToken, calls[0].refreshToken);
  assert.equal(calls[1].cursor, '18');
  assert.deepEqual(list().props.data.filter(Boolean).map(item => item.id), ['first', 'second', 'third']);
  await act(async () => list().props.onViewableItemsChanged({ viewableItems: [{ item: person('first') }] }));
  assert.ok(tracking.some(item => item.id === 'first' && item.active));
  let release;
  pending.push(new Promise(resolve => { release = resolve; }));
  await act(async () => list().props.refreshControl.props.onRefresh());
  pending.push(response([person('fresh')]));
  await act(async () => list().props.refreshControl.props.onRefresh());
  await act(async () => release(response([person('stale')])));
  assert.deepEqual(list().props.data.filter(Boolean).map(item => item.id), ['fresh']);
  assert.notEqual(calls.at(-1).refreshToken, calls[0].refreshToken);
  await act(async () => tree.unmount());
});
