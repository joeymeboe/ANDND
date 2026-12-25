'use strict';
// Load reviewer-owned shared patches only within this disposable process.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const root=path.resolve(__dirname,'..');
const patch=fs.readFileSync(path.join(root,'evidence/production/spells/overnight/roll-public/host.patch'),'utf8');
for(const section of patch.split(/^--- a\//m).slice(1)){
 const name=section.split('\n')[0];
 if(!/^campaign\/(dm-house-events43|session-powers43|dm-house43|session-desktop40|session-zero44)\.cjs$/.test(name))
   throw Error('Unexpected patch');
 const filename=path.join(root,name);
 let source=fs.readFileSync(filename,'utf8');
 for(const body of section.split(/^@@ .*?@@\n/m).slice(1)){
   const lines=body.match(/[^\n]*\n/g);
   const extract=sign=>lines.filter(s=>s[0]!==sign).map(s=>s.slice(1)).join('');
   const old=extract('+'),updated=extract('-');
   if(source.includes(updated))continue;
   if(!source.includes(old)||source.indexOf(old)!==source.lastIndexOf(old))throw Error('Rebase '+name);
   source=source.replace(old,()=>updated);
 }
 const m=new Module(filename,module);
 m.filename=filename;m.paths=Module._nodeModulePaths(path.dirname(filename));
 require.cache[filename]=m;m._compile(source,filename);m.loaded=true;
}
