import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
async function load(file) {
  const { outputText } = ts.transpileModule(await readFile(new URL(file, import.meta.url), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
}
const { memberTicketData, ticketShareData, ticketStoryMetadata, ticketStoryRoute, ticketStoryFrame } = await load('../src/utils/memberTicket.ts');
const { api, setAccessTokenProvider } = await load('../src/services/api.ts');
test('tickets use the account join date and city, and honor the web eligibility and visibility rules', () => {
  const profile = { memberNumber: 1292, joinedAt: '2025-06-10T12:00:00Z', city: 'Dubai' };
  const ticket = memberTicketData(profile);
  assert.equal(ticket.label, '№1,292');
  assert.equal(ticket.date, 'June 10, 2025');
  assert.equal(ticket.footer, 'One of the first in Dubai.');
  for (const memberNumber of [0, -1, 10001, 1.5, NaN, '1292']) assert.equal(memberTicketData({ ...profile, memberNumber }), null);
  assert.equal(memberTicketData({ ...profile, showMemberNumber: false }), null);
  assert.equal(memberTicketData({ memberNumber: 1 }).date, '');
  assert.equal(memberTicketData({ memberNumber: 10000, joinedAt: 'invalid' }).date, '');
  assert.equal(memberTicketData({}, { memberNumber: 44, city: 'Colombo', createdAt: profile.joinedAt }).label, '№44');
  assert.equal(memberTicketData({ showMemberNumber: false }, { memberNumber: 44 }), null);
});
test('ticket shares use canonical profile routes, with no fabricated city or number', () => {
  const ticket = memberTicketData({ memberNumber: 7 });
  const share = ticketShareData(ticket, 'nethmi.dev', 'https://atseen.example/');
  assert.equal(share.url, 'https://atseen.example/profile/nethmi.dev');
  assert.equal(share.title, 'I’m №7 on @seen');
  assert.equal(share.previewText, 'One of the first on @seen — join me');
  const metadata = ticketStoryMetadata(ticket, share.route);
  assert.equal(metadata.flattened, true);
  assert.equal(metadata.sharedCard.kind, 'ticket');
  assert.equal(ticketStoryRoute(metadata.sharedCard), share.route);
  assert.equal(ticketStoryRoute({ kind: 'ticket', destinationRoute: 'https://external.example' }), null);
  assert.equal(ticketStoryRoute({ kind: 'note', destinationRoute: share.route }), null);
  const frame = ticketStoryFrame(360, 640);
  assert.deepEqual(frame, { left: 71, top: 110, width: 218, height: 349 });
});
test('mobile ticket sending delegates authoritative ticket data to the existing backend', async () => {
  const original = globalThis.fetch, calls = [];
  setAccessTokenProvider(() => 'owner-token');
  globalThis.fetch = async (url, options) => {
    calls.push({ path: new URL(url).pathname, options });
    return Response.json({ data: { sent: [{ recipientId: 'one' }], failed: [{ recipientId: 'two', message: 'Not allowed' }] } });
  };
  try {
    const result = await api.sendSharedTicket('owner-id', ['one', 'two'], '  Join me  ');
    assert.equal(calls[0].path, '/api/messages/share');
    assert.deepEqual(JSON.parse(calls[0].options.body), { recipientIds: ['one', 'two'], text: 'Join me', sharedContent: { contentType: 'ticket', contentId: 'owner-id' } });
    assert.equal(result.failed[0].recipientId, 'two');
    assert.equal(calls.length, 1);
    assert.ok(calls.every(call => call.options.headers.Authorization === 'Bearer owner-token' && call.options.credentials === 'include'));
  } finally { globalThis.fetch = original; setAccessTokenProvider(null); }
});

test('edited ticket link frame follows position and scale within letterboxed story media', () => {
  const frame = ticketStoryFrame(400, 800, 9 / 16, { x: 60, y: 40, scale: 1.5, frameWidth: 248 / 360, frameHeight: 397 / 640 });
  assert.ok(Math.abs(frame.left + frame.width / 2 - 240) < .001);
  assert.ok(Math.abs(frame.top + frame.height / 2 - (400 / (9 / 16) * .4 + (800 - 400 / (9 / 16)) / 2)) < .001);
  assert.ok(Math.abs(frame.width - 400 * 248 / 360 * 1.5) < .001);
});
