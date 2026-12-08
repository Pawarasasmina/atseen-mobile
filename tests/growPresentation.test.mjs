import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/utils/growPresentation.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const { growLinks, growSourceLink, growProgress, initialGrowCalculator, growEstimate, sliderValue } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

test('source links survive the existing invitation route without query forwarding', () => {
  const base = 'https://atseen.example/invite/c-max-123456abc';
  assert.equal(growSourceLink(base, 'instagram'), `${base}.src-instagram`);
  assert.equal(growSourceLink(`${base}.src-instagram`, 'tiktok'), `${base}.src-tiktok`);
  assert.equal(growSourceLink(base, 'seen'), `${base}.src-seen`);
  assert.equal(growSourceLink('', 'instagram'), '');
  const gift = 'https://atseen.example/profile/max?sendGift=1';
  assert.equal(growSourceLink(gift, 'instagram'), gift);
});

test('shared links retain referral attribution and match the existing gift route', () => {
  const links = growLinks('https://atseen.example/', 'max.name', { creator: 'c-max.name-abc123def', friend: 'f-max.name-abc123def' });
  assert.equal(links.creator, 'https://atseen.example/invite/c-max.name-abc123def');
  assert.equal(links.friend, 'https://atseen.example/invite/f-max.name-abc123def');
  assert.equal(links.gift, 'https://atseen.example/profile/max.name?sendGift=1');
  assert.equal(links.display, 'atseen.example/@max.name');
  const missing = growLinks('https://atseen.example', '', {});
  assert.equal(missing.creator, '');
  assert.equal(missing.gift, '');
  assert.equal(growLinks('https://atseen.example', 'a/b', { creator: 'a/b' }).creator, 'https://atseen.example/invite/a%2Fb');
});

test('feature progress uses backend goals and clamps completed progress', () => {
  const current = growProgress({ counts: { total: 1284, spotlightRemaining: 1216 }, config: { spotlightGoal: 2500 } });
  assert.deepEqual({ total: current.total, goal: current.goal, remaining: current.remaining }, { total: 1284, goal: 2500, remaining: 1216 });
  assert.ok(Math.abs(current.percent - 51.36) < 1e-9);
  assert.deepEqual(growProgress({ counts: { total: 5100 }, config: { spotlightGoal: 5000 } }), { total: 5100, goal: 5000, remaining: 0, percent: 100 });
  assert.deepEqual(growProgress({}), { total: 0, goal: 2500, remaining: 2500, percent: 0 });
  assert.equal(growProgress({ config: { spotlightGoal: 0 } }).percent, 0);
});

test('calculator starts from real monthly creator income with web limits and step sizes', () => {
  assert.deepEqual(initialGrowCalculator([]), { creators: 1, earnings: 25 });
  assert.deepEqual(initialGrowCalculator([{ creatorMonthEarningsAmount: 315 }, { creatorMonthEarningsAmount: 510 }]), { creators: 2, earnings: 425 });
  assert.deepEqual(initialGrowCalculator(Array.from({ length: 60 }, () => ({ creatorMonthEarningsAmount: 6000 }))), { creators: 50, earnings: 3000 });
  assert.deepEqual(growEstimate(3, 500), { monthly: 150, year: 1800 });
  assert.deepEqual(growEstimate(3, 500, 6), { monthly: 150, year: 900 });
});

test('touch sliders clamp off-track drags and snap earnings to $25 increments', () => {
  assert.equal(sliderValue(-30, 300, 1, 50, 1), 1);
  assert.equal(sliderValue(900, 300, 1, 50, 1), 50);
  assert.equal(sliderValue(150, 300, 25, 3000, 25), 1525);
  assert.equal(sliderValue(50, 0, 25, 3000, 25), 25);
});
