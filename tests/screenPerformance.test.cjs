const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;
function compile(file, mocks = {}, suffix = '') {
  const exports = {};
  const source = fs.readFileSync(path.join(__dirname, '../src', file), 'utf8') + suffix;
  const js = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('require', 'exports', js)(id => id === 'react' || id === 'react/jsx-runtime' ? require(id) : mocks[id] || (id.endsWith('/NativeNavigation') ? require('./helpers/nativeNavigation.cjs').nativeNavigationStub : null) || new Proxy({}, { get: (_, key) => key === '__esModule' ? true : String(key) }), exports);
  return exports;
}
const native = { ...Object.fromEntries(['View', 'Text', 'Pressable', 'Image', 'Modal', 'ScrollView', 'TextInput', 'RefreshControl', 'ActivityIndicator', 'KeyboardAvoidingView', 'Switch'].map(name => [name, name])),
  Platform: { OS: 'android' }, StyleSheet: { create: x => x, absoluteFill: {} },
};
const { DeferredMount } = compile('components/DeferredMount.tsx');
const { useVisibleItemIds } = compile('components/useVisibleItemIds.ts');

test('visibility callbacks stay stable, ignore unchanged rows and clear when changing chats', async () => {
  let result, renders = 0, tree;
  function Harness({ identity }) { renders++; result = useVisibleItemIds(identity, item => item.id); return null; }
  await act(async () => { tree = create(React.createElement(Harness, { identity: 'chat-a' })); });
  try {
    const callback = result.onViewableItemsChanged;
    await act(async () => callback({ viewableItems: [{ item: { id: 'video' } }, { item: { id: 'hidden' }, isViewable: false }] }));
    assert.deepEqual(result.visibleIds, ['video']);
    const before = renders;
    await act(async () => callback({ viewableItems: [{ item: { id: 'video' } }] }));
    const settled = renders;
    await act(async () => callback({ viewableItems: [{ item: { id: 'video' } }] }));
    assert.equal(renders, settled);
    assert.ok(settled <= before + 1, 'unchanged visibility does not keep rerendering');
    await act(async () => tree.update(React.createElement(Harness, { identity: 'chat-b' })));
    assert.deepEqual(result.visibleIds, []);
    assert.equal(result.onViewableItemsChanged, callback);
  } finally { await act(async () => tree.unmount()); }
});

test('Wall media follows feed visibility while profile and detail playback remain available', async () => {
  const { WallPostCard } = compile('components/wall/WallPostCard.tsx', {
    'react-native': native, '../DeferredMount': { DeferredMount },
    '../useSeenRecommendationTracking': { useSeenRecommendationTracking() {} },
    '../../utils/format': { compact: String, relativeTime: () => '', userName: () => 'Creator' },
    '../../theme': { colors: {} }, './WallPresentation': { wallStyles: {}, wallContextLabels: {} },
    '../SeenMedia': { SeenMedia: 'Media', SeenAudio: 'Audio' },
  });
  const props = { post: { id: 'note', text: 'Note', author: { id: 'creator' }, media: [{ id: 'voice', type: 'audio', url: 'voice.m4a' }, { id: 'clip', type: 'video', url: 'video.mp4' }] }, session: { user: { id: 'viewer' } }, onComment() {}, onEdit() {}, onRemove() {}, updatePost() {} };
  let tree;
  await act(async () => { tree = create(React.createElement(WallPostCard, { ...props, active: false })); });
  try {
    assert.equal(tree.root.findByType('Audio').props.active, false);
    assert.equal(tree.root.findByType('Media').props.active, false);
    assert.equal(tree.root.findAllByType('Modal').length, 0, 'closed post menus are not mounted');
    await act(async () => tree.update(React.createElement(WallPostCard, { ...props, active: true })));
    assert.equal(tree.root.findByType('Media').props.active, true);
    await act(async () => tree.update(React.createElement(WallPostCard, props)));
    assert.equal(tree.root.findByType('Audio').props.active, true, 'profile playback remains available without a feed visibility controller');
  } finally { await act(async () => tree.unmount()); }
});

