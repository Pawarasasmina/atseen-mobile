import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const compile = source => ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const load = source => import(`data:text/javascript;base64,${Buffer.from(compile(source)).toString('base64')}`);
const { api, setAccessTokenProvider, setSessionUpdater } = await load(await readFile(new URL('../src/services/api.ts', import.meta.url), 'utf8'));
const { subscriptionSummary, subscriptionRowDetail } = await load(await readFile(new URL('../src/utils/settingsPresentation.ts', import.meta.url), 'utf8'));

test('subscription rows distinguish renewal from retained access after cancellation', () => {
  const item = { status: 'ACTIVE', autoRenew: true, currentPeriodEnd: '2026-12-11T12:00:00Z', starsPerPeriod: 290 };
  assert.equal(subscriptionRowDetail(item), 'Renews Dec 11 · 290 coins');
  assert.equal(subscriptionRowDetail({ ...item, status: 'CANCEL_AT_PERIOD_END', autoRenew: false }), 'Ends Dec 11');
  assert.equal(subscriptionRowDetail({ ...item, cancelAtPeriodEnd: true }), 'Ends Dec 11');
  assert.equal(subscriptionRowDetail({ ...item, currentPeriodEnd: 'invalid', cancelAtPeriodEnd: true }), 'Ends Date unavailable');
  assert.equal(subscriptionSummary([{ ...item, cancelAtPeriodEnd: true }], Date.parse('2026-12-08T12:00:00Z')), '1 active subscription');
});

async function withRequests(action) {
  const original = globalThis.fetch;
  const calls = [];
  setAccessTokenProvider(() => 'settings-owner');
  globalThis.fetch = async (url, options) => {
    const path = new URL(url).pathname.replace(/^\/api/, '');
    calls.push({ path, options, payload: options.body ? JSON.parse(options.body) : null });
    return Response.json({ data: path === '/auth/me' ? { user: { id: 'owner', read_receipts: false } } : { privacySettings: { readReceipts: false, messageAudience: 'following', showFollowers: false }, showMemberNumber: false, account: { profileAccountType: 'business', profileCategory: 'Shop' } } });
  };
  try { await action(calls); }
  finally { globalThis.fetch = original; setAccessTokenProvider(null); setSessionUpdater(null); }
}

test('activity and read receipt switches save independently and refresh the authenticated user', async () => {
  const original = globalThis.fetch;
  const privacySettings = { activityStatus: true, readReceipts: true, messageAudience: 'following' };
  const writes = [];
  let refreshed;
  setAccessTokenProvider(() => 'privacy-owner');
  setSessionUpdater(session => { refreshed = session.user; });
  globalThis.fetch = async (url, options) => {
    if (new URL(url).pathname.endsWith('/auth/me')) return Response.json({ data: { user: { id: 'privacy-owner', activity_status: privacySettings.activityStatus, read_receipts: privacySettings.readReceipts } } });
    assert.equal(options.method, 'PATCH');
    assert.equal(options.headers.Authorization, 'Bearer privacy-owner');
    const body = JSON.parse(options.body);
    writes.push(body);
    Object.assign(privacySettings, body.privacySettings);
    return Response.json({ data: { privacySettings } });
  };
  try {
    const off = await api.updatePrivacy({ activityStatus: false });
    assert.equal(off.privacySettings.activityStatus, false);
    assert.equal(off.privacySettings.readReceipts, true);
    assert.equal(refreshed.activity_status, false);
    await api.updatePrivacy({ readReceipts: false });
    assert.equal(refreshed.read_receipts, false);
    await api.updatePrivacy({ activityStatus: true });
    await api.updatePrivacy({ readReceipts: true });
    assert.deepEqual(writes, [
      { privacySettings: { activityStatus: false } }, { privacySettings: { readReceipts: false } },
      { privacySettings: { activityStatus: true } }, { privacySettings: { readReceipts: true } },
    ]);
    assert.equal(privacySettings.messageAudience, 'following');
  } finally { globalThis.fetch = original; setAccessTokenProvider(null); setSessionUpdater(null); }
});

