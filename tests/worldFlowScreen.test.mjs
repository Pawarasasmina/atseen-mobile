import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import ts from 'typescript';
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const require = createRequire(import.meta.url);
let stored, creates, failList, failSeens, failUpload, navigation, closed, createSeen;
const paid = { id: 'paid-seen', title: 'Paid fixture', pricing: { mode: 'ONE_TIME', starsAmount: 90 } };
const data = () => ({ publication: { ...stored }, management: { includedExperiences: stored.included || [], comments: { enabled: true } } });
const api = {
  listOwnPublications: async kind => { if (failList) throw Error('Temporary outage'); if (kind === 'SEEN') { if (failSeens) throw Error('Seens unavailable'); return { items: [paid] }; } return { items: stored ? [stored] : [] }; },
  createWorldDraft: async payload => { creates++; stored = { ...payload, id: 'new-world', status: 'DRAFT', statusVersion: 1 }; return { publication: stored }; },
  uploadWorldCover: async id => { assert.equal(id, 'new-world'); if (failUpload) throw Error('Cover interrupted'); stored = { ...stored, coverMedia: { secureUrl: 'https://test/cover.jpg' } }; return data(); },
  updateWorldDraft: async (id, version, payload) => { assert.equal(id, 'new-world'); stored = { ...stored, ...payload, statusVersion: version + 1 }; return { publication: stored }; },
  getWorldManagement: async id => { assert.equal(id, 'new-world'); return data(); },
  getWorldPricing: async () => { throw Error('Pricing temporarily unavailable'); },
  updateWorldManagement: async (id, values) => { assert.equal(id, 'new-world'); stored = { ...stored, ...values }; return data(); },
  includeWorldSeen: async (id, seenId) => { assert.equal(id, 'new-world'); assert.equal(seenId, paid.id); stored.included = [paid]; return data(); },
};
const native = Object.fromEntries(['View', 'Text', 'Image', 'Pressable', 'ScrollView', 'ActivityIndicator', 'TextInput', 'Switch', 'RefreshControl'].map(name => [name, name]));
Object.assign(native, {
  StyleSheet: { create: value => value, absoluteFill: {} }, Platform: { OS: 'ios' }, Alert: { alert() {} },
  BackHandler: { addEventListener: () => ({ remove() {} }) }, Share: { share: async () => {} }, Linking: {},
  Modal: function Modal({ visible = true, onDismiss, children }) { const previous = React.useRef(visible); React.useEffect(() => { if (previous.current && !visible) onDismiss?.(); previous.current = visible; }, [visible, onDismiss]); return visible ? React.createElement('Modal', null, children) : null; },
});
const modules = {
  react: React, 'react/jsx-runtime': require('react/jsx-runtime'), 'react-native': native,
  'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 24, bottom: 20, left: 0, right: 0 }) },
  '@expo/vector-icons': { Feather: 'Feather', Ionicons: 'Ionicons' },
  'expo-image-picker': { requestMediaLibraryPermissionsAsync: async () => ({ granted: true }), UIImagePickerPreferredAssetRepresentationMode: { Compatible: 'compatible' }, launchImageLibraryAsync: async () => ({ canceled: false, assets: [{ uri: 'file:///cover.jpg', width: 960, height: 764, type: 'image', mimeType: 'image/jpeg' }] }) },
  'react-native-svg': { __esModule: true, default: 'Svg', Circle: 'Circle', Defs: 'Defs', Ellipse: 'Ellipse', RadialGradient: 'RadialGradient', Stop: 'Stop' },
  'expo-audio': { RecordingPresets: { HIGH_QUALITY: {} }, useAudioRecorder: () => ({}), useAudioRecorderState: () => ({}) },
  '../services/api': { api, resolveMediaUrl: value => value, WEB_BASE_URL: 'https://test' }, './api': { api },
  '../theme': { colors: { text: '#FFF', blue: '#9CCBFF' } },
  '../components/CoinIcon': { COIN_IMAGE: 1, CoinIcon: 'Coin' },
  '../components/BottomNav': { BottomNav: 'BottomNav' },
  '../components/ScreenState': { ScreenState: ({ title, onPress }) => React.createElement('Pressable', { accessibilityLabel: title, onPress }, title) },
  '../components/WorldCoverEditor': {
    WorldCoverPreview: () => null,
    WorldCoverEditor: ({ selection, onSave }) => React.createElement('Pressable', { accessibilityLabel: 'Use test cover', onPress: () => onSave({ ...selection, crop: { x: 0, y: 0, width: 1, height: 1 } }) }),
  },
};
const noComponent = new Proxy({}, { get: (_, name) => name === '__esModule' ? true : () => null });
function compile(file) {
  const js = ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const exports = {}; new Function('require', 'exports', js)(key => modules[key] || noComponent, exports); return exports;
}
modules['../services/worldCreationFlow'] = compile('../src/services/worldCreationFlow.ts');
const { WorldFlowScreen } = compile('../src/screens/WorldFlowScreen.tsx');
const reset = () => { stored = null; creates = 0; failList = false; failSeens = false; failUpload = false; navigation = []; closed = 0; createSeen = 0; };
const render = () => React.createElement(WorldFlowScreen, { session: { accessToken: 'new-user', user: { id: 'new-user', name: 'New creator' } }, onClose: () => { closed++; }, onNavigate: tab => navigation.push(tab), onCreatePaidSeen: () => { createSeen++; }, onDirectAccess() {} });
const text = node => node.findAllByType('Text').flatMap(item => item.children).filter(value => typeof value === 'string').join(' ');
const control = (renderer, name) => renderer.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel === name || node.findAllByType('Text').some(item => item.children.join('').trim() === name));
const press = async (renderer, name) => { const button = control(renderer, name); assert.ok(button, `Missing ${name}`); await act(async () => { await button.props.onPress(); }); };

