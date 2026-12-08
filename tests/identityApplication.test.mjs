import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
async function load(file) {
  const source = await readFile(new URL(file, import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
}
const { identityForm, identitySubmissionError, identityUploadError } = await load('../src/utils/identityApplication.ts');
const { api, setAccessTokenProvider } = await load('../src/services/api.ts');
const form = { ...identityForm(), legalFullName: 'Test Person', dateOfBirth: '1998-06-12', country: 'AE', issuingCountry: 'AE', ageConfirmed: true, informationConfirmed: true, policyAccepted: true };
const documents = { documentFront: { originalName: 'front.pdf' }, selfieWithDocument: { originalName: 'selfie.jpg' } };
const now = new Date('2026-12-03T12:00:00Z');
test('identity submission validates adulthood, real dates, both sides of IDs, and consent', () => {
  assert.equal(identitySubmissionError(form, documents, now), null);
  assert.match(identitySubmissionError({ ...form, dateOfBirth: '2015-01-01' }, documents, now), /age 18/);
  assert.match(identitySubmissionError({ ...form, dateOfBirth: '1998-02-31' }, documents, now), /date of birth/);
  assert.match(identitySubmissionError({ ...form, documentType: 'national_id' }, documents, now), /back/);
  assert.equal(identitySubmissionError({ ...form, documentType: 'driver_license' }, { ...documents, documentBack: {} }, now), null);
  assert.match(identitySubmissionError(form, { documentFront: {} }, now), /selfie/);
  assert.match(identitySubmissionError({ ...form, policyAccepted: false }, documents, now), /consent/);
  assert.match(identitySubmissionError({ ...form, expiryDate: '2020-01-01' }, documents, now), /unexpired/);
});
test('private identity file validation permits PDFs only for documents and enforces 10 MB', () => {
  assert.equal(identityUploadError('documentFront', 'application/pdf', 1024), null);
  assert.ok(identityUploadError('selfieWithDocument', 'application/pdf', 1024));
  assert.ok(identityUploadError('documentFront', 'image/jpeg', 0));
  assert.ok(identityUploadError('documentFront', 'image/jpeg', 10485761));
  assert.equal(identityUploadError('selfieWithDocument', 'image/webp', 10485760), null);
});
test('identity forms retain draft details and never preselect consent for a new application', () => {
  assert.equal(identityForm().policyAccepted, false);
  assert.equal(identityForm({ dateOfBirth: '1998-06-12T00:00:00Z' }).dateOfBirth, '1998-06-12');
});
test('identity, resubmission and bank APIs reuse the authenticated web contracts and bank version', async () => {
  const original = globalThis.fetch, calls = [];
  setAccessTokenProvider(() => 'identity-owner');
  globalThis.fetch = async (url, options) => { calls.push({ path: new URL(url).pathname.replace(/^\/api/, ''), method: options.method || 'GET', payload: options.body ? JSON.parse(options.body) : null, auth: options.headers.Authorization }); return Response.json({ data: {} }); };
  try {
    await api.getIdentityApplication(); await api.saveIdentityDraft(form); await api.submitIdentityApplication(false); await api.submitIdentityApplication(true); await api.deleteIdentityDocument('documentBack'); await api.getBankApplication();
    const bank = { accountHolder: 'Test Person', bankName: 'Bank', country: 'AE', currency: 'USD', accountNumber: '12345678', swift: 'ABCDEFGH', routing: '', confirmOwnership: true, version: 3 };
    await api.submitBankApplication(bank);
    assert.deepEqual(calls.map(call => [call.path, call.method]), [['/creator/verification', 'GET'], ['/creator/verification/identity/draft', 'PUT'], ['/creator/verification/submit', 'POST'], ['/creator/verification/resubmit', 'POST'], ['/creator/verification/upload/documentBack', 'DELETE'], ['/identity/bank', 'GET'], ['/identity/bank', 'POST']]);
    assert.deepEqual(calls[1].payload, form); assert.deepEqual(calls[6].payload, bank); assert.ok(calls.every(call => call.auth === 'Bearer identity-owner'));
  } finally { globalThis.fetch = original; setAccessTokenProvider(null); }
});
test('bank version conflicts propagate without silently retrying the financial submission', async () => {
  const original = globalThis.fetch; let calls = 0;
  globalThis.fetch = async () => { calls++; return Response.json({ message: 'Bank details changed. Please refresh.' }, { status: 409 }); };
  try { await assert.rejects(api.submitBankApplication({ version: 1 }), error => error.status === 409); assert.equal(calls, 1); }
  finally { globalThis.fetch = original; }
});
test('identity uploads use the private document field with authentication and a multipart boundary', async () => {
  const originalFetch = globalThis.fetch, originalForm = globalThis.FormData;
  class NativeForm { values = []; append(...args) { this.values.push(args); } }
  globalThis.FormData = NativeForm;
  setAccessTokenProvider(() => 'upload-owner');
  const calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return Response.json({ data: { verification: { status: 'DRAFT' } } }); };
  try {
    await api.uploadIdentityDocument('selfieWithDocument', { uri: 'file:///private/selfie.jpg', name: 'selfie.jpg', type: 'image/jpeg' });
    assert.equal(new URL(calls[0].url).pathname, '/api/creator/verification/upload/selfieWithDocument');
    assert.equal(calls[0].options.headers.Authorization, 'Bearer upload-owner');
    assert.equal(calls[0].options.headers['Content-Type'], undefined);
    assert.deepEqual(calls[0].options.body.values, [['document', { uri: 'file:///private/selfie.jpg', name: 'selfie.jpg', type: 'image/jpeg' }]]);
  } finally { globalThis.fetch = originalFetch; globalThis.FormData = originalForm; setAccessTokenProvider(null); }
});
