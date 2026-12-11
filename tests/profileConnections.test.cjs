const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const React = require('react'), { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

function harness(api) {
  const native = { Platform: { OS: 'android' }, StyleSheet: { create: x => x } };
  for (const name of ['ActivityIndicator', 'View', 'Text', 'Modal', 'KeyboardAvoidingView', 'SafeAreaView', 'Pressable', 'TextInput', 'RefreshControl']) native[name] = name;
  native.FlatList = props => React.createElement('List', props, props.data.length ? props.data.map(item => React.createElement(React.Fragment, { key: props.keyExtractor(item) }, props.renderItem({ item }))) : props.ListEmptyComponent, props.ListFooterComponent);
  const source = fs.readFileSync(path.join(__dirname, '../src/components/profile/ProfileConnectionsScreen.tsx'), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', js)(id => {
    if (id === 'react' || id === 'react/jsx-runtime') return require(id);
    if (id === 'react-native') return native;
    if (id === 'react-native-safe-area-context') return { SafeAreaView: 'SafeAreaView' };
    if (id === '@expo/vector-icons') return { Feather: 'Icon', Ionicons: 'Icon' };
    if (id.endsWith('/api')) return { api, getCurrentViewerId: () => 'self' };
    if (id.endsWith('/format')) return { compact: String, relativeTime: value => value ? '2m' : '', userName: user => user.name || user.displayName || user.username };
    if (id.endsWith('/Avatar')) return { Avatar: 'Avatar' };
    if (id.endsWith('/SeenEye')) return { SeenEye: 'Eye' };
    throw new Error(`Unexpected import ${id}`);
  }, mod, mod.exports);
  return mod.exports.ProfileConnectionsScreen;
}
const alice = { id: 'alice', username: 'alice', name: 'Alice', bio: 'Lifestyle & Travel', following: false };
const bob = { id: 'bob', username: 'bob', name: 'Bob', following: true };
const result = (accounts, total = accounts.length, hasMore = false, page = 1) => ({ accounts, pagination: { page, total, hasMore, limit: 30 } });
const byLabel = (tree, label) => tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel === label);
const tab = (tree, label) => tree.root.findAllByType('Pressable').find(node => node.props.accessibilityRole === 'tab' && node.props.accessibilityLabel === label);
const text = node => node.children.map(child => typeof child === 'string' ? child : text(child)).join('');

test('owner connections: tabs, counts, search, native profile open, guarded follow and paginated deduplication', async () => {
  let finishFollow, follows = 0, opened, changed = 0, bobFollowing = true;
  const Screen = harness({
    getProfileConnections: async (kind, page = 1) => kind === 'followers' ? result(page === 1 ? [alice, bob, { id: 'self', username: 'me', isSelf: true }] : [alice, { id: 'charlie', username: 'charlie' }], 4, page === 1, page) : result(kind === 'following' && bobFollowing ? [bob] : []),
    toggleFollow: () => { follows++; return new Promise(resolve => { finishFollow = result => { bobFollowing = result.relationship.active; resolve(result); }; }); },
  });
  let tree;
  try {
    await act(async () => { tree = create(React.createElement(Screen, { type: 'followers', isOwn: true, onClose() {}, onOpen: user => { opened = user; }, onChanged: () => changed++ })); });
    assert.ok(text(tree.root).includes('You'));
    assert.ok(text(tab(tree, 'Followers')).includes('4'));
    assert.equal(byLabel(tree, 'Follow @me'), undefined);
    await act(async () => tree.root.findByType('TextInput').props.onChangeText('travel'));
    assert.equal(tree.root.findByType('List').props.data.length, 1);
    await act(async () => byLabel(tree, 'Open @alice profile').props.onPress());
    assert.equal(opened.username, 'alice');
    await act(async () => { byLabel(tree, 'Follow @alice').props.onPress(); byLabel(tree, 'Follow @alice').props.onPress(); });
    assert.equal(follows, 1, 'duplicate presses cannot toggle the relationship twice');
    await act(async () => finishFollow({ relationship: { active: true } }));
    assert.ok(byLabel(tree, 'Unfollow @alice'));
    assert.equal(changed, 1);
    await act(async () => tree.root.findByType('TextInput').props.onChangeText(''));
    await act(async () => tree.root.findByType('List').props.onEndReached());
    assert.equal(tree.root.findByType('List').props.data.length, 4, 'page overlap does not duplicate accounts');
    await act(async () => tab(tree, 'Following').props.onPress());
    assert.equal(tree.root.findByType('List').props.data.length, 1);
    assert.ok(byLabel(tree, 'Unfollow @bob'));
    await act(async () => byLabel(tree, 'Unfollow @bob').props.onPress());
    await act(async () => finishFollow({ relationship: { active: false } }));
    assert.equal(tree.root.findByType('List').props.data.length, 0, 'unfollow removes the owner following row');
  } finally { if (tree) await act(async () => tree.unmount()); }
});

