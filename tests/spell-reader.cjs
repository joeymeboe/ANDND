'use strict';
// Only the new boundary between the adapters, paired choice and disk journal.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {open}=require('../campaign/session-journal40.cjs');
const {connect}=require('../campaign/spell-reader.cjs');
const {library}=require('./spell-engine/pilot.cjs');
const {build}=require('./spell-world/encounter.cjs');
const {setup}=require('./spell-world/cast.cjs');
const {creator2:K}=require('../campaign/game-runtime.cjs').Characters;
const House=require('../campaign/dm-house-events43.cjs');
const Timing=require('../game/spell-timing.js');
const rules='a'.repeat(64),play='b'.repeat(32);
const never=()=>assert.fail('unexpected second draw');
function field(actor,stun){
  const {state,geometry:g}=setup('field',actor==='hero'?'ally':'hero');
  const partyBuild=K.party(K.defaults(actor==='hero'?'wizard':'cleric'),
    {...K.defaults(actor==='ally'?'wizard':'cleric'),name:'Echo'});
  const house=House.start({inventory:{entry:'room'}},{partyBuild,play,seed:9});
  house.actor=g.actor=actor;state.turn=Timing.start(actor);
  g.permitted[actor]=['detect-magic'];
  house.members[actor].light={until:42};
  if(stun)state.effects.push({caster:actor,instance:3,target:actor,spell:'fixture',
    condition:'stunned',conditionId:'timer',start:60,until:66});
  const options={library,geometryFor:s=>{
    assert.equal(s.clock,s.fieldHost.clock);
    return g;
  },plans:()=>[{id:'detect-magic',targets:[],target:'Self'}]};
  return {state,house,options,draw:never};
}
function trial(config){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-spell-reader-'));
  const mode=config.state.context;
  let store,reader,view;
  function reopen(){
    store?.close();store=open(dir);
    reader=connect({...config,play,rules,store});
  }
  function step(verb){
    const {revision,actor,stamp}=view;
    const operation=String(revision+1).padStart(32,'0');
    let request;
    if(verb==='clock')request=()=>reader.advance(revision,operation);
    else{
      const action=view.actions.find(a=>a.verb===verb);
      assert.ok(action,verb+' missing');
      const q={id:action.id,revision,actor,stamp,operation};
      if(!revision){
        assert.throws(()=>reader.choose({...q,actor:actor==='hero'?'ally':'hero'}));
        assert.throws(()=>reader.choose({...q,stamp:'stale'}));
        assert.throws(()=>reader.advance(0,operation));
      }
      request=()=>reader.choose(q);
    }
    view=request();
    assert.doesNotMatch(JSON.stringify(view),/fieldHost|sceneStamp|guardian"|spellItems|binding|pending\.choice|ticket|provider/);
    if(verb==='confirm'||verb==='clock'){
      reopen();
      assert.deepEqual(reader.view(),view);
      assert.deepEqual(request(),view);
    }
    return reader.snapshot().state;
  }
  try{
    reopen();view=reader.start();
    step('ability');
    if(mode==='field'){
      step('cancel');step('ability');
      assert.equal(step('confirm').pending.remaining,606);
      const split=step('clock');
      assert.equal(split.fieldHost.members[view.actor].light,null);
      assert.equal(split.fieldHost.members[view.actor].lines.at(-1),'Your light goes out.');
      assert.equal(split.pending.remaining,564);
      const last=step('clock'),stun=!!config.state.effects.length;
      assert.equal(last.clock,stun?60:606);
      assert.equal(last.clock,last.fieldHost.clock);
      assert.equal(!!last.pending,false);
      assert.equal(last.effects.some(e=>e.spell==='detect-magic'),!stun);
      assert.deepEqual(last.casters,config.state.casters);
      const {events}=store.read(play).snapshot.record;
      assert.equal(events.at(-1).resolved.interrupt,stun);
      assert.equal(events.at(-1).resolved.seconds,last.clock-42);
      return {actor:view.actor,mode,clock:last.clock,completed:!stun};
    }
    step('confirm');
    const {changes}=reader.snapshot();
    assert.deepEqual(mode==='room'?changes.hp:[changes.hp.guardian,changes.hp.shade],[45,45]);
    assert.equal(changes.slots[1],config.state.casters[view.actor].pools['slot-2'].remaining-1);
    return {actor:view.actor,mode,actionSpent:mode==='board'?!changes.action:changes.used};
  }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
module.exports={field};
if(require.main===module){
const results=[];
for(const actor of ['hero','ally']){
  results.push(trial(field(actor,actor==='hero')));
  const mode=actor==='hero'?'board':'room';
  const {initial,options,frame}=build(mode,actor,2);
  const {encounter,...state}=initial;
  const dice=[[20,1],[20,15],[6,3],[6,2],[20,15],[6,3],[6,2]];
  const result=trial({state,options,frame,draw:sides=>{
    const [d,v]=dice.shift();assert.equal(sides,d);return v;
  }});
  assert.equal(dice.length,0);assert.ok(result.actionSpent);results.push(result);
}
console.log(JSON.stringify(results));
}
