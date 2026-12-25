// Pair-r4 consumer. Last second in a different measured scene. Compare a
// retained figurine with one transferred to a companion before activation.
'use strict';
const assert=require('node:assert/strict');
const {load}=require('./pilot.cjs'),{library}=require('../spell-engine/pilot.cjs');
const {cold}=require('./knowledge.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {contingency}=require('../../campaign/spell-engine/contingency.cjs');
const {transfer}=require('../../campaign/spell-world/transition.cjs');
const rule=require('../../campaign/spell-levels/6/contingency.cjs');
const no=()=>assert.fail('unexpected roll'),results=[];
for(const actor of ['hero','ally'])for(const rank of [6,7]){
  const {state:s,choice:q,other,geometry,scene}=load(actor,'field',false);
  s.sceneStamp='field';s.clock=100;
  Object.assign(s.units[actor],{hp:4,maxHp:30});
  const components={freeHands:1,canSpeak:true,armorProficient:true,focusTypes:[],
    items:[{id:'ivory',type:'figurine',owner:actor,represents:actor,carried:true,quantity:1,copper:150000}]};
  s.casters[actor]={...derive(library,{actor,cls:'bard',level:14,mods:{cha:4},learned:[rule.id,'cure-wounds']}),components};
  const linked={id:'cure-wounds',mode:'slot',provider:'class',rank:2};
  const lookup=state=>({option:{actor,stamp:state.sceneStamp,condition:'hit',linked}});
  const engine=create(library,scene,[contingency(rule,lookup)]);
  const cmd={...q,rank,id:rule.id,decision:'option',targets:[actor]};
  const pending=engine.commit(s,cmd,engine.quote(s,cmd),null,no);
  const partial=engine.progress(pending,pending.revision,599,false,no);
  assert.deepEqual(partial.casters,s.casters);
  const armed=engine.progress(cold(partial),partial.revision,1,false,no);
  const caster=armed.casters[actor];assert.deepEqual(caster.components,components);
  assert.deepEqual([caster.pools['slot-'+rank].remaining,caster.pools['slot-2'].remaining],[0,2]);
  const route={allowed:true,from:'field',to:'yard',mode:'board',next:actor,seconds:863999,
    cells:geometry.cells,anchors:Object.fromEntries(Object.entries(armed.units).map(([k,u])=>[k,u.position]))};
  const arrived=transfer(armed,route);
  const event={actor,instance:armed.contingencies[actor].instance,stamp:'yard',revision:arrived.revision,condition:'hit'};
  const end=engine.activate(cold(arrived),event,(d,i)=>{assert.equal(d,8);return [3,6][i]});
  assert.equal(end.units[actor].hp,17);assert(!end.contingencies[actor]);
  assert.deepEqual(end.casters,armed.casters);
  assert.throws(()=>engine.activate(end,{...event,revision:end.revision},no));
  const stolen=cold(arrived);stolen.casters[actor].components.items[0].owner=other;
  const expired=transfer(armed,{...route,seconds:864000});
  for(const input of [stolen,expired]){
    const out=engine.activate(input,event,no);
    assert(!out.contingencies[actor]);assert.deepEqual(out.units,armed.units);assert.deepEqual(out.casters,input.casters);
  }
  results.push({actor,rank,started:100,paid:700,lastSecond:arrived.clock,hp:17,ownerChangedHp:4,expiryHp:4,charges:2});
}
console.log(JSON.stringify(results));
