const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const ts = require('typescript'), React = require('react'), { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;
const text = node => node.children.map(child => typeof child === 'string' ? child : text(child)).join('');
test('activity tabs, filters, cumulative pages, native destinations and stale requests', async () => {
  const calls = [], source = fs.readFileSync(path.join(__dirname, '../src/components/SeenActivitySheet.tsx'), 'utf8');
  let late;
  const api = {
    getWallet: async () => ({ wallet: { balance: 290, starsPerUsd: 10 } }),
    getSeenActivity: async (_token, direction, filter, page) => {
      calls.push([direction, filter, page]);
      if (filter === 'mentions') return new Promise(resolve => { late = resolve; });
      return { items: Array.from({ length: page }, (_, i) => ({ id: `${direction}-${i}`, direction, filter, title: `${direction} item ${i}`, target: { id: 'seen-1', type: 'SEEN' }, route: '/seen/seen-1' })), pageInfo: { hasMore: page < 2 } };
    },
    getActivityLedger: async () => ({ items: [], pagination: { pages: 1 } }),
  };
  const native = { StyleSheet: { create: value => value }, Platform: { OS: 'ios' }, StatusBar: {}, AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) } };
  for (const name of ['View', 'Text', 'Image', 'ActivityIndicator', 'RefreshControl', 'Pressable']) native[name] = name;
  native.Modal = ({ children, visible = true }) => visible ? React.createElement('Modal', {}, children) : null;
  native.FlatList = React.forwardRef(({ data, renderItem, ListHeaderComponent, ListEmptyComponent, ListFooterComponent }, ref) => {
    React.useImperativeHandle(ref, () => ({ scrollToOffset() {} }));
    return React.createElement('List', {}, ListHeaderComponent, data.length ? data.map((item, index) => React.createElement(React.Fragment, { key: item.id || item }, renderItem({ item, index }))) : ListEmptyComponent, ListFooterComponent);
  });
  const stub = name => ({ children }) => React.createElement(name, {}, children);
  const module = { exports: {} };
  const requireMock = id => {
    if (id === 'react' || id === 'react/jsx-runtime') return require(id);
    if (id.endsWith('/NativeNavigation')) return require('./helpers/nativeNavigation.cjs').nativeNavigationStub;
    if (id === 'react-native') return native;
    if (id === 'react-native-safe-area-context') return { SafeAreaView: 'SafeAreaView', useSafeAreaInsets: () => ({ top: 44, bottom: 20 }) };
    if (id === '@expo/vector-icons') return { Feather: 'Icon' };
    if (id === 'expo-secure-store') return { getItemAsync: async () => null };
    if (id.endsWith('/api')) return { api, resolveMediaUrl: value => value, WEB_BASE_URL: 'http://example.test' };
    if (id.endsWith('/format')) return { relativeTime: () => 'now' };
    if (id.endsWith('/activityPresentation')) return { mergeActivity: rows => rows, activityAmount: () => '' };
    const names = ['PublicProfileScreen', 'WorldViewerScreen', 'SeenDetailsScreen', 'WallNoteScreen', 'WalletScreen', 'DiscoverStories', 'ConnectionsSheet'];
    return Object.fromEntries(names.map(name => [name, stub(name)]));
  };
  const js = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('require', 'module', 'exports', js)(requireMock, module, module.exports);
  let tree;
  const flush = async () => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); }); };
  const click = async label => { const button = tree.root.findAllByType('Pressable').find(node => text(node) === label); assert.ok(button, label); await act(async () => button.props.onPress()); await flush(); };
  try {
    await act(async () => { tree = create(React.createElement(module.exports.SeenActivitySheet, { session: { user: { id: 'me' }, accessToken: 'token' }, visible: true, onClose() {} })); });
    await flush();
    assert.deepEqual(calls.at(-1), ['received', 'all', 1]);
    await click('Load more');
    assert.deepEqual(calls.at(-1), ['received', 'all', 2]);
    assert.equal(tree.root.findAllByType('Text').filter(node => text(node) === 'received item 0').length, 2); // outer Text and one nested span, not duplicated rows
    await click('Sent');
    assert.deepEqual(calls.at(-1), ['sent', 'all', 1]);
    assert.ok(tree.root.findAllByType('Pressable').some(node => text(node) === 'Purchases'));
    await click('Mentions');
    await click('Support');
    await act(async () => late({ items: [{ id: 'stale', title: 'stale mention' }] }));
    assert.ok(!text(tree.root).includes('stale mention'));
    const row = tree.root.findAllByType('Pressable').find(node => text(node).includes('sent item 0') && node.props.onPress);
    await act(async () => row.props.onPress());
    assert.equal(tree.root.findAllByType('SeenDetailsScreen').length, 1);
  } finally { if (tree) await act(async () => tree.unmount()); }
});
