'use strict';
const assert=require('node:assert/strict');
const {fixture,none,scene}=require('../../spell-world/authority.cjs');
const {cold,p}=require('../../spell-world/travel.cjs');
const {suppress,Links}=require('./darkvision.cjs');
const {damage}=require('../../../campaign/spell-engine/attacks.cjs');
const h=require('../../../campaign/spell-levels/2/protection-from-poison.cjs');
function ready(rule,rank=2,material,actor='hero',targets){
  const f=fixture(actor,rule.id,rank,{build:()=>rule}),{s,q}=f;
  if(material)s.casters[actor].components.items[0].type=material;
  if(targets)q.targets=targets;
  const a=s.localChoice={actor,rank,place:'room',token:q.decision,reviewed:true,
    spell:q.id,stamp:s.sceneStamp,revision:s.revision,subjects:[...q.targets]};
  return {...f,a};
}
function cast({s,q,engine,journal},draw=none){
  const before=cold(s),quote=engine.quote(s,q),reader=journal();
  assert.throws(()=>engine.quote(s,{...q,decision:'different'}));
  const rec=reader.append(reader.begin(),{kind:'confirm',choice:q,quote,replace:null},draw);
  const out=reader.restore(cold(rec)),pool='slot-'+q.rank;
  assert.deepEqual(out,rec.state);assert.deepEqual(s,before);
  assert.equal(out.casters[q.actor].pools[pool].remaining,s.casters[q.actor].pools[pool].remaining-1);
  assert.deepEqual(out.casters[q.actor].components,s.casters[q.actor].components);
  assert.equal(out.turn.actions,0);
  return out;
}
if(require.main===module){
  const f=ready(h),{s,q,a,engine,other}=f;
  s.units[other].conditions=['one','two','illness'].map(id=>({id,kind:'poisoned'}));
  a.touch=true;
  a.afflictions=s.units[other].conditions.map(({id})=>({id,poison:id!=='illness',known:id==='one'}));
  a.neutralize='two';assert.throws(()=>engine.quote(s,q));
  a.neutralize='one';engine.quote(s,q);delete a.neutralize;
  const n=cast(f,d=>{assert.equal(d,2);return 2});
  assert.deepEqual(n.units[other].conditions.map(c=>c.id),['one','illness']);
  assert.equal(h.advantage(n,other,true),1);assert.equal(h.advantage(n,other,false),0);
  const event={id:other};
  damage(n,event,{type:'poison',sum:9},{},none);assert.equal(event.delta.damage,4);
  assert(!h.active(suppress(n),other));
  assert(!h.active(Links.advance(n,3600),other));
  console.log('Protection from Poison · paid replay, reviewed choice or random one of two, preserved illness, 9 to 4 and one-hour expiry');
}
module.exports={ready,cast,none,scene,cold,p,suppress,Links};
