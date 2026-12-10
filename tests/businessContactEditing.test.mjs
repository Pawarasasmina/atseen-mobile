import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import ts from 'typescript';
import React from 'react';
import Renderer, { act } from 'react-test-renderer';
const require = createRequire(import.meta.url);
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let saved = [], opened = [];
const rn = { ...Object.fromEntries(['ActivityIndicator','Pressable','Text','TextInput','View'].map(name => [name, name])), StyleSheet: { create: x => x }, Linking: { openURL: async url => { opened.push(url); } }, Alert: { alert() {} } };
async function load(name, extra = {}) {
  const source = await readFile(new URL('../src/components/profile/' + name + '.tsx', import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  new Function('require', 'exports', compiled)(id => {
    if (extra[id]) return extra[id];
    if (id === 'react-native') return rn;
    if (id === '@expo/vector-icons') return { Feather: 'Feather' };
    if (id === '../../theme') return { colors: {} };
    if (id === './ProfileSheets') return { ProfileSheet: ({ children }) => React.createElement('Sheet', {}, children) };
    if (id === '../WallLocationSheet') return { GlobalLocationSheet: 'LocationPicker' };
    if (id === '../../services/api') return { api: { updateBusinessContact: async (...args) => { saved.push(args); } } };
    return require(id);
  }, exports);
  return exports;
}
const { BusinessContactSheet } = await load('BusinessContactSheet');
const button = (tree, label) => tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel === label || node.findAllByType('Text').some(text => text.props.children === label));
test('Directions reuses the global selector and saves its full label only after Save', async () => {
  let tree, closed = 0, refreshed = 0;
  await act(async () => { tree = Renderer.create(React.createElement(BusinessContactSheet, { kind: 'directions', initialValue: '', onClose: () => closed++, onSaved: () => refreshed++ })); });
  assert.equal(button(tree, 'Save').props.disabled, true);
  await act(async () => button(tree, 'Choose business location').props.onPress());
  assert.equal(tree.root.findByType('LocationPicker').props.visible, true);
  await act(async () => tree.root.findByType('LocationPicker').props.onSelect({ name: 'Paris', label: 'Paris, France' }));
  assert.equal(saved.length, 0);
  await act(async () => button(tree, 'Save').props.onPress());
  assert.deepEqual(saved, [['directions','Paris, France']]); assert.equal(closed, 1); assert.equal(refreshed, 1);
  await act(async () => tree.unmount());
});
test('owners can edit enabled empty buttons; visitors see only valid contacts and open destinations', async () => {
  const { ProfileBusinessDetails } = await load('ProfileBusinessDetails', { './BusinessContactSheet': { BusinessContactSheet: 'ContactEditor' }, '../../utils/businessContacts': { businessContactHrefs: contact => ({ ...(contact.enabled.includes('call') && contact.call ? { call: 'tel:' + contact.call } : {}) }) } });
  const profile = { profileAccountType: 'business', businessContact: { enabled: ['call','directions'], call: '+94771234567', directions: '' } };
  let tree;
  await act(async () => { tree = Renderer.create(React.createElement(ProfileBusinessDetails, { profile, onSaved() {} })); });
  await act(async () => button(tree, 'Directions').props.onPress());
  assert.equal(tree.root.findByType('ContactEditor').props.kind, 'directions');
  await act(async () => tree.unmount());
  await act(async () => { tree = Renderer.create(React.createElement(ProfileBusinessDetails, { profile })); });
  assert.equal(button(tree, 'Directions'), undefined);
  await act(async () => button(tree, 'Call').props.onPress());
  assert.deepEqual(opened, ['tel:+94771234567']);
  await act(async () => tree.unmount());
});
