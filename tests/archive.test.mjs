import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile(new URL('../src/services/api.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const { api, setAccessTokenProvider } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

test('Archive loads all publication and note pages and restores with the web backend contracts', async () => {
  const original = globalThis.fetch, calls = [];
  setAccessTokenProvider(() => 'archive-owner');
  globalThis.fetch = async (url, options) => {
    const parsed = new URL(url); calls.push({ url: parsed, options });
    if (options.method === 'POST') return Response.json({ data: {} });
    const publication = parsed.pathname.includes('publications');
    const page = Number(parsed.searchParams.get('page'));
    return Response.json({ data: { items: [{ id: `${publication ? 'seen' : 'note'}-${page}`, ...(publication ? { statusVersion: 7 } : { text: 'Archived note' }) }], pagination: { page, limit: 1, total: 2, pages: 2 } } });
  };
  try {
    const archive = await api.getOwnerArchive();
    assert.deepEqual(archive.publications.map(row => row.id), ['seen-1', 'seen-2']);
    assert.deepEqual(archive.posts.map(row => row.id), ['note-1', 'note-2']);
    assert.ok(calls.every(call => call.url.searchParams.get('status') === (call.url.pathname.includes('publications') ? 'ARCHIVED' : 'archived')));
    await api.restoreArchivedPublication(archive.publications[0].id, archive.publications[0].statusVersion);
    await api.restoreArchivedPost(archive.posts[0].id);
    const writes = calls.filter(call => call.options.method === 'POST');
    assert.ok(writes[0].url.pathname.endsWith('/publications/mine/seen-1/restore'));
    assert.deepEqual(JSON.parse(writes[0].options.body), { statusVersion: 7 });
    assert.ok(writes[1].url.pathname.endsWith('/posts/note-1/restore'));
    assert.ok(calls.every(call => call.options.headers.Authorization === 'Bearer archive-owner'));
    globalThis.fetch = async () => Response.json({ message: 'Publication changed. Refresh and try again.' }, { status: 409 });
    await assert.rejects(api.restoreArchivedPublication('seen-1', 7), error => error.status === 409);
    await assert.rejects(api.getOwnerArchive()); // Failed loads cannot masquerade as an empty archive.
  } finally { globalThis.fetch = original; setAccessTokenProvider(null); }
});
