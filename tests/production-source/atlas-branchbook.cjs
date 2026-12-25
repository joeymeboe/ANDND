'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {fixture}=require('./regions-v2.cjs');
const {load}=require('../../campaign/production-source/regions-v2.cjs');
const {open}=require('../../campaign/production-source/atlas-branchbook.cjs');
const {digest}=require('../../campaign/rules-expansion/record.cjs');
function verify(){
  const {files,raw}=JSON.parse(fs.readFileSync(0,'utf8'));
  const api=open(files,raw),world=load(files);
  const book=JSON.parse(files.regional);
  const tag=new Set(),results=new Set();
  const stats={records:0,linked:0,fail:0,pass:0,formulas:0,withheld:0,unwritten:0,people:0,refusals:0};
  const deny=fn=>{assert.throws(fn);stats.refusals++};
  deny(()=>open(files,raw+' '));
  deny(()=>open({...files,regional:files.regional+' '},raw));
  for(const q of book.tests){
    if(q.scope==='group-member')continue;
    const sibling=book.tests.find(r=>r.options.linked===q.id);
    for(const variant of q.checks.keys())for(const pass of [false,true]){
      const {scope,v,faces}=fixture(q,{variant,pass});
      const reader=world.tour(scope);
      const step=(s,verb,more={})=>reader.send(s,{verb,revision:s.revision,request:verb,visit:v.id,actor:'hero',...more},
        {play:scope.id,revision:s.revision,frame:verb==='cancel'?null:v});
      const waiting=step(reader.start(),'prepare');
      const pending=reader.checkpoint(waiting);
      deny(()=>api.review(scope,pending,v.id));
      deny(()=>api.review(scope,reader.checkpoint(step(waiting,'cancel')),v.id));
      const done=step(waiting,'confirm',{faces});
      const cp=reader.checkpoint(done);
      const report=api.review(scope,cp,v.id);
      assert.deepEqual(api.review(scope,cp,v.id),report);
      assert.equal(done.results[0].success,pass);
      assert(!results.has(report.review));results.add(report.review);
      assert.deepEqual(report.permissions,[]);
      const expected=pass?q.passBranch:q.failBranch;
      const saving=q.checks[variant].kind==='save';
      let kind='unspecified';
      if(expected){
        if(q.scope==='audience')kind=saving?'review':'memory';
        else kind=q.scope==='discovery'?'discovery':'flag';
      }
      assert.equal(report.directions[0],kind);
      assert.equal(report.directions.length,sibling?2:1);
      if(sibling){tag.add(sibling.id);stats.linked++;}
      tag.add(q.id);
      assert.equal(report.observers,kind==='memory'?(expected.audience==='actor'?1:2):0);
      stats.people+=report.observers;
      stats[pass?'pass':'fail']++;
      stats.unwritten+=Number(!expected);
      if(saving)stats[report.health==='withheld'?'withheld':'formulas']++;
      else assert.equal(report.health,'outside');
      const forged=structuredClone(done);
      forged.results[0].success=!pass;
      const text=JSON.stringify(forged);
      deny(()=>api.review(scope,{text,head:digest(text)},v.id));
      deny(()=>api.review(scope,cp,'other'));
      deny(()=>api.review(scope,{...cp,head:pending.head},v.id));
      if(done.boundary)deny(()=>api.review(scope,reader.checkpoint(step(done,'archive')),v.id));
    }
  }
  stats.records=tag.size;
  assert.equal(stats.records,164);
  assert.equal(stats.formulas,12);
  assert.equal(stats.withheld,52);
  console.log('PASS',JSON.stringify(stats));
}
try{verify()}catch(e){
  const ns=e.stack.split('\n').map(x=>x.match(/(?:atlas-branchbook|record|regions-v2)\.cjs:(\d+):\d+/)?.[1]).filter(Boolean);
  console.error('STOP '+ns.join(','));process.exitCode=1;
}
