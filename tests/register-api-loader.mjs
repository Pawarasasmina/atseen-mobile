import { registerHooks } from 'node:module';
import fs from 'node:fs';
import ts from 'typescript';
const timeout = ts.transpileModule(fs.readFileSync(new URL('../src/utils/requestTimeout.ts', import.meta.url), 'utf8'), {compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022}}).outputText;
registerHooks({ resolve(specifier, context, next) { if(context.parentURL?.startsWith('data:') && specifier === '../utils/requestTimeout') return {url:'data:text/javascript;base64,'+Buffer.from(timeout).toString('base64'),shortCircuit:true}; return next(specifier,context); } });
