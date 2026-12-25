'use strict';
// One synthetic appointment for each distinct creation handler. No actor,
// template, custody grant or ambient world comes from a live scene.
const {assert,sha,cold,site,point,add}=require('../../dm-spell-ceremony.cjs');
const h=require('../../../campaign/spell-levels/7/create-magen.cjs');
const no=()=>assert.fail('unexpected die');
function build(rule,actor){
  const f=site(rule,actor,7),{s,a}=f;
  s.units[actor].origin='maker';
  s.replicaBook={complete:true,verified:true,records:[]};
  const r=f.r={reviewed:true,pin:'example-v1',spell:rule.id,profile:'example',width:1,
    speed:30,hp:31,ac:13,initiative:1};
  s.summonSheets={example:r};
  Object.assign(a,{member:'new-body',newOrigin:'new-identity',profile:r.profile,casterOrigin:'maker',
    approved:true,touch:true,placement:true,templatesApproved:true,contactFree:true,clearance:true,
    position:point(1)});
  return f;
}
function reject(f,fn){
  const s=cold(f.s);
  fn(s.localChoice,s);
  assert.throws(()=>f.engine.quote(s,f.q));
}
function event(s,actor,spell){
  const t=s.replicaBook.records.at(-1);
  return {actor,revision:s.revision,stamp:s.sceneStamp,reviewed:true,instance:t.instance,
    member:t.member,origin:t.origin,spell};
}
function order(s,actor,spell){
  return {...event(s,actor,spell),turn:s.turnSerial,kind:'command',orderApproved:true,order:'wait',
    heard:true,verbal:true};
}
function review(){
  const f=build(h,'ally'),{actor,s,q,a,r,engine}=f;
  Object.assign(r,{type:'construct',source:'idrotf',appendix:'C',species:'demos-magen',cr:2});
  Object.assign(a,{variant:r.species,digest:sha(r),lifeSized:true,rodVerified:true,creatorBlood:true,
    maximumReviewed:true,acceptedLoss:2,maximum:120});
  add(f,'human-doll',0);add(f,'quicksilver',50000);add(f,'crystal-rod',150000);
  reject(f,(a,s)=>s.casters.ally.components.items.at(-1).copper=149999);
  reject(f,(a,s)=>{const x=s.summonSheets.example;x.cr=1;a.digest=sha(x);a.acceptedLoss=1});
  reject(f,a=>a.acceptedLoss=1);
  reject(f,a=>a.position=point(10));
  const pending=engine.commit(s,q,engine.quote(s,q),null,no);
  assert.equal(pending.pending.remaining,3600);
  assert.equal(pending.units.ally.maxHp,120);
  const stale=cold(pending);stale.summonSheets.example.ac++;
  assert.throws(()=>engine.progress(stale,stale.revision,3600,false,no));
  const out=engine.progress(cold(pending),pending.revision,3600,false,no);
  assert.equal(out.casters.ally.pools['slot-7'].remaining,0);
  assert.deepEqual(out.casters.ally.components.items.slice(1).map(x=>x.quantity),[0,0,1]);
  assert.equal(out.units.ally.maxHp,118);
  assert.equal(out.units.ally.hp,118);
  assert.equal(h.loss(out,actor),2);
  const e=order(out,actor,h.id);
  assert.throws(()=>h.command(out,{...e,actor:'hero'}));
  const waiting=h.command(out,e);
  assert.equal(waiting.replicaBook.records[0].directive.token,'wait');
  const gone=cold(waiting);gone.units[e.member].dead=true;
  const after=h.end(gone,{...event(gone,actor,h.id),kind:'retire',cause:'dead',
    cleanupApproved:true,deathResolved:true});
  assert(!after.units[e.member]);
  assert.equal(h.loss(after,actor),2);
  assert.throws(()=>h.command(after,{...e,revision:after.revision}));
  console.log(JSON.stringify({id:h.id,rows:[{actor,rank:q.rank,seconds:out.clock,context:s.context,
    variant:r.species,permanentLoss:2,rodRetained:true,paid:sha(out),retired:sha(after)}]},null,2));
}
if(require.main===module)review();
module.exports={build,reject,event,order,assert,no,sha,cold,add,point};
