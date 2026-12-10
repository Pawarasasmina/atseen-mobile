import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import ts from 'typescript';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const require = createRequire(import.meta.url);
let active = true, appStateChanged, players = [];
const modules = {
  react: React, 'react/jsx-runtime': require('react/jsx-runtime'),
  'react-native': { Pressable: 'Pressable', StyleSheet: { create: value => value, absoluteFill: {} }, AppState: { currentState: 'active', addEventListener: (_, callback) => { appStateChanged = callback; return { remove() {} }; } } },
  '@expo/vector-icons': { Feather: 'Feather' }, './RetainedTabs': { useScreenActive: () => active },
  'expo-video': {
    VideoView: 'VideoView', useVideoPlayer: (uri, setup) => React.useMemo(() => {
      const listeners = new Set();
      const player = { uri, played: 0, paused: 0, play() { this.played++; }, pause() { this.paused++; }, addListener: (_, callback) => { listeners.add(callback); return { remove: () => listeners.delete(callback) }; }, ready: () => listeners.forEach(callback => callback({ status: 'readyToPlay' })) };
      setup(player); players.push(player); return player;
    }, [uri]),
  },
};
function compile(file) {
  const source = readFileSync(new URL(file, import.meta.url), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const exports = {};
  new Function('require', 'exports', js)(name => { if (!modules[name]) throw Error(name); return modules[name]; }, exports);
  return exports;
}
const { WorldCoverVideo } = compile('../src/components/WorldCoverVideo.tsx');
const { isSeenVideo } = compile('../src/utils/seenPresentation.ts');

test('purchase cover loops muted, starts when ready and toggles sound without stopping playback', async () => {
  let renderer; players = []; active = true;
  try {
    await act(async () => { renderer = TestRenderer.create(React.createElement(WorldCoverVideo, { uri: 'https://test/cover.mp4', hero: true })); });
    const player = players[0], video = renderer.root.findByType('VideoView');
    assert.equal(player.loop, true); assert.equal(player.muted, true);
    assert.equal(video.props.nativeControls, false); assert.equal(video.props.pointerEvents, 'none'); assert.equal(video.props.surfaceType, 'textureView');
    const before = player.played;
    await act(async () => player.ready()); assert.ok(player.played > before);
    const pauses = player.paused;
    await act(async () => renderer.root.findByType('Pressable').props.onPress());
    assert.equal(player.muted, false); assert.equal(player.paused, pauses);
    assert.equal(renderer.root.findByType('Pressable').props.accessibilityLabel, 'Mute World video');
    await act(async () => renderer.root.findByType('Pressable').props.onPress());
    assert.equal(player.muted, true);
  } finally { if (renderer) await act(async () => renderer.unmount()); }
});

test('purchase overlays, hidden tabs and app background pause the cover and resume safely', async () => {
  let renderer; players = []; active = true;
  const render = paused => React.createElement(WorldCoverVideo, { uri: 'https://test/cover.mp4', hero: true, paused });
  try {
    await act(async () => { renderer = TestRenderer.create(render(false)); });
    const player = players[0];
    await act(async () => renderer.update(render(true)));
    const stopped = player.played;
    await act(async () => player.ready()); assert.equal(player.played, stopped);
    await act(async () => renderer.update(render(false))); assert.ok(player.played > stopped);
    await act(async () => appStateChanged('background'));
    const background = player.played;
    await act(async () => player.ready()); assert.equal(player.played, background);
    await act(async () => appStateChanged('active')); assert.ok(player.played > background);
    active = false;
    await act(async () => renderer.update(render(false)));
    const hidden = player.played;
    await act(async () => player.ready()); assert.equal(player.played, hidden);
  } finally { if (renderer) await act(async () => renderer.unmount()); active = true; }
});

test('World covers detect video metadata and video URLs without adding video controls to images', () => {
  for (const media of [{ mediaType: 'VIDEO' }, { resourceType: 'video' }, { secureUrl: 'https://test/cover.MOV?signature=abc' }, { playbackUrl: 'https://test/cover.mp4' }]) assert.equal(isSeenVideo(media), true);
  assert.equal(isSeenVideo({ mediaType: 'IMAGE', secureUrl: 'https://test/cover.jpg' }), false);
});
