// Browser lifecycle regression test for the real tab host; native Views and
// AppState are adapted to DOM nodes. Uses the workspace's existing web tooling.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const webRoot = [path.resolve(__dirname, '../..'), path.resolve(__dirname, '../../frontend')]
  .find(root => fs.existsSync(path.join(root, 'node_modules/@playwright/test')));
if (!webRoot) throw new Error('Install the web test dependencies before running this check.');
const { build } = require(require.resolve('esbuild', { paths: [webRoot] }));
const { chromium } = require(require.resolve('@playwright/test', { paths: [webRoot] }));

(async () => {
  const nativeShim = `
    import React from 'react';
    export const AppState = { currentState: 'active', addEventListener(_, fn) {
      window.appStateListeners ??= new Set(); window.appStateListeners.add(fn);
      return { remove: () => window.appStateListeners.delete(fn) };
    }};
    export const Keyboard = { dismiss() {} };
    export const StyleSheet = { create: x => x, absoluteFill: { position: 'absolute', inset: 0 } };
    export function View({children, style, accessibilityElementsHidden, pointerEvents}) {
      return <div aria-hidden={accessibilityElementsHidden} style={{...Object.assign({}, ...(Array.isArray(style) ? style.filter(Boolean) : [style])), pointerEvents}}>{children}</div>;
    }
  `;
  const result = await build({
    stdin: { contents: `
      import React, {useEffect, useState} from 'react';
      import {createRoot} from 'react-dom/client';
      import {RetainedTabs, useScreenActive} from '../src/components/RetainedTabs';
      window.mounts = {}; window.unmounts = {};
      function Screen({tab}) {
        const active = useScreenActive(), [value, setValue] = useState('');
        useEffect(() => { window.mounts[tab] = (window.mounts[tab] || 0) + 1; return () => { window.unmounts[tab] = (window.unmounts[tab] || 0) + 1; }; }, []);
        return <section id={tab} data-active={String(active)}>
          <input id={tab + '-input'} value={value} onChange={e => setValue(e.target.value)} />
          <div id={tab + '-scroll'} style={{height:100,overflow:'auto'}}><div style={{height:2000}}>Loaded content</div></div>
        </section>;
      }
      function Harness() {
        const [tab,setTab] = useState('seen'), [covered,setCovered] = useState(false), [account,setAccount] = useState('a');
        window.harness = {setTab,setCovered,setAccount};
        return <RetainedTabs key={account} activeTab={tab} covered={covered} renderTab={name => <Screen tab={name} />} />;
      }
      createRoot(document.getElementById('root')).render(<Harness />);
    `, resolveDir: __dirname, sourcefile: 'retained-tabs-harness.tsx', loader: 'tsx' },
    bundle: true, write: false, platform: 'browser', jsx: 'automatic',
    plugins: [{ name: 'native-test-host', setup(b) {
      b.onResolve({filter: /^react-native$/}, () => ({path: 'react-native', namespace: 'test-native'}));
      b.onLoad({filter: /.*/, namespace: 'test-native'}, () => ({contents: nativeShim, loader:'jsx', resolveDir: webRoot}));
      b.onResolve({filter: /^react(?:-dom)?(?:\/|$)/}, args => ({path: require.resolve(args.path, {paths:[webRoot]})}));
    }}],
  });
  const browser = await chromium.launch({channel: 'msedge', headless: true});
  try {
    const page = await browser.newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.setContent('<div id="root" style="height:600px;display:flex"></div>');
    await page.addScriptTag({content: result.outputFiles[0].text});
    await page.waitForFunction(() => window.mounts?.seen === 1);
    assert.deepEqual(await page.evaluate(() => window.mounts), {seen: 1}, 'unvisited tabs stay unmounted');
    await page.locator('#seen-input').fill('retained draft');
    await page.locator('#seen-scroll').evaluate(el => { el.scrollTop = 175; });
    for (const tab of ['discover','messages','profile','wall','seen','profile','seen']) {
      await page.evaluate(tab => window.harness.setTab(tab), tab);
      await page.waitForFunction(tab => document.getElementById(tab)?.dataset.active === 'true', tab);
    }
    assert.deepEqual(await page.evaluate(() => window.mounts), {seen:1,discover:1,messages:1,profile:1,wall:1}, 'returning tabs never remount or repeat initial fetch effects');
    assert.deepEqual(await page.evaluate(() => window.unmounts), {}, 'switching tabs never unmounts content');
    assert.equal(await page.locator('#seen-input').inputValue(), 'retained draft');
    assert.equal(await page.locator('#seen-scroll').evaluate(el => el.scrollTop), 175);
    assert.equal(await page.locator('#discover').getAttribute('data-active'), 'false', 'hidden tabs pause activity');
    assert.equal(await page.locator('#discover').evaluate(el => el.parentElement.getAttribute('aria-hidden')), 'true');
    await page.evaluate(() => window.harness.setCovered(true));
    await page.waitForFunction(() => document.getElementById('seen').dataset.active === 'false');
    await page.evaluate(() => window.harness.setCovered(false));
    await page.waitForFunction(() => document.getElementById('seen').dataset.active === 'true');
    assert.equal(await page.locator('#seen-input').inputValue(), 'retained draft', 'create flows retain their underlying tab');
    await page.evaluate(() => window.appStateListeners.forEach(fn => fn('background')));
    await page.waitForFunction(() => document.getElementById('seen').dataset.active === 'false');
    await page.evaluate(() => window.appStateListeners.forEach(fn => fn('active')));
    await page.waitForFunction(() => document.getElementById('seen').dataset.active === 'true');
    await page.evaluate(() => window.harness.setAccount('b'));
    await page.waitForFunction(() => window.mounts.seen === 2);
    assert.equal(await page.locator('#seen-input').inputValue(), '', 'account changes clear previous account state');
    assert.equal(await page.locator('#discover').count(), 0, 'previous account tabs are removed');
    assert.deepEqual(errors, []);
    console.log('PASS: lazy tabs, no remount/refetch, preserved draft/scroll, hidden activity/accessibility, create flow, foreground state, account isolation');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
