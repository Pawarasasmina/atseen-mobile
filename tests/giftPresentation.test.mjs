import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { prototypeGiftPreset, resolvedGiftTier, IDLE_MOTIONS } from '../src/utils/giftPresentation.js';
const source = await readFile(new URL('../src/utils/giftCatalogue.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
const { giftRowKey, giftSections, mostGifted } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
test('SectionList visibility can extract keys for gift rows and section headers without crashing', () => {
  const section = giftSections([{ id: 'heart', category: { id: 'feelings', name: 'Feelings' } }])[0];
  assert.equal(giftRowKey(section.data[0], 0), 'gifts:heart');
  assert.equal(giftRowKey(section, 0), 'section:feelings');
  assert.equal(giftRowKey(undefined, 2), 'section:2');
  assert.equal(giftRowKey(null, 3), 'section:3');
  assert.notEqual(giftRowKey(section.data[0]), giftRowKey(section));
});
test('mobile uses the web gift-specific motion and effect presets', () => {
  for (const [name, motion, effect] of [['Caught Feelings', 'beat', 'heartglass'], ['My Star', 'spin', 'heartglass'], ['Night Rider', 'rev', 'car'], ['Offshore', 'bob2', 'boatx'], ['Voltage', 'pulse', 'volt'], ['Butterflies', 'hover', 'heartglass'], ['The Moon', 'floaty', 'moon']]) {
    const preset = prototypeGiftPreset({ name, stars: 5 });
    assert.equal(preset.idleMotion, motion); assert.equal(preset.objectEffect, effect); assert.ok(IDLE_MOTIONS.includes(preset.idleMotion));
  }
  assert.equal(prototypeGiftPreset({ name: 'Unknown gift' }).idleMotion, 'sway');
});
test('gift celebration tiers respect backend configuration, category and price', () => {
  assert.equal(resolvedGiftTier({ celebrationTier: 'SMALL', stars: 1000 }), 'SMALL');
  assert.equal(resolvedGiftTier({ category: { name: 'The Vault' } }), 'VAULT');
  assert.equal(resolvedGiftTier({ name: 'The Moon', stars: 5 }), 'LEGENDARY');
  assert.equal(resolvedGiftTier({ stars: 100 }), 'BIG');
  assert.equal(resolvedGiftTier({ stars: 25 }), 'MID');
});
test('catalogue preserves real category ordering and creates three-column rows', () => {
  const gifts = Array.from({ length: 4 }, (_, i) => ({ id: `feel-${i}`, category: { id: 'feel', name: 'Feelings', sortOrder: 1 } }));
  gifts.unshift({ id: 'life', category: { id: 'life', name: 'Lifestyle', sortOrder: 2 } });
  gifts.push({ id: 'other' }, { id: 'excluded', category: { id: 'most', name: 'Most gifted' } });
  const sections = giftSections(gifts);
  assert.deepEqual(sections.map(section => section.title), ['Feelings', 'Lifestyle', 'Other gifts']);
  assert.deepEqual(sections[0].data.map(row => row.length), [3, 1]);
});
test('Most gifted uses actual recipient usage, without made-up popularity', () => {
  assert.deepEqual(mostGifted([{ id: 'a', receivedCount: 1 }, { id: 'b', receivedCount: 10 }, { id: 'c', receivedCount: 0 }]).map(gift => gift.id), ['b', 'a']);
  assert.deepEqual(mostGifted([{ id: 'no-history' }]), []);
});
