import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import ts from 'typescript';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const require = createRequire(import.meta.url);
const native = Object.fromEntries(['View', 'Text', 'Pressable', 'ScrollView', 'Modal', 'ActivityIndicator', 'Image', 'KeyboardAvoidingView'].map(name => [name, name]));
let dismissals = 0, focusCalls = 0;
Object.assign(native, {
  Platform: { OS: 'android' }, StyleSheet: { create: value => value, absoluteFill: { position: 'absolute' } },
  Keyboard: { dismiss: () => { dismissals++; } }, Alert: { alert() {} },
  AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) }, BackHandler: { addEventListener: () => ({ remove() {} }) },
  TextInput: React.forwardRef((props, ref) => { React.useImperativeHandle(ref, () => ({ focus() { focusCalls++; } })); return React.createElement('TextInput', props); }),
});
let published, searches = [], picked = false, done = 0;
const person = { id: '507f1f77bcf86cd799439011', username: 'lina', name: 'Lina', avatar: '/lina.jpg' };
const api = {
  searchStoryPeople: async query => { searches.push(query); return { people: [person] }; },
  createStory: async (...args) => { published = args; return { story: { id: 'posted' } }; },
};
const modules = {
  react: React, 'react/jsx-runtime': require('react/jsx-runtime'), 'react-native': native,
  'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 24, bottom: 20 }) },
  '@expo/vector-icons': { Feather: 'Feather' },
  'expo-camera': { CameraView: 'CameraView', useCameraPermissions: () => [{ granted: false }, async () => ({ granted: false })] },
  'expo-image-picker': { UIImagePickerPresentationStyle: { FULL_SCREEN: 'fullScreen' }, launchImageLibraryAsync: async () => { picked = true; return { canceled: false, assets: [{ uri: 'file:///photo.jpg', type: 'image', mimeType: 'image/jpeg', fileName: 'photo.jpg' }] }; } },
  'expo-video': { VideoView: 'VideoView', useVideoPlayer: () => ({ addListener: () => ({ remove() {} }), play() {}, pause() {} }) },
  'react-native-view-shot': { captureRef: async () => 'file:///composed.jpg', releaseCapture() {} },
  'expo-linear-gradient': { LinearGradient: 'LinearGradient' },
  'react-native-svg': { __esModule: true, default: 'Svg', Polyline: 'Polyline' },
  '../services/api': { api }, './Avatar': { Avatar: 'Avatar' },
};
function compile(path, name) {
  const output = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const exports = {};
  new Function('require', 'exports', output)(key => { if (!(key in modules)) throw new Error(`Unexpected import ${key} in ${name}`); return modules[key]; }, exports);
  return exports;
}
modules['../utils/storyEditor'] = compile('../src/utils/storyEditor.ts', 'storyEditor');
modules['./StoryEditorOverlays'] = compile('../src/components/StoryEditorOverlays.tsx', 'overlays');
modules['./StoryMediaGestures'] = compile('../src/components/StoryMediaGestures.tsx', 'gestures');
const { StoryComposer } = compile('../src/components/StoryComposer.tsx', 'composer');

