'use strict';
const assert=require('node:assert/strict');
const {library,pilot,scene}=require('./spell-engine/pilot.cjs');
const {cleric}=require('./dm-spell-actors.cjs');
const {create}=require('../campaign/spell-decision.cjs');
const cold=x=>JSON.parse(JSON.stringify(x));
const seats=['hero','ally'];
function start(actor,id,rank,context,handlers=[]){
  const {state,other}=pilot(actor);
  const components={canSpeak:true,armorProficient:true,freeHands:1,focusTypes:['symbol'],
    items:[{id:'pouch',owner:actor,type:'components',quantity:1},
      {id:'dust',owner:actor,type:'diamond-dust',copper:10000,quantity:2}]};
  state.casters[actor]={...cleric(actor,rank*2-1,id),components};
  state.context=context;
  Object.assign(state.units[other],{position:{q:1,r:0,z:0},hp:60,maxHp:60,exhaustion:2});
  const q={schema:1,revision:1,actor,id,rank,mode:'slot',provider:'class',targets:[other],trigger:null};
  return {state,other,q,engine:create(library,scene,handlers)};
}
function confirm(f,draw=()=>assert.fail('unexpected roll')){
  const {state,q,engine}=f,copy=cold(state);
  const quote=engine.quote(state,q);
  assert.deepEqual(quote,engine.quote(cold(state),cold(q)));
  assert.deepEqual(state,copy);
  const commit=()=>cold(engine.commit(cold(state),cold(q),cold(quote),quote.replace,draw));
  const after=commit();
  assert.deepEqual(state,copy);
  assert.throws(()=>engine.commit(after,q,quote,quote.replace,draw));
  const pool='slot-'+q.rank;
  assert.equal(after.casters[q.actor].pools[pool].remaining,state.casters[q.actor].pools[pool].remaining-1);
  assert.deepEqual(after.casters[f.other].pools,state.casters[f.other].pools);
  assert.deepEqual(after,commit());
  return after;
}
module.exports={cold,seats,start,confirm};
