'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {review}=require('../../campaign/production-source/outcome-chain.cjs');
const {link}=require('../../campaign/production-source/outcome-timeline.cjs');
const {digest}=require('../../campaign/rules-expansion/record.cjs');
function run(){
  const parts=JSON.parse(fs.readFileSync(0,'utf8'));
  const event=review(parts.program,parts.actors);
  const project=link(parts);
  const p=JSON.parse(parts.program),d=p.delayed;
  const stats={trials:0,journal:0,reviews:0,refusals:0,furthest:0,permissions:0};
  const deny=f=>{assert.throws(f);stats.refusals++};
  for(const k of Object.keys(parts))deny(()=>link({...parts,[k]:parts[k]+' '}));
  function faces(s,n){
    return Array.from({length:s.number},(_,i)=>1+Math.min(s.sides-1,Math.max(0,n-i*(s.sides-1))));
  }
  const count=s=>s.number*(s.sides-1)+1;
  // Every achievable interval tested at each extreme of the delay.
  for(let i=0;i<count(d.durationHours);i++)for(const j of [0,count(d.delayDays)-1]){
    const grant={id:'scheduled',actor:'hero',audience:['hero'],at:null,event:d.id,
      source:p.records[d.id].source,
      testimony:[d.trigger,d.scope].map(claim=>({claim,value:true})),
      data:{delay:faces(d.delayDays,j),duration:faces(d.durationHours,i)}};
    const config={play:'disposable',permits:[grant]};
    const api=event.open(config);
    function issue(s,verb,other={permit:grant.id}){
      return api.send(s,{verb,request:'review'+s.revision,revision:s.revision,...other});
    }
    const held=issue(api.start(),'propose');
    deny(()=>project(config,api.checkpoint(held)));
    deny(()=>project(config,api.checkpoint(issue(held,'cancel'))));
    const started=issue(held,'confirm'),due=(d.delayDays.number+j)*86400,end=due+(d.durationHours.number+i)*3600;
    for(const time of [due-1,due,due+1,end-1,end,end+31*86400]){
      const after=issue(started,'advance',{ticks:time});
      const mark=api.checkpoint(after),row=project(config,mark);
      assert.equal(row.active,time>=due);
      assert.equal(row.elapsed,time>=end);
      assert.equal(row.claims,time>=end?d.restores.length:0);
      assert.equal(row.permissions.length,0);
      assert.deepEqual(row,project(config,mark));
      stats.furthest=Math.max(row.work,stats.furthest);
      stats.journal+=row.work;stats.reviews++;
      deny(()=>project({...config,play:'older'},mark));
      const forged=JSON.parse(mark.text);forged.timer.end++;
      const text=JSON.stringify(forged);
      deny(()=>project(config,{text,head:digest(text)}));
    }
    stats.trials++;
  }
  assert.equal(stats.furthest,2);
  console.log(JSON.stringify(stats));
}
try{run()}catch{process.exitCode=1}
