import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = (await readFile(new URL('../src/services/resumeOnboarding.ts', import.meta.url), 'utf8'))
  .replace("import { api } from './api';", 'const api = globalThis.__onboardingApi;')
  .replace("import { preAuthOnboarding } from './preAuthOnboarding';", 'const preAuthOnboarding = globalThis.__onboardingDraft;');
const compile = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;

test('interests chosen before signup transfer to the authenticated server flow and survive a failed save', async () => {
  let step = 'welcome', fail = false, cleared = 0;
  const calls = [];
  const state = () => ({ onboarding: { currentStep: step, status: step === 'completed' ? 'completed' : 'in_progress' }, categories: ['Travel', 'Food', 'Music'].map(id => ({ id })) });
  globalThis.__onboardingApi = {
    getOnboarding: async token => { assert.equal(token, 'new-session'); return state(); },
    saveOnboarding: async (action, payload, token) => {
      calls.push({ action, payload, token });
      if (action === 'interests' && fail) throw new Error('Connection interrupted');
      step = action === 'welcome' ? 'interests' : 'account-type';
      return state();
    },
  };
  globalThis.__onboardingDraft = { read: async () => ['Travel', 'Food', 'Music', 'unsupported'], clear: async () => { cleared++; } };
  const { resumeOnboarding } = await import(`data:text/javascript;base64,${Buffer.from(compile).toString('base64')}`);
  fail = true;
  await assert.rejects(resumeOnboarding('new-session'), /Connection interrupted/);
  assert.equal(step, 'interests'); assert.equal(cleared, 0, 'failed API save preserves the pre-authentication draft');
  fail = false;
  assert.equal((await resumeOnboarding('new-session')).onboarding.currentStep, 'account-type');
  assert.equal(cleared, 1);
  assert.deepEqual(calls.at(-1), { action: 'interests', payload: { interestIds: ['Travel', 'Food', 'Music'] }, token: 'new-session' });
  assert.equal(calls.filter(call => call.action === 'welcome').length, 1, 'retries resume rather than restarting welcome');
  const count = calls.length;
  step = 'completed';
  await resumeOnboarding('new-session');
  assert.equal(calls.length, count, 'completed accounts do not consume draft interests or restart onboarding');
  delete globalThis.__onboardingApi; delete globalThis.__onboardingDraft;
});
