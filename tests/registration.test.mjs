import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const encode = text => `data:text/javascript;base64,${Buffer.from(text).toString('base64')}`;
const compile = source => ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const usernameSource = await readFile(new URL('../src/utils/username.ts', import.meta.url), 'utf8');
const usernameUrl = encode(compile(usernameSource));
const username = await import(usernameUrl);
const webUsername = await import(encode(await readFile(new URL('../../frontend/src/utils/username.js', import.meta.url), 'utf8')));
const checker = await import(encode(compile((await readFile(new URL('../src/services/registrationUsername.ts', import.meta.url), 'utf8')).replace("'../utils/username'", JSON.stringify(usernameUrl)))));
const birthday = await import(encode(compile(await readFile(new URL('../src/utils/registrationBirthday.ts', import.meta.url), 'utf8'))));

test('mobile username normalization, name generation, validation and suggestions match the web', () => {
  for (const value of ['@@Max Smith!', 'USER..Name', '.start', 'ab', 'valid_name', 'a'.repeat(31)]) {
    assert.equal(username.normalizeUsernameInput(value), webUsername.normalizeUsernameInput(value));
    assert.equal(username.usernameValidationError(value), webUsername.usernameValidationError(value));
  }
  for (const names of [['Max', 'Smith'], ['Élodie', 'Dubois'], ['Анна', 'Петрова'], ['Олена', 'Коваль'], ['Max', '']]) {
    assert.equal(username.usernameFromName(...names), webUsername.usernameFromName(...names));
    assert.deepEqual(username.usernameSuggestions(...names), webUsername.usernameSuggestions(...names));
    assert.ok(username.usernameSuggestions(...names).every(value => !username.usernameValidationError(value)));
  }
});
test('available usernames show the public URL and taken names offer only verified alternatives', async () => {
  const updates = [], calls = [];
  const check = async name => { calls.push(name); return { username: name, available: name === 'max.smith' || name === 'max_smith' }; };
  await checker.checkRegistrationUsername('max.smith', 'Max', 'Smith', check, () => true, state => updates.push(state));
  assert.equal(updates.at(-1).status, 'available');
  assert.equal(updates.at(-1).message, '✓ atseen.com/max.smith');
  updates.length = 0; calls.length = 0;
  await checker.checkRegistrationUsername('maxsmith', 'Max', 'Smith', check, () => true, state => updates.push(state));
  assert.ok(updates.some(state => state.suggestionsBusy));
  assert.deepEqual(updates.at(-1).suggestions, ['max.smith', 'max_smith']);
  assert.ok(updates.at(-1).suggestions.every(name => calls.includes(name)));
});
test('a response for an old username cannot overwrite the new input or start suggestion requests', async () => {
  let resolve, current = true;
  const updates = [], calls = [];
  const check = name => { calls.push(name); return new Promise(done => { resolve = done; }); };
  const pending = checker.checkRegistrationUsername('old.name', 'Max', 'Smith', check, () => current, state => updates.push(state));
  current = false;
  resolve({ username: 'old.name', available: false });
  await pending;
  assert.equal(updates.length, 1);
  assert.equal(updates[0].status, 'checking');
  assert.deepEqual(calls, ['old.name']);
});
test('late suggestion replies are discarded and outages do not mark a username available', async () => {
  let current = true;
  const updates = [], suggestions = [];
  const pending = checker.checkRegistrationUsername('maxsmith', 'Max', 'Smith', async name => {
    if (name === 'maxsmith') return { username: name, available: false };
    return new Promise(resolve => suggestions.push(() => resolve({ username: name, available: true })));
  }, () => current, state => updates.push(state));
  await new Promise(resolve => setImmediate(resolve));
  const count = updates.length;
  current = false; suggestions.forEach(resolve => resolve()); await pending;
  assert.equal(updates.length, count);
  await checker.checkRegistrationUsername('valid.name', 'Max', 'Smith', async () => { throw Object.assign(new Error('Rate limit'), { status: 429 }); }, () => true, state => updates.push(state));
  assert.equal(updates.at(-1).status, 'error');
  assert.match(updates.at(-1).message, /temporarily unavailable/);
});
test('invalid usernames never reach the availability endpoint', async () => {
  let called = false, result;
  await checker.checkRegistrationUsername('bad..name', '', '', async () => { called = true; }, () => true, state => { result = state; });
  assert.equal(called, false); assert.equal(result.status, 'error');
});
test('birthday masks DD.MM.YYYY and submits ISO only for valid adult birthdays', () => {
  const now = new Date('2026-12-08T12:00:00Z');
  assert.equal(birthday.formatBirthday('23041995'), '23.04.1995');
  assert.equal(birthday.formatBirthday('23/04/1995abc123'), '23.04.1995');
  assert.deepEqual(birthday.registrationBirthday('08.12.2008', now), { iso: '2008-12-08', error: '' });
  assert.match(birthday.registrationBirthday('09.12.2008', now).error, /18 or older/);
  assert.match(birthday.registrationBirthday('31.02.1995', now).error, /valid birthday/);
  assert.equal(birthday.registrationBirthday('29.02.2000', now).iso, '2000-02-29');
  assert.match(birthday.registrationBirthday('29.02.2001', now).error, /valid birthday/);
  assert.match(birthday.registrationBirthday('1995-04-23', now).error, /DD.MM.YYYY/);
});
test('birthday picker preserves local calendar dates and reopens the current selection', () => {
  const now = new Date(2026, 11, 8, 12);
  const selected = new Date(1995, 3, 23);
  assert.equal(birthday.formatPickedBirthday(selected), '23.04.1995');
  const reopened = birthday.birthdayPickerValue('23.04.1995', now);
  assert.equal(reopened.getFullYear(), 1995);
  assert.equal(reopened.getMonth(), 3);
  assert.equal(reopened.getDate(), 23);
  for (const invalid of ['', '31.02.1995', '01.01.2099', 'partial']) {
    assert.equal(birthday.formatPickedBirthday(birthday.birthdayPickerValue(invalid, now)), '08.12.2008');
  }
});