test('blocked accounts list and unblock use the shared authenticated settings endpoints', async () => {
  const original = globalThis.fetch;
  const calls = [];
  const person = { id: 'blocked/id', displayName: 'Blocked creator', username: 'creator', profilePhoto: '/avatar.jpg' };
  let blocked = true;
  setAccessTokenProvider(() => 'block-owner');
  globalThis.fetch = async (url, options) => {
    calls.push({ path: new URL(url).pathname, method: options.method || 'GET', auth: options.headers.Authorization });
    if (options.method === 'DELETE') { blocked = false; return Response.json({ data: { unblocked: true, blockedUserId: person.id } }); }
    return Response.json({ data: { items: blocked ? [person] : [] } });
  };
  try {
    assert.deepEqual((await api.getSettingsAccounts('blocked')).items, [person]);
    await api.removeSettingsAccount('blocked', person.id);
    assert.deepEqual((await api.getSettingsAccounts('blocked')).items, []);
    assert.deepEqual(calls, [
      { path: '/api/settings/blocked-accounts', method: 'GET', auth: 'Bearer block-owner' },
      { path: '/api/settings/blocked-accounts/blocked%2Fid', method: 'DELETE', auth: 'Bearer block-owner' },
      { path: '/api/settings/blocked-accounts', method: 'GET', auth: 'Bearer block-owner' },
    ]);
    globalThis.fetch = async () => Response.json({ message: 'Unable to unblock this account' }, { status: 503 });
    await assert.rejects(api.removeSettingsAccount('blocked', person.id), /Unable to unblock this account/);
    await assert.rejects(api.getSettingsAccounts('blocked'), /Unable to unblock this account/);
  } finally { globalThis.fetch = original; setAccessTokenProvider(null); }
});

test('muted accounts preserve all server scopes and unmute users and groups through settings', async () => {
  const original = globalThis.fetch;
  const calls = [];
  let items = [
    { id: 'creator/id', displayName: 'Creator', username: 'creator', profilePhoto: '/avatar.jpg', muteTypes: ['posts', 'stories', 'messages'] },
    { id: 'group-id', displayName: 'World circle', kind: 'group', muteTypes: ['group'] },
  ];
  setAccessTokenProvider(() => 'mute-owner');
  globalThis.fetch = async (url, options) => {
    const path = new URL(url).pathname;
    assert.equal(options.headers.Authorization, 'Bearer mute-owner');
    calls.push([path, options.method || 'GET']);
    if (options.method === 'DELETE') {
      const id = decodeURIComponent(path.split('/').at(-1));
      items = items.filter(item => item.id !== id);
      return Response.json({ data: { mutedUserId: id, unmuted: true } });
    }
    return Response.json({ data: { items } });
  };
  try {
    const data = await api.getSettingsAccounts('muted');
    assert.deepEqual(data.items[0].muteTypes, ['posts', 'stories', 'messages']);
    assert.equal(data.items[1].kind, 'group');
    await api.removeSettingsAccount('muted', 'creator/id');
    assert.equal((await api.getSettingsAccounts('muted')).items[0].id, 'group-id');
    await api.removeSettingsAccount('muted', 'group-id');
    assert.deepEqual((await api.getSettingsAccounts('muted')).items, []);
    assert.ok(calls.some(([path, method]) => path === '/api/settings/muted-accounts/creator%2Fid' && method === 'DELETE'));
    assert.ok(calls.some(([path, method]) => path === '/api/settings/muted-accounts/group-id' && method === 'DELETE'));
    globalThis.fetch = async () => Response.json({ message: 'Unable to unmute this account' }, { status: 503 });
    await assert.rejects(api.removeSettingsAccount('muted', 'group-id'), /Unable to unmute this account/);
    await assert.rejects(api.getSettingsAccounts('muted'), /Unable to unmute this account/);
  } finally { globalThis.fetch = original; setAccessTokenProvider(null); }
});

test('privacy patches preserve granular choices, use top-level member visibility and refresh the mobile session', async () => {
  await withRequests(async calls => {
    let session;
    setSessionUpdater(next => { session = next; });
    const result = await api.updatePrivacy({ messageAudience: 'following' });
    await api.updateMemberNumberVisibility(false);
    const writes = calls.filter(call => call.options.method === 'PATCH');
    assert.deepEqual(writes.map(call => call.payload), [{ privacySettings: { messageAudience: 'following' } }, { showMemberNumber: false }]);
    assert.ok(writes.every(call => call.path === '/settings/privacy'));
    assert.equal(result.privacySettings.readReceipts, false);
    assert.equal(session.user.read_receipts, false);
    assert.equal(session.accessToken, 'settings-owner');
    assert.ok(calls.every(call => call.options.credentials === 'include' && call.options.headers.Authorization === 'Bearer settings-owner'));
  });
});

