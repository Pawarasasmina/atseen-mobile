import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
async function utility(path) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
}
const { storyShareLink, storyExternalLink, storyRecipientBadge } = await utility('../src/utils/storyShare.ts');
const { toggleShareRecipient, remainingShareRecipients } = await utility('../src/utils/seenShare.ts');

test('text-only and inline-emoji profile statuses have visible badges', () => {
  assert.equal(storyRecipientBadge({ activeStatus: { label: 'At @seen' } }, false).kind, 'eye');
  assert.equal(storyRecipientBadge({ activeStatus: { label: 'Coffee break', presetKey: 'custom' } }, false).emoji, '☕');
  assert.equal(storyRecipientBadge({ activeStatus: { label: 'Out exploring 🚲', presetKey: 'custom' } }, false).emoji, '🚲');
  assert.equal(storyRecipientBadge({ activeStatus: { label: 'Available for a chat' } }, false).emoji, '💬');
  assert.equal(storyRecipientBadge({ activeStatus: null }, false), null);
});
test('recipient badges show real profile status, with a check only after selection', () => {
  assert.equal(storyRecipientBadge({ id: 'one', isVerified: true }, false), null);
  assert.equal(storyRecipientBadge({ id: 'one', activeStatus: { presetKey: 'at_seen' } }, false).kind, 'eye');
  assert.equal(storyRecipientBadge({ id: 'one', atSeenActive: true }, false).kind, 'eye');
  assert.equal(storyRecipientBadge({ id: 'one', isVerified: true, activeStatus: { label: 'Celebrating', emoji: '🎉' } }, false).emoji, '🎉');
  assert.equal(storyRecipientBadge({ id: 'one', activeStatus: { label: 'Traveling', emoji: '✈️' } }, false).emoji, '✈️');
  assert.equal(storyRecipientBadge({ id: 'one', activeStatus: { emoji: '☕' } }, true).kind, 'selected');
});
test('all story share actions use the existing web story route', () => {
  assert.equal(storyShareLink('https://atseen.com/', 'story/id'), 'https://atseen.com/stories/story%2Fid');
});
test('external share destinations preserve URLs and encode story titles safely', () => {
  const link = 'https://atseen.com/stories/abc', title = 'Lina’s story & coffee';
  assert.equal(decodeURIComponent(storyExternalLink('whatsapp', link, title, true).split('text=')[1]), `${title}\n${link}`);
  const telegram = new URL(storyExternalLink('telegram', link, title, false));
  assert.equal(telegram.searchParams.get('url'), link); assert.equal(telegram.searchParams.get('text'), title);
  assert.ok(storyExternalLink('messages', link, title, true).startsWith('sms:&body='));
  assert.ok(storyExternalLink('messages', link, title, false).startsWith('sms:?body='));
});
test('selection survives search changes, toggles off, and respects the ten-recipient limit', () => {
  let selected = [];
  for (let i = 0; i < 11; i++) selected = toggleShareRecipient(selected, { id: `${i}` });
  assert.equal(selected.length, 10);
  selected = toggleShareRecipient(selected, { id: '0' }); assert.equal(selected.length, 9);
  selected = toggleShareRecipient(selected, { id: 'search-result' }); assert.equal(selected.length, 10);
  assert.ok(selected.some(person => person.id === 'search-result'));
});
test('partial sends retain only failed recipients so retries do not duplicate delivered messages', () => {
  const selected = [{ id: 'sent' }, { id: 'failed' }];
  assert.deepEqual(remainingShareRecipients(selected, [{ recipientId: 'sent' }]), [{ id: 'failed' }]);
  assert.deepEqual(remainingShareRecipients(selected, []), selected);
});

test('database preset and custom statuses retain their actual icon across profiles and sharing', () => {
  for (const [presetKey, emoji] of [['at_gym', '💪'], ['celebrating', '🎉'], ['traveling', '✈️'], ['coffee_break', '☕'], ['working', '🧑‍💻'], ['relaxing', '🌙'], ['right_now', '⚡']]) {
    assert.equal(storyRecipientBadge({ activeStatus: { presetKey } }, false).emoji, emoji);
  }
  const custom = storyRecipientBadge({ atSeenActive: true, activeStatus: { presetKey: 'custom', emoji: '🎨', label: 'Painting' } }, false);
  assert.equal(custom.kind, 'emoji'); assert.equal(custom.emoji, '🎨'); assert.equal(custom.label, 'Painting');
});
test('cleared, disabled, and expired database statuses never revive stale presence flags', () => {
  assert.equal(storyRecipientBadge({ atSeenActive: true, activeStatus: null }, false), null);
  assert.equal(storyRecipientBadge({ activeStatus: { isActive: false, emoji: '🎉' } }, false), null);
  assert.equal(storyRecipientBadge({ activeStatus: { emoji: '🎉', expiresAt: '2000-01-01T00:00:00Z' } }, false), null);
});
