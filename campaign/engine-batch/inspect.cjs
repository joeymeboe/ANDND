'use strict';
// Read one row and its immediate dependencies without loading the compilers.
const assert=require('node:assert/strict');
const {read,reusable,defaultStore}=require('./run.cjs');

function inspect(parts,engine,id){
  assert(Object.hasOwn(parts,engine),'Engine absent from this batch');
  const index=new Map();
  for(const [owner,part] of Object.entries(parts))for(const row of part.rows)
    index.set(owner+'/'+row.id,row);
  const key=engine+'/'+id,row=index.get(key);
  assert(row,'Unknown row '+key);
  function dependencies(owner,{data}){
    const refs=(data.spells??[]).map(spell=>'spells/'+spell);
    for(const link of [data.parentKey,data.prerequisiteKey])if(link)refs.push(owner+'/'+link);
    return refs;
  }
  const reference=k=>({row:k,state:index.get(k)?.state??'absent',
    problems:index.get(k)?.issues.map(x=>x.code)??[]});
  const requires=dependencies(engine,row).map(reference),consumers=[];
  for(const [owner,part] of Object.entries(parts))
    for(const r of part.rows)if(dependencies(owner,r).includes(key))consumers.push(reference(owner+'/'+r.id));
  return {engine,id,state:row.state,issues:row.issues,requires,consumers,data:row.data};
}
if(require.main===module){
  try{
    const [batch,engine,id]=process.argv.slice(2),parts=read(defaultStore,batch);
    const stale=Object.keys(parts).filter(name=>!reusable(parts[name]));
    const result=inspect(parts,engine,id);
    // A stale view remains available as historical evidence.
    console.log(JSON.stringify({batch,stale,scope:Object.keys(parts),...result},null,2));
    if(stale.length)process.exitCode=2;
  }catch(e){console.error(e.message);process.exitCode=1}
}
module.exports={inspect};