test('all messaging audiences patch the shared privacy endpoint without replacing other preferences', async () => {
  await withRequests(async calls => {
    await api.updatePrivacy({ messageAudience: 'following' });
    await api.updatePrivacy({ messageAudience: 'no_one' });
    await api.updatePrivacy({ messageAudience: 'everyone' });
    const writes = calls.filter(call => call.options.method === 'PATCH');
    assert.deepEqual(writes.map(call => [call.path, call.payload]), [
      ['/settings/privacy', { privacySettings: { messageAudience: 'following' } }],
      ['/settings/privacy', { privacySettings: { messageAudience: 'no_one' } }],
      ['/settings/privacy', { privacySettings: { messageAudience: 'everyone' } }],
    ]);
    assert.equal(calls.filter(call => call.path === '/auth/me').length, 3);
  });
});

test('public supporters visibility persists in both directions without changing other privacy preferences', async () => {
  const original = globalThis.fetch;
  const settings = { showFollowers: true, readReceipts: false, messageAudience: 'following' };
  const writes = [];
  setAccessTokenProvider(() => 'supporters-owner');
  globalThis.fetch = async (url, options) => {
    assert.equal(options.headers.Authorization, 'Bearer supporters-owner');
    if (new URL(url).pathname.endsWith('/auth/me')) return Response.json({ data: { user: { id: 'supporters-owner' } } });
    assert.equal(new URL(url).pathname, '/api/settings/privacy');
    if (options.method === 'PATCH') {
      const body = JSON.parse(options.body);
      writes.push(body);
      Object.assign(settings, body.privacySettings);
    }
    return Response.json({ data: { privacySettings: settings } });
  };
  try {
    assert.equal((await api.getPrivacy()).privacySettings.showFollowers, true);
    assert.equal((await api.updatePrivacy({ showFollowers: false })).privacySettings.showFollowers, false);
    assert.equal((await api.getPrivacy()).privacySettings.showFollowers, false);
    assert.equal((await api.updatePrivacy({ showFollowers: true })).privacySettings.showFollowers, true);
    assert.deepEqual(writes, [{ privacySettings: { showFollowers: false } }, { privacySettings: { showFollowers: true } }]);
    assert.equal(settings.readReceipts, false);
    assert.equal(settings.messageAudience, 'following');
    globalThis.fetch = async () => Response.json({ message: 'Unable to update public supporters' }, { status: 503 });
    await assert.rejects(api.updatePrivacy({ showFollowers: false }), /Unable to update public supporters/);
  } finally { globalThis.fetch = original; setAccessTokenProvider(null); }
});

test('account switching, ownership checks and deactivation match the existing backend contracts', async () => {
  await withRequests(async calls => {
    await api.updateAccountSettings({ profileAccountType: 'business', profileCategory: 'Shop', confirmSwitch: true, businessContactButtons: ['website'] });
    await api.getAccountOwnership(); await api.deactivateAccount();
    assert.deepEqual(calls[0].payload, { profileAccountType: 'business', profileCategory: 'Shop', confirmSwitch: true, businessContactButtons: ['website'] });
    assert.equal(calls[0].path, '/settings/account');
    assert.deepEqual(calls.filter(call => call.path.startsWith('/auth/account')).map(call => [call.path, call.options.method || 'GET']), [['/auth/account/ownership', 'GET'], ['/auth/account/deactivate', 'POST']]);
  });
});

test('subscription renewal commands use financial endpoints and retain caller idempotency keys', async () => {
  await withRequests(async calls => {
    await api.setMembershipRenewal('world/membership', false, 'stable-cancel-key');
    await api.setMembershipRenewal('world/membership', false, 'stable-cancel-key');
    await api.setMembershipRenewal('world/membership', true, 'stable-resume-key');
    assert.deepEqual(calls.map(call => [call.path, call.options.method, call.payload]), [
      ['/premium-memberships/world%2Fmembership/cancel', 'POST', { idempotencyKey: 'stable-cancel-key' }],
      ['/premium-memberships/world%2Fmembership/cancel', 'POST', { idempotencyKey: 'stable-cancel-key' }],
      ['/premium-memberships/world%2Fmembership/resume', 'POST', { idempotencyKey: 'stable-resume-key' }],
    ]);
  });
});

