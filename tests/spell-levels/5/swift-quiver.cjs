'use strict';
const h=require('../../../campaign/spell-levels/5/swift-quiver.cjs');
const timing=require('../../../game/spell-timing.js');
const {sha,assert,site,commit,cold,view}=require('../../dm-spell-ceremony.cjs');
const f=site(h,'ally',5,'board'),{s,a,q,actor}=f;
a.touch=true;a.supply='quiver';
s.supplies={[actor]:{id:'quiver',owner:actor,kind:'quiver',quantity:1,approved:true,magical:false,
  possession:true,profile:{reviewed:true,compatible:true,range:60,magical:false,attack:7,flat:3,
    type:'piercing',ability:'dex',sides:6}}};
const out=commit(f);
assert.equal(out.turn.bonus,false);
assert.equal(out.casters[actor].pools['slot-5'].remaining,s.casters[actor].pools['slot-5'].remaining-1);
const e={actor,instance:out.revision,stamp:s.sceneStamp,revision:out.revision,supply:a.supply,
  triggerFree:true,reviewed:true,targets:['guardian','guardian']};
assert.throws(()=>h.pair(out,e,view(out),()=>10));
const next=cold(out);next.turn=timing.next(next.turn,actor);
const hit=h.pair(next,e,view(next),n=>n===20?14:4);
assert.equal(hit.lastQuiver.events.length,2);assert.equal(hit.units.guardian.hp,106);
assert.equal(hit.quiverMagic[actor].generated,1);assert.equal(hit.supplies[actor].quantity,0);
assert.equal(hit.turn.bonus,false);
assert.throws(()=>h.pair(hit,{...e,revision:hit.revision},view(hit),()=>10));
for(const alter of [x=>x.clock+=60,x=>x.effects=[],x=>x.supplies[actor].possession=false]){
  const state=cold(hit);alter(state);
  const end=h.clean(state,actor);assert(!end.quiverMagic[actor]);
  assert(!end.effects.some(v=>v.spell===h.id));assert.equal(end.supplies[actor].quantity,0);
}
s.supplies[actor].quantity=0;assert.throws(()=>f.engine.quote(s,q));
console.log(JSON.stringify({id:h.id,outputs:[{actor,rank:5,context:'board',digest:sha(hit)}]}));
