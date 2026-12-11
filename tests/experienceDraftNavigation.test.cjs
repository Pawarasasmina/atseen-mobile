const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

test('Experience navigation loads the tapped draft, and failed loads cannot become a blank new draft', async () => {
  const calls = []; let fail = false;
  const native = {
    ...Object.fromEntries(['View', 'Text', 'TextInput', 'Pressable', 'ActivityIndicator', 'KeyboardAvoidingView', 'ScrollView', 'Image', 'Modal'].map(name => [name, name])),
    StyleSheet: { create: x => x }, Platform: { OS: 'android' },
    BackHandler: { addEventListener: () => ({ remove() {} }) }, Alert: { alert() {} },
  };
  const api = {
    getMyPublication: async (id, token) => { calls.push([id, token]); if (fail) throw new Error('Draft could not load'); return { publication: { id, kind: 'EXPERIENCE', status: 'DRAFT', title: 'The selected draft', chapters: [] } }; },
    listMyExperienceDrafts: async () => { throw new Error('Must not choose the first draft'); },
  };
  const exports = {};
  const js = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/screens/CreateExperienceScreen.tsx'), 'utf8'), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new Function('require', 'exports', js)(id => {
    if (id === 'react' || id === 'react/jsx-runtime') return require(id);
    if (id === 'react-native') return native;
    if (id === 'react-native-safe-area-context') return { SafeAreaView: 'SafeAreaView', useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) };
    if (id === '../services/api') return { api, resolveMediaUrl: value => value };
    if (id === 'expo-audio') return { RecordingPresets: { HIGH_QUALITY: {} }, useAudioRecorder: () => ({}), useAudioRecorderState: () => ({ isRecording: false, durationMillis: 0 }), useAudioPlayer: () => ({}), useAudioPlayerStatus: () => ({ playing: false }) };
    if (id === 'expo-video') return { useVideoPlayer: () => ({}), VideoView: 'VideoView' };
    if (id === '../theme') return { colors: {} };
    return new Proxy({}, { get: (_, name) => String(name) });
  }, exports);
  const props = { initialDraftId: 'second-draft', session: { accessToken: 'token' }, onClose() {}, onPublished() {} };
  let tree;
  await act(async () => { tree = create(React.createElement(exports.CreateExperienceScreen, props)); });
  try {
    assert.deepEqual(calls, [['second-draft', 'token']]);
    assert.ok(tree.root.findAllByType('TextInput').some(node => node.props.value === 'The selected draft'));
  } finally { await act(async () => tree.unmount()); }
  fail = true;
  await act(async () => { tree = create(React.createElement(exports.CreateExperienceScreen, props)); });
  try {
    assert.equal(tree.root.findAllByType('TextInput').length, 0);
    assert.ok(tree.root.findAllByType('Text').some(node => node.props.children === 'Draft could not load'));
    fail = false;
    await act(async () => tree.root.findAllByType('Pressable').find(node => node.findAllByType('Text').some(text => text.props.children === 'Retry')).props.onPress());
    assert.ok(tree.root.findAllByType('TextInput').some(node => node.props.value === 'The selected draft'));
  } finally { await act(async () => tree.unmount()); }
});