test('first Continue opens the World, settings save, Seens attach, and normal navigation remains available', async () => {
  reset(); let renderer;
  try {
    await act(async () => { renderer = TestRenderer.create(render()); });
    const input = placeholder => renderer.root.findAllByType('TextInput').find(node => node.props.placeholder === placeholder);
    await act(async () => { input('World name').props.onChangeText('My first World'); input('What members step inside for').props.onChangeText('Behind the scenes'); });
    await press(renderer, 'Choose World cover image or video'); await press(renderer, 'Use test cover');
    await press(renderer, 'Continue');
    assert.equal(creates, 1); assert.ok(renderer.root.findByType('BottomNav'));
    assert.ok(renderer.root.findAllByType('Text').some(node => node.children.includes('My first World')));
    await press(renderer, 'More World actions'); await press(renderer, 'Edit');
    await act(async () => renderer.root.findAllByType('TextInput').find(node => node.props.accessibilityLabel === 'World name').props.onChangeText('Edited World'));
    await press(renderer, 'Save'); assert.equal(stored.title, 'Edited World');
    await press(renderer, 'Add a Seen'); await press(renderer, 'New paid Seen'); assert.equal(createSeen, 1);
    const paidControl = renderer.root.findAllByType('Pressable').find(node => text(node).includes('Paid fixture'));
    assert.ok(paidControl); await act(async () => paidControl.props.onPress()); assert.equal(stored.included[0].id, paid.id);
    await press(renderer, 'Done');
    for (const tab of ['seen', 'discover', 'wall', 'messages', 'profile']) await act(async () => renderer.root.findByType('BottomNav').props.onSelect(tab));
    assert.deepEqual(navigation, ['seen', 'discover', 'wall', 'messages', 'profile']);
    await act(async () => renderer.unmount());
    await act(async () => { renderer = TestRenderer.create(render()); });
    assert.equal(creates, 1); assert.ok(renderer.root.findByType('BottomNav'));
    assert.ok(renderer.root.findAllByType('Text').some(node => node.children.includes('Edited World')));
  } finally { if (renderer) await act(async () => renderer.unmount()); }
});
test('initial failures can retry, and optional Seens or pricing outages do not block navigation', async () => {
  reset(); failList = true; let renderer;
  try {
    await act(async () => { renderer = TestRenderer.create(render()); });
    assert.ok(control(renderer, 'World could not load'));
    stored = { id: 'new-world', title: 'Saved World', status: 'DRAFT' }; failList = false; failSeens = true;
    await press(renderer, 'World could not load');
    assert.ok(renderer.root.findAllByType('Text').some(node => node.children.includes('Saved World')));
    await act(async () => renderer.root.findByType('BottomNav').props.onSelect('profile'));
    assert.deepEqual(navigation, ['profile']);
  } finally { if (renderer) await act(async () => renderer.unmount()); }
});

test('Continue recovers from a failed cover upload without creating another World', async () => {
  reset(); failUpload = true; let renderer;
  try {
    await act(async () => { renderer = TestRenderer.create(render()); });
    await act(async () => {
      renderer.root.findAllByType('TextInput').find(node => node.props.placeholder === 'World name').props.onChangeText('Retry World');
      renderer.root.findAllByType('TextInput').find(node => node.props.placeholder === 'What members step inside for').props.onChangeText('A draft');
    });
    await press(renderer, 'Choose World cover image or video'); await press(renderer, 'Use test cover');
    await press(renderer, 'Continue');
    assert.equal(creates, 1); assert.ok(control(renderer, 'Continue'));
    assert.ok(renderer.root.findAllByType('Text').some(node => node.children.join('').includes('Cover interrupted')));
    failUpload = false;
    await press(renderer, 'Continue');
    assert.equal(creates, 1); assert.ok(renderer.root.findByType('BottomNav'));
  } finally { if (renderer) await act(async () => renderer.unmount()); }
});

test('Save draft for later returns to the normal app without requiring a cover', async () => {
  reset(); let renderer;
  try {
    await act(async () => { renderer = TestRenderer.create(render()); });
    await press(renderer, 'Save draft for later');
    assert.equal(creates, 1); assert.equal(closed, 1);
    assert.equal(stored.status, 'DRAFT');
  } finally { if (renderer) await act(async () => renderer.unmount()); }
});
