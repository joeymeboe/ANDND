'use strict';
const {fixture,turn,follow,p,cold,none}=require('../spell-levels/3/wall-of-sand.cjs');
const {scene}=require('./authority.cjs');
const {hash}=require('./knowledge.cjs');
const {begin}=require('../../campaign/spell-world/stride.cjs');
const {leg}=require('../../campaign/spell-world/motion.cjs');
const tentacles=require('../../campaign/spell-levels/4/evards-black-tentacles.cjs');
const insects=require('../../campaign/spell-levels/5/insect-plague.cjs');
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const rows=[];
for(const caster of ['hero','ally']){
  const tent=caster==='hero';
  const f=tent?fixture(tentacles,caster,4,{groundReviewed:true,corner:p(2,0)},7,4):
    fixture(insects,caster,7,{center:p(6,0)},12,2);
  const {other:k,s,q,engine,journal}=f;
  const j=journal(),cmd={kind:'confirm',choice:q,quote:engine.quote(s,q),replace:null};
  const ready=j.restore(cold(j.append(j.begin(),cmd,n=>n===20?1:3)));
  const w=begin(turn(ready,k),k,30),e=follow(w,k,{kind:'walk',to:p(2,0)});
  const before=hash(w);
  const move=x=>leg(x,e,{scene},n=>n===20?(tent?1:20):3);
  const r=move(w);eq(move(cold(w)),r);eq(hash(w),before);
  eq(r.events.length,1);eq(r.world.units[k].hp,91);eq(r.world.areas,{});
  eq(r.world.effects[0].surface.entered[k],w.turnNo);eq(r.world.stride.spent,10);
  eq(r.world.units[k].remaining,tent?0:20);
  const gone=cold(w);gone.effects[0].suppressed=true;
  const clear=leg(gone,e,{scene},none);eq(clear.world.stride.spent,5);eq(clear.events,[]);
  const mixed=cold(w);mixed.effects.push({spell:'storm-sphere',instance:9,rank:4,place:'room',
    caster:k,target:k,origin:p(2,0),concentration:true,start:w.clock,until:w.clock+60});
  assert.throws(()=>leg(mixed,e,{scene},none));
  mixed.effects.shift();const {instance,...legOnly}=e;
  const storm=leg(mixed,legOnly,{scene},none);eq(storm.world.stride.spent,10);eq(storm.world.areas,{});
  rows.push({caster,spell:q.id,cost:r.world.stride.spent,damage:r.events[0].delta.damage,hash:hash(r)});
}
console.log(JSON.stringify(rows));

