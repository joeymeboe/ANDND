// Focused paid reader checks for generated choices and an observed Ready trigger.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {open}=require('../campaign/session-journal40.cjs');
const {connect}=require('../campaign/spell-reader.cjs');
const {handlers,partyPlans}=require('../campaign/spell-protections.cjs');
const {library,pilot}=require('./spell-engine/pilot.cjs');
const {earned}=require('./dm-spell-earned.cjs');
const {build}=require('./spell-world/encounter.cjs');
const actor='hero',other='ally',play='1'.repeat(32),rules='2'.repeat(64);
function trial(id){
  const ready=id==='cure-wounds';
  const {initial,frame,g}=build('board',actor,2);
  const {encounter,...state}=initial;
  const p=state.casters[actor]=ready?pilot(actor).state.casters[actor]:earned(actor,id).caster;
  const rank=library.lookup(id).level,slot='slot-'+rank;
  const before=p.pools[slot].remaining;
  p.components={canSpeak:true,freeHands:1,armorProficient:true,focusTypes:[],items:[]};
  const u=state.units[other];
  u.willing=true;u.hp=frame.units[other].hp=3;u.maxHp=18;
  u.profile={trained:['Arcana','Deception'],expertise:[],proficiency:3};
  g.permitted[actor]=[id];
  if(ready)state.readyOffers={[actor]:['private-call']};
  const options={library,geometryFor:()=>g,handlers,plans:s=>ready?
    [{id,targets:[other],target:'Ally',ready:'private-call',variant:'On a call for help'}]:
    partyPlans(s,{names:{ally:'Ally'},skills:{ally:['Arcana']}})};
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-spell-choices-'));
  let store,reader,v,draws=0;
  function reopen(){
    store?.close();store=open(dir);
    reader=connect({store,play,rules,state,frame,options,draw:d=>{
      assert.ok(ready);assert.equal(d,8);draws++;return 4;
    }});
  }
  function tap(verb,text=''){
    const row=v.actions.find(a=>a.verb===verb&&a.label.includes(text));
    assert.ok(row,JSON.stringify(v));
    const request={revision:v.revision,actor:v.actor,stamp:v.stamp,id:row.id,operation:op()};
    v=reader.choose(request);
    return request;
  }
  const op=()=>String(v.revision+1).padStart(32,'0');
  try{
    reopen();v=reader.start();
    const type=ready?'On a call':id==='skill-empowerment'?'Arcana':'Cold';
    const first=v.actions.filter(a=>a.label.includes('Slot '+rank+' ·'));
    assert.equal(first.length,id==='protection-from-energy'?5:1);
    assert.doesNotMatch(JSON.stringify(v),/Deception|private-call|binding|decision|provider/);
    tap('ability',type);assert.ok(v.actions[0].label.includes(type));
    tap('cancel');assert.deepEqual(reader.snapshot().state.casters[actor],p);
    tap('ability',type);tap('confirm');
    const current=()=>reader.snapshot().state;
    assert.equal(current().casters[actor].pools[slot].remaining,before-1);
    if(ready){
      assert.equal(draws,0);
      const signal=number=>reader.signal(v.revision,op(),{actor,number,triggerId:'private-call'});
      v=signal(1);assert.ok(reader.snapshot().changes.held);
      v=reader.expire(v.revision,op());
      assert.equal(draws,0);
      v=signal(2);reopen();assert.deepEqual(reader.view(),v);
      const request=tap('reaction','Slot already spent');
      assert.deepEqual(reader.choose(request),v);
      assert.equal(draws,1);assert.equal(current().units[other].hp,10);
      assert.equal(current().casters[actor].pools[slot].remaining,before-1);
      assert.equal(current().turn.reactions[actor],false);
    }else{
      const effect=current().effects.find(e=>e.spell===id);
      assert.equal(effect?.target,other);assert.equal(effect.decision??effect.skill,type==='Arcana'?type:'cold');
    }
    console.log('PASS',id);
  }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
for(const id of process.argv.length>2?process.argv.slice(2):['protection-from-energy','skill-empowerment','cure-wounds'])trial(id);
