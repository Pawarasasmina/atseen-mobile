const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

test('new creator dashboard keeps real empty metrics, switches tabs and opens native wallet', async () => {
  const metric = { value: 0, changePercent: null };
  const dashboard = {
    creatorPath: { completed: 0, total: 4 },
    overview: { reach: metric, seenViews: metric, profileVisits: metric, newFollowers: metric, responseRate: { value: null }, earnings: { amount: 0 }, bestPerformers: {}, discoverySources: [], recentActivity: [] },
    audience: { followers: 0, newFollowersThisMonth: 0, newVsReturning: {}, topCities: [], interests: [], enteredWorldThisWeek: 0, mutualConnections: 0 },
    earnings: { thisMonth: 0, residents: { count: 0, monthlyRecurringRevenue: 0 }, bySource: {}, recent: [] },
  };
  const api = Object.fromEntries(['getCreatorDashboard', 'getMonetizationSettings', 'getCreatorGrow', 'getCreatorWeeklyShares'].map(name => [name, () => {}]));
  const native = Object.fromEntries(['Image', 'Modal', 'Pressable', 'RefreshControl', 'ScrollView', 'Text', 'View'].map(name => [name, name]));
  Object.assign(native, { Platform: { OS: 'android' }, StatusBar: {}, StyleSheet: { create: x => x }, AppState: { addEventListener: () => ({ remove() {} }) } });
  const exports = {};
  const source = fs.readFileSync(path.join(__dirname, '../src/components/settings/CreatorDashboardScreen.tsx'), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('require', 'exports', compiled)(id => {
    if (id.endsWith('/NativeNavigation')) return require('./helpers/nativeNavigation.cjs').nativeNavigationStub;
    if (id === 'react-native') return native;
    if (id === 'react-native-safe-area-context') return { SafeAreaView: 'SafeAreaView', useSafeAreaInsets: () => ({ top: 44 }) };
    if (id === '../CoinIcon') return { CoinIcon: 'CoinIcon' };
    if (id === '@expo/vector-icons') return { Feather: 'Icon' };
    if (id === '../../services/api') return { api };
    if (id === './useSettingsResource') return { useSettingsResource: fetcher => ({ data: fetcher === api.getCreatorDashboard ? dashboard : fetcher === api.getMonetizationSettings ? { verified: false, enabled: false } : {}, reload() {}, loading: false }) };
    if (id === '../profile/ProfileWaysToEarn') return { ProfileWaysToEarn: 'WaysToEarn' };
    if (id === './SettingsPrimitives') return { SettingsFeedback: () => null };
    if (id === './CreatorPayoutInfoSheet') return { CreatorPayoutInfoSheet: 'Payouts' };
    if (id === './GrowScreen') return { GrowScreen: 'Grow' };
    return require(id);
  }, exports);
  let tree, wallet = 0, closed = 0;
  await act(async () => { tree = create(React.createElement(exports.CreatorDashboardScreen, { profile: { username: 'new.creator' }, business: false, canGrow: true, onClose: () => closed++, onOpenWallet: () => wallet++, onEditProfile() {}, openWeb() { throw new Error('Unexpected web navigation'); } })); });
  const renderedText = () => tree.root.findAllByType('Text').map(node => React.Children.toArray(node.props.children).filter(value => typeof value === 'string' || typeof value === 'number').join('')).join(' ');
  const clickTab = async label => act(async () => tree.root.findAllByType('Pressable').find(node => node.props.accessibilityRole === 'tab' && node.findByType('Text').props.children === label).props.onPress());
  try {
    assert.equal(tree.root.findAllByType('WaysToEarn').length, 1);
    assert.ok(renderedText().includes('No recent creator activity yet'));
    assert.ok(renderedText().includes('0/4'));
    await clickTab('Audience');
    assert.equal(tree.root.findAllByType('WaysToEarn').length, 0);
    assert.ok(renderedText().includes('Not enough audience data yet'));
    await clickTab('Earnings');
    assert.ok(renderedText().includes('No earnings yet'));
    await clickTab('Overview');
    assert.equal(tree.root.findAllByType('WaysToEarn').length, 1);
    await act(async () => tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel === 'Wallet').props.onPress());
    assert.equal(wallet, 1);
    assert.equal(closed, 1);
  } finally { await act(async () => tree.unmount()); }
});
