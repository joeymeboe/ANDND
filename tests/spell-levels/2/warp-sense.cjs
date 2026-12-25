'use strict';
const {assert,point,view,setup,cold}=require('../../dm-spell-instant.cjs');
const {hash}=require('../../spell-world/knowledge.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {create}=require('../../../campaign/spell-session.cjs');
const {advance,event}=require('../../../campaign/spell-engine/links.cjs');
const Focus=require('../../../campaign/spell-focus.cjs');
const Timing=require('../../../game/spell-timing.js');
const {view:known}=require('../../../campaign/spell-rulings/knowledge.cjs');
const h=require('../../../campaign/spell-levels/2/warp-sense.cjs');
const none=()=>assert.fail('Unexpected die');
function fixture(actor='hero',rank=2){
  const f=setup(h,actor,rank,'room'),{s,q}=f;
  s.portals={
    arch:{instance:10,place:'room',position:point(6),open:false,hidden:true,notes:'secret'},
    door:{instance:11,place:'room',position:point(3),open:true,hidden:true,notes:'secret'}
  };
  q.decision=s.localChoice.token;q.targets=[];
  Object.assign(s.localChoice,{kind:'self',place:'room'});
  return f;
}
function cast(f){
  const {s,q,actor,engine}=f,prior=cold(s),quote=engine.quote(s,q);
  const book=segment(library,view,s,[h]),cmd={kind:'confirm',choice:q,quote,replace:quote.replace};
  const rec=book.append(book.begin(),cmd,none),n=book.restore(cold(rec)),pool='slot-'+q.rank;
  assert.deepEqual(n,rec.state);assert.deepEqual(s,prior);assert.equal(n.last.local.id,h.id);
  assert.equal(n.turn.actions,0);assert.deepEqual(n.last.rolls,[]);
  assert.equal(n.casters[actor].pools[pool].remaining,s.casters[actor].pools[pool].remaining-1);
  assert.deepEqual(n.portals,s.portals);assert.deepEqual(n.units,s.units);
  assert.deepEqual(Focus.current(n,actor),{instance:n.revision,spell:h.id,pending:false});
  assert.throws(()=>book.append(rec,cmd,none));
  return {n,receipt:hash(rec)};
}
function later(s){
  const n=advance(s,6),actor=s.turn.active;
  n.turn=Timing.next(Timing.next(s.turn,actor==='hero'?'ally':'hero'),actor);n.turnSerial+=2;
  return n;
}
function survey(s,portal='arch'){
  const actor=s.turn.active;
  return {actor,caster:actor,reviewed:true,complete:true,place:'room',revision:s.revision,stamp:s.sceneStamp,
    instance:Focus.current(s,actor).instance,origin:cold(s.units[actor].position),
    rays:Object.entries(s.portals).map(([name,p])=>({portal:name,instance:p.instance,permitted:true,
      position:cold(p.position),inches:{lead:false,stone:0,commonMetal:0,woodOrDirt:0}})),
    study:{nonce:'private',portal,reviewed:true,fearInSight:false,advantage:0,disadvantage:0,
      plane:'Blue',requiredKey:portal==='arch'?'Bell':null}};
}
function study(s,frame,die){
  const k=s.turn.active,prior=cold(s),seal=h.approval(s,k,frame);
  const session={execute(state,cmd,roll){
    assert.equal(cmd.kind,'study-portal');return h.study(state,k,frame,cmd.seal,roll);
  }};
  const book=segment(library,view,s,[h],session),cmd={kind:'study-portal',seal};
  const rec=book.append(book.begin(),cmd,()=>die),n=book.restore(cold(rec));
  assert.equal(n.turn.actions,0);assert.deepEqual(n.casters,s.casters);assert.deepEqual(n.portals,s.portals);
  assert.deepEqual(s,prior);assert.deepEqual(n,rec.state);
  assert.deepEqual(rec.events[0].rolls,[{sides:20,value:die}]);
  assert.throws(()=>book.append(rec,cmd,none));
  const altered=cold(rec);altered.events[0].rolls[0].value=die===11?10:11;
  assert.throws(()=>book.restore(altered));
  return {n,receipt:hash(rec)};
}
function run(f){
  const {actor,other,q}=f,{n,receipt}=cast(f);
  const next=later(n),frame=survey(next);
  assert(h.present(next,actor,frame));assert(!h.present(next,other,frame));
  assert.throws(()=>h.approval(n,actor,survey(n)));
  const fail=study(next,frame,10);
  assert.equal(fail.n.lastWarpStudy.passed,false);
  for(const k of [actor,other])assert.deepEqual(known(fail.n,k),{memories:[]});
  const retry=later(fail.n);
  assert(h.present(retry,actor,survey(retry)));assert.throws(()=>h.approval(retry,actor,survey(retry)));
  const success=study(retry,survey(retry,'door'),11);
  assert.equal(success.n.lastWarpStudy.passed,true);assert.equal(Focus.current(success.n,actor),null);
  assert.deepEqual(known(success.n,actor),{memories:['Destination plane — Blue. No key required.']});
  assert.deepEqual(known(success.n,other),{memories:[]});
  assert(!h.present(success.n,actor,frame));
  return {actor,rank:q.rank,receipt,failed:fail.receipt,otherPortal:success.receipt};
}
function preview(s,q){
  function geometryFor(state,actor){
    const {cells}=state.places.room,ids=Object.keys(state.units);
    return {id:'room',mode:'room',stamp:state.sceneStamp,feet:5,cells,observers:{[actor]:{ids,cells}},
      permitted:{[actor]:[h.id]},rays:cells.flatMap(from=>cells.map(to=>({from,to,visible:true,clear:true,cover:0})))};
  }
  const session=create({library,geometryFor,handlers:[h],candidates:()=>[{choice:q,target:'Self'}]});
  const first=session.menu({state:s,revision:1},'room');
  assert.deepEqual(first.actions.map(x=>x.verb),['ability']);
  const held=session.execute(s,first.resolve(first.stamp,first.actions[0].id),none);
  const second=session.menu({state:held,revision:2},'room');
  assert.deepEqual(second.actions.map(x=>x.verb),['confirm','cancel']);
  const visible=[first.actions,first.stamp,second.actions,second.stamp];
  assert(!/secret|arch|door|Blue|Bell|hidden|opaque|private/.test(JSON.stringify(visible)));
  return visible;
}
function edges(){
  const f=fixture(),{actor,other,s,q,engine}=f;
  const menu=preview(s,q),empty=cold(s);empty.portals={};
  assert.deepEqual(menu,preview(empty,q));
  const stale=cold(s);stale.localChoice.stamp='old';
  assert.throws(()=>engine.quote(stale,q));
  assert.throws(()=>engine.quote(s,{...q,targets:[other]}));
  for(const change of [{items:[]},{canSpeak:false},{freeHands:0}]){
    const x=cold(s);Object.assign(x.casters[actor].components,change);
    assert.throws(()=>engine.quote(x,q));
  }
  const {n}=cast(f);
  const expired=advance(n,60),last=advance(n,59);
  assert(h.present(last,actor,survey(last)));assert(!h.present(expired,actor,survey(last)));
  const source=n.effects.find(e=>e.spell===h.id);
  const off=event(n,{kind:'suppress',by:'zone',until:6,reviewed:true,revision:n.revision,source},none);
  assert(!h.present(off,actor,survey(off)));
  const resumed=advance(off,6);assert(h.present(resumed,actor,survey(resumed)));
  const lost=Focus.resolve(n,{actor,revision:n.revision,instance:source.instance,reason:'release'},none);
  assert(!h.present(lost,actor,survey(n)));
  const test=later(n);delete test.portals.door;
  const frame=survey(test);
  assert(h.present(test,actor,frame));assert(!h.present(test,other,frame));
  const distant=cold(test);distant.portals.arch.position=point(7);
  assert(!h.present(distant,actor,survey(distant)));
  const omitted=cold(frame);omitted.rays[0].permitted=false;assert(!h.present(test,actor,omitted));
  for(const [kind,limit] of [['stone',12],['commonMetal',1],['woodOrDirt',36],['lead',true]]){
    const b=cold(frame);
    if(kind!=='lead'){b.rays[0].inches[kind]=limit-.01;assert(h.present(test,actor,b))}
    b.rays[0].inches[kind]=limit;
    assert(!h.present(test,actor,b));assert.throws(()=>h.approval(test,actor,b));
  }
  const seal=h.approval(test,actor,frame);
  const altered=cold(frame);altered.study.plane='Red';
  assert.throws(()=>h.study(test,actor,altered,seal,none));
  const foreign=later(cast(fixture(other)).n);delete foreign.portals.door;
  assert.throws(()=>h.study(foreign,other,survey(foreign),seal,none));
  for(const edit of [
    x=>x.complete=false,x=>x.actor=other,x=>x.stamp='stale',x=>x.revision++,
    x=>x.origin=point(2),x=>x.rays[0].instance++,x=>x.rays[0].position=point(4),
    x=>x.rays[0].inches.commonMetal=-1,x=>x.study.reviewed=false,x=>x.study.portal='door'
  ]){
    const b=cold(frame);edit(b);
    assert.throws(()=>h.approval(test,actor,b));
  }
  const learned=study(test,frame,11);
  assert.deepEqual(known(learned.n,actor),{memories:['Destination plane — Blue. Required key — Bell.']});
  assert.deepEqual(known(learned.n,other),{memories:[]});assert.equal(Focus.current(learned.n,actor),null);
  return {menu:hash(menu),inactiveSuccess:learned.receipt};
}
function check(){
  const rows=[];
  for(const k of ['hero','ally'])for(let rank=2;rank<=7;rank++)rows.push(run(fixture(k,rank)));
  return {id:h.id,rows,edges:edges()};
}
if(require.main===module)console.log(JSON.stringify(check(),null,2));
module.exports={fixture,run};
