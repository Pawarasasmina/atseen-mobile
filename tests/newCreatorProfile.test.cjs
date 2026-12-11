const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;
const compile = file => ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/', file), 'utf8'), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;

test('fresh Creator account renders all profile tools even when legacy profile flags are false', async () => {
  const util = {};
  new Function('exports', compile('utils/professionalAccount.ts'))(util);
  const calls = [];
  const api = new Proxy({}, { get: (_target, name) => async () => {
    calls.push(name);
    if (name === 'getUnifiedMe') return { profile: { username: 'new.creator', role: 'fan', profileAccountType: 'personal', profileType: 'personal', isCreator: false }, viewerCapabilities: { isOwner: true, canEditProfile: true, canAccessStudio: false }, seens: [], planets: [], wallPosts: [] };
    if (name === 'getAccountSettings') return { account: { profileAccountType: 'creator', profileCategory: 'Coach' } };
    return {};
  } });
  const native = Object.fromEntries(['ActivityIndicator', 'FlatList', 'Image', 'Modal', 'Pressable', 'RefreshControl', 'ScrollView', 'Text', 'View'].map(name => [name, name]));
  Object.assign(native, { StyleSheet: { create: x => x }, useWindowDimensions: () => ({ width: 390 }), AppState: { addEventListener: () => ({ remove() {} }) }, DeviceEventEmitter: { addListener: () => ({ remove() {} }) } });
  const exports = {};
  new Function('require', 'exports', compile('screens/ProfileScreen.tsx'))(id => {
    if (id === 'react-native') return native;
    if (id === 'react-native-safe-area-context') return { SafeAreaView: 'SafeAreaView', useSafeAreaInsets: () => ({ left: 0, right: 0 }) };
    if (id === '@expo/vector-icons') return { Feather: 'Icon', Ionicons: 'Icon' };
    if (id === '../services/api') return { api, resolveMediaUrl: x => x, WEB_BASE_URL: 'https://example.test' };
    if (id === '../utils/professionalAccount') return util;
    if (id === '../utils/creatorPreview') return { creatorPreviewSession: { read: () => false } };
    if (id === '../components/FirstTimeHints') return { useFirstTimeHintsBlocked() {} };
    if (id === '../components/ProfileContentSection') return { ProfileContentSection: ({ listHeader, ...props }) => React.createElement('ProfileContentSection', props, listHeader) };
    if (id === '../components/profile/ProfileContentSection') return { ProfileContentSection: ({ listHeader, ...props }) => React.createElement('ProfileContentSection', props, listHeader) };
    if (id === '../components/RetainedTabs') return { useScreenVisible: () => true };
    if (id === '../utils/profileAvatar') return { profileAvatarWorld: () => null };
    if (id === '../utils/ownProfile') return { profileGiftPreviews: () => [], profileStatusText: () => 'At seen', visibleProfileSeen: () => [] };
    if (id === '../utils/format') return { compact: String };
    if (id === '../theme') return { colors: {} };
    if (id === 'react' || id === 'react/jsx-runtime') return require(id);
    return new Proxy({}, { get: (_target, name) => name === 'recordId' ? item => item.id : String(name) });
  }, exports);
  let tree;
  await act(async () => { tree = create(React.createElement(exports.ProfileScreen, { session: { accessToken: 'token', user: { id: 'new', profileType: 'creator' } }, onNavigate() {}, onCreate() {}, onDirectAccess() {}, onLogout() {} })); });
  try {
    assert.equal(tree.root.findAllByType('WorldCreationEntry').length, 1);
    assert.equal(tree.root.findAllByType('ProfileWaysToEarn').length, 1);
    assert.ok(tree.root.findAllByType('Pressable').some(node => node.props.accessibilityLabel === 'Direct Access inbox'));
    const content = tree.root.findByType('ProfileContentSection');
    assert.equal(content.props.dreamSection.props.children[0].type, 'OwnerDreamSection');
    assert.ok(calls.includes('getDream'));
    assert.ok(calls.includes('listDirectAccessWindows'));
    await act(async () => tree.root.findByType('ProfileStarter').props.onSeen());
    assert.equal(tree.root.findByType('SeenCreateFlow').props.initialMode, null);
    await act(async () => tree.root.findByType('SeenCreateFlow').props.onClose());
    assert.equal(tree.root.findAllByType('SeenCreateFlow').length, 0);
    await act(async () => tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel === 'Professional dashboard').props.onPress());
    assert.equal(tree.root.findAllByType('CreatorDashboardScreen').length, 1);
    await act(async () => tree.root.findByType('WorldCreationEntry').props.onPress());
    assert.equal(tree.root.findByType('ProfileWaysToEarn').props.requestedPitch, 'world');
  } finally { await act(async () => tree.unmount()); }
});
