'use strict';
// Disposable process only. Read the exact reviewer patch in memory. Skip the
// loader completely on an integrated tree with --integrated.
if(!process.argv.includes('--integrated')){
 const fs=require('node:fs'),path=require('node:path'),root=path.resolve(__dirname,'..');
 const files=new Map();
 for(const unit of ['carry','fast-run']){
   const name=path.join(root,'evidence/production/spells/overnight',unit,'integration.patch');
   if(unit==='fast-run'&&!fs.existsSync(name))continue;
   for(const part of fs.readFileSync(name,'utf8').split(/^--- a\//m).slice(1)){
     const rel=part.split('\n')[0];
     if(unit==='fast-run'&&rel!=='game/optional-rules.js')continue;
     if(!/^(?:game|campaign)\/[\w-]+\.c?js$/.test(rel))throw Error('Unexpected patch');
     const file=path.join(root,rel);
     let text=fs.readFileSync(file,'utf8');
     for(const hunk of part.split(/^@@ .*?@@.*\n/m).slice(1)){
       const rows=hunk.match(/[^\n]*\n/g);
       const get=prefix=>rows.filter(line=>line[0]!==prefix).map(line=>line.slice(1)).join('');
       const old=get('+'),next=get('-');
       if(text.includes(next))continue;
       if(text.split(old).length!==2)throw Error('Rebase '+rel);
       text=text.replace(old,()=>next);
     }
     files.set(file,text);
   }
 }
 const read=fs.readFileSync;
 fs.readFileSync=function(file,encoding){
   if(encoding==='utf8'&&files.has(file))return files.get(file);
   return read.apply(this,arguments);
 };
 const original=require.extensions['.js'];
 require.extensions['.cjs']=require.extensions['.js']=(m,file)=>{
   if(files.has(file))m._compile(files.get(file),file);
   else original(m,file);
 };
}
