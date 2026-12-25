'use strict';
// Follow up entry failures only. Preserve the entire original batch. The
// fixture is replayed once, then each new trial takes its own journal copy.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const C=require('../release/catalog.cjs'),R=require('../release/rehearse.cjs');
const P=require('../review/reconcile/proof.cjs'),J=require('./journey.cjs'),B=require('./index.cjs');
async function run(pin,{dir=path.join(P.base,'batch'),render=true}={}){
  const first=C.read(path.join(dir,'index.json'));
  const base=B.readQueue({stage:first.stage,count:first.rows.length});
  assert.equal(C.hash(base.queue),first.queueSha256);
  const rows=base.queue.rows.filter(r=>first.rows.some(x=>x.id===r.id&&x.digest===r.digest&&
    x.status==='blocked'&&x.stage==='entry'));
  assert(rows.length,'No entry blockers');
  const queue={...base.queue,rows,pin,program:P.sum(require.resolve('./journey.cjs'))};
  const output=path.join(dir,'progressed-'+C.hash(queue).slice(0,16));
  const scratch=fs.mkdtempSync(path.join(P.base,'replay-'));
  let seed;
  try{
    const result=await B.run({dir:output,render},{
      readQueue:()=>({...base,queue}),
      rehearse(id,original,build){
        seed??=J.seedJournal(original,pin,path.join(scratch,'saves'));
        const {row,record}=R.candidate(id,build);
        return R.isolate(original,(snapshot,store)=>{
          C.publish(store,{[id]:record},{[id]:row.digest},queue.liveHead);
          let trial;
          try{trial=J.visitFrom(id,{snapshot,previous:original,seed})}
          catch(e){throw Error('Visit held at '+(e.stage??'rehearsal')+' '+e.message)}
          const {entry,after,metrics}=trial;
          const dest=fs.mkdtempSync(path.join(P.base,'render-'));
          C.atomic(path.join(dest,'frames.json'),[entry,after]);
          P.recordVisit(row,original,dest,metrics,null,pin);
          return {capture:path.basename(dest),metrics,revision:row.digest};
        });
      }
    });
    return {output,summary:result.summary};
  }finally{fs.rmSync(scratch,{recursive:true,force:true})}
}
module.exports={run};
if(require.main===module){
  process.umask(0o077);
  run(process.argv[2],{render:!process.argv.includes('--no-render')})
    .then(result=>console.log(JSON.stringify(result)))
    .catch(e=>{console.error(e.message.slice(0,240));process.exitCode=1});
}
