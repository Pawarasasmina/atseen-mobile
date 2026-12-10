import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import ts from 'typescript';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const require = createRequire(import.meta.url);
const native = Object.fromEntries(['View', 'Text', 'Image', 'Modal', 'Pressable', 'ScrollView', 'ActivityIndicator'].map(name => [name, name]));
Object.assign(native, { StyleSheet: { create: value => value, absoluteFill: {} }, useWindowDimensions: () => ({ width: 360, height: 800 }), PanResponder: { create: value => ({ panHandlers: value }) } });
const modules = {
  react: React, 'react/jsx-runtime': require('react/jsx-runtime'), 'react-native': native,
  'react-native-safe-area-context': { SafeAreaProvider: 'Provider', SafeAreaView: 'SafeAreaView' },
  'expo-video': { VideoView: 'VideoView', useVideoPlayer: () => React.useMemo(() => ({ status: 'readyToPlay', addListener: () => ({ remove() {} }) }), []) },
};
function compile(file) {
  const source = readFileSync(new URL(file, import.meta.url), 'utf8');
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const exports = {};
  new Function('require', 'exports', output)(key => { if (!modules[key]) throw Error(`Unexpected import ${key}`); return modules[key]; }, exports);
  return exports;
}
modules['../utils/worldCoverCrop'] = compile('../src/utils/worldCoverCrop.ts');
modules['../utils/videoCoverTrim'] = compile('../src/utils/videoCoverTrim.ts');
modules['./VideoCoverTrimSelector'] = compile('../src/components/VideoCoverTrimSelector.tsx');
const { WorldCoverEditor } = compile('../src/components/WorldCoverEditor.tsx');

test('image crop saves the zoomed rectangle, keeps failed uploads editable and blocks duplicate saves', async () => {
  let renderer, attempts = [], finish;
  const selection = { uri: 'file:///cover.jpg', type: 'image/jpeg', name: 'cover.jpg', width: 1920, height: 1080 };
  const button = label => renderer.root.findAll(node => node.type === 'Pressable').find(node => node.props.accessibilityLabel === label || node.findAllByType('Text').some(text => text.props.children === label));
  try {
    await act(async () => { renderer = TestRenderer.create(React.createElement(WorldCoverEditor, { selection, onClose() {}, onSave: async file => { attempts.push(file); if (attempts.length === 1) throw Error('Upload failed'); await new Promise(resolve => { finish = resolve; }); } })); });
    assert.equal(button('Use cover').props.disabled, true);
    await act(async () => renderer.root.findByType('Image').props.onLoad());
    const frame = () => renderer.root.findAll(node => node.type === 'View' && node.props.accessibilityLabel === 'Drag cover to reposition; pinch to zoom')[0];
    await act(async () => frame().props.onPanResponderGrant({ nativeEvent: { touches: [{ pageX: -50, pageY: 0 }, { pageX: 50, pageY: 0 }] } }));
    assert.equal(renderer.root.findByType('ScrollView').props.scrollEnabled, false);
    await act(async () => frame().props.onPanResponderMove({ nativeEvent: { touches: [{ pageX: -62.5, pageY: 0 }, { pageX: 62.5, pageY: 0 }] } }));
    await act(async () => frame().props.onPanResponderRelease());
    assert.equal(renderer.root.findByType('ScrollView').props.scrollEnabled, true);
    assert.equal(button('Zoom in'), undefined, 'pinch replaces visible zoom buttons');
    await act(async () => button('Use cover').props.onPress());
    assert.ok(renderer.root.findAllByType('Text').some(node => node.props.children === 'Upload failed'));
    assert.equal(attempts[0].uri, selection.uri);
    assert.ok(Math.abs(attempts[0].crop.width - .8) < 1e-10);
    assert.ok(Math.abs(attempts[0].crop.x - .1) < 1e-10);
    const save = button('Use cover').props.onPress;
    await act(async () => { save(); save(); });
    assert.equal(attempts.length, 2);
    assert.equal(button('Cancel').props.disabled, true);
    await act(async () => finish());
  } finally { if (renderer) await act(async () => renderer.unmount()); }
});

test('video covers use the same crop coordinates and remain video files when saved', async () => {
  let renderer, saved;
  const selection = { uri: 'file:///cover.mov', type: 'video/quicktime', name: 'cover.mov', width: 1080, height: 1920, duration: 90000 };
  try {
    await act(async () => { renderer = TestRenderer.create(React.createElement(WorldCoverEditor, { selection, onClose() {}, onSave: async value => { saved = value; } })); });
    assert.equal(renderer.root.findByType('VideoView').props.nativeControls, false);
    const save = renderer.root.findAllByType('Pressable').find(node => node.findAllByType('Text').some(text => text.props.children === 'Use cover'));
    assert.equal(save.props.disabled, false);
    await act(async () => save.props.onPress());
    assert.equal(saved.type, 'video/quicktime');
    assert.deepEqual(saved.trim, { start: 0, end: 30 });
    assert.equal(saved.uri, selection.uri);
    assert.ok(Math.abs(1080 * saved.crop.width / (1920 * saved.crop.height) - 16 / 9) < 1e-10);
  } finally { if (renderer) await act(async () => renderer.unmount()); }
});
