const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;
function compile(file, mocks = {}) {
  const exports = {};
  const source = fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('require', 'exports', js)(id => mocks[id] || require(id), exports);
  return exports;
}
const mocks = { 'react-native': { Pressable: 'Pressable', Text: 'Text', View: 'View', StyleSheet: { create: x => x } }, '@expo/vector-icons': { Feather: 'Icon' }, '../../theme': { colors: {} }, '../Avatar': { Avatar: 'Avatar' }, '../MinimalWorldIcon': { MinimalWorldIcon: 'Planet' } };
const { ProfileWorldCard } = compile('components/profile/ProfileWorldCard.tsx', mocks);
const { ProfileCreatorTools } = compile('components/profile/ProfileCreatorTools.tsx', mocks);
const { countWaitingDirectAccess } = compile('utils/profileOwnerCards.ts');
const text = node => typeof node === 'string' || typeof node === 'number' ? String(node) : (node?.children || []).map(text).join('');

test('World card uses actual monthly USD and member faces, not subscription coins or seat capacity', async () => {
  let tree, opens = 0;
  const world = { title: 'Morning Discipline', memberCount: 12, monthlyIncomeUsd: 588, pricing: { starsAmount: 490 }, worldSeatCapacity: 250, memberPreview: ['a', 'b', 'c', 'd'].map(id => ({ id })) };
  await act(async () => { tree = create(React.createElement(ProfileWorldCard, { world, onPress: () => opens++ })); });
  try {
    const copy = text(tree.root);
    assert.ok(copy.includes('12 members · $588 a month'));
    assert.ok(!copy.includes('490')); assert.ok(!copy.includes('250')); assert.ok(!copy.includes('seats'));
    assert.equal(tree.root.findAllByType('Avatar').length, 3);
    await act(async () => tree.root.findByType('Pressable').props.onPress()); assert.equal(opens, 1);
    await act(async () => tree.update(React.createElement(ProfileWorldCard, { world: { title: 'New World', memberCount: 0, monthlyIncomeUsd: 0 }, onPress() {} })));
    assert.ok(text(tree.root).includes('0 members · $0 a month'));
  } finally { await act(async () => tree.unmount()); }
});

test('creator tools show real zero counts, NEW badge and all three native actions', async () => {
  let tree; const calls = [];
  const props = { waiting: 0, joined: 0, business: false, onDirectAccess: () => calls.push('inbox'), onSettings: () => calls.push('settings'), onDashboard: () => calls.push('dashboard') };
  await act(async () => { tree = create(React.createElement(ProfileCreatorTools, props)); });
  try {
    assert.ok(text(tree.root).includes('· 0 waiting'));
    assert.ok(text(tree.root).includes('0 joined through your link'));
    assert.ok(text(tree.root).includes('NEW'));
    for (const label of ['Direct Access inbox', 'Direct Access settings', 'Professional dashboard']) await act(async () => tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel === label).props.onPress());
    assert.deepEqual(calls, ['inbox', 'settings', 'dashboard']);
    await act(async () => tree.update(React.createElement(ProfileCreatorTools, { ...props, waiting: 3, joined: 1284 })));
    assert.ok(text(tree.root).includes('1,284 joined through your link'));
    await act(async () => tree.update(React.createElement(ProfileCreatorTools, { ...props, waiting: null, joined: null })));
    assert.ok(!text(tree.root).includes('0 waiting'), 'unavailable metrics must not appear as zero');
  } finally { await act(async () => tree.unmount()); }
});

test('fallback waiting count excludes outgoing, expired, closed and answered windows and includes Premium', () => {
  const now = Date.parse('2026-12-11T12:00:00Z');
  const pending = { creatorId: 'owner', status: 'OPEN', settlementStatus: 'HELD', expiresAt: '2026-12-12T12:00:00Z' };
  assert.equal(countWaitingDirectAccess([
    pending, { ...pending, settlementStatus: 'INCLUDED' }, { ...pending, creatorId: 'someone-else' },
    { ...pending, expiresAt: '2026-12-10T12:00:00Z' }, { ...pending, expiresAt: undefined },
    { ...pending, status: 'CLOSED' }, { ...pending, firstCreatorReplyAt: '2026-12-11T10:00:00Z' },
    { ...pending, answeredAt: '2026-12-11T10:00:00Z' }, { ...pending, settlementStatus: 'REFUNDED' },
  ], 'owner', now), 2);
});