test('question typing, mention selection, audience cycling, media gestures and text controls survive publishing', async () => {
  let renderer;
  const label = name => renderer.root.findAll(node => node.type === 'Pressable' && node.props.accessibilityLabel === name)[0];
  const textInput = name => renderer.root.findAll(node => node.type === 'TextInput' && node.props.accessibilityLabel === name)[0];
  const press = async name => { const node = label(name); assert.ok(node, `Missing control: ${name}`); await act(async () => { await node.props.onPress(); }); };
  try {
    await act(async () => { renderer = TestRenderer.create(React.createElement(StoryComposer, { accessToken: 'owner', onBack() {}, onDone: () => { done++; } })); });
    await press('Choose story photo or video'); assert.equal(picked, true);
    await act(async () => { renderer.root.findAll(node => node.type === 'Image' && node.props.onLoad)[0].props.onLoad({ nativeEvent: { source: { width: 800, height: 600 } } }); });

    await press('Add question sticker');
    assert.equal(renderer.root.findByType('Modal').props.presentationStyle, 'overFullScreen');
    const focusedBefore = focusCalls;
    await act(async () => renderer.root.findByType('Modal').props.onShow());
    assert.equal(focusCalls, focusedBefore + 1, 'question input is connected to native modal focus');
    await act(async () => { textInput('Story question').props.onChangeText('Where should we go next?'); });
    assert.equal(textInput('Story question').props.value, 'Where should we go next?');
    await press('Done editing');
    assert.equal(renderer.root.findAllByType('Modal').length, 0);
    assert.ok(renderer.root.findAllByType('Text').some(node => node.props.children === 'Where should we go next?'));

    await press('Story audience: Everyone'); await press('Story audience: Friends'); await press('Story audience: My World');
    assert.ok(label('Story audience: Everyone'));
    await press('Mention people');
    const mentionFocusBefore = focusCalls;
    await act(async () => renderer.root.findByType('Modal').props.onShow());
    assert.equal(focusCalls, mentionFocusBefore + 1, 'mention search receives focus after the modal opens');
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 300)); });
    assert.deepEqual(searches, ['']);
    await press('Mention @lina');
    assert.equal(renderer.root.findAllByType('Modal').length, 0);
    assert.ok(renderer.root.findAllByType('Text').some(node => Array.isArray(node.props.children) && node.props.children.join('') === '@lina'));

    await press('Draw on story');
    const drawingCanvas = renderer.root.findAll(node => node.type === 'View' && node.props.accessibilityLabel === 'Story drawing canvas')[0];
    await act(async () => drawingCanvas.props.onResponderGrant({ nativeEvent: { locationX: 20, locationY: 40 } }));
    await act(async () => drawingCanvas.props.onResponderMove({ nativeEvent: { locationX: 80, locationY: 100 } }));
    await press('Stop drawing');

    await press('Add text');
    await act(async () => { textInput('Story text').props.onChangeText('A real moment'); });
    const byText = value => renderer.root.findAllByType('Pressable').find(node => node.findAllByType('Text').some(text => text.props.children === value));
    await act(async () => { byText('Neon').props.onPress(); });
    await press('Change text alignment'); await press('Change text background'); await press('Increase text size');
    await press('Done editing');
    const gestures = renderer.root.findByType(modules['./StoryMediaGestures'].StoryMediaGestures);
    await act(async () => { gestures.props.onChange({ scale: 1.5, x: 8, y: -3 }); });
    await press('Share story');
    assert.equal(done, 1); assert.ok(dismissals >= 3);
    const [file, caption, metadata, token, options] = published;
    assert.equal(file.uri, 'file:///composed.jpg'); assert.equal(token, 'owner');
    assert.equal(caption, 'A real moment'); assert.equal(metadata.questionSticker.prompt, 'Where should we go next?');
    assert.equal(metadata.mentions[0].userId, person.id);
    assert.equal(metadata.textOverlays[0].style, 5); assert.equal(metadata.textOverlays[0].align, 'left');
    assert.equal(metadata.textOverlays[0].backgroundMode, 1); assert.equal(metadata.textOverlays[0].fontSize, 30);
    assert.equal(metadata.mediaFraming.scale, 1.5); assert.equal(options.audience, 'everyone');
    assert.equal(metadata.drawing.length, 1); assert.equal(metadata.drawing[0].points.length, 2);
  } finally { if (renderer) await act(async () => renderer.unmount()); }
});

test('sticker gestures resize, rotate and drag to delete without opening the text editor', async () => {
  let renderer, moved, deleted = 0, pressed = 0;
  const { StorySticker } = modules['./StoryEditorOverlays'];
  const event = (pageX, pageY, touches) => ({ nativeEvent: { pageX, pageY, touches } });
  try {
    await act(async () => { renderer = TestRenderer.create(React.createElement(StorySticker, { x: 50, y: 50, scale: 1, rotation: 0, editable: true, width: 375, height: 667, onMove: (...args) => { moved = args; }, onDelete: () => { deleted++; }, onPress: () => { pressed++; } }, 'Sticker')); });
    const host = renderer.root.findByType('View');
    await act(async () => host.props.onResponderGrant(event(100, 100, [{ pageX: 100, pageY: 100 }, { pageX: 200, pageY: 100 }])));
    await act(async () => host.props.onResponderMove(event(100, 100, [{ pageX: 100, pageY: 100 }, { pageX: 100, pageY: 300 }])));
    assert.equal(moved[2], 2); assert.equal(moved[3], 90);
    await act(async () => host.props.onResponderRelease());
    assert.equal(pressed, 0);
    await act(async () => host.props.onResponderGrant(event(100, 100, [{ pageX: 100, pageY: 100 }])));
    await act(async () => host.props.onResponderMove(event(100, 600, [{ pageX: 100, pageY: 600 }])));
    await act(async () => host.props.onResponderRelease());
    assert.equal(deleted, 1); assert.equal(pressed, 0);
  } finally { if (renderer) await act(async () => renderer.unmount()); }
});

