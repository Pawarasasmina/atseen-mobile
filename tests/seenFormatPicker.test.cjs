const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;
test('format picker opens first, supports both composers, back and dismissal', async () => {
  const exports = {};
  const source = fs.readFileSync(path.join(__dirname, '../src/components/SeenCreateFlow.tsx'), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS } }).outputText;
  new Function('require', 'exports', compiled)(id => {
    if (id === 'react-native') return { ...Object.fromEntries(['Modal', 'Pressable', 'ScrollView', 'Text', 'View'].map(name => [name, name])), StyleSheet: { create: x => x } };
    if (id === 'react-native-safe-area-context') return { SafeAreaView: 'SafeAreaView' };
    if (id === '@expo/vector-icons') return { Ionicons: 'Icon' };
    if (id === '../theme') return { colors: {} };
    if (id === './SeenComposer') return { SeenComposer: 'Composer' };
    return require(id);
  }, exports);
  let tree, closed = 0, published = 0;
  await act(async () => { tree = create(React.createElement(exports.SeenCreateFlow, { accessToken: 'token', onClose: () => closed++, onPublished: () => published++ })); });
  const click = async label => act(async () => tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel === label).props.onPress());
  try {
    assert.equal(tree.root.findAllByType('Composer').length, 0);
    assert.ok(tree.root.findAllByType('Text').some(node => node.props.children === 'New Seen'));
    await click('Free Seen');
    assert.equal(tree.root.findByType('Composer').props.pricingMode, 'FREE');
    await act(async () => tree.root.findByType('Composer').props.onBack());
    await click('Paid Seen');
    assert.equal(tree.root.findByType('Composer').props.pricingMode, 'ONE_TIME');
    assert.equal(tree.root.findByType('Composer').props.accessToken, 'token');
    await act(async () => tree.root.findByType('Composer').props.onPublished());
    assert.equal(published, 1);
    await act(async () => tree.root.findByType('Modal').props.onRequestClose());
    assert.equal(tree.root.findAllByType('Composer').length, 0);
    await click('Close Seen creation');
    assert.equal(closed, 1);
  } finally { await act(async () => tree.unmount()); }
});
