'use strict';
const assert=require('node:assert/strict');
const {load}=require('./pilot.cjs'),{library}=require('../spell-engine/pilot.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const timing=require('../../game/spell-timing.js'),bolt=require('../../campaign/spell-levels/0/fire-bolt.cjs');
const {onHit}=require('../../campaign/spell-world/ignition.cjs');
const joined=process.argv.includes('--joined');
for(const [patch,die,expected] of [
  [{},9,true],[{},8,false],[{wornBy:'hero'},10,false],[{carriedBy:'hero'},10,false],
  [{flammable:false},12,false],[{carriedBy:undefined},12,false]
]){
  const f=load('ally','board',false),{state,scene,geometry}=f;
  const b=geometry.objects.pop();
  state.turn=timing.start('hero');
  state.units.book={...b,kind:'object',ac:14,maxHp:10,hp:10,flammable:true,wornBy:null,carriedBy:null,burning:false,...patch};
  const engine=create(library,scene,[bolt]);
  const q={actor:'hero',schema:1,revision:1,targets:['book'],id:'fire-bolt',trigger:null,rank:0,mode:'cantrip',provider:'class'};
  const approval=engine.quote(state,q);
  const next=engine.commit(state,q,approval,null,d=>d===20?die:2);
  const event=next.last.events[0];
  assert.equal(event.attack.passes,die>=9);
  if(!joined)onHit(q.id,next.units.book,event);
  assert.equal(next.units.book.burning,expected);
  assert.equal(!!event.ignited,expected);
  assert.equal(state.units.book.burning,false);
  const frozen=structuredClone(next);
  onHit(q.id,next.units.book,event);assert.deepEqual(next,frozen);
  onHit('scorching-ray',state.units.book,event);assert.equal(state.units.book.burning,false);
}
console.log('PASS Fire Bolt loose, missed, worn, carried, nonflammable, unknown custody and duplicate',joined?'joined':'explicit staged hook');
