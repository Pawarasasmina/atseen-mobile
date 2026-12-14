const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

function compile(file, dependencies = {}) {
  const source = fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  new Function('require', 'exports', compiled)(id => dependencies[id] || require(id), exports);
  return exports;
}
const reactions = compile('utils/seenReactions.ts');
const presentation = compile('utils/reactionPresentation.ts', { './seenReactions': reactions });

test('emoji and key APIs share selections and combine variant and legacy counts', () => {
  for (const reaction of reactions.seenReactions) {
    assert.equal(presentation.reactionKey(reaction.icon), reaction.key);
    assert.equal(presentation.reactionEmoji(reaction.key), reaction.icon);
  }
  const next = presentation.emojiEngagement({ viewerReaction: '👁︎', reactionCount: 9, reactionBreakdown: { '👁︎': 2, '👁️': 3, phone: 1, '🔥': 2, insightful: 1 } });
  assert.equal(next.viewerReaction, 'SEE_YOU');
  assert.deepEqual(next.reactionBreakdown, { SEE_YOU: 6, FIRE: 3 });
  assert.equal(next.reactionCount, 9);
  assert.equal(presentation.emojiEngagement({ viewerReaction: null }).viewerReaction, '');
});

test('every shared reaction is accepted by existing story, photo/message, and Wall APIs', async context => {
  const backend = ['../../OnlyMe-backend', '../../backend'].map(folder => path.resolve(__dirname, folder))
    .find(folder => fs.existsSync(path.join(folder, 'src/constants/reactionSet.js')));
  if (!backend) { context.skip('The shared backend checkout is not available.'); return; }
  const moduleUrl = file => require('node:url').pathToFileURL(path.join(backend, 'src/constants', file)).href;
  const { isGlobalReaction } = await import(moduleUrl('reactionSet.js'));
  const { isStoryReaction } = await import(moduleUrl('storyReactions.js'));
  const { POST_REACTIONS } = await import(moduleUrl('postConstants.js'));
  for (const reaction of reactions.seenReactions) {
    assert.ok(isGlobalReaction(reaction.icon), reaction.key);
    assert.ok(isStoryReaction(reaction.icon), reaction.key);
    assert.ok(POST_REACTIONS.includes(reaction.key.toLowerCase()), reaction.key);
  }
  assert.equal(presentation.emojiEngagement({ viewerReaction: '🔥' }).reactionCount, undefined);
  assert.deepEqual(presentation.emojiEngagement({ viewerReaction: '🔥' }).topReactions, ['FIRE']);
});

const value = () => ({ interpolate: () => 0, setValue() {} });
const native = {
  ...Object.fromEntries(['ActivityIndicator', 'Pressable', 'Text', 'View'].map(name => [name, name])),
  Modal: ({ visible, children }) => visible ? React.createElement('Modal', {}, children) : null,
  Animated: { Value: function () { return value(); }, View: 'AnimatedView', timing: () => ({ start() {} }) },
  Easing: { out: x => x, cubic: 0 }, StyleSheet: { create: x => x, absoluteFill: {} },
  useWindowDimensions: () => ({ width: 390, height: 844 }),
};
const { SeenReactionPicker } = compile('components/SeenReactionPicker.tsx', {
  'react-native': native, 'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 44, bottom: 34 }) },
  '@expo/vector-icons': { Ionicons: 'Icon' }, 'react-native-svg': { __esModule: true, default: 'Svg', Circle: 'Circle', Path: 'Path' },
  '../services/api': { api: {} }, '../theme': { colors: {} }, '../utils/format': { compact: String },
  '../utils/seenReactions': reactions,
});

test('shared quick tray expands, preserves counts, removes selections and switches reactions', async () => {
  const calls = [], updates = [];
  let closed = 0, tree;
  const engagement = { viewerReaction: 'LOVE', reactionCount: 4, reactionBreakdown: { LOVE: 3, FIRE: 1 } };
  const transport = { load: async () => engagement, choose: async (key, remove) => { calls.push([key, remove]); return { ...engagement, viewerReaction: remove ? null : key }; } };
  const props = { id: 'photo', accessToken: '', visible: true, initialMode: 'quick', engagement, transport, onUpdate: next => updates.push(next), onClose: () => closed++ };
  await act(async () => { tree = create(React.createElement(SeenReactionPicker, props)); });
  const button = label => tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel === label);
  try {
    assert.equal(tree.root.findAllByType('Pressable').filter(node => node.props.accessibilityLabel?.startsWith('React:') || node.props.accessibilityLabel?.startsWith('Remove')).length, 6);
    await act(async () => button('More reactions').props.onPress());
    assert.ok(button('Remove Love, 3 reactions'));
    await act(async () => button('Remove Love, 3 reactions').props.onPress());
    assert.deepEqual(calls[0], ['LOVE', true]);
    assert.equal(closed, 1);
    await act(async () => button('React: Fire, 1 reactions').props.onPress());
    assert.deepEqual(calls[1], ['FIRE', false]);
    assert.equal(updates.at(-1).viewerReaction, 'FIRE');
  } finally { await act(async () => tree.unmount()); }
});

