'use strict';
// Recount a frozen batch using only stored receipts. Never reopen source
// art, reveal notes or trigger the implementation while scoring.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {hash,read,method}=require('../campaign/mapmaking/autonomous63/cache.cjs');
const {summary}=require('../campaign/mapmaking/autonomous63/index.cjs');
const count=(xs,p)=>xs.filter(p).length;
function report(file){
  const batch=read(file),dir=path.dirname(file),pin=batch.pin;
  assert.equal(path.basename(file),'batch-'+hash(batch)+'.json');
  const freeze=read(path.join(dir,'freeze-'+pin+'.json'));
  assert.equal(hash(freeze),pin);
  assert.deepEqual(freeze.jobs.map(j=>j.id),batch.results.map(j=>j.id));
  const first=[];
  for(const [i,row] of batch.results.entries()){
    assert.match(row.id,/^[a-z][a-z0-9-]*$/);
    const job=path.join(dir,row.id);
    const {digest,...original}=read(path.join(job,'first.json'));
    assert.equal(digest,hash(original));assert.equal(row.firstDigest,digest);
    assert.equal(original.runId,row.firstRun);
    assert.equal(row.version,freeze.version.digest);
    assert.deepEqual(row.input,freeze.jobs[i].pins);
    const {firstRun,firstStatus,firstDigest,digest:seal,...data}=row;
    assert.equal(seal,hash(data));assert.equal(original.status,firstStatus);
    for(const sample of [original,row]){
      const ticket=read(path.join(job,sample.runId,'ticket.json'));
      assert.equal(hash(ticket),sample.runId);
      for(const e of sample.events){
        const record=read(path.join(job,'cache',e.pin+'.json'));
        assert.equal(record.pin,e.pin);assert.equal(record.method,method);
        assert.equal(record.digest,hash([e.pin,record.data]));
        assert.equal(e.digest,hash(record.data));assert(!record.data.modelCalls);
      }
      if(sample.staged){
        assert(sample.verified&&!sample.holds.length&&!sample.published);
        assert.equal(sample.stage.heads[0],sample.stage.heads[1]);
        const target=path.join(job,sample.runId,'disposable');
        assert.equal(hash(read(path.join(job,sample.runId,'candidate.json'))),sample.candidate);
        const play=sample.events.find(e=>e.name==='play');
        const {data:j}=read(path.join(job,'cache',play.pin+'.json'));
        const J=require('../campaign/mapmaking/autonomous63/journey.cjs');
        for(const side of ['left','right']){
          const cat=read(path.join(target,side+'.json'));
          assert.equal(cat.rooms[row.id],sample.candidate);
          assert.equal(hash(cat.rooms),sample.stage.heads[0]);
          const geo=read(path.join(target,side+'-'+sample.candidate+'.json'));
          assert.equal(hash(geo),sample.candidate);
          const state=require('../campaign/mapmaking/v2/unified/reader.cjs').replay(geo,j.save,J.hooks(geo));
          assert.equal(state.head,j.head);
        }
      }
      if(original.runId===row.runId)break;
    }
    first.push(original);
  }
  const sum=k=>first.reduce((n,s)=>n+s[k],0);
  const ready=x=>x.verified&&!x.holds.length;
  const totals={originals:first.length,ready:count(first,ready),unassisted:count(first,x=>ready(x)&&
    !x.interventions.length&&!x.prepared&&!x.automaticRetries),
    held:count(first,x=>x.status==='held'),failed:count(first,x=>x.status==='failed'),
    repaired:count(batch.results,(x)=>ready(x)&&!ready(first.find(y=>x.id===y.id))),
    staged:count(first,x=>x.staged),published:count(first,x=>x.published),
    setup:sum('setup'),otherInterventions:sum('decisions'),automaticRetries:sum('automaticRetries'),
    modelCalls:sum('modelCalls'),providerCalls:sum('providerCalls'),processingMs:sum('ms')};
  assert.equal(totals.originals,totals.held+totals.failed+totals.ready);
  return {...summary(batch),engine:freeze.version.digest,totals};
}
module.exports=report;
if(require.main===module)console.log(JSON.stringify(report(process.argv[2]),null,2));
