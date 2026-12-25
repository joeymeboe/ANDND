'use strict';
const assert=require('node:assert/strict'),T=require('../../game/spell-timing.js');
const {derive}=require('../../campaign/spell-access.cjs'),{load}=require('./pilot.cjs');
const {open}=require('../../campaign/spell-world/cast.cjs');
const {library}=require('../spell-engine/pilot.cjs');
const ray=require('../../campaign/spell-levels/2/scorching-ray.cjs');
const {p}=require('./scenes.cjs');
function setup(mode,actor){
  const f=load(actor,mode,false);
  const {state,geometry}=f;
  geometry.stamp=state.sceneStamp='fixture.1';
  geometry.actor=actor;
  geometry.permitted={[actor]:['bless','scorching-ray','detect-magic']};
  geometry.allowedDuringRest=[];
  return {...f,cast:open(library,()=>geometry,[ray])};
}
function attack(mode,actor,rank){
  const {state,geometry,cast}=setup(mode,actor);
  state.casters[actor]=derive(library,{actor,level:13,cls:'wizard',mods:{int:3},learned:[ray.id],prepared:[ray.id]});
  state.casters[actor].components={canSpeak:true,armorProficient:true,freeHands:1,items:[],focusTypes:[]};
  const pos=p(2,1);
  state.units.shade={...state.units.guardian,position:pos,hp:50,maxHp:50};
  state.units.guardian.hp=state.units.guardian.maxHp=50;
  geometry.observers[actor].ids.push('shade');
  if(mode==='room'){
    geometry.cells.push(pos);
    geometry.rays.push({from:state.units[actor].position,to:pos,clear:true,visible:true,cover:0});
  }
  const targets=Array.from({length:rank+1},(_,i)=>i%2?'shade':'guardian');
  const choice={schema:1,revision:1,actor,targets,id:ray.id,mode:'slot',rank,provider:'class',trigger:null};
  const before=structuredClone(state),ticket=cast.quote(state,choice);
  assert.deepEqual(state,before);
  const denied={...choice,targets:targets.slice(1)};
  assert.throws(()=>cast.quote(state,denied));
  if(mode==='room'){
    const line=geometry.rays.at(-1);Object.assign(line,{clear:false,visible:false,cover:null});
    assert.throws(()=>cast.confirm(state,choice,ticket,null));Object.assign(line,{clear:true,visible:true,cover:0});
  }else{
    const blocked=structuredClone(state);
    blocked.units.shade.position=p(0,3);
    assert.throws(()=>cast.quote(blocked,choice));
  }
  const draws=targets.flatMap((_,i)=>i===0?[1]:[15,3,2]);
  const result=cast.confirm(state,choice,ticket,null,(d,i)=>draws[i]);
  assert.deepEqual(result.last.events.map(e=>e.id),targets);
  assert.deepEqual(result.last.events.map(e=>e.attack.passes),targets.map((_,i)=>!!i));
  assert.deepEqual(result.last.rolls.map(r=>r.value),draws);
  assert.deepEqual(state,before);
  assert.equal(result.turn.actions,0);
  assert.equal(result.casters[actor].pools['slot-'+rank].remaining,state.casters[actor].pools['slot-'+rank].remaining-1);
  assert.deepEqual(result.units.shade.position,pos);
  const hp=[result.units.guardian.hp,result.units.shade.hp];
  assert.deepEqual(hp,rank===2?[45,45]:[35,30]);return hp;
}
function field(mode,actor){
  const {state,choice,cast,geometry}=setup(mode,actor);
  const before=structuredClone(state);
  if(mode==='rest'){
    assert.throws(()=>cast.quote(state,choice));assert.deepEqual(state,before);return;
  }
  const ticket=cast.quote(state,choice);
  geometry.actor=actor==='hero'?'ally':'hero';assert.throws(()=>cast.confirm(state,choice,ticket,null));
  geometry.actor=actor;geometry.stamp='fixture.2';assert.throws(()=>cast.confirm(state,choice,ticket,null));
  geometry.stamp=state.sceneStamp;
  assert.deepEqual(state,before);
  const next=cast.confirm(state,choice,ticket,null);
  assert.equal(next.casters[actor].pools['slot-1'].remaining,1);assert.equal(next.clock,0);
  assert.deepEqual(next.effects.map(e=>e.target),choice.targets);assert.deepEqual(state,before);
}
function interrupt(actor){
  const {state,other,geometry,cast}=setup('field',actor);
  geometry.actor=other;geometry.permitted[other]=['detect-magic'];state.turn=T.start(other);
  const q={schema:1,revision:1,actor:other,targets:[],id:'detect-magic',mode:'ritual',rank:1,provider:'class',trigger:null};
  const ticket=cast.quote(state,q),held=cast.confirm(state,q,ticket,null);
  assert.equal(held.pending.remaining,606);
  const mid=cast.advance(held,held.revision,60,false),copy=JSON.parse(JSON.stringify(mid));
  const ended=cast.advance(copy,copy.revision,6,true);assert.equal(ended.clock,66);
  assert(!ended.pending);assert.deepEqual(ended.casters,state.casters);assert.deepEqual(ended.effects,[]);
  const completed=cast.advance(mid,mid.revision,546,false);
  assert.equal(completed.clock,606);assert.equal(completed.effects[0].spell,'detect-magic');
  assert.deepEqual(completed.casters,state.casters);
}
if(require.main===module){
  for(const actor of ['hero','ally']){
    for(const rank of [2,7])assert.deepEqual(attack('board',actor,rank),attack('room',actor,rank));
    for(const mode of ['field','rest','travel','dialogue'])field(mode,actor);
    interrupt(actor);
  }
  console.log('PASS eight board/room split casts, rank 2/7 misses, obstruction, eight field decisions and both interrupted or resumed rituals.');
}
module.exports={setup};
