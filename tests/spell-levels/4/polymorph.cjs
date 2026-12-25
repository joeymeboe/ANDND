'use strict';
const assert=require('node:assert/strict');
const H=require('../../../campaign/spell-levels/4/polymorph.cjs');
const {cold,seats}=require('../../dm-spell-upper.cjs');
const {pilot,scene}=require('../../spell-engine/pilot.cjs');
// Invented host templates. No story creature, approval or save.
const small={type:'beast',cr:1,maxHp:9,ac:12,stats:[8,14,12,3,12,6]};
const beasts={small,giant:{...small,cr:4},spirit:{...small,type:'fey'}};
let cases=0;
for(const actor of seats)for(const rank of [4,5,6,7]){
  const {state:s,other:target}=pilot(actor);
  const u=s.units[target];
  Object.assign(u,{level:3,hp:14,shapechanger:false,alignment:'neutral',items:['kit'],personality:'calm'});
  const q={id:H.id,actor,target,revision:1,rank,form:'small'},original=cold(s);
  const cast=(s,q,result=null)=>H.begin(s,q,scene(s),beasts,result);
  const {state,changed}=cast(s,q);
  assert(changed);assert.deepEqual(s,original);
  assert.equal(state.units[target].hp,9);assert.equal(state.units[target].type,'beast');
  assert.equal(state.units[target].alignment,u.alignment);assert(!state.units[target].mayCast);
  assert(!Object.hasOwn(state.units[target],'items'));
  assert.deepEqual(cast(cold(s),q).state,state);
  const finish=(s,cause,damage)=>H.transition(s,{target,cause,damage,instance:2,revision:s.revision});
  const hit=finish(state,'damage',6);assert(!hit.ended);
  const loss=finish(cold(hit.state),'damage',5);
  assert.equal(loss.excess,2);assert.deepEqual(loss.state.units[target],{...u,hp:12});
  assert.throws(()=>finish(loss.state,'lost-focus'));
  assert.deepEqual(finish(state,'damage',9).state.units[target],u);
  assert.deepEqual(finish(state,'lost-focus').state.units[target],u);
  assert.throws(()=>finish(state,'expired'));
  assert.deepEqual(finish({...state,clock:3600},'expired').state.units[target],u);
  for(const key of ['giant','unknown','spirit'])assert.throws(()=>cast(s,{...q,form:key}));
  for(const patch of [{shapechanger:true},{hp:0}]){const o=cold(s);Object.assign(o.units[target],patch);assert(!cast(o,q).changed)}
  const hostile=cold(s);hostile.units[target].willing=false;
  assert.throws(()=>cast(hostile,q));
  assert(!cast(hostile,q,true).changed);assert(cast(hostile,q,false).changed);
  hostile.units[target].position.q=13;assert.throws(()=>cast(hostile,q,false));
  cases++;
}
console.log('Polymorph',cases,'bound caster, eligibility, save, gear suspension, excess damage and exact reversion');
