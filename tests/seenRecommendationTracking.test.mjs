import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import ts from 'typescript';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let appState, events = [], complete;
const modules = {
  react: React,
  'react-native': { AppState: { currentState: 'active', addEventListener: (_, fn) => { appState = fn; return { remove() {} }; } } },
  '../services/api': { api: { trackRecommendationEvents: async (batch, token) => events.push(...batch.map(event => ({ ...event, token }))) } },
  '../utils/seenPresentation': { seenId: item => item.id },
};
const code = ts.transpileModule(readFileSync(new URL('../src/components/useSeenRecommendationTracking.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const exports = {}; new Function('require', 'exports', code)(key => modules[key], exports);
function Card(props) { complete = exports.useSeenRecommendationTracking(props.item, props.active, 'account-token'); return null; }
const item = { id: 'one', creator: { id: 'creator' }, category: 'Learning', recommendationBatchId: 'batch' };

test('mobile measures visible time, skips, backgrounding and completion without tracking inactive cards', async t => {
  events = []; let now = 1000;
  t.mock.method(Date, 'now', () => now);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let renderer;
  await act(async () => { renderer = TestRenderer.create(React.createElement(Card, { item, active: false })); });
  now += 1000; await act(async () => t.mock.timers.tick(1000));
  assert.equal(events.length, 0);
  await act(async () => renderer.update(React.createElement(Card, { item, active: true })));
  now += 600; await act(async () => t.mock.timers.tick(600));
  assert.equal(events[0].eventType, 'CONTENT_IMPRESSION');
  now += 400; await act(async () => appState('background'));
  assert.equal(events.at(-1).eventType, 'FAST_SKIP');
  assert.equal(events.at(-1).metadata.watchMs, 1000);
  const before = events.length;
  now += 10000; await act(async () => t.mock.timers.tick(10000));
  assert.equal(events.length, before);
  await act(async () => appState('active'));
  now += 5000; await act(async () => t.mock.timers.tick(5000));
  await act(async () => complete(5000));
  assert.equal(events.at(-1).eventType, 'CONTENT_COMPLETED');
  assert.equal(events.filter(event => event.eventType === 'CONTENT_IMPRESSION').length, 1);
  await act(async () => complete(5000));
  assert.equal(events.filter(event => event.eventType === 'CONTENT_COMPLETED').length, 1);
  assert.ok(events.every(event => event.metadata.batchId === 'batch' && event.token === 'account-token'));
  await act(async () => renderer.unmount());
});

test('ordinary profile/saved cards do not produce feed recommendation events', async t => {
  events = [];
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let renderer;
  await act(async () => { renderer = TestRenderer.create(React.createElement(Card, { item: { id: 'saved' }, active: true })); });
  await act(async () => t.mock.timers.tick(10000));
  await act(async () => renderer.unmount());
  assert.deepEqual(events, []);
});