test('failed saves keep the shared picker open and allow retry', async () => {
  let attempts = 0, closed = 0, tree;
  const engagement = { viewerReaction: null };
  const props = { id: 'comment', accessToken: '', visible: true, initialMode: 'quick', engagement, onUpdate() {}, onClose: () => closed++, transport: {
    load: async () => engagement, choose: async () => { if (++attempts === 1) throw Error('Connection lost'); return { viewerReaction: 'LOVE' }; },
  } };
  await act(async () => { tree = create(React.createElement(SeenReactionPicker, props)); });
  const love = () => tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel === 'React: Love');
  try {
    await act(async () => love().props.onPress());
    assert.equal(closed, 0);
    assert.ok(tree.root.findAllByType('Text').some(node => node.props.children === 'Connection lost'));
    await act(async () => love().props.onPress());
    assert.equal(attempts, 2);
    assert.equal(closed, 1);
  } finally { await act(async () => tree.unmount()); }
});

test('holding the story heart opens reactions without also sending a heart; selection replaces the icon', async () => {
  const { StoryHeart } = compile('components/StoryHeart.tsx', {
    'react-native': { ...native, AccessibilityInfo: { isReduceMotionEnabled: async () => true, addEventListener: () => ({ remove() {} }) }, Animated: { ...native.Animated, Value: function () { return { ...value(), stopAnimation() {} }; } } },
    '@expo/vector-icons': { Feather: 'Feather' }, './SeenReactionPicker': { ReactionIcon: 'ReactionIcon' },
    '../utils/reactionPresentation': presentation, '../utils/seenReactions': reactions,
  });
  let taps = 0, holds = 0, tree;
  const props = { reaction: null, burst: 0, disabled: false, onPress: () => taps++, onLongPress: () => holds++ };
  await act(async () => { tree = create(React.createElement(StoryHeart, props)); });
  try {
    assert.equal(tree.root.findByType('Feather').props.name, 'heart');
    const button = () => tree.root.findByType('Pressable');
    await act(async () => { button().props.onPressIn(); button().props.onLongPress(); button().props.onPress(); });
    assert.equal(holds, 1);
    assert.equal(taps, 0);
    await act(async () => { button().props.onPressIn(); button().props.onPress(); });
    assert.equal(taps, 1);
    await act(async () => tree.update(React.createElement(StoryHeart, { ...props, reaction: '😂' })));
    assert.equal(tree.root.findByType('ReactionIcon').props.reaction.key, 'LAUGH');
    assert.equal(tree.root.findAllByType('Feather').length, 0);
  } finally { await act(async () => tree.unmount()); }
});

test('story tray anchors above its heart and pauses stories until dismissed', async () => {
  const { StoryReactionButton } = compile('components/StoryReactionButton.tsx', {
    'react-native': { View: 'View', Alert: { alert() { assert.fail('Unexpected error'); } } },
    './StoryHeart': { StoryHeart: 'StoryHeart' }, './EmojiReactionButton': { EmojiReactionPicker: 'EmojiPicker' },
  });
  const openChanges = [], saved = [];
  let tree;
  await act(async () => { tree = create(React.createElement(StoryReactionButton, {
    id: 'story', reaction: null, disabled: false, onOpenChange: open => openChanges.push(open),
    choose: async emoji => { saved.push(emoji); return { viewerReaction: emoji }; },
  }), { createNodeMock: () => ({ measureInWindow: callback => callback(300, 740, 34, 40) }) }); });
  try {
    await act(async () => tree.root.findByType('StoryHeart').props.onLongPress());
    let picker = tree.root.findByType('EmojiPicker');
    assert.equal(picker.props.visible, true);
    assert.deepEqual(picker.props.anchor, { x: 300, y: 740, width: 34, height: 40 });
    assert.deepEqual(saved, []);
    await act(async () => picker.props.choose('😂'));
    assert.deepEqual(saved, ['😂']);
    assert.equal(tree.root.findByType('StoryHeart').props.burst, 1);
    await act(async () => tree.root.findByType('EmojiPicker').props.onClose());
    assert.deepEqual(openChanges, [true, false]);
    assert.equal(tree.root.findByType('EmojiPicker').props.visible, false);
  } finally { await act(async () => tree.unmount()); }
});