test('text-only drafts, background changes and failed upload retry retain the edited draft', async () => {
  let renderer, attempts = [];
  const createBefore = api.createStory;
  api.createStory = async (...args) => { attempts.push(args); if (attempts.length === 1) throw new Error('Network unavailable'); return { story: { id: 'retried' } }; };
  const press = async name => { const node = renderer.root.findAll(node => node.type === 'Pressable' && node.props.accessibilityLabel === name)[0]; assert.ok(node, name); await act(async () => { await node.props.onPress(); }); };
  try {
    await act(async () => { renderer = TestRenderer.create(React.createElement(StoryComposer, { accessToken: 'owner', onBack() {}, onDone() {} })); });
    await press('Create text story');
    await act(async () => { renderer.root.findAll(node => node.type === 'TextInput' && node.props.accessibilityLabel === 'Story text')[0].props.onChangeText('A text-only draft'); });
    await press('Done editing'); await press('Refresh background');
    await press('Story audience: Everyone'); // Friends
    await press('Share story');
    assert.ok(renderer.root.findAllByType('Text').some(node => node.props.children === 'Network unavailable'));
    await press('Share story');
    assert.equal(attempts.length, 2);
    assert.equal(attempts[0][4].publishKey, attempts[1][4].publishKey);
    assert.equal(attempts[1][2].textOverlays[0].text, 'A text-only draft');
    assert.equal(attempts[1][4].audience, 'close_circle');
  } finally { api.createStory = createBefore; if (renderer) await act(async () => renderer.unmount()); }
});


test('front camera capture waits for its own preview, rejects stale readiness and prevents double capture', async () => {
  const previousCamera = modules['expo-camera'];
  let captures = 0, resolveCapture, renderer;
  modules['expo-camera'] = {
    useCameraPermissions: () => [{ granted: true }, async () => ({ granted: true })],
    CameraView: React.forwardRef((props, ref) => {
      React.useImperativeHandle(ref, () => ({ takePictureAsync: () => { captures++; return new Promise(resolve => { resolveCapture = resolve; }); } }));
      return React.createElement('CameraView', props);
    }),
  };
  const camera = () => renderer.root.findByType('CameraView');
  const control = label => renderer.root.findAll(node => node.type === 'Pressable' && node.props.accessibilityLabel === label)[0];
  const { StoryComposer: CameraComposer } = compile('../src/components/StoryComposer.tsx', 'camera composer');
  const shutter = () => control('Take story photo. Hold to record video');
  try {
    await act(async () => { renderer = TestRenderer.create(React.createElement(CameraComposer, { accessToken: 'owner', onBack() {}, onDone() {} })); });
    assert.equal(shutter().props.disabled, true);
    await act(async () => camera().props.onCameraReady());
    const oldReady = camera().props.onCameraReady;
    await act(async () => control('Switch camera').props.onPress());
    assert.equal(camera().props.facing, 'front');
    assert.equal(shutter().props.disabled, true);
    await act(async () => oldReady());
    assert.equal(shutter().props.disabled, true, 'old back camera must not enable front capture');
    await act(async () => camera().props.onCameraReady());
    assert.equal(shutter().props.disabled, false);
    const press = shutter().props.onPress;
    await act(async () => { press(); press(); });
    assert.equal(captures, 1);
    await act(async () => resolveCapture({ uri: 'file:///selfie.jpg' }));
    assert.equal(renderer.root.findAllByType('CameraView').length, 0);
    assert.ok(control('Retake photo'));
    await act(async () => control('Retake photo').props.onPress());
    assert.equal(shutter().props.disabled, true);
    await act(async () => camera().props.onCameraReady());
    assert.equal(shutter().props.disabled, false);
  } finally { if (renderer) await act(async () => renderer.unmount()); modules['expo-camera'] = previousCamera; }
});

