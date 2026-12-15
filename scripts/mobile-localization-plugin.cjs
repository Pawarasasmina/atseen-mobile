const path = require('node:path');
// Only source-authored UI literals are translated. User content and API values
// are deliberately left untouched, even when they equal an English UI label.
module.exports = function({types:t}) {
 const visible = new Set(['title','label','detail','placeholder','accessibilityLabel','closeLabel','backLabel','empty','subtitle']);
 return {visitor:{Program(program,state){
  const file=state.filename||'';const root=path.resolve(__dirname,'..');
  if(!file.startsWith(path.join(root,'src'))||file.includes(`${path.sep}i18n${path.sep}`)||!file.endsWith('.tsx'))return;
  const catalog=require('../src/i18n/catalog.json');const names={message:program.scope.generateUidIdentifier('MobileMessage'),text:program.scope.generateUidIdentifier('MobileText'),view:program.scope.generateUidIdentifier('MobileView'),translate:program.scope.generateUidIdentifier('translateUI'),icon:program.scope.generateUidIdentifier('directionalIcon')};let used=false;
  const translate=value=>{used=true;return t.callExpression(names.translate,[t.stringLiteral(value)]);};
  program.traverse({
   ImportDeclaration(p){if(p.node.source.value!=='react-native')return;for(const item of [...p.node.specifiers]){if(t.isImportSpecifier(item)&&['Text','View','TextInput'].includes(item.imported.name)){p.node.specifiers=p.node.specifiers.filter(x=>x!==item);used=true;program.unshiftContainer('body',t.importDeclaration([t.importSpecifier(item.local,t.identifier({Text:'MobileText',View:'MobileView',TextInput:'MobileTextInput'}[item.imported.name]))],t.stringLiteral(relative(file,'primitives'))));}}},
   JSXText(p){const text=p.node.value.replace(/\s+/g,' ').trim();if(text&&catalog[text]){used=true;p.replaceWith(t.jsxElement(t.jsxOpeningElement(t.jsxIdentifier(names.message.name),[t.jsxAttribute(t.jsxIdentifier('text'),t.stringLiteral(text))],true),null,[],true));}},
   JSXAttribute(p){if(t.isJSXIdentifier(p.node.name)&&p.node.name.name==='name'&&t.isStringLiteral(p.node.value)&&['chevron-left','chevron-right','arrow-left','arrow-right'].includes(p.node.value.value)){used=true;p.node.value=t.jsxExpressionContainer(t.callExpression(names.icon,[t.stringLiteral(p.node.value.value)]));}else if(t.isJSXIdentifier(p.node.name)&&visible.has(p.node.name.name)&&t.isStringLiteral(p.node.value)&&catalog[p.node.value.value])p.node.value=t.jsxExpressionContainer(translate(p.node.value.value));},
   JSXExpressionContainer(p){function output(node){if(t.isStringLiteral(node)&&catalog[node.value])return translate(node.value);if(t.isConditionalExpression(node)){node.consequent=output(node.consequent);node.alternate=output(node.alternate);}if(t.isLogicalExpression(node))node.right=output(node.right);return node;}if(!t.isJSXAttribute(p.parent))p.node.expression=output(p.node.expression);},
  });
  if(used){program.unshiftContainer('body',t.importDeclaration([t.importSpecifier(names.message,t.identifier('MobileMessage'))],t.stringLiteral(relative(file,'primitives'))));program.unshiftContainer('body',t.importDeclaration([t.importSpecifier(names.translate,t.identifier('translateUI')),t.importSpecifier(names.icon,t.identifier('directionalIcon'))],t.stringLiteral(relative(file,'runtime'))));}
  function relative(from,name){let target=path.relative(path.dirname(from),path.join(root,'src/i18n',name)).replaceAll('\\','/');return target.startsWith('.')?target:'./'+target;}
 }}};
};
