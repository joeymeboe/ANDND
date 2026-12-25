'use strict';
const assert=require('node:assert/strict');
const {cold,hash}=require('./knowledge.cjs');
const {build}=require('./encounter.cjs');
const {earned}=require('../dm-spell-earned.cjs');
const {library}=require('../spell-engine/pilot.cjs');
const {reader,state}=require('../../campaign/spell-world/continuity.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const {resolve}=require('../../campaign/spell-focus.cjs');
const {stage,settle}=require('../../campaign/spell-world/falling.cjs');
const fly=require('../../campaign/spell-levels/3/fly.cjs');
const counter=require('../../campaign/spell-levels/3/counterspell.cjs');
const handlers=[fly,counter],rows=[],no=()=>assert.fail('unexpected draw');
const profiles={};
function profile(actor,id){
  const key=actor+'/'+id;
  if(!profiles[key]){
    const {caster}=earned(actor,id);
    caster.components={canSpeak:true,freeHands:1,armorProficient:true,focusTypes:[],
      items:[{id:'satchel',type:'components',quantity:1,owner:actor}]};
    profiles[key]=caster;
  }
  return cold(profiles[key]);
}
function open(mode,actor,drop){
  const {initial:s,g}=build(mode,actor,2),other=actor==='hero'?'ally':'hero';
  for(const [k,id] of [[actor,fly.id],[other,counter.id]]){
    s.casters[k]=profile(k,id);
    g.permitted[k]=[id];
  }
  s.encounter.slots=require('../../campaign/spell-world/encounter.cjs').slots(s,actor);
  s.counterOffers={[other]:[actor]};
  s.units[actor].willing=true;
  if(drop){
    s.units[actor].position.z=2;
    s.encounter.units[actor].position.z=2;
    s.effects=[{spell:'fly',caster:actor,target:actor,start:0,until:600,instance:1,concentration:true}];
  }
  const r=reader({library,geometryFor:()=>g,handlers,candidates:st=>drop?[]:[{
    choice:{schema:1,id:fly.id,actor,rank:3,provider:'class',mode:'slot',revision:st.revision,targets:[actor],trigger:null},
    target:'Self'}],transitions:st=>drop&&st.effects.length?[{key:'drop',label:'End Fly'}]:[],
    transition:st=>resolve(st,{revision:st.revision,reason:'release',actor,instance:1},no),
    landing:{stage,settle,floor:(_,p)=>({...p,z:0}),closed:()=>true}});
  const j=segment(library,null,s,handlers,r);let log=j.begin();
  const view=()=>r.menu({state:log.state,revision:log.events.length},'fixture');
  const command=(verb,inc='')=>{
    const m=view(),a=m.actions.find(x=>x.verb===verb&&x.label.includes(inc));assert(a,verb);
    return m.resolve(m.stamp,a.id);
  };
  function submit(cmd,draw=no){
    const n=j.append(log,cmd,draw);log=cold(n);assert.deepEqual(j.restore(log),n.state);
    return n.state;
  }
  const take=(verb,inc)=>submit(command(verb,inc));
  return {s,other,view,take,submit,command,record:()=>log};
}
for(const mode of ['room','board'])for(const actor of ['hero','ally']){
  for(const result of ['counter','pass']){
    const {s,other,view,take,submit,command,record}=open(mode,actor,false);
    const before=state(s).resources;
    take('ability');
    const paid=take('confirm');
    assert(paid.interrupt&&state(paid).held);
    assert.equal(state(paid).resources[actor][2],before[actor][2]-1);
    assert.equal(view().actor,other);
    const wrong=cold(paid);wrong.encounter.actions=1;
    assert.throws(()=>state(wrong));
    const stale=command('reaction','Slot 3');
    take('reaction','Slot 3');assert.deepEqual(state(take('cancel')),state(paid));
    const end=result==='counter'?(take('reaction','Slot 3'),take('confirm')):take('pass');
    assert.equal(end.turn.active,actor);assert(!state(end).held);
    assert.equal(state(end).resources[actor][2],before[actor][2]-1);
    assert.equal(state(end).resources[other][2],before[other][2]-Number(result==='counter'));
    assert.equal(end.effects.some(x=>x.spell===fly.id),result==='pass');
    assert.throws(()=>submit(stale));
    rows.push({mode,actor,result,casts:result==='counter'?2:1,restored:hash(record())});
  }
  const {s,take,submit,view,record}=open(mode,actor,true);
  const pending=take('go');
  assert(state(pending).held);assert.deepEqual(view().actions,[]);
  const land={kind:'land',revision:pending.revision};
  assert.throws(()=>submit({...land,closed:true}));
  let draws=0;
  const landed=submit(land,d=>{assert.equal(d,6);draws++;return 2});
  assert.equal(draws,1);assert(!state(landed).held);
  assert.equal(landed.encounter.units[actor].hp,s.units[actor].hp-2);
  assert.equal(landed.encounter.units[actor].position.z,0);
  assert.deepEqual(landed.casters,s.casters);assert.throws(()=>submit(land));
  rows.push({mode,actor,result:'land',drop:10,damage:2,restored:hash(record())});
}
console.log(JSON.stringify(rows));
