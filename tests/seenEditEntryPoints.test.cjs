const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
const { loadNativeNavigation } = require('./helpers/nativeNavigation.cjs');
global.IS_REACT_ACT_ENVIRONMENT = true;
function compile(file, mocks, suffix = '') {
  const exports = {};
  const js = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src', file), 'utf8') + suffix, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('require', 'exports', js)(id => id === 'react' || id === 'react/jsx-runtime' ? require(id) : mocks[id] || new Proxy({}, { get: (_, key) => String(key) }), exports);
  return exports;
}
function harness(platform) {
  const links = [], requests = [], alerts = [];
  const item = { id: 'my-seen', title: 'My published Seen', kind: 'SEEN', status: 'PUBLISHED', statusVersion: 4, creator: { id: 'me', username: 'maya' }, pricing: { mode: 'FREE' }, chapters: [] };
  const native = { ...Object.fromEntries(['Modal', 'View', 'Text', 'Pressable', 'ActivityIndicator', 'Image', 'ScrollView', 'TextInput'].map(name => [name, name])),
    Platform: { OS: platform }, StyleSheet: { create: value => value }, Linking: { openURL: async url => links.push(url) }, Alert: { alert: (...args) => alerts.push(args) },
    DeviceEventEmitter: { addListener: () => ({ remove() {} }), emit() {} },
  };
  const api = { getMyPublication: async (id, token) => { requests.push([id, token]); return { publication: item }; } };
  const mocks = { 'react-native': native, 'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView', useSafeAreaInsets: () => ({ bottom: 12 }) },
    '@expo/vector-icons': { Ionicons: 'Icon', Feather: 'Icon' }, '../theme': { colors: {} },
    '../services/api': { api, resolveMediaUrl: value => value },
    '../utils/seenPresentation': { seenId: value => value.id, orderedChapters: value => value.chapters || [] },
    '../utils/format': { userName: () => 'Maya', compact: String, relativeTime: () => 'now' },
  };
  const editing = compile('services/seenEditing.ts', {});
  const editScreen = compile('screens/SeenEditScreen.tsx', { ...mocks, '../services/seenEditing': editing, '../components/SeenComposer': { SeenComposer: 'SeenComposer' } });
  const navigation = loadNativeNavigation(native, { '../screens/SeenEditScreen': editScreen });
  mocks['./NativeNavigation'] = navigation;
  mocks['../utils/seenMenu'] = compile('utils/seenMenu.ts', {});
  return { native, item, mocks, navigation, links, requests, alerts };
}
const buttonWithText = (tree, label) => tree.root.findAllByType('Pressable').find(node => node.findAllByType('Pressable').length === 1 && node.findAllByType('Text').some(text => text.props.children === label));
function assertNestedEditor(tree) {
  const composer = tree.root.findByType('SeenComposer');
  assert.equal(composer.props.initialPublication.id, 'my-seen');
  const modalAncestors = []; let parent = composer.parent;
  while (parent) { if (parent.type === 'Modal') modalAncestors.push(parent); parent = parent.parent; }
  assert.equal(modalAncestors.length, 2, 'the editor must be presented from inside the active menu modal on iOS');
  return composer;
}
for (const platform of ['ios', 'android']) {
  test(`${platform}: long-press Edit opens the actual native editor on the first tap`, async () => {
    const h = harness(platform); let tree, menu = 0;
    const { SeenLongPressMenu } = compile('components/SeenCard.tsx', h.mocks, '\nexport { SeenLongPressMenu };');
    await act(async () => { tree = create(React.createElement(h.navigation.NativeNavigationSession.Provider, { value: { accessToken: 'token', user: { id: 'me' } } }, React.createElement(SeenLongPressMenu, {
      item: h.item, own: true, visible: true, accessToken: 'token', engagement: {}, onMenu: () => menu++, onClose() {}, onDismiss() {}, onEngagement() {}, onHide() {}, onMoreReactions() {}, onReport() {}, onShare() {},
    }))); });
    try {
      await act(async () => buttonWithText(tree, 'Edit').props.onPress());
      assert.equal(menu, 0, 'Edit must not redirect to another menu');
      const composer = assertNestedEditor(tree);
      assert.deepEqual(h.requests, [['my-seen', 'token']]); assert.deepEqual(h.links, []); assert.deepEqual(h.alerts, []);
      await act(async () => composer.props.onBack());
      assert.equal(tree.root.findAllByType('SeenComposer').length, 0);
      assert.equal(tree.root.findAllByType('Modal').length, 1);
    } finally { await act(async () => tree.unmount()); }
  });
  test(`${platform}: owner options Edit and Change cover open inside their presenting modal`, async () => {
    const h = harness(platform); let tree;
    const { SeenOptionsSheet } = compile('components/SeenOptionsSheet.tsx', h.mocks);
    await act(async () => { tree = create(React.createElement(h.navigation.NativeNavigationSession.Provider, { value: { accessToken: 'token', user: { id: 'me' } } }, React.createElement(SeenOptionsSheet, {
      item: h.item, own: true, visible: true, accessToken: 'token', engagement: {}, onClose() {}, onShare() {}, onChange() {}, onEngagement() {}, onRemoved() {},
    }))); });
    try {
      await act(async () => buttonWithText(tree, 'Edit').props.onPress());
      let composer = assertNestedEditor(tree); assert.equal(composer.props.focusCover, false);
      await act(async () => composer.props.onBack());
      await act(async () => buttonWithText(tree, 'Change cover').props.onPress());
      composer = assertNestedEditor(tree); assert.equal(composer.props.focusCover, true);
      assert.deepEqual(h.links, []); assert.deepEqual(h.alerts, []);
    } finally { await act(async () => tree.unmount()); }
  });
}
