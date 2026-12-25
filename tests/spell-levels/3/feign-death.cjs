'use strict';
// Shared B1 setup. Register only the effect under test and reuse the earned
// character and measured board, room and field helpers.
const assert=require('node:assert/strict');
const {load}=require('../../spell-world/pilot.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {earned}=require('../../dm-spell-earned.cjs');
const {host,scene,cold,confirm,noRoll,advance,focus}=require('./protection-from-energy.cjs');
const {create}=host('spell-decision');
const {damage}=host('spell-engine/rolls');
const Conditions=host('spell-engine/conditions');
const Timing=require('../../../game/spell-timing.js');
const work=require('../../../evidence/production/spells/1.8/r8/worklist.json');
const cache=new Map();
function fixture(rule,actor='hero',rank=rule.level,mode='field'){
  const {state,other,choice,scene:measured}=load(actor,mode,false);
  const {id}=rule,key=actor+'/'+id;
  if(!cache.has(key))cache.set(key,earned(actor,id));
  const {caster,record}=cache.get(key);
  const items=['book','components'].map(type=>({id:type,type,quantity:1,owner:actor}));
  if(id==='fizbans-platinum-shield')items.push({id:'scale',type:'platinum-plated-dragon-scale',
    owner:actor,copper:50000,quantity:1});
  state.casters[actor]={...cold(caster),components:{canSpeak:true,armorProficient:true,freeHands:1,focusTypes:[],items}};
  state.turnNo=5;
  if(id==='motivational-speech')state.audible={[actor]:{[other]:true}};
  const q={...choice,id,rank,targets:id==='primordial-ward'?[]:[other]};
  return {state,other,q,engine:create(library,measured,[rule]),ref:record.ref};
}
function each(rule,run){
  const {id,level}=rule;
  assert.equal(work.edition,library.edition);
  const row=work.spells.find(r=>r.id===id);
  assert.equal(row.level,level);
  let n=0,ref;
  for(const actor of ['hero','ally'])for(const rank of row.castRanks)for(const mode of ['board','room','field']){
    const f=fixture(rule,actor,rank,mode),{q,state,engine,other}=f;
    ref=f.ref;
    const shield=id==='fizbans-platinum-shield',subject=q.targets[0]??actor;
    const after=confirm(f,noRoll);
    assert.equal(after.turn.actions,Number(shield));
    assert.equal(after.turn.bonus,!shield);
    assert.deepEqual(after.last.local,{id,instance:2});
    assert.deepEqual(after.last.rolls,[]);
    const seconds=level===6?60:3600;
    assert(after.effects.length&&after.effects.every(e=>e.spell===id&&e.caster===actor&&
      e.target===subject&&e.instance===2&&e.rank===rank&&e.start===0&&e.until===seconds&&e.concentration===(level===6)));
    const expired=cold(after);
    advance(expired,seconds-1);assert(rule.active(expired,subject));
    advance(expired,1);assert(!rule.active(expired,subject));
    if(level===6){
      const released=focus.resolve(after,{actor,instance:2,revision:2,reason:'release'},noRoll);
      assert.deepEqual(released.effects,[]);
    }
    if(mode==='field'&&rank===level){
      for(const diff of [{condition:'ill'},{decision:'yes'},{point:{q:0,r:0}},{targets:q.targets.length?[]:[actor]}])
        assert.throws(()=>engine.quote(state,{...q,...diff}));
      const approval=engine.quote(state,q);
      for(const change of [s=>s.casters[actor].components.freeHands=0,s=>s.casters[actor].grants=[],
        s=>s.casters[actor].pools['slot-'+rank].remaining=0,s=>s.units[actor].position={q:4,r:5,z:0}]){
        const stale=cold(state);change(stale);
        const before=cold(stale);
        assert.throws(()=>engine.commit(stale,q,approval,null,noRoll));
        assert.deepEqual(before,stale);
      }
      run(after,f,actor,other);
    }
    n++;
  }
  console.log('PASS',id,ref,n,'earned slot casts, targeted follow-ups, stale decisions and expiry.');
}
function run(){
  const rule=host('spell-levels/3/feign-death');
  each(rule,(s,f,actor,other)=>{
    const {state,q,engine}=f;
    assert.equal(Conditions.traits(s,other).canAct,false);
    assert.deepEqual(Conditions.list(s,other).map(c=>c.kind),['blinded','incapacitated']);
    assert(rule.appearsDead(s,other)&&!s.units[other].dead);
    assert.equal(rule.speed(s,other,30),0);
    const unit={...s.units[other],resist:rule.resist(s,other)};
    assert.equal(unit.resist.length,12);
    assert.equal(damage(unit,[{type:'fire',sum:11},{type:'psychic',sum:11}]).damage,16);
    s.units[other].conditions.push({id:'ill',kind:'disease'},{id:'venom',kind:'poisoned'});
    assert(rule.suppresses(s,other,'poisoned')&&rule.suppresses(s,other,'disease'));
    const event={actor,revision:s.revision,instance:2,target:other};
    assert.throws(()=>rule.dismiss(s,event,scene(s,actor)));
    s.turn=Timing.next(s.turn,actor);
    const far=cold(s);far.units[other].position.q=7;
    assert.throws(()=>rule.dismiss(far,event,scene(far,actor)));
    assert.throws(()=>rule.dismiss(far,event,scene(s,actor)));
    const out=rule.dismiss(s,event,scene(s,actor));
    assert.equal(out.turn.actions,0);assert(!rule.appearsDead(out,other));
    assert.deepEqual(out.units[other].conditions,s.units[other].conditions);
    assert(!rule.suppresses(out,other,'poisoned'));
    assert.throws(()=>rule.dismiss(out,event,scene(out,actor)));
    const busy=cold(state);
    busy.effects=[{spell:'bless',caster:other,target:actor,instance:1,concentration:true,start:0,until:30}];
    const done=confirm({...f,state:busy});
    assert.equal(focus.current(done,other),null);
    const ritual={...q,mode:'ritual'},approved=engine.quote(state,ritual);
    assert.equal(approved.seconds,606);
    const start=engine.commit(state,ritual,approved,null,noRoll);
    const step=(s,n,abort=false)=>engine.progress(s,s.revision,n,abort,noRoll);
    const mid=step(start,605);
    assert.deepEqual(mid.effects,[]);
    assert.deepEqual(step(mid,0,true).casters,state.casters);
    const changed=cold(mid);changed.units[other].willing=false;
    assert.throws(()=>step(changed,1));
    const complete=step(cold(mid),1);
    assert.deepEqual(complete,step(mid,1));
    assert.deepEqual(complete.casters,state.casters);
    assert(complete.effects.every(e=>e.start===606&&e.until===4206));
    assert(rule.appearsDead(complete,other));
  });
}
if(require.main===module)run();
module.exports={fixture,each,host,cold,confirm,noRoll,advance,focus,Timing,Conditions,damage,scene};
