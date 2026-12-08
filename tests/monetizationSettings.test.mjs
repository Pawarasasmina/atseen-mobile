import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/utils/monetizationPresentation.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const { giftCollections, toggleGiftCollection, monetizationDestination, creatorWorldPath } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
const apiSource = await readFile(new URL('../src/services/api.ts', import.meta.url), 'utf8');
const apiCompiled = ts.transpileModule(apiSource, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const { api, setAccessTokenProvider } = await import(`data:text/javascript;base64,${Buffer.from(apiCompiled).toString('base64')}`);
const gift = (id, category, enabled, sortOrder = 1) => ({ id, name: id, stars: 10, enabled, category: category ? { id: category, name: category, sortOrder } : null });

test('gift preferences use the web collection grouping and category order', () => {
  const gifts = [gift('gold', 'Vault', true, 3), gift('star', 'Everyday', false, 0), gift('heart', 'Everyday', true, 0), gift('old', null, true)];
  const groups = giftCollections(gifts);
  assert.deepEqual(groups.map(group => group.name), ['Everyday', 'Vault']);
  assert.deepEqual(groups[0].gifts.map(item => item.id), ['star', 'heart']);
});

test('toggling a mixed collection enables all its gifts without changing other preferences', () => {
  const gifts = [gift('one', 'A', false), gift('two', 'A', true), gift('three', 'B', false)];
  const enabled = toggleGiftCollection(gifts, 'A');
  assert.deepEqual(enabled.map(item => item.enabled), [true, true, false]);
  assert.deepEqual(toggleGiftCollection(enabled, 'A').map(item => item.enabled), [false, false, false]);
  assert.equal(gifts[0].enabled, false);
});

test('monetization and gift preference requests reuse authenticated web backend contracts', async () => {
  const original = globalThis.fetch, calls = [];
  setAccessTokenProvider(() => 'mobile-owner');
  globalThis.fetch = async (url, options) => {
    calls.push({ path: new URL(url).pathname.replace(/^\/api/, ''), method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null, authorization: options.headers.Authorization });
    return Response.json({ data: { enabled: false, gifts: [] } });
  };
  try {
    await api.getMonetizationSettings();
    const details = { country: 'AE', dateOfBirth: '1998-06-12', acceptTerms: true, termsVersion: 'monetization-v1' };
    await api.updateMonetizationSettings(details);
    await api.getGiftSettings();
    await api.updateGiftSettings(['gift-1', 'gift-2']);
    assert.deepEqual(calls.map(({ path, method, body }) => ({ path, method, body })), [
      { path: '/settings/monetization', method: 'GET', body: null },
      { path: '/settings/monetization', method: 'PUT', body: details },
      { path: '/settings/gifts', method: 'GET', body: null },
      { path: '/settings/gifts', method: 'PUT', body: { enabledGiftIds: ['gift-1', 'gift-2'] } },
    ]);
    assert.ok(calls.every(call => call.authorization === 'Bearer mobile-owner'));
  } finally { globalThis.fetch = original; setAccessTokenProvider(null); }
});

const eligible = { enabled: true, accountType: 'creator', sellerReady: true, verified: true, hasDateOfBirth: true, country: 'AE', eligibility: { age: true, country: true, terms: true, standing: true }, policy: { enabled: true } };
test('all monetization rows resolve to their corresponding pages for eligible creators', () => {
  for (const row of ['gifts', 'dream', 'directAccess', 'paidSeens', 'world', 'payouts', 'verification', 'holds', 'accountType']) assert.equal(monetizationDestination(row, eligible), row);
  assert.equal(monetizationDestination('offers', eligible), 'accountType');
});
test('earning routes preserve the web account type, eligibility and seller prerequisites', () => {
  const personal = { ...eligible, accountType: 'personal', enabled: false };
  assert.equal(monetizationDestination('world', personal), 'accountType');
  assert.equal(monetizationDestination('directAccess', personal), 'accountType');
  assert.equal(monetizationDestination('gifts', { ...eligible, enabled: false, hasDateOfBirth: false }), 'eligibility');
  assert.equal(monetizationDestination('dream', { ...eligible, enabled: false, verified: false }), 'verification');
  assert.equal(monetizationDestination('paidSeens', { ...eligible, sellerReady: false }), 'verification');
  for (const row of ['payouts', 'verification', 'holds']) assert.equal(monetizationDestination(row, personal), row);
});
test('World opens the existing World, resumes a draft, or starts creation without a profile redirect', () => {
  assert.equal(creatorWorldPath([]), '/create/premium-world');
  assert.equal(creatorWorldPath([{ id: 'draft', status: 'DRAFT' }]), '/studio/worlds/draft/edit');
  assert.equal(creatorWorldPath([{ id: 'draft', status: 'DRAFT' }, { _id: 'my/world', status: 'PUBLISHED' }]), '/world/my%2Fworld');
  assert.equal(creatorWorldPath([{ id: 'review', status: 'PENDING_REVIEW' }]), '/world/review');
  assert.throws(() => creatorWorldPath([{ status: 'DRAFT' }]), /World ID is missing/);
});
