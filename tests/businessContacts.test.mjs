import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile(new URL('../src/utils/businessContacts.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const { businessContactHrefs } = await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));
test("empty enabled contacts never create actions",()=>{
 assert.deepEqual(businessContactHrefs({enabled:["call","directions","website"],call:"  ",directions:" ",website:""}),{});
 assert.deepEqual(businessContactHrefs({enabled:["call"],call:"+"}),{});
});
test("only enabled valid contacts have working destinations",()=>{
 const hrefs=businessContactHrefs({enabled:["call","directions","website"],call:"+94 77 123 4567",directions:" Colombo ",website:"https://example.com"});
 assert.equal(hrefs.call,"tel:+94771234567");
 assert.equal(hrefs.directions,"https://www.google.com/maps/search/?api=1&query=Colombo");
 assert.equal(hrefs.website,"https://example.com/");
 assert.deepEqual(businessContactHrefs({enabled:[],call:"123",directions:"Colombo",website:"https://example.com"}),{});
 assert.deepEqual(businessContactHrefs({enabled:["website"],website:"javascript:alert(1)"}),{});
});
