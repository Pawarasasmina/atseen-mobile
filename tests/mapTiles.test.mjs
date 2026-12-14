import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const files = new Map(); let calls = 0, response;
globalThis.__mapFS = {
 Paths: { cache: 'cache' }, Directory: class { constructor() { this.uri = 'cache/maps'; } create() {} },
 File: class { constructor(parent, name) { this.uri = parent.uri + '/' + name; } get exists() { return files.has(this.uri); } get size() { return files.get(this.uri)?.length || 0; } async text() { return files.get(this.uri); } async write(value) { files.set(this.uri, value); } }
};
globalThis.__mapFetch = async (url, options) => { calls++; assert.match(options.headers['User-Agent'], /^Atseen-Mobile/); return response(); };
let source = await readFile(new URL('../src/services/mapTiles.ts', import.meta.url), 'utf8');
source = source.replace("import { Directory, File, Paths } from 'expo-file-system';", 'const { Directory, File, Paths } = globalThis.__mapFS;').replace("import { fetch as expoFetch } from 'expo/fetch';", 'const expoFetch = globalThis.__mapFetch;');
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const { cachedMapTile } = await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));
test('visible tiles are identified, deduplicated and reused from disk', async () => {
 response = () => new Response(new Uint8Array([137,80,78,71,13,10,26,10]), { headers: { 'content-type': 'image/png', 'cache-control': 'max-age=604800' } });
 const url = 'https://tile.openstreetmap.org/11/10/10.png';
 const results = await Promise.all([cachedMapTile(url), cachedMapTile(url)]);
 assert.equal(calls, 1); assert.equal(results[0], results[1]);
 assert.equal(await cachedMapTile(url), results[0]); assert.equal(calls, 1);
});
test('blocked responses are rejected without caching their warning image', async () => {
 response = () => new Response('Blocked', { status: 403, headers: { 'content-type': 'image/png' } });
 await assert.rejects(cachedMapTile('https://tile.openstreetmap.org/11/20/20.png'), /unavailable/);
 assert.equal(files.has('cache/maps/11-20-20.png'), false);
 await assert.rejects(cachedMapTile('https://attacker.example/tile.png'), /Invalid/);
});