test('backgrounding during capture discards its result and waits for the resumed camera', async () => {
  const previousCamera = modules['expo-camera'], previousAppState = native.AppState;
  let appStateChanged, resolveCapture, renderer;
  native.AppState = { currentState: 'active', addEventListener: (_, callback) => { appStateChanged = callback; return { remove() {} }; } };
  modules['expo-camera'] = {
    useCameraPermissions: () => [{ granted: true }, async () => ({ granted: true })],
    CameraView: React.forwardRef((props, ref) => {
      React.useImperativeHandle(ref, () => ({ takePictureAsync: () => new Promise(resolve => { resolveCapture = resolve; }) }));
      return React.createElement('CameraView', props);
    }),
  };
  const { StoryComposer: CameraComposer } = compile('../src/components/StoryComposer.tsx', 'camera composer');
  const shutter = () => renderer.root.findAll(node => node.type === 'Pressable' && node.props.accessibilityLabel === 'Take story photo. Hold to record video')[0];
  try {
    await act(async () => { renderer = TestRenderer.create(React.createElement(CameraComposer, { accessToken: 'owner', onBack() {}, onDone() {} })); });
    await act(async () => renderer.root.findByType('CameraView').props.onCameraReady());
    await act(async () => shutter().props.onPress());
    await act(async () => appStateChanged('background'));
    await act(async () => resolveCapture({ uri: 'file:///stale.jpg' }));
    await act(async () => appStateChanged('active'));
    assert.equal(shutter().props.disabled, true);
    assert.equal(renderer.root.findAll(node => node.type === 'Image' && node.props.source?.uri === 'file:///stale.jpg').length, 0);
    await act(async () => renderer.root.findByType('CameraView').props.onCameraReady());
    assert.equal(shutter().props.disabled, false);
  } finally { if (renderer) await act(async () => renderer.unmount()); modules['expo-camera'] = previousCamera; native.AppState = previousAppState; }
});


test('a stalled capture releases the shutter and restarts the preview for retry', async context => {
  const previousCamera = modules['expo-camera'];
  let renderer, attempts = 0, latePhoto;
  modules['expo-camera'] = {
    useCameraPermissions: () => [{ granted: true }, async () => ({ granted: true })],
    CameraView: React.forwardRef((props, ref) => {
      React.useImperativeHandle(ref, () => ({ takePictureAsync: () => ++attempts === 1 ? new Promise(resolve => { latePhoto = resolve; }) : Promise.resolve({ uri: 'file:///retry.jpg' }) }));
      return React.createElement('CameraView', props);
    }),
  };
  const { StoryComposer: CameraComposer } = compile('../src/components/StoryComposer.tsx', 'camera recovery');
  const shutter = () => renderer.root.findAll(node => node.type === 'Pressable' && node.props.accessibilityLabel === 'Take story photo. Hold to record video')[0];
  context.mock.timers.enable({ apis: ['setTimeout'] });
  try {
    await act(async () => { renderer = TestRenderer.create(React.createElement(CameraComposer, { accessToken: 'owner', onBack() {}, onDone() {} })); });
    await act(async () => renderer.root.findByType('CameraView').props.onCameraReady());
    await act(async () => shutter().props.onPress());
    await act(async () => context.mock.timers.tick(12000));
    assert.ok(renderer.root.findAllByType('Text').some(node => node.props.children === 'Capture took too long. Please try again.'));
    assert.equal(shutter().props.disabled, true, 'retry must wait for the replacement preview');
    await act(async () => latePhoto({ uri: 'file:///late.jpg' }));
    assert.equal(renderer.root.findAll(node => node.type === 'Image' && node.props.source?.uri === 'file:///late.jpg').length, 0);
    await act(async () => renderer.root.findByType('CameraView').props.onCameraReady());
    assert.equal(shutter().props.disabled, false);
    await act(async () => shutter().props.onPress());
    assert.equal(attempts, 2);
    assert.equal(renderer.root.findAllByType('CameraView').length, 0);
  } finally { if (renderer) await act(async () => renderer.unmount()); modules['expo-camera'] = previousCamera; context.mock.timers.reset(); }
});
