'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {witnesses}=require('../../campaign/production-source/actor_review_recipient.cjs');
const old=require('../../campaign/production-source/atlas-recipients.cjs');
const {load}=require('../../campaign/production-source/regions-v2.cjs');
const {wire,digest}=require('../../campaign/rules-expansion/record.cjs');
const {fixture}=require('./regions-v2.cjs');

function run(){
  const {files,branches,bundle,raw}=JSON.parse(fs.readFileSync(0,'utf8'));
  const compare=()=>witnesses(files,branches,bundle,raw);
  const view=compare(),prior=old.witnesses(files,branches,bundle),world=load(files);
  const [[cue,claim]]=Object.entries(JSON.parse(raw).recipients);
  const tests=JSON.parse(files.regional).tests;
  const q=tests.find(r=>r.id===claim.decision);
  assert.equal(q.reportable,true);
  const next=tests.find(r=>r.region!==q.region&&!r.trained&&r.scope==='audience'&&r.checks[0].kind==='ability');
  assert(next);
  const stats={decisions:1,branches:0,direct:0,unobserved:0,reports:0,restores:0,refusals:0};
  function deny(fn){assert.throws(fn);stats.refusals++;}
  deny(()=>witnesses(files,branches,bundle,raw+' '));
  deny(()=>witnesses(files,branches,bundle+' ',raw));
  deny(()=>witnesses(files,branches+' ',bundle,raw));
  deny(()=>witnesses({...files,regional:files.regional+' '},branches,bundle,raw));
  let failed;
  for(const pass of [false,true]){
    const {scope,v,faces}=fixture(q,{id:'first',pass});
    const later=fixture(next,{id:'later'}).v;
    later.reports.push({source:v.id,from:'hero',to:'friend'});
    scope.visits.push(later);
    const api=world.tour(scope);
    function advance(s,frame,verb,more={}){
      const cmd={request:'step'+s.revision,revision:s.revision,actor:'hero',visit:frame.id,verb,...more};
      return api.send(s,cmd,{play:scope.id,revision:s.revision,frame:verb==='cancel'?null:frame});
    }
    const req={role:'editor',cue,visit:v.id,actor:'hero'};
    const waiting=advance(api.start(),v,'prepare'),cancel=advance(waiting,v,'cancel');
    const s=advance(waiting,v,'confirm',{faces}),cp=api.checkpoint(s);
    assert.equal(s.results[0].success,pass);stats.branches++;
    const fork=advance(advance(cancel,v,'prepare'),v,'confirm',{faces});
    for(const invalid of [waiting,cancel]){
      deny(()=>view(scope,api.checkpoint(invalid),cp,req));
      deny(()=>view(scope,cp,api.checkpoint(invalid),req));
    }
    deny(()=>view(scope,cp,api.checkpoint(fork),req));
    deny(()=>view(scope,cp,{...cp,head:'0'.repeat(64)},req));
    deny(()=>view({...scope,id:'other'},cp,cp,req));
    for(const mask of [{role:'narrator'},{actor:'unknown'},{visit:later.id},{grant:true},
                        ...Object.keys(JSON.parse(bundle).recipients).map(cue=>({cue}))]){
      deny(()=>view(scope,cp,cp,{...req,...mask}));
    }
    deny(()=>prior(scope,cp,cp,req));
    const forged=structuredClone(s);
    forged.results[0].success=!pass;
    const text=wire(forged);
    deny(()=>view(scope,cp,{text,head:digest(text)},req));
    function expect(current,actor,status,reader=view){
      assert.deepEqual(reader(scope,cp,current,{...req,actor}),{status,permissions:[]});
      stats[status]++;
    }
    for(const p of scope.party)expect(cp,p.id,pass&&p.id==='hero'?'direct':'unobserved');
    const pending=advance(s,later,'prepare');
    let t=advance(pending,later,'confirm',{faces:[[20]]});
    const after=api.checkpoint(t);
    deny(()=>view(scope,after,after,{...req,visit:later.id}));
    if(t.boundary)t=advance(t,later,'archive');
    const permit={source:v.id,to:'friend'};
    const relay=(s,other={})=>advance(s,later,'report',{...permit,...other});
    if(!pass){failed=cp;deny(()=>relay(t));continue;}
    deny(()=>view(scope,failed,cp,req));
    deny(()=>relay(t,{actor:'friend'}));
    deny(()=>relay(t,{to:'nearby'}));
    const reported=relay(t),fresh=world.tour(scope),save=api.checkpoint(reported);
    const restored=fresh.restore(save.text,save.head);
    assert.deepEqual(restored,reported);stats.restores++;
    const [message]=fresh.observations(restored,'friend').filter(m=>m.source===v.id);
    assert.equal(message.via,'report');
    assert.equal(message.fact,s.memories[0].fact);stats.reports++;
    const replay=fresh.checkpoint(restored),reader=compare();
    expect(after,'friend','unobserved');
    expect(replay,'hero','direct',reader);
    expect(replay,'nearby','unobserved',reader);
    expect(replay,'absent','unobserved',reader);
    deny(()=>reader(scope,cp,replay,{...req,actor:'friend'}));
    deny(()=>relay(restored));
    const fake=structuredClone(restored);
    fake.memories.find(m=>m.via==='report').via='direct';
    const edited=wire(fake);
    deny(()=>reader(scope,cp,{text:edited,head:digest(edited)},{...req,actor:'friend'}));
  }
  console.log(JSON.stringify(stats));
}
try{run();}catch(e){
  const lines=(e.stack||'').split('\n').flatMap(s=>s.match(/[a-z_-]+\.cjs:\d+/g)||[]);
  console.error('STOP',e.name,lines.join(' '));process.exitCode=1;
}
