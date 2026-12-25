'use strict';
const assert=require('node:assert/strict');
const {load}=require('./pilot.cjs');
const {bind}=require('../../campaign/spell-world/targets.cjs');
function test(actor,mode){
  const {state:s,other,geometry:g,scene}=load(actor,mode,false);
  s.clock=100;
  const see=(target,sight=true)=>bind(scene(s,actor),actor,{kind:'either',range:30,sight},[target]);
  const veil={target:other,caster:actor,spell:'invisibility',rank:2,instance:1,concentration:true,
    condition:'invisible',conditionId:'veil',start:100,until:3700};
  s.effects=[veil];
  g.objects[0].heldBy=other;
  assert.throws(()=>see(other));assert.throws(()=>see('book'));see(other,false);
  g.perceives=(k,t)=>k===actor&&t===other;
  see(other);assert.throws(()=>see('book'));delete g.perceives;
  const kept={...veil,rank:7,spell:'sequester',instance:2,until:null,concentration:false,
    target:'book',conditionId:'kept',wardKind:'object'};
  s.effects=[kept];see(other);assert.throws(()=>see('book'));see('book',false);
  g.objects[0].heldBy=actor;assert.throws(()=>see('book'));
  kept.suppressed=true;see('book');kept.suppressed=false;
  kept.target=other;kept.wardKind='creature';assert.throws(()=>see(other));see('book');
  g.perceives=()=>true;see(other);
  if(mode!=='board'){
    for(const r of g.rays)if(r.to.q===s.units[other].position.q)
      Object.assign(r,{visible:false,clear:false,cover:null});
    assert.throws(()=>see(other));assert.throws(()=>see(other,false));
  }
  return {actor,mode,carried:true,distinctBearer:true,knowledgePreserved:true};
}
console.log(JSON.stringify(['hero','ally'].flatMap(k=>['room','board'].map(m=>test(k,m)))));

