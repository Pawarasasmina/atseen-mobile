import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const timeout = ts.transpileModule(await readFile(new URL('../src/utils/requestTimeout.ts', import.meta.url), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const source = (await readFile(new URL('../src/services/api.ts', import.meta.url), 'utf8')).replace("'../utils/requestTimeout'", JSON.stringify(`data:text/javascript;base64,${Buffer.from(timeout).toString('base64')}`));
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const { api, setAccessTokenProvider } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

test('dashboard, growth and weekly shares use authenticated shared backend data without changing values', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  const payloads = {
    '/creator/dashboard': { creatorPath: { completed: 0, total: 4 }, overview: { responseRate: { value: null, medianResponseMinutes: null }, reach: { value: 0, changePercent: null } }, earnings: { thisMonth: 12.35, bySource: { gifts: 12.35 }, recent: [] } },
    '/creator/grow': { counts: { total: 7, spotlightRemaining: 2493 }, config: { spotlightGoal: 2500 }, earnings: null },
    '/shares/weekly-summary': { items: [{ shares: 3 }, { shares: 4 }] },
  };
  setAccessTokenProvider(() => 'creator-session');
  globalThis.fetch = async (url, options) => {
    const path = new URL(url).pathname.replace(/^\/api/, '');
    calls.push({ path, options });
    return Response.json({ data: payloads[path] });
  };
  try {
    assert.deepEqual(await api.getCreatorDashboard(), payloads['/creator/dashboard']);
    assert.deepEqual(await api.getCreatorGrow(), payloads['/creator/grow']);
    assert.deepEqual(await api.getCreatorWeeklyShares(), payloads['/shares/weekly-summary']);
    assert.deepEqual(calls.map(call => call.path), Object.keys(payloads));
    assert.ok(calls.every(call => call.options.headers.Authorization === 'Bearer creator-session' && call.options.credentials === 'include' && !call.options.body && (!call.options.method || call.options.method === 'GET')));
    globalThis.fetch = async () => Response.json({ message: 'Dashboard access unavailable' }, { status: 403 });
    await assert.rejects(api.getCreatorDashboard(), error => error.status === 403 && error.message === 'Dashboard access unavailable');
  } finally {
    globalThis.fetch = originalFetch;
    setAccessTokenProvider(null);
  }
});
