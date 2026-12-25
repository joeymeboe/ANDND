'use strict';
// Compare the newly conditional catalog against the saved N76 inventory.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..'),dest=path.join(root,'evidence/production/spells/overnight/field-join');
const file='campaign/magic-spells-readers.cjs',previous=require(path.join(dest,'catalog-before.json'));
function inventory(){
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'n76-client-'));
try{
  const header='--- a/'+file+'\n',diff=fs.readFileSync(path.join(dest,'integration.patch'),'utf8');
  const hunk=diff.split(/(?=^--- a\/)/m).find(x=>x.startsWith(header));
  assert(hunk&&hunk.split('\n')[1]==='+++ b/'+file);
  const src=path.join(root,file),copy=path.join(temp,file);
  fs.mkdirSync(path.dirname(copy));fs.copyFileSync(src,copy);
  fs.writeFileSync(path.join(temp,'scoped.diff'),hunk);
  if(!fs.readFileSync(src,'utf8').includes('feat/wood-elf-magic'))
    execFileSync('patch',['--batch','--fuzz=0','-i','scoped.diff',file],{cwd:temp,stdio:'ignore',timeout:3000});
  fs.symlinkSync(path.join(root,'game'),path.join(temp,'game'));
  for(const name of fs.readdirSync(path.join(root,'campaign')))if(name!==path.basename(file))
    fs.symlinkSync(path.join(root,'campaign',name),path.join(temp,'campaign',name));
  const all=require(copy).inventory();
  const revised=all.filter(r=>r.mode==='feat/wood-elf-magic');
  assert.deepEqual(revised.map(r=>r.id),['frostbite','gust','infestation','primal-savagery']);
  assert(revised.every(r=>r.status==='held'&&r.event==='none'));
  for(const row of previous.matrix){
    const modes=all.filter(x=>x.id===row.id&&x.mode!=='feat/wood-elf-magic').map(({source,status,mode,reason})=>({source,status,mode,reason}));
    assert.deepEqual(modes,row.choices,row.id);
  }
  const listed=new Set(all.filter(r=>r.status==='playable').map(x=>x.id));
  const held=new Set(all.filter(r=>r.status==='held'&&!listed.has(r.id)).map(r=>r.id));
  if(require.main===module)console.log(JSON.stringify({baseline:'catalog-before.json',additionalModes:revised,listed:listed.size,held:held.size,
    unlisted:previous.matrix.length-listed.size-held.size,allPriorRowsMatched:true},null,2));
  return all;
}finally{fs.rmSync(temp,{force:true,recursive:true})}
}
module.exports={inventory};
if(require.main===module)inventory();