test('own Seen by uses real signals, groups dates and supports See back with failure recovery', async () => {
  const targets = []; let fail = true, viewerLimit;
  const Screen = harness({
    getProfileConnections: async () => result([], 12),
    getOwnViewers: async (_token, limit) => { viewerLimit = limit; return { signals: [
      { actor: alice, createdAt: new Date().toISOString() },
      { actor: bob, createdAt: '2020-01-01T00:00:00Z' },
    ] }; },
    getSentOrbitSignals: async () => ({ signals: [{ targetUserId: 'bob' }] }),
    sendSeeYouSignal: async id => { targets.push(id); if (fail) throw new Error('Signal unavailable'); },
  });
  let tree;
  try {
    await act(async () => { tree = create(React.createElement(Screen, { type: 'seen-by', isOwn: true, onClose() {}, onOpen() {} })); });
    assert.equal(viewerLimit, 100);
    assert.ok(text(tree.root).includes('TODAY'));
    assert.ok(text(tree.root).includes('EARLIER'));
    assert.equal(byLabel(tree, 'See back @bob'), undefined, 'a sent signal is mutual');
    await act(async () => byLabel(tree, 'See back @alice').props.onPress());
    assert.ok(text(tree.root).includes('Signal unavailable'));
    assert.ok(byLabel(tree, 'See back @alice'), 'failed signal stays retryable');
    fail = false;
    await act(async () => byLabel(tree, 'See back @alice').props.onPress());
    assert.equal(byLabel(tree, 'See back @alice'), undefined);
    assert.deepEqual(targets, ['alice', 'alice']);
  } finally { if (tree) await act(async () => tree.unmount()); }
});

test('public connections use public APIs and ignore stale results after switching tabs', async () => {
  let late, reads = 0; const usernames = [];
  const Screen = harness({
    getPublicProfileConnections: async (username, kind) => {
      usernames.push(username);
      if (kind === 'followers' && ++reads === 2) return new Promise(resolve => { late = resolve; });
      return result(kind === 'following' ? [bob] : [alice]);
    },
  });
  let tree;
  try {
    await act(async () => { tree = create(React.createElement(Screen, { type: 'followers', username: 'creator', displayName: 'Creator Name', isOwn: false, onClose() {}, onOpen() {} })); });
    await act(async () => tab(tree, 'Following').props.onPress());
    assert.ok(byLabel(tree, 'Open @bob profile'));
    await act(async () => late(result([alice])));
    assert.equal(byLabel(tree, 'Open @alice profile'), undefined, 'old followers request cannot overwrite Following');
    assert.ok(usernames.every(name => name === 'creator'));
    await act(async () => tab(tree, 'Seen by').props.onPress());
    assert.ok(byLabel(tree, 'Follow @alice'), 'public Seen by matches the web connection behavior');
    assert.equal(byLabel(tree, 'See back @alice'), undefined);
  } finally { if (tree) await act(async () => tree.unmount()); }
});
