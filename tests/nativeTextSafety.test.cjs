const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { parse } = require('@babel/parser');
const { react: { buildChildren } } = require('@babel/types');

const nativeContainers = new Set(['View', 'Animated.View', 'Pressable', 'ScrollView', 'SafeAreaView', 'KeyboardAvoidingView', 'Modal', 'TouchableOpacity']);
function inspect(source, file) {
  const errors = [];
  const nameOf = node => node?.type === 'JSXMemberExpression' ? `${nameOf(node.object)}.${nameOf(node.property)}` : node?.name;
  function visit(node, inText = false) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'JSXElement' || node.type === 'JSXFragment') {
      const fragment = node.type === 'JSXFragment', name = nameOf(node.openingElement?.name);
      const text = fragment ? inText : ['Text', 'Animated.Text', 'SvgText'].includes(name);
      if (!text && (fragment || nativeContainers.has(name))) {
        for (const child of buildChildren(node)) {
          if (child.type === 'StringLiteral' && child.value.length) errors.push(`${file}:${node.loc.start.line} raw native text ${JSON.stringify(child.value)}`);
        }
      }
      for (const child of node.children) visit(child, text);
      for (const attribute of node.openingElement?.attributes || []) visit(attribute);
      return;
    }
    for (const [key, value] of Object.entries(node)) {
      if (['loc', 'start', 'end', 'extra'].includes(key)) continue;
      if (Array.isArray(value)) value.forEach(child => visit(child, inText));
      else if (value && typeof value === 'object') visit(value, inText);
    }
  }
  visit(parse(source, { sourceType: 'module', plugins: ['typescript', 'jsx'] }));
  return errors;
}

test('detects literal spaces in a list footer while allowing properly wrapped text', () => {
  assert.equal(inspect('const Screen=()=> <List footer={<> {null} </>} />;', 'fixture').length, 2);
  assert.deepEqual(inspect('const Screen=()=> <View><Text>Hello <>{"world"}</></Text></View>;', 'fixture'), []);
});

test('mobile TSX parses and contains no literal text in native containers or unwrapped fragments', () => {
  const root = path.join(__dirname, '../src'), errors = [];
  function scan(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) scan(file);
      else if (entry.name.endsWith('.tsx')) errors.push(...inspect(fs.readFileSync(file, 'utf8'), path.relative(root, file)));
    }
  }
  scan(root);
  errors.push(...inspect(fs.readFileSync(path.join(__dirname, '../App.tsx'), 'utf8'), 'App.tsx'));
  assert.deepEqual(errors, []);
});
