import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import ts from 'typescript';
const source = await readFile(new URL('../src/utils/welcomeCarousel.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
const motion = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);

test('welcome uses the four web stories with the same auto-advance and easing', () => {
  assert.equal(motion.STORY_COUNT, 4);
  assert.equal(motion.WELCOME_INTERVAL_MS, 4200);
  assert.equal(motion.WELCOME_TRANSITION_MS, 760);
  assert.equal(motion.WORLD_TRANSITION_MS, 500);
  assert.deepEqual([0, .25, .5, .75, 1].map(motion.cubicInOut), [0, .0625, .5, .9375, 1]);
});
test('story scrolling snaps to the nearest card without wrapping past the edges', () => {
  assert.equal(motion.closestStory(-100, 300), 0);
  assert.equal(motion.closestStory(149, 300), 0);
  assert.equal(motion.closestStory(151, 300), 1);
  assert.equal(motion.closestStory(600, 300), 2);
  assert.equal(motion.closestStory(1300, 300), 3);
});
test('vertical Worlds gestures do not change stories, and edge drags resist overscroll', () => {
  assert.equal(motion.gestureAxis(3, 5, true), null);
  assert.equal(motion.gestureAxis(20, 80, true), 'y');
  assert.equal(motion.gestureAxis(80, 20, true), 'x');
  assert.equal(motion.gestureAxis(20, 80, false), 'x');
  assert.equal(motion.settleWorld(0, -56), 1);
  assert.equal(motion.settleWorld(1, -55), 1);
  assert.equal(motion.settleWorld(1, 56), 0);
  assert.equal(motion.settleWorld(2, -100), 2);
  assert.equal(motion.worldDrag(0, 100), 20);
  assert.equal(motion.worldDrag(2, -100), -20);
  assert.equal(motion.worldDrag(1, -100), -100);
});
test('welcome and topic videos are the exact web assets, including the crown and coin', async () => {
  const files = [...['paris', 'gym', 'surf', 'food', 'dubai', 'fashion', 'beach', 'city', 'coffee'].map(name => [`videos/${name}.mp4`, `${name}.mp4`]), ['images/a_crown.png', 'a_crown.png'], ['images/goldcoin.png', 'goldcoin.png']];
  for (const [web, mobile] of files) {
    const [a, b] = await Promise.all([readFile(new URL(`../../frontend/src/assets/${web}`, import.meta.url)), readFile(new URL(`../assets/onboarding/${mobile}`, import.meta.url))]);
    const hash = value => createHash('sha256').update(value).digest('hex');
    assert.equal(hash(a), hash(b), mobile);
  }
});
test('welcome and topic copy stays aligned with the web in all eight supported languages', async () => {
  const mobile = JSON.parse(await readFile(new URL('../assets/onboarding/copy.json', import.meta.url), 'utf8'));
  const topics = JSON.parse(await readFile(new URL('../assets/onboarding/topics.json', import.meta.url), 'utf8'));
  const en = JSON.parse(await readFile(new URL('../../frontend/src/i18n/locales/en.json', import.meta.url), 'utf8'));
  for (const [language, messages] of Object.entries(mobile)) {
    const web = JSON.parse(await readFile(new URL(`../../frontend/src/i18n/locales/${language}.json`, import.meta.url), 'utf8'));
    for (const [key, value] of Object.entries(messages)) assert.equal(value, web[key] || en[key] || key, `${language}: ${key}`);
    for (const topic of topics) {
      assert.equal(topic.stories.length, 3);
      assert.ok(messages[topic.labelKey]);
      for (const story of topic.stories) assert.ok(messages[story.titleKey]);
    }
  }
});
