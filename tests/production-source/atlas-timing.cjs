'use strict';
const assert=require('node:assert/strict');
const {prepare}=require('../../campaign/production-source/outcome-review.cjs');
const stats={refusals:0,restores:0,trials:0,retries:0,priorHeads:0};
function deny(f){assert.throws(f);stats.refusals++;}
function run(){
  const {base,extra}=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
  const old=prepare(base),now=prepare(base,extra),data=JSON.parse(extra);
  const rows=new Map(JSON.parse(base).times.map(m=>[m.id,m]));
  deny(()=>prepare(base,extra+' '));
  deny(()=>prepare(base+' ',extra));
  for(const id of data.held)deny(()=>now.schedule([{id,region:rows.get(id).region,repeats:1}]));
  const send=(api,s,verb,args)=>api.send(s,{request:'step'+s.revision,revision:s.revision,verb,...args});
  for(const id of data.prior){
    const row={id,region:rows.get(id).region,repeats:1};
    const before=old.schedule([row]),after=now.schedule([row]);
    const s=send(before,before.start(),'begin',{id});
    const cp=before.checkpoint(s);
    assert.deepEqual(after.restore(cp.text,cp.head),s);
    stats.priorHeads++;
  }
  for(const [id,entry] of Object.entries(data.approved)){
    const m=entry.measure,region=entry.region;
    const common={id,region,repeats:1};
    deny(()=>old.schedule([common]));
    let previous;
    const lo=m.number??m.constant,hi=m.number?m.number*m.sides:m.constant;
    for(let n=lo;n<=hi;n++){
      let extra=n-lo;
      const faces=Array.from({length:m.number??0},()=>{const add=Math.min(extra,m.sides-1);extra-=add;return 1+add;});
      const item=m.number?{...common,faces}:common;
      const api=now.schedule([item]);
      deny(()=>now.schedule([item,item]));
      deny(()=>now.schedule([{...item,region:'wrong'}]));
      deny(()=>now.schedule([{...item,repeats:2}]));
      deny(()=>now.schedule([{...item,ticks:1}]));
      if(m.number){
        deny(()=>now.schedule([common]));
        for(const value of [0,m.sides+1,true,1.5])deny(()=>now.schedule([{...item,faces:[value,...faces.slice(1)]}]));
      }else deny(()=>now.schedule([{...item,faces:[]}]));
      const started=send(api,api.start(),'begin',{id});
      const clock=m.clock;
      const ticks=m.scale*n;
      const before=send(api,started,'advance',{clock,ticks:ticks-1});
      assert.deepEqual(before.due,[]);
      const cp=api.checkpoint(before);
      const reopened=now.schedule([item]).restore(cp.text,cp.head);
      stats.restores++;
      if(previous)deny(()=>api.restore(previous.text,previous.head));
      previous=cp;
      const stopped=send(api,reopened,'cancel',{id});
      assert.deepEqual(send(api,stopped,'advance',{clock,ticks:1}).due,[]);
      const c={revision:reopened.revision,request:'due',verb:'advance',clock,ticks:1};
      const done=api.send(reopened,c);
      assert.deepEqual(api.send(done,c),done);
      stats.retries++;
      assert.deepEqual(done.due,[{clock,at:ticks,entries:[{id,index:1}]}]);
      assert.deepEqual(done.pending,[]);
      deny(()=>send(api,done,'begin',{id}));
      stats.trials++;
    }
  }
  console.log('PASS',JSON.stringify(stats));
}
try{run()}catch(e){
  console.error('STOP '+e.stack.split('\n').flatMap(x=>x.match(/(?:atlas-timing|outcome-review|record)\.cjs:(\d+):/)?.[1]||[]).join(','));
  process.exitCode=1;
}
