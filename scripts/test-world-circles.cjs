const assert = require('node:assert/strict');
const path = require('node:path');
const { build } = require('../../frontend/node_modules/esbuild');
const { chromium } = require('../../frontend/node_modules/@playwright/test');
const webRoot = path.resolve(__dirname, '../../frontend');
(async () => {
  const stubs = {
    native: `import React from 'react';
      export const Platform={OS:'ios'},StyleSheet={create:x=>x,absoluteFill:{}};
      export const View=({children})=><div>{children}</div>,Text=({children})=><span>{children}</span>;
      export const KeyboardAvoidingView=View, ScrollView=View;
      export const Modal=({visible,children})=>visible?<div>{children}</div>:null;
      export const Pressable=({children,onPress,disabled,accessibilityLabel})=><button disabled={disabled} aria-label={accessibilityLabel} onClick={onPress}>{children}</button>;
      export const TextInput=React.forwardRef(({value,onChangeText,maxLength,editable,accessibilityLabel,multiline},ref)=>React.createElement(multiline?'textarea':'input',{ref,value,maxLength,disabled:editable===false,'aria-label':accessibilityLabel,onChange:e=>onChangeText(e.target.value)}));
      export const ActivityIndicator=()=> <span>Working</span>;`,
    icons: 'export const Feather=()=>null;',
    safe: 'export const useSafeAreaInsets=()=>({top:0,bottom:0,left:0,right:0});',
    api: 'export const api={listGroupMessages:async id=>{window.openedIds.push(id);return {group:{id,name:"Ask anything",members:[]}}}};',
    chat: 'export const GroupChatModal=({group,onClose})=>group?<div id="circle-chat">{group.name}<button id="close-chat" onClick={onClose}>Back to circles</button></div>:null;',
  };
  const result=await build({stdin:{contents:`
    import React,{useState} from 'react';import {createRoot} from 'react-dom/client';
    import {WorldCirclesSheet} from '../src/components/WorldCirclesSheet';
    window.createCalls=[];window.openedIds=[];window.fail=true;window.closed=0;window.refreshed=0;
    function Harness(){const[circles,setCircles]=useState([]),[busy,setBusy]=useState(false);
      const create=async(name,description)=>{window.createCalls.push({name,description});setBusy(true);try{if(window.fail)throw Error('Server unavailable');await new Promise(resolve=>window.finishCreate=resolve);setCircles(old=>[...old,{id:'circle-1',name,description,memberCount:3}]);}finally{setBusy(false);}};
      return <WorldCirclesSheet visible circles={circles} busy={busy} session={{accessToken:'test',user:{id:'owner'}}} onClose={()=>window.closed++} onCreate={create} onRefresh={async()=>{window.refreshed++}}/>;
    }createRoot(document.getElementById('root')).render(<Harness/>);
  `,resolveDir:__dirname,sourcefile:'circles-harness.tsx',loader:'tsx'},bundle:true,write:false,platform:'browser',jsx:'automatic',plugins:[{name:'native-mocks',setup(b){
    b.onResolve({filter:/^react-native$/},()=>({path:'native',namespace:'stub'}));
    b.onResolve({filter:/^@expo\/vector-icons$/},()=>({path:'icons',namespace:'stub'}));
    b.onResolve({filter:/^react-native-safe-area-context$/},()=>({path:'safe',namespace:'stub'}));
    b.onResolve({filter:/services\/api$/},()=>({path:'api',namespace:'stub'}));
    b.onResolve({filter:/screens\/MessagesScreen$/},()=>({path:'chat',namespace:'stub'}));
    b.onLoad({filter:/.*/,namespace:'stub'},args=>({contents:stubs[args.path],loader:'jsx',resolveDir:webRoot}));
    b.onResolve({filter:/^react(?:-dom)?(?:\/|$)/},args=>({path:require.resolve(args.path,{paths:[webRoot]})}));
  }}]});
  const browser=await chromium.launch({channel:'msedge',headless:true});
  try{
    const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.setContent('<div id="root"></div>');await page.addScriptTag({content:result.outputFiles[0].text});
    const name=page.getByLabel('Circle name',{exact:true}),description=page.getByLabel('Circle description',{exact:true}),create=page.getByRole('button',{name:'Create private circle',exact:true});
    await name.waitFor();assert.equal(await create.isDisabled(),true);
    assert.equal(await name.getAttribute('maxlength'),'60');assert.equal(await description.getAttribute('maxlength'),'180');
    await name.fill('   Ask    anything   ');await description.fill('  Member questions  ');await create.click();
    await page.getByText('Server unavailable',{exact:true}).waitFor();
    assert.equal(await name.inputValue(),'   Ask    anything   ','failed submission keeps the draft');
    await page.evaluate(()=>window.fail=false);await create.click();
    await page.waitForFunction(()=>typeof window.finishCreate==='function');
    assert.equal(await create.isDisabled(),true,'creation locks duplicate submission');
    assert.equal(await page.getByRole('button',{name:'Close',exact:true}).isDisabled(),true,'creation cannot be dismissed mid-request');
    assert.equal(await page.evaluate(()=>window.createCalls.length),2);
    assert.deepEqual(await page.evaluate(()=>window.createCalls[1]),{name:'Ask anything',description:'Member questions'});
    await page.evaluate(()=>window.finishCreate());
    await page.getByRole('button',{name:'Open Ask anything',exact:true}).waitFor();
    await page.waitForFunction(()=>document.querySelector('[aria-label="Circle name"]').value==='');
    assert.equal(await description.inputValue(),'');
    await page.getByRole('button',{name:'Open Ask anything',exact:true}).click();
    await page.locator('#circle-chat').waitFor();assert.deepEqual(await page.evaluate(()=>window.openedIds),['circle-1']);
    await page.locator('#close-chat').click();await page.waitForFunction(()=>window.refreshed===1);
    assert.deepEqual(errors,[]);
    console.log('PASS: validation, server error/draft recovery, duplicate lock, normalized creation, live list update, native-chat handoff, refresh');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
