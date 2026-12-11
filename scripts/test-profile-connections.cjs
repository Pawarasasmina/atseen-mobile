// Browser layout/interaction check for the real native screen using DOM adapters.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../..');
const { build } = require(require.resolve('esbuild', { paths: [root] }));
const { chromium } = require(require.resolve('@playwright/test', { paths: [root] }));
const native = `import React from 'react';
const flatten=s=>Object.assign({},...(Array.isArray(s)?s.filter(Boolean).map(flatten):[s||{}]));
const style=s=>{const v=flatten(s);for(const [key,sides]of Object.entries({marginHorizontal:['marginLeft','marginRight'],marginVertical:['marginTop','marginBottom'],paddingHorizontal:['paddingLeft','paddingRight'],paddingVertical:['paddingTop','paddingBottom']})){if(key in v){for(const side of sides)v[side]=v[key];delete v[key]}}if(typeof v.lineHeight==='number')v.lineHeight=v.lineHeight+'px';if(Object.keys(v).some(k=>k.startsWith('border')&&k.endsWith('Width')))v.borderStyle='solid';return v};
const base={display:'flex',flexDirection:'column',position:'relative',boxSizing:'border-box',minWidth:0,borderWidth:0,borderStyle:'solid'};
export const StyleSheet={create:x=>x,absoluteFill:{position:'absolute',inset:0}};
export const Platform={OS:'android'};
export const View=({children,style:s,accessibilityLabel})=><div aria-label={accessibilityLabel} style={{...base,...style(s)}}>{children}</div>;
export const Text=({children,style:s,numberOfLines,accessibilityRole})=><span role={accessibilityRole} style={{...(numberOfLines?{overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}:{}),...style(s)}}>{children}</span>;
export const Pressable=({children,style:s,onPress,disabled,accessibilityRole,accessibilityLabel,accessibilityState})=><button disabled={disabled} role={accessibilityRole||'button'} aria-label={accessibilityLabel} aria-selected={accessibilityState?.selected} onClick={onPress} style={{...base,border:0,padding:0,background:'transparent',cursor:'pointer',textAlign:'left',fontFamily:'inherit',...style(s)}}>{children}</button>;
export const TextInput=({value,onChangeText,placeholder,accessibilityLabel,style:s})=><input aria-label={accessibilityLabel} placeholder={placeholder} value={value} onChange={e=>onChangeText(e.target.value)} style={{...style(s),boxSizing:'border-box',flexShrink:0,fontFamily:'inherit'}}/>;
export const Modal=({children})=><View style={{flex:1}}>{children}</View>,KeyboardAvoidingView=View;
export const Image=({source,style:s})=><img src={source.uri} style={style(s)}/>;
export const ActivityIndicator=()=> <span aria-label="Loading"/>;
export const RefreshControl=()=>null;
export const FlatList=({data,renderItem,ListEmptyComponent,ListFooterComponent,style:s,contentContainerStyle})=><div style={{overflowY:'auto',...style(s)}}><div style={style(contentContainerStyle)}>{data.length?data.map((item,index)=><React.Fragment key={item.id}>{renderItem({item,index})}</React.Fragment>):ListEmptyComponent}{ListFooterComponent}</div></div>;`;
const fixture = `const people=[['lina.moreau','Lifestyle & Travel'],['ethan.brooks','Fitness Coach'],['anna.petrova','Confidence Coach'],['omar.haddad','Psychology & Mindset'],['mia.tanaka','Fashion Designer'],['sofia.reyes','Self-Care Creator'],['luca.romano','Mental Coach']].map(([username,bio],index)=>({id:String(index+1),username,bio,name:username.split('.')[0],following:[0,1,4].includes(index)}));
export const getCurrentViewerId=()=> 'self';export const resolveMediaUrl=x=>x;
export const api={getProfileConnections:async kind=>({accounts:kind==='following'?people.filter(p=>p.following):people,pagination:{page:1,total:kind==='followers'?128:kind==='following'?4:126,hasMore:false,limit:30}}),toggleFollow:async username=>{const p=people.find(p=>p.username===username);p.following=!p.following;return{relationship:{active:p.following}}},getOwnViewers:async()=>({signals:people.slice(0,5).map((actor,i)=>({id:String(i),actor,createdAt:new Date(Date.now()-i*86400000).toISOString()}))}),getSentOrbitSignals:async()=>({signals:[{targetUserId:'2'}]}),sendSeeYouSignal:async()=>({})};`;
(async () => {
  const output = await build({ stdin: { contents: `import React from 'react';import{createRoot}from'react-dom/client';import{ProfileConnectionsScreen}from'../src/components/profile/ProfileConnectionsScreen';createRoot(document.getElementById('root')).render(<ProfileConnectionsScreen type="followers" isOwn onClose={()=>window.closed=true} onOpen={user=>window.opened=user.username}/>);`, resolveDir: __dirname, loader: 'tsx' }, bundle: true, write: false, platform: 'browser', jsx: 'automatic',
    plugins: [{ name: 'native-screen-adapters', setup(b) {
      b.onResolve({ filter: /^react-native$/ }, () => ({ path: 'native', namespace: 'stub' }));
      b.onResolve({ filter: /^react-native-safe-area-context$/ }, () => ({ path: 'safe', namespace: 'stub' }));
      b.onResolve({ filter: /^@expo\/vector-icons$/ }, () => ({ path: 'icons', namespace: 'stub' }));
      b.onResolve({ filter: /services\/api$/ }, () => ({ path: 'api', namespace: 'stub' }));
      b.onResolve({ filter: /\/SeenEye$/ }, () => ({ path: 'eye', namespace: 'stub' }));
      b.onLoad({ filter: /.*/, namespace: 'stub' }, ({ path: name }) => ({ contents: name === 'native' ? native : name === 'safe' ? `export{View as SafeAreaView}from'react-native';` : name === 'icons' ? `import React from'react';export const Feather=()=> <span style={{fontSize:28,lineHeight:'28px'}}>‹</span>;export const Ionicons=()=> <span>✓</span>;` : name === 'api' ? fixture : `import React from'react';export const SeenEye=()=> <svg width="13" height="13" viewBox="0 0 512 512"><path d="M54 256c82-116 322-116 404 0-82 116-322 116-404 0Z" fill="#9CCBFF"/><circle cx="256" cy="256" r="58" fill="#0A0C0F"/></svg>;`, loader: 'jsx', resolveDir: root }));
      b.onResolve({ filter: /^react(?:-dom)?(?:\/|$)/ }, args => ({ path: require.resolve(args.path, { paths: [root] }) }));
    } }],
  });
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } }), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setContent(`<style>body{margin:0;background:#0A0C0F;color:white;font-family:Arial,sans-serif}#root{height:800px;display:flex;flex-direction:column}button,input{outline-color:#9CCBFF}input::placeholder{color:#727D88}</style><div style="height:44px;padding:16px 30px 0;box-sizing:border-box;font-size:13px;font-weight:bold">9:41</div><div id="root"></div>`);
    await page.addScriptTag({ content: output.outputFiles[0].text });
    await page.getByRole('button', { name: 'Follow @anna.petrova', exact: true }).waitFor();
    await page.screenshot({ path: path.resolve(__dirname, '../artifacts/profile-connections-followers.png') });
    await page.getByRole('button', { name: 'Follow @anna.petrova', exact: true }).click();
    await page.getByRole('button', { name: 'Unfollow @anna.petrova', exact: true }).waitFor();
    await page.getByRole('textbox').fill('fitness');
    assert.equal(await page.getByRole('button', { name: /Open @.* profile/ }).count(), 1);
    await page.getByRole('tab', { name: 'Seen by', exact: true }).click();
    await page.getByRole('button', { name: 'See back @lina.moreau', exact: true }).waitFor();
    await page.screenshot({ path: path.resolve(__dirname, '../artifacts/profile-connections-seen-by.png') });
    await page.getByRole('button', { name: 'See back @lina.moreau', exact: true }).click();
    assert.equal(await page.getByRole('button', { name: 'See back @lina.moreau', exact: true }).count(), 0);
    assert.deepEqual(errors, []);
    console.log('PASS: connections layout, follow, search, Seen by, See back; previews saved in artifacts.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
