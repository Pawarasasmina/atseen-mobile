const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

test('profile Wall freshness actions use backend permissions and preserve post updates', async () => {
  const calls = [], updated = [];
  const api = { wallPostAction: async (...args) => { calls.push(args); return { post: { id: 'note', text: 'Updated' } }; } };
  const exports = {};
  const source = fs.readFileSync(path.join(__dirname, '../src/components/wall/WallPostCard.tsx'), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('require', 'exports', compiled)(id => {
    if (id === '../DeferredMount') return { DeferredMount: ({ open, children }) => open ? children : null };
    if (id === '../SeenEye') return { SeenEye: 'Icon' };
    if (id === '../useSeenRecommendationTracking') return { useSeenRecommendationTracking: () => undefined };
    if (id === 'react-native') return { ...Object.fromEntries(['Modal', 'Pressable', 'ScrollView', 'Text', 'View'].map(name => [name, name])), Modal: ({ visible = true, children }) => visible ? React.createElement('Modal', {}, children) : null, Alert: { alert() { throw new Error('Unexpected action failure'); } } };
    if (id === '../../services/api') return { api };
    if (id === '../../utils/format') return { compact: String, relativeTime: () => '15d', userName: user => user?.name || 'You' };
    if (id === '../../theme') return { colors: {} };
    if (id === './WallPresentation') return { wallStyles: {}, wallContextLabels: {} };
    if (id === '@expo/vector-icons') return { Ionicons: 'Icon' };
    if (id === '../Avatar') return { Avatar: 'Avatar' };
    if (id === '../SeenMedia') return { SeenAudio: 'Audio', SeenMedia: 'Media' };
    if (id === '../WallEngagement') return { WallEngagement: 'Engagement' };
    if (id === '../UniversalReportSheet') return { UniversalReportSheet: () => null };
    return require(id);
  }, exports);
  let tree;
  const props = { ownerProfile: true, post: { id: 'note', text: 'Available', author: { id: 'me' }, canResolve: true, canBump: true, needsExpiryPrompt: true }, session: { user: { id: 'me' } }, updatePost: post => updated.push(post), onComment() {}, onRemove() {}, onEdit() {} };
  const button = label => tree.root.findAllByType('Pressable').find(node => node.findAllByType('Text').some(text => text.props.children === label));
  await act(async () => { tree = create(React.createElement(exports.WallPostCard, props)); });
  try {
    await act(async () => button('Yes, bump').props.onPress());
    await act(async () => button('Close').props.onPress());
    assert.deepEqual(calls, [['note', 'bump', {}], ['note', 'resolution', { solved: true }]]);
    assert.equal(updated.length, 2);
    await act(async () => tree.update(React.createElement(exports.WallPostCard, { ...props, post: { ...props.post, needsExpiryPrompt: false } })));
    assert.ok(button('Mark as solved'));
    await act(async () => tree.update(React.createElement(exports.WallPostCard, { ...props, session: { user: { id: 'visitor' } } })));
    assert.equal(button('Yes, bump'), undefined);
    assert.equal(button('Close'), undefined);
    assert.equal(button('Mark as solved'), undefined);
  } finally { await act(async () => tree.unmount()); }
});
