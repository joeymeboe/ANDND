'use strict';
const assert=require('node:assert/strict');
const {fixture,pay,none}=require('./authority.cjs');
const {cold,hash}=require('./knowledge.cjs');
const {p}=require('./travel.cjs');
const {receive}=require('../../campaign/spell-rulings/senses.cjs');
const {run,commitContact,resume}=require('../../campaign/spell-world/path.cjs');
const {resolve}=require('../../campaign/spell-focus.cjs');
const guard=require('../../campaign/spell-levels/3/spirit-guardians.cjs');
const suggest=require('../../campaign/spell-levels/6/mass-suggestion.cjs');
const plants=require('../../campaign/spell-levels/6/transport-via-plants.cjs');
const denied=({engine,s,q})=>assert.throws(()=>engine.quote(s,q));
const summary=(f,r,x={})=>({id:f.q.id,actor:f.q.actor,rank:f.q.rank,journal:hash(r.rec),...x});
function touch(actor,id,rank,success=true){
  const f=fixture(actor,id,rank),{s,q,other,a}=f;
  const dead=id==='revivify',u=s.units[other];
  if(dead){
    Object.assign(u,{dead:true,hp:0,diedAt:39});
    Object.assign(a,{body:true,oldAge:false,willing:success,viable:true,available:true,at:39});
    denied(f);u.diedAt=a.at=40;
  }else{u.willing=false;denied(f);u.willing=true}
  const item=s.casters[actor].components.items[0];
  item.copper--;denied(f);item.copper++;
  const r=pay(f),n=r.next,t=n.units[other];
  assert(!n.casters[actor].components.items.some(i=>i.id===item.id&&i.quantity>0));
  if(dead){
    assert.equal(t.dead,!success);assert.equal(t.hp,Number(success));
  }else{
    const observe=(st,k,feet,permitted=true)=>receive(st,k,{audience:k,stamp:st.sceneStamp,
      revision:st.revision,permitted,kind:'invisible',words:'A mark.',clear:true,seeable:true,feet});
    assert.equal(observe(n,other,120),'A mark.');
    assert.equal(observe(n,other,125),null);assert.equal(observe(n,other,5,false),null);
    assert.equal(observe(n,actor,5),null);assert.equal(observe({...n,clock:3700},other,5),null);
  }
  return summary(f,r,{success});
}
function aura(actor,rank){
  const f=fixture(actor,guard.id,rank),{s,q,a,other}=f;
  q.targets=[actor,other];a.alignment='evil';denied(f);a.alignment='neutral';
  s.units[other].hidden=true;denied(f);s.units[other].hidden=false;
  Object.assign(s.units.watcher,{hp:50,maxHp:50});
  const r=pay(f),n=r.next,g=s.places.room;
  const cid=n.last.local.instance;
  assert.equal(n.areas['world-'+cid].source.instance,cid);
  assert.deepEqual(n.areas['world-'+cid].exempt,q.targets);
  const w=run(n,g,{kind:'forced',subject:'watcher',revision:n.revision,
    path:[p(4,0),p(3,0),p(2,0)],feet:15}).world;
  assert(w.pendingContacts&&w.spellPath);
  const hit=commitContact(cold(w),w.revision,guard.contact,d=>d===8?3:1).world;
  assert.equal(hit.units.watcher.hp,50-3*rank);
  const off=resolve(hit,{actor,instance:cid,reason:'release',revision:hit.revision},none);
  assert.deepEqual(off.areas,{});
  const end=resume(cold(off),off.revision,g,()=>true).world;
  assert.equal(end.units.watcher.position.q,2);assert(!end.pendingContacts);
  return summary(f,r,{damage:50-end.units.watcher.hp,end:hash(end)});
}
function order(actor,rank,mode){
  const f=fixture(actor,suggest.id,rank),{a,s,other,q,engine}=f;
  const course={reviewed:true,reasonable:true,harmful:mode==='harmful',language:'common',sentences:['Wait here.']};
  const sight={seen:true,hears:true,clear:true,feet:5};
  Object.assign(a,{option:'wait',courses:{wait:course},observers:{[other]:sight}});
  sight.hears=false;denied(f);sight.hears=true;
  course.reviewed=false;denied(f);course.reviewed=true;
  const quote=engine.quote(s,q);
  course.sentences[0]='Leave.';assert.throws(()=>engine.commit(s,q,quote,null,()=>1));course.sentences[0]='Wait here.';
  const r=pay(f,mode==='harmful'?none:()=>mode==='resist'?20:1),n=r.next;
  const follows=mode==='follow';
  assert.deepEqual(suggest.active(n,other),follows?['wait']:[]);
  if(follows){
    const until=n.clock+(rank===6?86400:864000);
    assert.deepEqual(suggest.active({...n,clock:until-1},other),['wait']);
    assert.deepEqual(suggest.active({...n,clock:until},other),[]);
    const hurt=suggest.update(n,{kind:'damage',actor:other,source:actor,stamp:n.sceneStamp,revision:n.revision,amount:1},none);
    assert.deepEqual(suggest.active(hurt,other),[]);
  }
  return summary(f,r,{mode});
}
function scatter(actor,rank,save){
  const f=fixture(actor,'scatter',rank),{s,a,q,other}=f;
  q.targets=[other,'watcher'];a.ground=[p(24,0),p(23,0),p(5,0)];
  a.points=[p(24,0),p(24,0)];denied(f);
  a.points[1]=p(5,0);denied(f);a.points[1]=p(23,0);
  const r=pay(f,()=>save?20:1),n=r.next;
  assert.equal(n.units[other].position.q,24);assert.equal(n.units.watcher.position.q,save?5:23);
  return summary(f,r,{save});
}
function recall(actor,rank,option){
  const f=fixture(actor,'word-of-recall',rank),{q,s,a,other}=f;
  Object.assign(a,{option,origin:'room',allowed:true});
  if(option==='designate'){q.targets=[];a.dedicated=true}
  else{
    s.sanctuaries={[actor]:{place:'hall',position:p(1,0)}};
    Object.assign(a,{destination:'hall',passengers:[other]});
    s.places.hall.authorized=false;denied(f);s.places.hall.authorized=true;
    s.units[other].willing=false;denied(f);s.units[other].willing=true;
  }
  const r=pay(f),n=r.next;
  if(option==='designate')assert.deepEqual(n.sanctuaries[actor],{place:'room',position:p(0,0)});
  else{
    assert.equal(n.units[actor].place,'hall');assert.equal(n.units[other].place,'hall');
    assert.notDeepEqual(n.units[actor].position,n.units[other].position);
    assert.equal(n.units.watcher.place,'room');
  }
  return summary(f,r,{option});
}
function trees(actor,rank){
  const f=fixture(actor,plants.id,rank),{s,a,q,other}=f;
  const plant={position:p(2,0),largeOrLarger:true,inanimate:true,alive:true};
  s.plants={tree:{...plant,place:'room'},exit:{...plant,place:'hall',arrivals:[p(3,0)]}};
  q.targets=[];Object.assign(a,{from:'tree',to:'exit',clear:true,permitted:true});
  s.places.hall.plane='two';denied(f);s.places.hall.plane='one';
  const r=pay(f),n=r.next,instance='world-'+n.last.local.instance;
  assert.equal(n.units[other].place,'room');
  const e={actor:other,revision:n.revision,stamp:n.sceneStamp,instance};
  const pair={...e,...a,canEnter:true,arrival:p(3,0)};
  const through=plants.cross(cold(n),e,pair);
  assert.equal(through.units[other].place,'hall');assert.equal(through.units[other].remaining,10);
  assert.equal(through.units[actor].place,'room');
  assert.throws(()=>plants.cross(through,e,pair));
  assert.throws(()=>plants.cross({...n,clock:106},e,pair));
  assert.deepEqual(plants.expire({...n,clock:106}).linksBySpell,{});
  return summary(f,r,{crossed:hash(through)});
}
const checks={touch:k=>[touch(k,'true-seeing',6),touch(k,'true-seeing',7),touch(k,'revivify',3,false),
  ...[3,4,5,6,7].map(l=>touch(k,'revivify',l))],
  aura:k=>[3,4,5,6,7].map(l=>aura(k,l)),
  order:k=>[order(k,6,'follow'),order(k,7,'follow'),order(k,6,'harmful'),order(k,6,'resist')],
  scatter:k=>[scatter(k,6,true),scatter(k,7,false)],
  recall:k=>[recall(k,6,'designate'),recall(k,7,'return')],plants:k=>[trees(k,6),trees(k,7)]};
if(require.main===module)console.log(JSON.stringify(['hero','ally'].flatMap(k=>
  (process.argv[2]?[process.argv[2]]:Object.keys(checks)).flatMap(m=>checks[m](k)))));
module.exports={checks};
