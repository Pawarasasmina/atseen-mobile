const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),babel=require('@babel/core');
const plugin=require('../scripts/mobile-localization-plugin.cjs');
test('language changes notify subscribers and fall back safely for unknown copy',()=>{
 const ts=require('typescript'),module={exports:{}};
 const code=ts.transpileModule(fs.readFileSync('src/i18n/runtime.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 new Function('require','module','exports',code)(id=>id==='./catalog.json'?JSON.parse(fs.readFileSync('src/i18n/catalog.json','utf8')):require(id),module,module.exports);
 const {setUiLanguage,translateUI,subscribeUiLanguage,getUiLanguage}=module.exports;
 let changes=0;const unsubscribe=subscribeUiLanguage(()=>changes++);
 assert.equal(translateUI('Settings'),'Settings');setUiLanguage('ar');assert.notEqual(translateUI('Settings'),'Settings');assert.equal(translateUI('A user-written note'),'A user-written note');
 setUiLanguage('es');assert.notEqual(translateUI('Request booking'),'Request booking');assert.equal(changes,2);unsubscribe();setUiLanguage('invalid');assert.equal(getUiLanguage(),'en');assert.equal(changes,2);
});
test('localization compiles UI literals and labels while leaving user content and API values alone',()=>{
 const code=babel.transformSync(`import {Text,View} from 'react-native';function Example({post}){return <View><Text>Settings</Text><Text>{post.text}</Text><Control title="Notifications" value="Settings" /></View>}`,{filename:path.resolve('src/screens/Example.tsx'),configFile:false,parserOpts:{plugins:['jsx']},plugins:[plugin]}).code;
 assert.match(code,/MobileMessage/);assert.match(code,/translateUI\("Notifications"\)/);assert.match(code,/post.text/);assert.match(code,/value="Settings"/);assert.match(code,/MobileView/);
});
test('all mobile TSX files compile with the configured Expo preset and localization transform',()=>{
 let count=0;function walk(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory())walk(file);else if(file.endsWith('.tsx')){babel.transformFileSync(file,{configFile:path.resolve('babel.config.js')});count++;}}}walk('src');assert.ok(count>170);
});
