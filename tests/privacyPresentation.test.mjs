import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile(new URL('../src/utils/privacyPresentation.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const { privacyToggleNotice, clearReadReceipts, messageAudience, nextMessageAudience, messageAudienceLabels } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

test('message audience cycles through the prototype choices and resolves legacy settings', () => {
  let current = messageAudience({});
  assert.equal(messageAudienceLabels[current], 'Everyone');
  current = nextMessageAudience(current);
  assert.equal(messageAudienceLabels[current], 'People I follow');
  current = nextMessageAudience(current);
  assert.equal(messageAudienceLabels[current], 'No one');
  assert.equal(nextMessageAudience(current), 'everyone');
  assert.equal(messageAudience({ allowDirectMessages: false }), 'no_one');
  assert.equal(messageAudience({ messageAudience: 'following', allowDirectMessages: true }), 'following');
  assert.equal(messageAudience({ messageAudience: 'no_one', allowDirectMessages: true }), 'no_one');
  assert.equal(messageAudience({ messageAudience: 'invalid', allowDirectMessages: false }), 'no_one');
});

test('both privacy switches explain reciprocal visibility when disabled', () => {
  assert.equal(privacyToggleNotice('activityStatus', true), 'Activity status on');
  assert.equal(privacyToggleNotice('activityStatus', false), 'Activity status off — you won’t see others’ either');
  assert.equal(privacyToggleNotice('readReceipts', true), 'Read receipts on');
  assert.equal(privacyToggleNotice('readReceipts', false), 'Read receipts off — you won’t see others’ either');
});

test('privacy refresh removes cached direct and group receipts without losing delivery or mutating cache input', () => {
  const input = [{ lastMessage: { id: 'read', readAt: true, delivered: false, body: 'Hello' } }, { messages: [{ id: 'unread', readAt: null, delivered: true, readBy: [{ userId: 'reader', read: true }] }] }];
  const output = clearReadReceipts(input);
  assert.equal(output[0].lastMessage.readAt, null);
  assert.equal(output[0].lastMessage.delivered, true);
  assert.equal(output[0].lastMessage.body, 'Hello');
  assert.equal(output[1].messages[0].delivered, true);
  assert.deepEqual(output[1].messages[0].readBy, []);
  assert.equal(input[0].lastMessage.readAt, true);
  assert.equal(input[1].messages[0].readBy.length, 1);
  assert.equal(clearReadReceipts(null), null);
});
