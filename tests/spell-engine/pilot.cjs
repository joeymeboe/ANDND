// Reusable public fixture. Return new mutable records on each call.
// No account, native bridge, real scene or player journal.
'use strict';
const assert=require('node:assert/strict');
const library=require('../spell-source-join.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const timing=require('../../game/spell-timing.js');
function scene(s){
  const entities=Object.entries(s.units).map(([id,u])=>({id,position:u.position,
    kind:'creature',team:id==='guardian'?'enemy':'ally'}));
  return {cells:entities.map(e=>e.position),entities,known:(_,id)=>!s.units[id].hidden,
    knownPoint:()=>true,ray:()=>({visible:true,clear:true,cover:0})};
}
function pilot(actor='hero'){
  const other=actor==='hero'?'ally':'hero';
  const units={},casters={};
  for(const [i,id] of [actor,other,'guardian'].entries()){
    units[id]={hp:15,maxHp:18,position:{q:i*2,r:0},conditions:[],willing:true,type:'humanoid',ac:14,conSave:2};
    if(id==='guardian')continue;
    casters[id]=derive(library,id===actor?
      {actor:id,cls:'cleric',level:1,mods:{wis:3},cantrips:['guidance','resistance'],
        learned:['bless','cure-wounds'],prepared:['bless','cure-wounds']}:
      {actor:id,cls:'wizard',level:1,mods:{int:3},cantrips:['fire-bolt'],learned:['detect-magic'],rituals:['detect-magic']});
    casters[id].components={canSpeak:true,armorProficient:true,freeHands:1,focusTypes:['symbol'],
      items:[{id:'emblem',owner:id,type:id===actor?'symbol':'book',quantity:1,held:true}]};
  }
  const state={casters,units,context:'board',revision:1,turn:timing.start(actor),effects:[],clock:0};
  const choice={schema:1,revision:1,actor,id:'bless',mode:'slot',provider:'class',rank:1,targets:[actor,other],trigger:null};
  const engine=create(library,scene);
  const quote=engine.quote(state,choice);
  const command={kind:'confirm',choice,quote,replace:null};
  return {state,choice,quote,command,other,engine};
}
function verify(){
  for(const id of ['hero','ally']){
    const {state,choice,quote,engine,other}=pilot(id);
    const before=structuredClone(state);
    assert.deepEqual(engine.quote(state,choice),quote);
    assert.equal(quote.pool,'slot-1');
    assert.equal(quote.material,null);
    assert.deepEqual(state,before);
    const after=engine.commit(state,choice,quote,null,()=>assert.fail('unexpected roll'));
    assert.equal(after.casters[id].pools['slot-1'].remaining,1);
    assert.equal(after.turn.actions,0);
    assert.deepEqual(after.casters[other],state.casters[other]);
    assert.deepEqual(after.effects.map(e=>[e.target,e.instance]),[[id,2],[other,2]]);
    assert.throws(()=>engine.commit(after,choice,quote,null));
    for(const change of [s=>s.casters[id].components.canSpeak=false,
      s=>s.units[other].position.q=7,s=>s.units[other].hidden=true]){
      const bad=structuredClone(state);change(bad);
      const copy=structuredClone(bad);
      assert.throws(()=>engine.commit(bad,choice,quote,null));
      assert.deepEqual(bad,copy);
    }
    assert.deepEqual(state,before);
  }
  console.log('PASS both roles, free preview, one Bless payment, stale/silent/moved/hidden refused');
}
if(require.main===module)verify();
module.exports={library,scene,pilot};
