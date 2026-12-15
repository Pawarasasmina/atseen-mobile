const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const locales = ['en','ar','ru','uk','es','pt','fr','de'];
const catalogs = Object.fromEntries(locales.map(code=>[code,JSON.parse(fs.readFileSync(path.resolve(root,`../frontend/src/i18n/locales/${code}.json`),'utf8'))]));
const source = [];
function walk(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory()&&entry.name!=='i18n')walk(file);else if(/\.tsx?$/.test(file))source.push(fs.readFileSync(file,'utf8'));}}
walk(path.join(root,'src'));
const all=source.join('\n'), result={};
for(const [key,english] of Object.entries(catalogs.en)){
 if(typeof english!=='string'||!english.trim()||english.includes('{')||key.startsWith('admin.'))continue;
 if(!all.includes(english)&&!all.includes(english.replaceAll("'","\\'")))continue;
 result[english]=Object.fromEntries(locales.slice(1).map(code=>[code,catalogs[code][key]||english]));
}
const extraFile=path.join(root,'src/i18n/extra.json');
if(fs.existsSync(extraFile))Object.assign(result,JSON.parse(fs.readFileSync(extraFile,'utf8').replace(/^\uFEFF/,'')));
fs.writeFileSync(path.join(root,'src/i18n/catalog.json'),JSON.stringify(result));
console.log(`${Object.keys(result).length} shared UI translations extracted.`);
