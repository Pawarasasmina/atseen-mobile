const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

test('scroll visibility only renders changed Seen rows and preserves row actions', async () => {
  const renders = {}, items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  let listRenders = 0;
  const native = { StyleSheet: { create: value => value }, BackHandler: {} };
  for (const name of ['View', 'Text', 'Pressable', 'ActivityIndicator', 'RefreshControl']) native[name] = name;
  native.FlatList = React.forwardRef((props, ref) => {
    listRenders++;
    React.useImperativeHandle(ref, () => ({ scrollToOffset() {} }));
    return React.createElement('List', props, props.data.map(item => React.createElement(React.Fragment, { key: item.id }, props.renderItem({ item }))));
  });
  const mockRequire = id => {
    if (id === 'react' || id === 'react/jsx-runtime') return require(id);
    if (id === 'react-native') return native;
    if (id === 'react-native-safe-area-context') return { SafeAreaView: 'SafeAreaView' };
    if (id === '@expo/vector-icons') return { Feather: 'Icon', Ionicons: 'Icon' };
    if (id.endsWith('/RetainedTabs')) return { useScreenActive: () => true };
    if (id.endsWith('/FirstTimeHints')) return { useFirstTimeHintsBlocked() {} };
    if (id.endsWith('/theme')) return { colors: {} };
    if (id.endsWith('/api')) return { api: { listSeens: async () => ({ items, pagination: { hasMore: false } }) } };
    if (id.endsWith('/seenPresentation')) return { seenId: item => item.id };
    if (id.endsWith('/seenArrowVisibility')) return { hideSeenArrows() {} };
    if (id.endsWith('/SeenCard')) return { SeenCard: props => {
      renders[props.item.id] = (renders[props.item.id] || 0) + 1;
      return React.createElement('Card', props);
    } };
    return new Proxy({}, { get: (_, name) => name });
  };
  const source = fs.readFileSync(path.join(__dirname, '../src/screens/SeenScreen.tsx'), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', js)(mockRequire, mod, mod.exports);
  let tree;
  try {
    await act(async () => { tree = create(React.createElement(mod.exports.SeenScreen, {
      session: { accessToken: 'token', user: { id: 'viewer' } }, onCreate() {}, onLogout() {}, onNavigate() {},
    })); });
    assert.deepEqual(renders, { a: 1, b: 1, c: 1 });
    const visible = ids => tree.root.findByType('List').props.onViewableItemsChanged({ viewableItems: ids.map(id => ({ item: { id }, isViewable: true })) });
    await act(async () => visible(['a']));
    assert.deepEqual(renders, { a: 2, b: 1, c: 1 });
    const before = listRenders;
    await act(async () => visible(['a']));
    assert.equal(listRenders, before, 'duplicate visibility does not update the list');
    await act(async () => visible(['b']));
    assert.deepEqual(renders, { a: 3, b: 2, c: 1 });
    const card = id => tree.root.findAllByType('Card').find(node => node.props.item.id === id);
    await act(async () => card('b').props.onEngagementChange('b', { viewCount: 7 }));
    assert.equal(card('b').props.item.engagement.viewCount, 7);
    assert.equal(renders.c, 1, 'engagement updates leave unrelated cards alone');
    await act(async () => card('a').props.onHidden('a'));
    assert.equal(card('a'), undefined);
    const creator = { id: 'creator-b', username: 'creator-b' };
    await act(async () => card('b').props.onProfile(creator));
    assert.equal(tree.root.findByType('PublicProfileScreen').props.person, creator);
    await act(async () => tree.root.findByType('PublicProfileScreen').props.onClose());
    assert.ok(card('b'), 'closing the creator profile returns to the feed');
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});
