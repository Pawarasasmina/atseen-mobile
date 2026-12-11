const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { act, create } = require('react-test-renderer');
const { loadNativeNavigation } = require('./helpers/nativeNavigation.cjs');
global.IS_REACT_ACT_ENVIRONMENT = true;

function harness() {
  const links = [], alerts = [], events = [];
  const navigation = loadNativeNavigation({
    Modal: 'Modal', Pressable: 'Pressable', Text: 'Text', View: 'View',
    Linking: { openURL: async url => links.push(url) }, Alert: { alert: (...args) => alerts.push(args) },
    DeviceEventEmitter: { emit: event => events.push(event) },
  });
  return { ...navigation, links, alerts, events };
}

test('app routes resolve by origin, preserve IDs and queries, and never treat an external URL as internal', () => {
  const { nativeRouteFor: route } = harness();
  const base = 'https://example.test';
  for (const value of ['/world/abc', `${base}/world/abc?from=profile`, '/fan/world/abc']) {
    assert.equal(route(value, base).type, 'world'); assert.equal(route(value, base).id, 'abc');
  }
  assert.equal(route('/profile/zoe%2Emiller?sendGift=1', base).id, 'zoe.miller');
  assert.equal(route('/profile/seen', base).type, 'official');
  assert.equal(route('https://atseen-frontend.vercel.app/world/production-world', base).id, 'production-world');
  assert.equal(route('/wall?post=123', base).id, '123');
  assert.equal(route('/settings?verification=bank', base).type, 'verification');
  assert.equal(route('/studio/experiences/draft2/edit', base).id, 'draft2');
  assert.equal(route('/studio/worlds/world2/edit', base).id, 'world2');
  for (const value of ['https://elsewhere.test/world/abc', '//elsewhere.test/profile/zoe', 'mailto:hello@atseen.com']) assert.equal(route(value, base), null);
  assert.equal(route('/profile/%zz', base).type, 'unavailable');
});

test('internal taps present native destinations, keep a back stack, and never launch the website', async () => {
  const nav = harness(); let handler, tree;
  const session = { accessToken: 'token', user: { id: 'me', username: 'maya' } };
  function Harness() { handler = nav.useNativeNavigation(); return handler.nativeDestination; }
  await act(async () => { tree = create(React.createElement(nav.NativeNavigationSession.Provider, { value: session }, React.createElement(Harness))); });
  try {
    const destinations = [
      ['/studio/seens/seen1/edit?focus=cover', 'SeenEditScreen', 'focusCover', true],
      ['/stories/story1?reshare=1', 'StoryRouteScreen', 'reshare', true],
      ['/invite/code1', 'InvitationScreen', 'code', 'code1'],
      ['/saved/books', 'SavedScreen', 'initialCategory', 'books'],
      ['/places/place1', 'SavedEntityScreen', 'type', 'place'],
      ['/books/book1', 'SavedEntityScreen', 'type', 'book'],
      ['/world/abc', 'WorldViewerScreen', 'id', 'abc'],
      ['/profile/zoe', 'PublicProfileScreen', 'person', { username: 'zoe' }],
      ['/profile/zoe?sendGift=1', 'PublicProfileScreen', 'initialGiftOpen', true],
      ['/profile', 'ProfileScreen'], ['/studio', 'CreatorDashboardScreen'],
      ['/discover', 'DiscoverScreen'], ['/wall?compose=note', 'WallScreen', 'createIntent', 'note'],
      ['/messages?tab=direct', 'MessagesScreen', 'initialTab', 'direct'],
      ['/wallet', 'WalletScreen'], ['/wallet/ledger', 'WalletScreen'], ['/grow', 'GrowScreen'],
      ['/settings/monetization', 'SettingsScreen', 'initialPanel', 'monetization'],
      ['/settings/support/terms', 'HelpCenterScreen', 'section', 'terms'],
      ['/settings/support/help', 'HelpCenterScreen', 'section', 'help'],
      ['/settings?verification=bank', 'VerificationFlowSheet'],
      ['/seen/s1', 'SeenDetailsScreen', 'initialSeen', { id: 's1', kind: 'SEEN' }],
      ['/wall?post=p1', 'SearchNoteScreen'], ['/profile/seen', 'OfficialSeenScreen'],
      ['/studio/experiences/d2/edit', 'CreateExperienceScreen', 'initialDraftId', 'd2'],
      ['/studio/worlds/w2/edit', 'WorldFlowScreen', 'initialWorldId', 'w2'],
      ['/saved', 'SavedScreen'], ['/invitations', 'YourThingsSheet', 'initialView', 'friends'],
      ['/create/seen?type=paid', 'SeenCreateFlow', 'initialMode', 'ONE_TIME'],
    ];
    for (const [url, component, prop, expected] of destinations) {
      await act(async () => handler.openAppLink(url));
      const node = tree.root.findByType(component);
      if (prop) assert.deepEqual(node.props[prop], expected);
    }
    assert.deepEqual(nav.links, []);
    assert.deepEqual(nav.alerts, []);
    await act(async () => tree.root.findByType('SeenCreateFlow').props.onClose());
    assert.equal(tree.root.findByType('YourThingsSheet').props.initialView, 'friends');
    assert.ok(nav.events.includes('profile:refresh'));
    await act(async () => handler.openAppLink('/world/back-test'));
    const world = tree.root.findByType('WorldViewerScreen'); let back = 0;
    world.props.closeRequest.current = () => back++;
    await act(async () => tree.root.findByType('Modal').props.onRequestClose());
    assert.equal(back, 1);
    await act(async () => world.props.onClose());
    assert.equal(tree.root.findAllByType('WorldViewerScreen').length, 0);
  } finally { await act(async () => tree.unmount()); }
});

test('missing mobile features explain the limitation; external websites still open normally', async () => {
  const nav = harness(); let handler, tree;
  function Harness() { handler = nav.useNativeNavigation(); return handler.nativeDestination; }
  await act(async () => { tree = create(React.createElement(nav.NativeNavigationSession.Provider, { value: { accessToken: 'token', user: {} } }, React.createElement(Harness))); });
  try {
    for (const url of ['/unknown']) await act(async () => handler.openAppLink(url));
    assert.equal(nav.alerts.length, 1); assert.deepEqual(nav.links, []); assert.equal(tree.toJSON(), null);
    await act(async () => handler.openAppLink('https://external.test/page'));
    assert.deepEqual(nav.links, ['https://external.test/page']);
  } finally { await act(async () => tree.unmount()); }
});