test('subscription summary ignores expired and refunded entries and finds the next actual renewal', () => {
  const now = Date.parse('2026-12-02T12:00:00Z');
  const item = (status, currentPeriodEnd, autoRenew, starsPerPeriod = 90) => ({ id: status + currentPeriodEnd, status, currentPeriodEnd, autoRenew, starsPerPeriod });
  const canceled = item('CANCEL_AT_PERIOD_END', '2026-12-09T12:00:00Z', false);
  assert.equal(subscriptionSummary([], now), 'No subscriptions');
  assert.equal(subscriptionSummary([item('ACTIVE', '2026-12-01T12:00:00Z', true), item('REFUNDED', '2026-12-09T12:00:00Z', true)], now), 'No subscriptions');
  assert.equal(subscriptionSummary([canceled], now), '1 active subscription');
  assert.match(subscriptionSummary([canceled, item('ACTIVE', '2026-12-07T12:00:00Z', true, 200), item('ACTIVE', '2026-12-05T12:00:00Z', true, 125)], now), /^Renews .*5.* · 125 coins$/);
});

test('language selection saves the shared account preference and refreshes the mobile session', async () => {
  await withRequests(async calls => {
    await api.updateAccountSettings({ preferredLanguage: 'uk' });
    const saved = calls.find(call => call.path === '/settings/account');
    assert.equal(saved.options.method, 'PATCH');
    assert.deepEqual(saved.payload, { preferredLanguage: 'uk' });
    assert.ok(calls.some(call => call.path === '/auth/me'));
  });
});

test('notification changes use the shared backend preferences envelope and preserve other switches', async () => {
  await withRequests(async calls => {
    await api.getNotificationSettings();
    const preferences = { inApp: true, reactions: false, comments: true, followers: true, messages: true, directAccess: true, gifts: true, email: false, marketing: false };
    await api.updateNotificationSettings(preferences);
    assert.deepEqual(calls.map(call => [call.path, call.options.method || 'GET', call.payload]), [
      ['/settings/notifications', 'GET', null],
      ['/settings/notifications', 'PATCH', { notificationPreferences: preferences }],
    ]);
  });
});

test('a rejected privacy write does not refresh or replace the mobile session', async () => {
  const original = globalThis.fetch;
  let sessionCalls = 0, requests = 0;
  setSessionUpdater(() => { sessionCalls++; });
  globalThis.fetch = async () => { requests++; return Response.json({ message: 'Setting could not be saved' }, { status: 503 }); };
  try { await assert.rejects(api.updatePrivacy({ readReceipts: false }), /Setting could not be saved/); assert.equal(sessionCalls, 0); assert.equal(requests, 1); }
  finally { globalThis.fetch = original; setSessionUpdater(null); }
});

test('authenticator setup, confirmation, disabling, and login use existing security contracts', async () => {
  const previous = globalThis.fetch;
  const calls = [];
  setAccessTokenProvider(() => 'owner-token');
  globalThis.fetch = async (url, options) => {
    calls.push({ path: new URL(url).pathname, method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null });
    return Response.json({ data: { enabled: false, secret: 'TESTKEY', uri: 'otpauth://totp/test?secret=TESTKEY', user: { id:'owner' }, accessToken:'access', refreshToken:'refresh' } });
  };
  try {
    await api.getTwoFactorStatus();
    await api.beginTwoFactorSetup();
    await api.confirmTwoFactorSetup('123456');
    await api.disableTwoFactor('password', '654321');
    const session = await api.login(' Owner@Example.com ', 'password', '123456');
    assert.deepEqual(calls.map(call => [call.method, call.path]), [['GET','/api/settings/security/2fa'], ['POST','/api/settings/security/2fa/setup'], ['POST','/api/settings/security/2fa/confirm'], ['DELETE','/api/settings/security/2fa'], ['POST','/api/auth/login']]);
    assert.deepEqual(calls[2].body, { code:'123456' });
    assert.deepEqual(calls[3].body, { currentPassword:'password', code:'654321' });
    assert.deepEqual(calls[4].body, { identifier:'Owner@Example.com', password:'password', twoFactorCode:'123456' });
    assert.equal(session.accessToken, 'access');
    globalThis.fetch = async () => Response.json({ message:'Enter the current six-digit authenticator code', code:'TWO_FACTOR_REQUIRED' }, { status:401 });
    await assert.rejects(api.login('owner@example.com', 'password'), error => error.code === 'TWO_FACTOR_REQUIRED');
  } finally { globalThis.fetch = previous; setAccessTokenProvider(null); }
});
