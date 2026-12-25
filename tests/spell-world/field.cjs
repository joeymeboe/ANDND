'use strict';
const assert=require('node:assert/strict');
const {Characters:C}=require('../../campaign/game-runtime.cjs');
const K=C.creator2,E=require('../../campaign/dm-house-events43.cjs');
const {attach,reader}=require('../../campaign/spell-world/field.cjs');
const {library}=require('../spell-engine/pilot.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const {setup}=require('./cast.cjs'),{cold}=require('./knowledge.cjs');
const T=require('../../game/spell-timing.js');
const no=()=>assert.fail('unexpected roll');
function trial(actor,mode,ritual=false,interrupt=false){
  const other=actor==='hero'?'ally':'hero',cleric=ritual?other:actor;
  const {state,choice,geometry:g}=setup(mode,cleric);
  const partyBuild=K.party(K.defaults(cleric==='hero'?'cleric':'wizard'),{...K.defaults(cleric==='ally'?'cleric':'wizard'),name:'Echo'});
  const h=E.start({inventory:{entry:'room'}},{partyBuild,play:'d'.repeat(32),seed:13});
  h.actor=actor;
  let q=choice;
  if(ritual){
    g.actor=actor;g.permitted[actor]=['detect-magic'];
    state.turn=T.start(actor);
    q={...choice,actor,id:'detect-magic',mode:'ritual',rank:1,targets:[]};
  }
  const initial=attach(state,h);
  const r=reader({library,geometryFor:()=>g,candidates:()=>[{choice:q,target:'Party'}]},E.tick);
  const journal=segment(library,null,initial,[],r);
  let record=journal.begin();
  const menu=()=>r.menu({state:record.state,revision:record.events.length},'play');
  const select=verb=>{const v=menu();return v.resolve(v.stamp,v.actions.find(x=>x.verb===verb).id)};
  const push=cmd=>{
    const n=journal.append(record,cmd,no);
    record=cold(n);assert.deepEqual(journal.restore(record),n.state);
    return record.state;
  };
  const result={actor,mode,ritual,interrupt};
  if(mode==='rest'){
    assert.deepEqual(menu().actions,[]);assert.deepEqual(record.state,initial);
    return {...result,permitted:false};
  }
  push(select('ability'));push(select('cancel'));assert.deepEqual(record.state,initial);
  push(select('ability'));
  const cmd=select('confirm');
  for(const patch of [h=>h.actor=actor==='hero'?'ally':'hero',h=>h.members[actor].place='elsewhere',
    h=>h.revision++,h=>h.pursuit=true,h=>h.members[actor].fallen=true]){
    const bad=cold(record.state);patch(bad.fieldHost);
    assert.throws(()=>r.execute(bad,cmd,no),/Changed field/);
  }
  const reviewed=cold(record.state);
  g.stamp='other';assert.throws(()=>r.execute(record.state,cmd,no),/Changed field/);g.stamp=state.sceneStamp;
  assert.deepEqual(record.state,reviewed);
  let end=push(cmd);
  if(ritual){
    assert.equal(end.pending.remaining,606);assert.deepEqual(menu().actions,[]);
    const elapsed=(seconds,interrupt=false)=>({kind:'elapsed',revision:end.revision,seconds,interrupt});
    end=push(elapsed(60));assert.equal(end.fieldHost.clock,60);
    const due=cold(end);due.fieldHost.members[actor].light={until:64};
    assert.throws(()=>r.execute(due,elapsed(6),no));
    end=push(elapsed(interrupt?6:546,interrupt));
    assert.equal(end.clock,interrupt?66:606);
    assert(!end.pending);assert.deepEqual(end.casters,initial.casters);
    assert.deepEqual(end.effects.map(x=>x.spell),interrupt?[]:['detect-magic']);
  }else{
    assert.equal(end.clock,0);assert.equal(end.casters[actor].pools['slot-1'].remaining,1);
    assert.deepEqual(end.effects.map(x=>x.target),q.targets);
  }
  assert.equal(end.clock,end.fieldHost.clock);
  assert.deepEqual(end.fieldHost.awards,h.awards);
  assert.equal(end.fieldHost.members[actor].rested,false);
  assert.equal(end.fieldHost.actor,actor);assert.equal(end.fieldHost.members[actor].place,h.members[actor].place);
  return {...result,permitted:true,clock:end.clock,effects:end.effects.length,rested:false,awardsChanged:false};
}
const rows=[];
for(const actor of ['hero','ally']){
  for(const context of ['field','travel','dialogue','rest'])rows.push(trial(actor,context));
  for(const interruption of [false,true])rows.push(trial(actor,'field',true,interruption));
}
console.log(JSON.stringify(rows,null,2));
