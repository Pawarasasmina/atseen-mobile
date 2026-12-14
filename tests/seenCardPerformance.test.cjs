const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

function compile(file, mockRequire) {
  const exports = {};
  const source = fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('require', 'exports', compiled)(mockRequire, exports);
  return exports;
}
function harness(getSeen = async () => ({ publication: {} })) {
  let screenActive = true;
  const listeners = new Map();
  const native = { ...Object.fromEntries(['View', 'Text', 'Pressable', 'Image', 'ActivityIndicator', 'Modal'].map(name => [name, name])),
    StyleSheet: { create: x => x, absoluteFill: {} },
    DeviceEventEmitter: { addListener(name, fn) { const group = listeners.get(name) || new Set(); group.add(fn); listeners.set(name, group); return { remove: () => group.delete(fn) }; }, emit(name, payload) { for (const fn of listeners.get(name) || []) fn(payload); } },
    ScrollView: React.forwardRef((props, ref) => { React.useImperativeHandle(ref, () => ({ scrollTo() {} })); return React.createElement('Pager', props, props.children); }),
  };
  const presentation = compile('utils/seenPresentation.ts', require);
  const mocks = {
    './NativeNavigation': require('./helpers/nativeNavigation.cjs').nativeNavigationStub,
    'react-native': native, '@expo/vector-icons': { Ionicons: 'Icon' }, './SeenEye': { SeenEye: 'Eye' },
    './RetainedTabs': { useScreenActive: () => screenActive }, './FirstTimeHints': { HintAnchor: 'Hint' },
    './useSeenRecommendationTracking': { useSeenRecommendationTracking: () => undefined },
    '../services/api': { api: { getSeen, getSeenEngagement: async () => ({ engagement: {} }), trackContentView() {} }, getCurrentViewerId: () => 'viewer', resolveMediaUrl: uri => uri },
    '../utils/seenPresentation': presentation, '../utils/format': { compact: (x = 0) => String(x), relativeTime: () => '', userName: user => user?.name || 'Creator' },
    '../theme': { colors: {} }, '../utils/seenMenu': { ownsSeen: () => false }, '../utils/seenReactions': { quickSeenReactions: [] },
    '../utils/seenArrowVisibility': { hideSeenArrows() {}, showSeenArrows() {}, seenArrowsVisible: () => false, subscribeSeenArrows: () => () => {} },
    './SeenMedia': { SeenMedia: 'Media', SeenAudio: 'Audio' }, './SeenPoll': { SeenPoll: 'Poll' },
    './EngagementSheet': { EngagementSheet: 'Engagement' }, './ShareSheet': { ShareSheet: 'Share' },
    './SeenInsightsSheet': { SeenInsightsSheet: 'Insights' },
    './SeenReactionPicker': { SeenReactionButton: 'ReactionButton' }, './SeenOptionsSheet': { SeenOptionsSheet: 'Options' }, './UniversalReportSheet': { UniversalReportSheet: 'Report' },
  };
  return { ...compile('components/SeenCard.tsx', id => mocks[id] || require(id)), setScreenActive: value => { screenActive = value; }, emit: native.DeviceEventEmitter.emit };
}
const chapter = i => ({ id: `chapter-${i}`, title: `Chapter ${i}`, order: i, blocks: [{ id: `audio-${i}`, type: 'AUDIO', url: `${i}.m4a` }, { id: `text-${i}`, type: 'TEXT', text: `Body ${i}` }] });
const fullSeen = { id: 'seen', title: 'A long Seen', creator: { id: 'creator', name: 'Creator' }, chapters: Array.from({ length: 12 }, (_, i) => chapter(i + 1)) };

test('feed overview mounts no chapter media or hidden overlays; reader keeps at most three chapter bodies', async () => {
  const { SeenCard, setScreenActive } = harness();
  let tree;
  const props = { item: fullSeen, active: true, accessToken: 'token' };
  await act(async () => { tree = create(React.createElement(SeenCard, props)); });
  const press = label => tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel === label);
  try {
    await act(async () => tree.root.findAllByType('View').find(node => node.props.onLayout).props.onLayout({ nativeEvent: { layout: { width: 360 } } }));
    assert.equal(tree.root.findAllByType('Audio').length, 0);
    for (const name of ['Engagement', 'Share', 'Options', 'Report']) assert.equal(tree.root.findAllByType(name).length, 0);
    await act(async () => tree.root.findByType('Pager').props.onScrollBeginDrag());
    assert.equal(tree.root.findAllByType('Audio').length, 1, 'first chapter is ready when the swipe starts');
    await act(async () => press('Chapter 6').props.onPress());
    assert.equal(tree.root.findAllByType('Audio').length, 3);
    assert.deepEqual(tree.root.findAllByType('Audio').map(node => node.props.uri), ['5.m4a', '6.m4a', '7.m4a']);
    assert.equal(tree.root.findAllByType('Audio').filter(node => node.props.active).length, 1);
    await act(async () => press('Comments, 0').props.onPress());
    assert.equal(tree.root.findByType('Engagement').props.mode, 'comments');
    await act(async () => tree.root.findByType('Engagement').props.onClose());
    assert.equal(tree.root.findByType('Engagement').props.mode, null, 'opened overlays remain mounted for native dismissal');
    setScreenActive(false);
    await act(async () => tree.update(React.createElement(SeenCard, { ...props })));
    assert.equal(tree.root.findAllByType('Audio').length, 0, 'hidden tabs release chapter media');
  } finally { await act(async () => tree.unmount()); }
});

test('summary hydration waits for visibility, deduplicates pending requests and survives engagement updates', async () => {
  const requests = [];
  const { SeenCard, emit } = harness(() => new Promise(resolve => requests.push(resolve)));
  const summary = { id: 'seen', title: 'A long Seen', updatedAt: 'v1' };
  let tree;
  const render = props => React.createElement(SeenCard, { item: summary, active: false, accessToken: 'token', ...props });
  await act(async () => { tree = create(render()); });
  try {
    await act(async () => tree.root.findAllByType('View').find(node => node.props.onLayout).props.onLayout({ nativeEvent: { layout: { width: 360 } } }));
    assert.equal(requests.length, 0);
    await act(async () => tree.update(render({ active: true })));
    assert.equal(requests.length, 1);
    await act(async () => tree.update(render({ active: false })));
    await act(async () => tree.update(render({ active: true, item: { ...summary, engagement: { commentCount: 2 } } })));
    assert.equal(requests.length, 1, 'visibility and engagement changes reuse a pending request');
    await act(async () => requests[0]({ publication: fullSeen }));
    await act(async () => tree.update(render({ active: false })));
    await act(async () => tree.update(render({ active: true, item: { ...summary, engagement: { commentCount: 3 } } })));
    assert.equal(requests.length, 1, 'hydrated chapters survive a return to the card');
    await act(async () => emit('seen:updated', { id: 'seen', title: 'Edited title' }));
    await act(async () => tree.update(render({ active: false })));
    assert.ok(tree.root.findAllByType('Text').some(node => node.props.children === 'Edited title'));
    await act(async () => tree.update(render({ active: true, item: { ...summary, updatedAt: 'v2' } })));
    assert.equal(requests.length, 2, 'a new publication revision is refreshed');
    await act(async () => requests[1]({ publication: fullSeen }));
  } finally { await act(async () => tree.unmount()); }
});
