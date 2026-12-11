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
  const compiled = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('require', 'exports', compiled)(id => mocks[id] || (id.endsWith('/NativeNavigation') ? require('./helpers/nativeNavigation.cjs').nativeNavigationStub : null) || require(id), exports);
  return exports;
}
const cube = compile('utils/storyCube.ts');
test('swipes commit by distance or velocity and stay within the available users', () => {
  assert.equal(cube.storySwipeTarget(1, 3, 400, -120, 0), 2);
  assert.equal(cube.storySwipeTarget(1, 3, 400, 120, 0), 0);
  assert.equal(cube.storySwipeTarget(1, 3, 400, -30, -.8), 2);
  assert.equal(cube.storySwipeTarget(1, 3, 400, -10, -.8), 1);
  assert.equal(cube.storySwipeTarget(1, 3, 400, -35, 0), 1);
  assert.equal(cube.storySwipeTarget(0, 3, 400, 200, .8), 0);
  assert.equal(cube.storySwipeTarget(2, 3, 400, -200, -.8), 2);
});
test('rotating faces share their cube edge throughout the transition', () => {
  const width = 400;
  for (const progress of [.25, .5, .75]) {
    const edge = (offset, side) => {
      const angle = offset * Math.PI / 2, translation = width / 2 * Math.tan(offset * Math.PI / 4);
      return [translation * (1 + Math.cos(angle)) + side * width / 2 * Math.cos(angle), -translation * Math.sin(angle) - side * width / 2 * Math.sin(angle)];
    };
    const outgoingRight = edge(-progress, 1), incomingLeft = edge(1 - progress, -1);
    outgoingRight.forEach((coordinate, index) => assert.ok(Math.abs(coordinate - incomingLeft[index]) < .00001));
  }
  assert.equal(cube.cubeTranslations(width)[4], 0);
});

function harness(reduced = false) {
  const animations = [];
  class Value { constructor(value) { this.value = value; } setValue(value) { this.value = value; } stopAnimation() {} interpolate() { return 0; } }
  const native = { View: 'View', StyleSheet: { create: value => value, absoluteFill: {} }, useWindowDimensions: () => ({ width: 400, height: 800 }),
    AccessibilityInfo: { isReduceMotionEnabled: async () => reduced, addEventListener: () => ({ remove() {} }) },
    Easing: { out: x => x, cubic: 0 }, PanResponder: { create: handlers => ({ panHandlers: handlers }) },
    Animated: { Value, View: 'AnimatedView', subtract: () => ({ interpolate: () => 0 }), timing: (value, config) => ({ start: callback => { animations.push(config); value.setValue(config.toValue); callback({ finished: true }); } }) },
  };
  return { ...compile('components/StoryCubePager.tsx', { 'react-native': native, '../utils/storyCube': cube }), animations };
}
test('automatic advances, reverse navigation and swipe cancellation use the same pager', async () => {
  const { StoryCubePager, animations } = harness();
  let tree, ended = 0;
  await act(async () => { tree = create(React.createElement(StoryCubePager, { count: 3, initialIndex: 1, onEnd: () => ended++, renderPage: page => React.createElement('Page', page) })); });
  const active = () => tree.root.findAllByType('Page').find(page => page.props.active);
  const gesture = () => tree.root.findByType('View').props;
  try {
    assert.equal(active().props.index, 1);
    assert.equal(tree.root.findAllByType('Page').filter(page => !page.props.active).length, 2);
    await act(async () => active().props.next());
    assert.equal(active().props.index, 2);
    assert.equal(animations[0].useNativeDriver, true);
    await act(async () => active().props.previous());
    assert.equal(active().props.index, 1);
    assert.equal(active().props.direction, -1);
    assert.equal(gesture().onMoveShouldSetPanResponder({}, { dx: 30, dy: 40 }), false);
    assert.equal(gesture().onMoveShouldSetPanResponder({}, { dx: -30, dy: 2 }), true);
    await act(async () => gesture().onPanResponderGrant());
    assert.equal(active(), undefined);
    await act(async () => gesture().onPanResponderRelease({}, { dx: -35, vx: 0 }));
    assert.equal(active().props.index, 1);
    await act(async () => { active().props.onInteractionChange(true); active().props.next(); });
    assert.equal(active().props.index, 1);
    await act(async () => { active().props.onInteractionChange(false); active().props.next(); });
    await act(async () => active().props.next());
    assert.equal(ended, 1);
  } finally { await act(async () => tree.unmount()); }
});
test('Reduce Motion switches users without a 3D animation', async () => {
  const { StoryCubePager, animations } = harness(true);
  let tree;
  await act(async () => { tree = create(React.createElement(StoryCubePager, { count: 2, initialIndex: 0, onEnd() {}, renderPage: page => React.createElement('Page', page) })); });
  try {
    await act(async () => tree.root.findAllByType('Page').find(page => page.props.active).props.next());
    assert.equal(tree.root.findAllByType('Page').find(page => page.props.active).props.index, 1);
    assert.equal(animations.length, 0);
  } finally { await act(async () => tree.unmount()); }
});

