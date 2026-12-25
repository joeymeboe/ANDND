'use strict';
const assert=require('node:assert/strict');
const {p}=require('./travel.cjs');
const {hash,cold}=require('./knowledge.cjs');
const {fixture,scene,pay}=require('./authority.cjs');
const drain=require('../../campaign/spell-levels/3/vampiric-touch.cjs');
const antagonize=require('../../campaign/spell-levels/3/antagonize.cjs');
const timing=require('../../game/spell-timing.js');
function run(actor,kind){
  const reaction=kind==='reaction',h=reaction?antagonize:drain;
  const f=fixture(actor,h.id,3,{build:h.handler}),{a,s,other}=f;
  for(const u of Object.values(s.units))Object.assign(u,{hp:60,maxHp:60,ac:14,conSave:0});
  s.units[actor].hp=30;
  const target=reaction?'watcher':other;
  s.effects.push({spell:'fire-shield',caster:target,target,rank:4,instance:8,concentration:false,
    start:80,until:680,shield:'chill',suppressed:kind==='off'});
  if(reaction){
    s.units[other].position=p(6,0);
    s.units[other].melee={id:'strike',ordinary:true,only:true,reviewed:true,reach:5,attack:4,
      flat:2,count:1,sides:6,type:'bludgeoning',magical:false,permitted:{watcher:true}};
    s.casters[actor].components.items[0].type='rogue-card';
    delete a.touch;delete a.subject;
    Object.assign(a,{complete:true,victim:'watcher',reaction:true,strike:'strike',nextTurn:3});
  }
  if(kind==='penalty')s.antagonized={[actor]:[{caster:other,instance:9,startedTurn:0,untilTurn:3}]};
  const roll=(d,i)=>d===20?(reaction&&i===0||kind==='penalty'&&i===1?1:16):2;
  const {next,rec}=pay(f,roll),r=next.last.local.report;
  if(kind==='penalty'){
    assert(!r.event.attack.passes&&!next.antagonized[actor]);assert.equal(r.event.attack.die.length,2);
    assert.equal(next.units[actor].hp,30);
  }else if(kind==='off'){
    assert(!r.event.retaliation);assert.equal(next.units[actor].hp,33);
  }else if(reaction){
    assert.equal(r.melee.retaliation.delta.damage,4);
    assert.equal(next.units[other].hp,48);assert(!next.turn.reactions[other]);
  }else{
    assert.equal(next.units[actor].hp,29);assert.equal(r.event.retaliation.delta.damage,4);
    assert.equal(next.last.rolls.length,7);
    const n=cold(next);n.turnNo++;n.turn=timing.next(n.turn,actor);n.revision++;
    const e={stamp:n.sceneStamp,kind:'action',reviewed:true,turn:n.turnNo,revision:n.revision,
      actor,target,instance:next.last.local.instance};
    const out=drain.use(n,e,scene(n,actor),roll);
    assert.equal(out.units[actor].hp,28);assert.equal(out.lastPulse.rolls.length,7);
    assert.throws(()=>drain.use(out,e,scene(out,actor),roll));
  }
  return {actor,kind,digest:hash(rec)};
}
console.log(JSON.stringify(['hero','ally'].flatMap(k=>['hit','off','penalty','reaction'].map(c=>run(k,c)))));
