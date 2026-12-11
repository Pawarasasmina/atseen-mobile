const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const webRoot = path.resolve(__dirname, '../../frontend');
const { build } = require(require.resolve('esbuild', { paths: [webRoot] }));
const { chromium } = require(require.resolve('@playwright/test', { paths: [webRoot] }));
const native = `import React from 'react';
const flatten=s=>Object.assign({},...(Array.isArray(s)?s.filter(Boolean).map(flatten):[s||{}]));
const style=s=>{const v=flatten(s);for(const [key,sides]of Object.entries({paddingHorizontal:['paddingLeft','paddingRight'],paddingVertical:['paddingTop','paddingBottom']})){if(key in v){for(const side of sides)v[side]=v[key];delete v[key]}}if(typeof v.lineHeight==='number')v.lineHeight+='px';if(v.borderWidth)v.borderStyle='solid';return v};
const base={display:'flex',flexDirection:'column',position:'relative',boxSizing:'border-box',minWidth:0};
export const StyleSheet={create:x=>x};
export const View=({children,style:s,...rest})=><div style={{...base,...style(s)}}>{children}</div>;
export const Text=({children,style:s})=><span style={style(s)}>{children}</span>;
export const Pressable=({children,style:s,onPress,accessibilityLabel})=><button aria-label={accessibilityLabel} onClick={onPress} style={{...base,border:0,background:'transparent',padding:0,textAlign:'left',fontFamily:'inherit',cursor:'pointer',...style(s)}}>{children}</button>;`;
const icons = `import React from 'react';const paths={settings:'M9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0', 'message-circle':'M21 11.5a8 8 0 0 1-8 8 8 8 0 0 1-4-1L3 21l1.5-6A8 8 0 1 1 21 11.5Z','bar-chart-2':'M5 20V10 M12 20V4 M19 20V14','chevron-right':'m9 6 6 6-6 6'};export const Feather=({name,size,color,style})=><svg width={size} height={size} viewBox="0 0 24 24" style={{flexShrink:0,...style}} fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;`;
const svg = `import React from 'react';export default ({children,style,...p})=><svg {...p} style={style}>{children}</svg>;export const Circle=p=><circle {...p}/>;export const Defs=p=><defs {...p}/>;export const RadialGradient=p=><radialGradient {...p}/>;export const Stop=p=><stop {...p}/>;export const Ellipse=({rotation,origin,...p})=><ellipse {...p} transform={rotation?'rotate('+rotation+' '+origin.replace(',',' ')+')':undefined}/>;`;
(async () => {
  const result = await build({ stdin: { contents: `import React,{useState}from'react';import{createRoot}from'react-dom/client';import{ProfileWorldCard}from'../src/components/profile/ProfileWorldCard';import{ProfileCreatorTools}from'../src/components/profile/ProfileCreatorTools';
window.actions=[];function App(){const[zero,setZero]=useState(false);window.showZero=()=>setZero(true);return<div style={{padding:'0 20px',display:'flex',flexDirection:'column'}}><ProfileWorldCard world={{title:'Morning Discipline',memberCount:zero?0:12,monthlyIncomeUsd:zero?0:588,memberPreview:zero?[]:[{id:'a'},{id:'b'},{id:'c'}]}} onPress={()=>window.actions.push('world')}/><ProfileCreatorTools waiting={zero?0:3} joined={zero?0:1284} business={false} onDirectAccess={()=>window.actions.push('inbox')} onSettings={()=>window.actions.push('settings')} onDashboard={()=>window.actions.push('dashboard')}/></div>};createRoot(document.getElementById('root')).render(<App/>);`, resolveDir: __dirname, loader: 'tsx' }, bundle: true, write: false, platform: 'browser', jsx: 'automatic', plugins: [{ name: 'native-preview', setup(b) {
    const rules = [[/^react-native$/, 'native'], [/^@expo\/vector-icons$/, 'icons'], [/^react-native-svg$/, 'svg'], [/\/Avatar$/, 'avatar']];
    for (const [filter, name] of rules) b.onResolve({ filter }, () => ({ path: name, namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, ({ path: name }) => ({ contents: name === 'native' ? native : name === 'icons' ? icons : name === 'svg' ? svg : `import React from'react';export const Avatar=({user,size})=><span style={{display:'block',width:size,height:size,borderRadius:'50%',background:({a:'#B68B75',b:'#D0AD7F',c:'#8B6E67'})[user.id]}}/>;`, loader: 'jsx', resolveDir: webRoot }));
    b.onResolve({ filter: /^react(?:-dom)?(?:\/|$)/ }, args => ({ path: require.resolve(args.path, { paths: [webRoot] }) }));
  } }] });
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 260 } }), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setContent('<style>body{margin:0;background:#0A0C0F;color:#FFF;font-family:Arial,sans-serif}</style><div id="root"></div>');
    await page.addScriptTag({ content: result.outputFiles[0].text });
    await page.getByText('Your World').waitFor();
    assert.ok((await page.locator('body').innerText()).includes('$588'));
    await page.getByRole('button', { name: 'Open world Morning Discipline', exact: true }).click();
    await page.getByRole('button', { name: 'Direct Access inbox', exact: true }).click();
    await page.getByRole('button', { name: 'Direct Access settings', exact: true }).click();
    await page.getByRole('button', { name: 'Professional dashboard', exact: true }).click();
    assert.deepEqual(await page.evaluate(() => window.actions), ['world', 'inbox', 'settings', 'dashboard']);
    fs.mkdirSync(path.resolve(__dirname, '../artifacts'), { recursive: true });
    await page.screenshot({ path: path.resolve(__dirname, '../artifacts/profile-owner-cards.png') });
    await page.evaluate(() => window.showZero());
    await page.getByText('0 joined through your link', { exact: true }).waitFor();
    assert.ok((await page.locator('body').innerText()).includes('$0'));
    for (const width of [320, 375, 430]) {
      await page.setViewportSize({ width, height: 300 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `No horizontal overflow at ${width}px`);
      const cardWidth = await page.getByRole('button', { name: 'Open world Morning Discipline', exact: true }).evaluate(element => element.getBoundingClientRect().width);
      assert.ok(Math.abs(cardWidth - (width - 40)) < 1, `World card fills the profile column at ${width}px`);
    }
    await page.setViewportSize({ width: 375, height: 260 });
    await page.screenshot({ path: path.resolve(__dirname, '../artifacts/profile-owner-cards-zero.png') });
    assert.deepEqual(errors, []);
    console.log('PASS: owner-card layout at 320/375/430px, real and zero counts, and World/inbox/settings/dashboard actions.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