test('message media allocates no offscreen players and releases players when hidden', async () => {
  let active = true, audioAllocations = 0, videoAllocations = 0, releases = 0, plays = 0;
  const player = () => { const [instance] = React.useState(() => ({ pause() {}, play() { plays++; }, seekTo: async () => {}, currentTime: 0, duration: 5 })); React.useEffect(() => () => { releases++; }, []); return instance; };
  const { VoiceBubble, VideoBubble } = compile('screens/MessagesScreen.tsx', {
    'react-native': native, '../components/RetainedTabs': { useScreenActive: () => active },
    '../services/api': { resolveMediaUrl: x => x }, '../theme': { colors: {} },
    'expo-audio': { useAudioPlayer: () => { React.useState(() => { audioAllocations++; }); return player(); }, useAudioPlayerStatus: () => ({ duration: 5, playing: false }) },
    'expo-video': { VideoView: 'Video', useVideoPlayer: () => { React.useState(() => { videoAllocations++; }); return player(); } },
  }, '\nexport { VoiceBubble, VideoBubble };');
  let tree;
  const render = visible => React.createElement(React.Fragment, {}, React.createElement(VoiceBubble, { active: visible, mine: false, audio: { url: 'voice.m4a', duration: 5 } }), React.createElement(VideoBubble, { active: visible, mine: false, video: { url: 'video.mp4', duration: 5 } }));
  await act(async () => { tree = create(render(false)); });
  try {
    assert.equal(audioAllocations + videoAllocations, 0);
    await act(async () => tree.update(render(true)));
    assert.equal(audioAllocations, 1); assert.equal(videoAllocations, 1);
    await act(async () => tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel === 'Play video circle').props.onPress());
    assert.equal(plays, 1);
    active = false;
    await act(async () => tree.update(render(true)));
    assert.equal(releases, 2);
    assert.equal(tree.root.findAllByType('Video').length, 0);
  } finally { await act(async () => tree.unmount()); }
});

test('memoized inbox rows only rerender when their own presence changes', async () => {
  const renders = {};
  const { MessageRow } = compile('screens/MessagesScreen.tsx', {
    'react-native': native, '../theme': { colors: {} },
    '../utils/format': { relativeTime: () => '', userName: person => person?.name || '' },
    '../components/Avatar': { Avatar: ({ user }) => { renders[user.id] = (renders[user.id] || 0) + 1; return null; } },
  }, '\nexport { MessageRow };');
  const a = { id: 'a', participant: { id: 'a', name: 'Anna' } }, b = { id: 'b', participant: { id: 'b', name: 'Ben' } };
  const noop = () => {};
  const render = online => React.createElement(React.Fragment, {}, ...[a, b].map(conversation => React.createElement(MessageRow, { key: conversation.id, conversation, currentUserId: 'me', online: conversation.id === 'a' && online, onMenu: noop, onOpen: noop })));
  let tree;
  await act(async () => { tree = create(render(false)); });
  try {
    await act(async () => tree.update(render(false)));
    assert.deepEqual(renders, { a: 1, b: 1 });
    await act(async () => tree.update(render(true)));
    assert.deepEqual(renders, { a: 2, b: 1 });
  } finally { await act(async () => tree.unmount()); }
});

test('Discover preserves its header and data during visibility changes and still opens profiles', async () => {
  const presentation = compile('utils/discoverPresentation.ts');
  const listNative = { ...native, FlatList: React.forwardRef((props, ref) => { React.useImperativeHandle(ref, () => ({ scrollToOffset() {} })); return React.createElement('List', props, props.ListHeaderComponent, props.data.map(item => React.createElement(React.Fragment, { key: item?.id || 'invite' }, props.renderItem({ item })))); }) };
  const { DiscoverScreen } = compile('screens/DiscoverScreen.tsx', {
    'react-native': listNative, 'react-native-safe-area-context': { SafeAreaView: 'Safe' },
    '../components/RetainedTabs': { useScreenActive: () => true }, '../components/useSeenRecommendationTracking': { useSeenRecommendationTracking() {} },
    '../utils/discoverPresentation': presentation, '../theme': { colors: {} },
    '../services/api': { resolveMediaUrl: x => x, api: { discover: async () => ({ recommendations: [{ id: 'a', name: 'Anna' }, { id: 'b', name: 'Ben' }], following: [{ id: 'followed', name: 'Followed', following: true }] }) } },
  });
  let tree;
  await act(async () => { tree = create(React.createElement(DiscoverScreen, { session: { user: { id: 'me' }, accessToken: 'token' }, onNavigate() {} })); });
  try {
    const before = tree.root.findByType('List').props;
    await act(async () => before.onViewableItemsChanged({ viewableItems: [{ item: before.data[0] }] }));
    const after = tree.root.findByType('List').props;
    assert.equal(after.data, before.data);
    assert.equal(after.ListHeaderComponent, before.ListHeaderComponent);
    await act(async () => tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel === 'Followed, open profile').props.onPress());
    assert.equal(tree.root.findByType('PublicProfileScreen').props.person.id, 'followed');
    await act(async () => tree.root.findByType('PublicProfileScreen').props.onClose());
    assert.ok(tree.root.findByType('List'));
  } finally { await act(async () => tree.unmount()); }
});
