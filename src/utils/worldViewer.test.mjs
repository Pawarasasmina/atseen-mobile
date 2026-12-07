import assert from 'node:assert/strict';
import test from 'node:test';
import { worldOffer, worldMemberAccess, worldStories } from './worldViewer.ts';

test('checkout uses the server offer and never invents an introductory discount', () => {
  assert.deepEqual(worldOffer({ pricing: { starsAmount: 290 } }), { regular: 290, price: 290, available: true });
  assert.equal(worldOffer({ pricing: { starsAmount: 290 }, membershipOffer: { introPrice: 145 } }).price, 145);
  assert.equal(worldOffer({ pricing: { starsAmount: 290 }, membershipOffer: { introPrice: 400 } }).price, 290);
  assert.equal(worldOffer({ paymentAvailable: false, pricing: { starsAmount: 290 } }).available, false);
  assert.equal(worldOffer({ membershipOffer: { enabled: false, regularPrice: 290 } }).available, false);
  assert.equal(worldOffer(null).available, false);
});

test('World subscription offer takes precedence over the one-time purchase flag', () => {
  const world = { kind: 'PREMIUM', paymentAvailable: false, pricing: { starsAmount: 290 }, membershipOffer: { enabled: true, regularPrice: 290, introPrice: null } };
  assert.deepEqual(worldOffer(world), { regular: 290, price: 290, available: true });
  assert.equal(worldOffer({ ...world, membershipOffer: { enabled: true, regularPrice: 290, introPrice: 145 } }).price, 145);
  assert.equal(worldOffer({ ...world, paymentAvailable: true, membershipOffer: { enabled: false, regularPrice: 290 } }).available, false);
  assert.equal(worldOffer({ ...world, membershipOffer: { enabled: true, regularPrice: 0 } }).available, false);
});

test('expired membership cannot unlock the member UI, while owner access remains valid', () => {
  assert.equal(worldMemberAccess({ viewer: { isMember: true, currentPeriodEnd: '2000-01-01' } }), false);
  assert.equal(worldMemberAccess({ viewer: { isMember: true, currentPeriodEnd: '2099-01-01' } }), true);
  assert.equal(worldMemberAccess({ viewer: { isOwner: true } }), true);
  assert.equal(worldMemberAccess({ access: 'ACTIVE_PREMIUM_MEMBER' }), true);
  assert.equal(worldMemberAccess({ access: 'PREVIEW' }), false);
});

test('story rail uses designated World stories, preserving server locks and excluding chapter illustrations', () => {
  const media = { secureUrl: 'https://example.com/story.jpg' };
  const items = worldStories({ chapters: [{ title: 'World story', locked: true, blocks: [
    { type: 'IMAGE', media },
    { type: 'TEXT', metadata: { storyPreview: true }, media },
    { type: 'IMAGE', metadata: { storyPreview: true, caption: 'Hello' }, media },
    { type: 'VIDEO', metadata: { storyPreview: true } },
  ] }] });
  assert.equal(items.length, 1);
  assert.equal(items[0].caption, 'Hello');
  assert.equal(items[0].locked, true);
});
