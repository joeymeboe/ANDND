'use strict';
// Verify only the changed handoff between a pending world event and
// the two existing host decision paths. No clock or award on rejection.
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {Characters:C}=require('../../campaign/game-runtime.cjs');
const K=C.creator2,E=require('../../campaign/dm-house-events43.cjs');
const Field=require('../../campaign/spell-world/field.cjs');
const Continuity=require('../../campaign/spell-world/continuity.cjs');
const {setup}=require('./cast.cjs'),{cold}=require('./knowledge.cjs');
const {build}=require('./encounter.cjs');
const T=require('../../game/spell-timing.js');
const {library}=require('../spell-engine/pilot.cjs');
const no=()=>assert.fail('Unexpected roll');
const holds=['pendingBlast','pendingLevitation','pendingWhirlwindThrow','pendingWhirlwindFalls',
  'shuntVerdict','suspendedShunt','jauntPassage'];
const menu=(r,s)=>r.menu({state:s,revision:0},'play');
function pick(r,s,verb){
  const v=menu(r,s),a=v.actions.find(t=>t.verb===verb);assert(a);
  return v.resolve(v.stamp,a.id);
}
function check(r,s,cast,choice){
  const cmd=pick(r,s,'ability'),before=cold(s);
  if(cast)cast.quote(s,choice);
  for(const key of holds){
    const copy={...cold(s),[key]:[{}]},old=cold(copy);
    assert.throws(()=>menu(r,copy));assert.throws(()=>r.execute(copy,cmd,no));
    if(cast)assert.throws(()=>cast.quote(copy,choice));
    eq(copy,old);
  }
  eq(pick(r,cold(s),'ability'),cmd);eq(s,before);return cmd;
}
function trial(actor){
  const other=actor==='hero'?'ally':'hero';
  const partyBuild=K.party(K.defaults(actor==='hero'?'wizard':'cleric'),
    {...K.defaults(actor==='ally'?'wizard':'cleric'),name:'Echo'});
  const h=E.start({inventory:{entry:'room'}},{partyBuild,play:'d'.repeat(32),seed:9});
  h.actor=actor;
  const contexts=['field','travel','dialogue','rest'];
  for(const mode of contexts){
    const ritual=mode==='field';
    const {state,cast,choice,geometry:g}=setup(mode,ritual?other:actor);
    g.actor=actor;state.turn=T.start(actor);
    if(ritual)g.permitted[actor]=['detect-magic'];
    const q=ritual?{...choice,actor,id:'detect-magic',mode:'ritual',rank:1,targets:[]}:choice;
    const s=Field.attach(state,h),before=cold(s);
    const r=Field.reader({library,geometryFor:()=>g,candidates:()=>[{choice:q,target:'Party'}]},E.tick);
    if(mode==='rest'){
      eq(menu(r,s).actions,[]);assert.throws(()=>menu(r,{...s,pendingBlast:{}}));eq(s,before);continue;
    }
    const cmd=check(r,s,cast,q);
    if(mode!=='field')continue;
    const offered=r.execute(s,cmd,no),pending=r.execute(offered,pick(r,offered,'confirm'),no);
    assert(pending.pending);
    for(const key of holds){
      const copy={...cold(pending),[key]:[{}]};
      assert.throws(()=>r.elapsed(copy,1));eq(copy.clock,pending.clock);
    }
    for(const spell of ['delayed-blast-fireball','whirlwind','reverse-gravity']){
      const timed=cold(pending);timed.effects.push({spell,caster:other,target:other,start:0,until:12});
      eq(r.elapsed(timed,11).seconds,11);assert.throws(()=>r.elapsed(timed,12));
    }
    const stopped=r.execute(cold(pending),{kind:'elapsed',revision:pending.revision,seconds:0,interrupt:true},no);
    assert(!stopped.pending);eq(stopped.fieldHost,h);eq(stopped.casters,s.casters);eq(s,before);
  }
  for(const mode of ['room','board']){
    const {initial,reader,options}=build(mode,actor,2),continuity=Continuity.reader(options);
    check(reader,initial);check(continuity,initial);
    for(const key of holds)assert(Continuity.state({...initial,[key]:[{}]}).held);
  }
  return {actor,contexts:[...contexts,'room','board'],held:holds,expiryHeld:3,interrupt:true,cost:0};
}
console.log(JSON.stringify(['hero','ally'].map(trial)));
