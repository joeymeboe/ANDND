'use strict';
const h=require('../../../campaign/spell-levels/5/wrath-of-nature.cjs');
const {paid,invalid,commit,scene,low,high,no,event,turn,assert,point,cold,Focus}=require('../../dm-spell-nature.cjs');
function make(f){
  f.a.selection={mode:'animate'};
  Object.assign(f.site,{ground:[7,8,9,10,11].map(point),growth:[7,10].map(point),trees:[8,9].map(point)});
  f.s.units.guardian.grounded=true;
  f.s.units.stone={place:'room',kind:'object',type:'rock',position:point(11),
    loose:true,occupies:false,authorized:true};
  return f;
}
const roots=s=>event(s,'end',{target:'guardian',targetApproved:true});
const escape=s=>event(s,'escape',{plainChecks:true});
const rock=s=>event(s,'rock',{rock:'stone',target:'guardian',landingReviewed:true});
function verify(f,out){
  assert(h.difficult(out,scene(out),2,'guardian',point(10)));
  assert(!h.difficult(out,scene(out),2,f.other,point(7)));
  const first=turn(out);
  const struck=h.trees(first,event(first,'start'),scene(first),low);
  assert.equal(struck.units.guardian.hp,116);
  assert.deepEqual(first.units[f.other],struck.units[f.other]);
  assert.equal(struck.lastNature.events.length,1);
  assert.throws(()=>h.trees(struck,event(struck,'start'),scene(struck),no));
  const held=h.roots(out,roots(out),scene(out),low);
  assert.equal(held.effects.at(-1).condition,'restrained');
  const victim=turn(held,'guardian');
  const breakFree=h.escape(victim,escape(victim),scene(victim),high);
  assert.equal(breakFree.turn.actions,0);assert.equal(breakFree.effects.length,1);
  assert.equal(h.escape(victim,escape(victim),scene(victim),low).effects.length,2);
  const shot=s=>h.rock(s,rock(s),scene(s),(sides,i)=>i===0?15:1);
  const hit=shot(out);
  assert.deepEqual(hit,shot(cold(out)));assert.equal(hit.units.guardian.hp,117);
  assert.equal(hit.units.guardian.conditions.at(-1).kind,'prone');
  assert(!hit.turn.bonus&&!hit.units.stone.loose);
  assert.deepEqual(out.casters,hit.casters);
}
paid(h,make,verify,one=>{
  invalid(one(),(s,a)=>a.selection.mode='other',(s,a,q,z)=>z.growth=[point(1)],
    (s,a,q,z)=>z.trees.push(z.trees[0]));
  const s=commit(one());
  assert.throws(()=>h.trees(s,event(s,'start'),scene(s),no));
  for(const change of [w=>w.units.guardian.hidden=true,w=>w.units.stone.loose=false,
    w=>w.units.stone.position=point(15),w=>w.turn.bonus=false]){
    const w=cold(s);change(w);assert.throws(()=>h.rock(w,rock(w),scene(w),no));
  }
  const missed=h.rock(s,rock(s),scene(s),low);
  assert.equal(missed.units.guardian.hp,120);assert.equal(missed.lastNature.rolls.length,1);
  const air=cold(s);air.units.guardian.flying=true;
  assert.throws(()=>h.roots(air,roots(air),scene(air),no));
  const held=h.roots(s,roots(s),scene(s),low);
  Focus.release(held,s.turn.active);
  assert.deepEqual(held.effects,[]);
  assert.equal(h.terrain(held,scene(held),2),null);
});
