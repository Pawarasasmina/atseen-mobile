import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import ts from 'typescript';
import React from 'react';
import Renderer, { act } from 'react-test-renderer';
const require = createRequire(import.meta.url);
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const example = { name: 'Real Creator', username: 'real.creator', followers: 23, world: { income: 240, members: 4 }, paidSeen: { income: 90, owners: 3 }, gifts: { income: 5, count: 2 } };
let copied, platform = 'android';
const api = { getWaysToEarn() {}, getMonetizationSettings() {}, getGiftSettings() {} };
const source = await readFile(new URL('../src/services/waysToEarnTypes.ts', import.meta.url), 'utf8');
const util = await import('data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText).toString('base64'));
async function load(file) {
  const source = await readFile(new URL('../src/components/profile/' + file + '.tsx', import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  new Function('require','exports',compiled)(id => {
    if (id === 'react-native') return { ...Object.fromEntries(['ActivityIndicator','Image','Pressable','ScrollView','Text','View'].map(name=>[name,name])), Platform: { OS: platform }, StyleSheet: { create: x=>x } };
    if (id === 'expo-clipboard') return { setStringAsync: async value => { copied = value; } };
    if (id === '@expo/vector-icons') return { Feather: 'Feather' };
    if (id === '../../theme') return { colors: {} };
    if (id === '../../services/api') return { api, WEB_BASE_URL: 'https://seen.example', resolveMediaUrl: x=>x };
    if (id === '../../services/waysToEarnTypes') return util;
    if (id === '../settings/useSettingsResource') return { useSettingsResource: fetcher => ({ data: fetcher === api.getWaysToEarn ? { example, dashboard: { exchangeRate: { starsPerUsd: 10 } } } : fetcher === api.getGiftSettings ? { gifts: [{ id: 'crown', name: 'Crown', enabled: true, imageUrl: '/crown.png' }] } : { verified: false, enabled: false }, loading: false, error: '', reload() {} }) };
    if (id === '../settings/SettingsBottomSheet') return { SettingsBottomSheet: ({children})=>React.createElement('Sheet',{},children) };
    if (id === '../settings/CreatorPayoutInfoSheet') return { CreatorPayoutInfoSheet: 'FeeSheet' };
    if (id.endsWith('.png')) return 1;
    return require(id);
  }, exports);
  return exports;
}
const button = (tree,label) => tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel === label || node.findAllByType('Text').some(text => text.props.children === label));

function assertNativeText(tree) {
  for (const node of tree.root.findAll(node => ['View', 'Pressable', 'ScrollView', 'Sheet'].includes(node.type))) {
    assert.ok(node.children.every(child => typeof child !== 'string' && typeof child !== 'number'), `Raw text inside ${node.type}`);
  }
}
test('starter progress reflects real profile data and launches unfinished actions', async () => {
  const { ProfileStarter } = await load('ProfileStarter'); let tree, photo=0,status=0,seen=0;
  const props = { data: { profile: {}, viewerCapabilities: { isOwner: true }, seens: [] }, onPhoto:()=>photo++, onStatus:()=>status++, onSeen:()=>seen++ };
  await act(async()=>{tree=Renderer.create(React.createElement(ProfileStarter,props));});
  await act(async()=>button(tree,'Add a profile photo').props.onPress());
  await act(async()=>button(tree,'Set your status').props.onPress());
  await act(async()=>button(tree,'Post your first Seen').props.onPress());
  assert.deepEqual([photo,status,seen],[1,1,1]);
  await act(async()=>tree.update(React.createElement(ProfileStarter,{...props,data:{...props.data,profile:{avatar:'photo',activeStatus:{label:'Reading'}},seens:[{id:'seen'}]}})));
  assert.equal(tree.toJSON(),null);
  await act(async()=>tree.unmount());
});
test('earnings sheets calculate from real rate, route creation, copy gift link and expose fees', async () => {
  const { ProfileWaysToEarn } = await load('ProfileWaysToEarn'); let tree,world=0,paid=0,dashboard=0;
  await act(async()=>{tree=Renderer.create(React.createElement(ProfileWaysToEarn,{ profile:{username:'my.shop'},onHow:()=>dashboard++,onWorld:()=>world++,onPaidSeen:()=>paid++,onProfile(){},openWeb(){} }));});
  await act(async()=>button(tree,'How \u203a').props.onPress()); assert.equal(dashboard,1);
  await act(async()=>button(tree,'Explore World').props.onPress());
  assert.ok(JSON.stringify(tree.toJSON()).includes('$1,225'));
  const slider = tree.root.findAllByType('View').find(node=>node.props.accessibilityRole==='adjustable');
  await act(async()=>slider.props.onAccessibilityAction({nativeEvent:{actionName:'increment'}}));
  assert.ok(JSON.stringify(tree.toJSON()).includes('$1,274'));
  await act(async()=>button(tree,'Open my World').props.onPress());assert.equal(world,1);
  await act(async()=>button(tree,'Explore Paid Seen').props.onPress());
  assert.ok(JSON.stringify(tree.toJSON()).includes('$760'));
  assert.ok(JSON.stringify(tree.toJSON()).includes('so far'));
  await act(async()=>button(tree,'Create a Paid Seen').props.onPress());assert.equal(paid,1);
  await act(async()=>button(tree,'Explore Gifts').props.onPress());
  assert.ok(tree.root.findAllByType('Image').some(node => node.props.accessibilityLabel === 'Crown'));
  await act(async()=>button(tree,'See what fans see \u203a').props.onPress());
  assert.ok(tree.root.findAll(node => node.props.closeLabel === 'Close gift preview').length);
  const preview = tree.root.findAll(node => node.props.closeLabel === 'Close gift preview')[0];
  await act(async()=>preview.props.onClose());
  await act(async()=>button(tree,'Copy gift link').props.onPress());assert.equal(copied,'https://seen.example/profile/my.shop?sendGift=1');
  await act(async()=>button(tree,'See what the fees are \u203a').props.onPress());assert.equal(tree.root.findAllByType('FeeSheet').length,1);
  await act(async()=>tree.unmount());
});
test('projections never invent an exchange rate',()=>{
  assert.equal(util.earningsProjection(490,25,10),1225);
  assert.equal(util.earningsProjection(490,25,undefined),null);
  assert.equal(util.earningsProjection(490,25,0),null);
});

test('new creator dashboard shows real example totals and offers all five starter actions', async () => {
  platform = 'android';
  const { ProfileWaysToEarn } = await load('ProfileWaysToEarn');
  let tree, shared = 0, grow = 0, viewed;
  await act(async () => { tree = Renderer.create(React.createElement(ProfileWaysToEarn, {
    compact: false, profile: { username: 'new.creator' }, onHow() {}, onWorld() {}, onPaidSeen() {},
    onProfile: username => { viewed = username; }, openWeb() {}, onShareProfile: () => shared++, onGrow: () => grow++,
  })); });
  const output = JSON.stringify(tree.toJSON());
  assertNativeText(tree);
  assert.ok(output.includes('$335')); // 240 World + 90 Paid Seen + 5 Gifts from backend fixture
  assert.ok(output.includes('$1,225')); // 490 coins * 25 fans / backend exchange rate
  assert.ok(output.includes('START HERE'));
  assert.ok(!output.includes('Explore World')); // dashboard uses full starter rows
  await act(async () => button(tree, 'View real.creator').props.onPress());
  assert.equal(viewed, 'real.creator');
  await act(async () => button(tree, 'Put your link in your bio').props.onPress());
  assert.equal(grow, 1);
  assert.equal(shared, 0);
  await act(async () => button(tree, 'Bring a creator').props.onPress());
  assert.equal(grow, 2);
  await act(async () => button(tree, 'Get your gift link').props.onPress());
  await act(async () => button(tree, 'Copy gift link').props.onPress());
  assert.equal(copied, 'https://seen.example/profile/new.creator?sendGift=1');
  await act(async () => tree.unmount());
});

test('iPhone creation waits until the earnings sheet has dismissed', async () => {
  platform = 'ios';
  const { ProfileWaysToEarn } = await load('ProfileWaysToEarn'); let tree, opened = 0;
  await act(async()=>{tree=Renderer.create(React.createElement(ProfileWaysToEarn,{profile:{username:'my.shop'},onHow(){},onWorld:()=>opened++,onPaidSeen(){},onProfile(){},openWeb(){} }));});
  await act(async()=>button(tree,'Explore World').props.onPress());
  await act(async()=>button(tree,'Open my World').props.onPress());
  assert.equal(opened,0);
  const sheet = tree.root.findAll(node=>node.props.closeLabel==='Close earnings information')[0];
  assert.equal(sheet.props.visible,false);
  await act(async()=>sheet.props.onDismiss());
  assert.equal(opened,1);
  await act(async()=>tree.unmount());
  platform='android';
});
