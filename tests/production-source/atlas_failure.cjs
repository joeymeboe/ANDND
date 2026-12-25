'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {bind}=require('../../campaign/production-source/atlas_failure.cjs');
const {load}=require('../../campaign/production-source/regions-v2.cjs');
const {fixture}=require('./regions-v2.cjs');
const {wire,digest}=require('../../campaign/rules-expansion/record.cjs');
function run(){
  const {files,branches,raw}=JSON.parse(fs.readFileSync(0,'utf8'));
  const doc=JSON.parse(raw),book=JSON.parse(files.regional);
  const [[id,binding]]=Object.entries(doc.rows);
  const access={role:'rule',revision:doc.revision,group:binding.group,entry:binding.entry};
  const world=load(files),inspect=bind(files,branches,raw,access);
  const stats={rejections:0,restores:0,confirmed:0,failed:0,unspecified:0,refusedCases:0,leaks:0};
  const deny=fn=>{assert.throws(fn);stats.rejections++};
  for(const patch of [{role:'story'},{role:'source'},{role:'player'},{revision:'other'},
        {group:(access.group+1)%25},{group:true},{entry:binding.story},{apply:true}])
    deny(()=>bind(files,branches,raw,{...access,...patch}));
  deny(()=>bind(files,branches,raw+' ',access));
  deny(()=>bind(files,branches+' ',raw,access));
  const heads=new Set();
  function sample(decision,pass){
    const q=book.tests.find(t=>t.id===decision);
    const {scope,v,faces,expected}=fixture(q,{pass}),reader=world.tour(scope);
    const cmd=(s,verb,more={})=>({request:'r'+s.revision,revision:s.revision,visit:v.id,actor:'hero',verb,...more});
    const send=(s,c)=>reader.send(s,c,{play:scope.id,revision:c.revision,frame:c.verb==='cancel'?null:v});
    const next=(s,verb,more)=>send(s,cmd(s,verb,more));
    const hold=cp=>({actor:'hero',visit:v.id,head:cp.head,play:scope.id});
    const offer=next(reader.start(),'prepare'),done=next(offer,'confirm',{faces});
    assert.equal(done.results.at(-1).success,pass);
    const cp=reader.checkpoint(done),h=hold(cp);
    if(decision!==id){
      deny(()=>inspect(scope,cp,h));stats.refusedCases++;return;
    }
    assert.equal(done.results.at(-1).totals[0],expected[0]);
    assert.equal(expected[0],q.checks[0].dc-(pass?0:1));
    const answer=inspect(scope,cp,h);
    assert.deepEqual(answer.permissions,[]);assert.match(answer.basis,/^[a-f0-9]{64}$/);
    assert(!heads.has(answer.basis));heads.add(answer.basis);
    assert.equal(answer.status,pass?'unspecified':'inspect');
    if(pass){assert.equal(answer.comparison,null);stats.unspecified++}
    else{assert.match(answer.comparison,/^[a-f0-9]{64}$/);stats.failed++}
    for(const hidden of [id,binding.marker,binding.story,binding.entry,binding.record,
      binding.consequence.pin,binding.term.pin,binding.unit]){
      assert(!wire(answer).includes(hidden));
    }
    assert.equal(done.memories.length,0);
    assert.deepEqual(reader.checkpoint(done),cp);
    assert.deepEqual(send(done,cmd(offer,'confirm',{faces})),done);
    const receipt=load(files).tour(scope).restore(cp.text,cp.head);
    assert.deepEqual(receipt,done);
    assert.deepEqual(bind(files,branches,raw,access)(scope,cp,h),answer);
    stats.restores++;stats.confirmed++;
    for(const state of [offer,next(offer,'cancel'),next(done,'archive')]){
      const mark=reader.checkpoint(state);
      deny(()=>inspect(scope,mark,hold(mark)));
    }
    for(const patch of [{actor:'friend'},{actor:'absent'},{visit:'other'},{play:'other'},
                         {head:'stale'},{success:!pass},{authorize:true}])
      deny(()=>inspect(scope,cp,{...h,...patch}));
    for(const edit of [s=>s.results.at(-1).success=!pass,s=>s.results.at(-1).effectsApplied=true,
                      s=>s.boundary=null,s=>s.memories.push({owner:'friend'}),s=>s.results.at(-1).record='other']){
      const bad=structuredClone(done);edit(bad);
      const text=wire(bad),fake={text,head:digest(text)};
      deny(()=>inspect(scope,fake,hold(fake)));
    }
    const missing=structuredClone(scope);
    missing.visits[0].participants[0].facts={};
    missing.visits[0].scene={};
    deny(()=>inspect(missing,cp,h));
    const alternate=structuredClone(scope);
    alternate.visits[0].participants[0].actor='friend';
    deny(()=>inspect(alternate,cp,{...h,actor:'friend'}));
  }
  for(const pass of [false,true]){
    sample(id,pass);
    for(const other of doc.held)sample(other,pass);
  }
  return stats;
}
try{process.stdout.write(wire(run()))}
catch(e){
  console.error(String(e.stack).match(/atlas_failure\.cjs:\d+/g));process.exitCode=1;
}
