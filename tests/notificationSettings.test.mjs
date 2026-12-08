import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile(new URL('../src/utils/notificationSettings.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText;
const { sheetPreferences, notificationPayload, loadNotificationWeek } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
test('legacy preferences, aggregate inApp, and hidden preferences match web mapping', () => {
  assert.equal(sheetPreferences({ inApp: false }).comments, false);
  assert.equal(sheetPreferences({ inApp: false }).messages, true);
  const off = Object.fromEntries(['comments','reactions','followers','saves','reposts','messages','directAccess'].map(key => [key, false]));
  const current = { ...off, email: false, marketing: true, gifts: false };
  assert.equal(notificationPayload(current, 'comments', false).inApp, false);
  const next = notificationPayload(current, 'messages', true);
  assert.equal(next.inApp, true);
  assert.equal(next.email, false);
  assert.equal(next.marketing, true);
  assert.equal(current.messages, false);
  assert.deepEqual(notificationPayload(current, 'comments', true, 'admin'), { email: false, inApp: true, security: true });
});
test('first week paginates real received activity and shows one event per day', async () => {
  const pages = [];
  const cards = await loadNotificationWeek(async page => {
    pages.push(page);
    return page === 1 ? { items: [{ id:'new', createdAt:'2026-12-07T15:00:00Z', title:'Newer' }, { id:'view', createdAt:'2026-12-06T10:00:00Z', title:'View', type:'profile_view' }], pageInfo:{ hasMore:true } } : { items:[{ id:'early', createdAt:'2026-12-07T10:00:00Z', title:'Earlier' }, { id:'received', createdAt:'2026-12-05T10:00:00Z', description:'Real reply' }, { id:'sent', createdAt:'2026-12-04T10:00:00Z', title:'Sent', direction:'sent' }, { id:'old', createdAt:'2026-11-01T10:00:00Z', title:'Old' }], pageInfo:{hasMore:true} };
  }, '2026-12-01T00:00:00Z');
  assert.deepEqual(pages, [1,2]);
  assert.deepEqual(cards.map(card => card.id), ['received', 'early']);
  assert.deepEqual(await loadNotificationWeek(async () => ({items:[]}), 'invalid'), []);
});

test('first-week cards match the web aggregation for actual backend events', async () => {
  const webSource = await readFile(new URL('../../frontend/src/utils/firstWeekActivity.js', import.meta.url), 'utf8');
  const { firstWeekActivity } = await import(`data:text/javascript;base64,${Buffer.from(webSource).toString('base64')}`);
  const since = '2026-12-01T00:00:00Z';
  const items = [
    { id: 'quiet-view', type: 'profile_viewed', title: 'View', createdAt: '2026-12-02T05:00:00Z' },
    { id: 'reply', title: 'A reply to your comment', createdAt: '2026-12-03T05:00:00Z' },
    { id: 'second-reply', message: 'Another reply', createdAt: '2026-12-03T06:00:00Z' },
    { _id: 'save', description: 'Your Seen was saved', createdAt: '2026-12-06T12:00:00Z' },
    { id: 'future', title: 'Outside window', createdAt: '2026-12-08T05:00:00Z' },
    { id: 'invalid', title: 'Invalid date', createdAt: 'bad-date' },
  ];
  const expected = firstWeekActivity(items, since).map(({ day, ...card }) => card);
  assert.deepEqual(await loadNotificationWeek(async () => ({ items }), since), expected);
});
test('closing the first-week sheet stops loading further pages', async () => {
  const controller = new AbortController();
  let calls = 0;
  const cards = await loadNotificationWeek(async () => {
    calls++; controller.abort();
    return { items: [{ id: 'reply', title: 'Reply', createdAt: '2026-12-03T05:00:00Z' }], pageInfo: { hasMore: true } };
  }, '2026-12-01T00:00:00Z', controller.signal);
  assert.equal(calls, 1);
  assert.equal(cards.length, 1);
  await loadNotificationWeek(async () => { throw new Error('Must not fetch after close'); }, '2026-12-01T00:00:00Z', controller.signal);
});