test('preloaded stories stay unviewed and backward entry opens only the last story', async () => {
  const viewed = [], notifications = [];
  const native = {
    ...Object.fromEntries(['View', 'Image', 'Modal', 'Pressable', 'Text', 'TextInput', 'KeyboardAvoidingView', 'ActivityIndicator'].map(name => [name, name])),
    StyleSheet: { create: x => x, absoluteFill: {} }, Platform: { OS: 'ios' }, Keyboard: { dismiss() {} },
    AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) },
  };
  const { PersonStories } = compile('components/DiscoverStories.tsx', {
    'react-native': native, 'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 44, bottom: 34, left: 0, right: 0 }) },
    '@expo/vector-icons': { Feather: 'Icon' }, 'expo-video': { VideoView: 'Video' }, 'expo-linear-gradient': { LinearGradient: 'Gradient' },
    './StoryCubePager': { StoryCubePager: 'Cube' }, './StoryReactionButton': { StoryReactionButton: 'Reaction' },
    '../screens/WallNoteScreen': { WallNoteScreen: 'WallNote' }, './Avatar': { Avatar: 'Avatar' },
    './StoryEditorOverlays': { StoryEditorOverlays: 'Overlays', StorySticker: 'Sticker' }, './StoryActions': { StoryActions: 'Actions' },
    '../utils/sharedNoteStory': { sharedNoteId: () => null }, '../utils/memberTicket': { ticketStoryRoute: () => null },
    '../utils/growShare': { growStoryRoute: () => null }, '../theme': { colors: {} }, '../utils/format': { relativeTime: () => '' },
    '../utils/discoverPresentation': compile('utils/discoverPresentation.ts'),
    '../services/api': { api: { markStoryViewed: async id => { viewed.push(id); } }, resolveMediaUrl: x => x },
  }, '\nexport { PersonStories };');
  const props = { people: [{ id: 'user', name: 'Creator', stories: [{ id: 'first', mediaUrl: 'first.jpg' }, { id: 'last', mediaUrl: 'last.jpg' }] }], initialPersonIndex: 0,
    session: { accessToken: 'token', user: { id: 'viewer' } }, onClose() {}, onProfile() {}, onViewed: id => notifications.push(id),
    active: false, direction: 1, nextPerson() {}, previousPerson() {}, onInteractionChange() {}, closeRequest: { current() {} },
  };
  let tree;
  await act(async () => { tree = create(React.createElement(PersonStories, props)); });
  try {
    assert.deepEqual(viewed, []);
    await act(async () => tree.update(React.createElement(PersonStories, { ...props, active: true, direction: -1 })));
    assert.deepEqual(viewed, ['last']);
    assert.deepEqual(notifications, ['last']);
    assert.equal(tree.root.findByType('Image').props.source.uri, 'last.jpg');
  } finally { await act(async () => tree.unmount()); }
});
