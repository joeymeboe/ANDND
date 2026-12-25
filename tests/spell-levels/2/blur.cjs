'use strict';
const assert=require('node:assert/strict');
const {fixture,none}=require('../../spell-world/authority.cjs');
const {cold,turn,follow}=require('../3/wall-of-sand.cjs');
const h=require('../../../campaign/spell-levels/2/blur.cjs');
const Attacks=require('../../../campaign/spell-engine/attacks.cjs');
const Links=require('../../../campaign/spell-engine/links.cjs');
const {current}=require('../../../campaign/spell-focus.cjs');
// Both spells use an earned Wizard self cast on the measured room.
function cast(rule){
  const {s,q,other,engine,journal}=fixture('hero',rule.id,2,{build:()=>rule});
  delete q.decision;q.targets=[];
  Object.assign(s.units.hero,{ac:18,conSave:2,mods:{dex:2}});
  assert.equal(s.casters.hero.cls,'wizard');
  const before=cold(s),quote=engine.quote(s,q);
  assert.throws(()=>engine.quote(s,{...q,targets:[other]}));
  const reader=journal(),rec=reader.append(reader.begin(),{kind:'confirm',choice:q,quote,replace:null},none);
  const out=reader.restore(cold(rec));
  assert.deepEqual(out,rec.state);
  assert.deepEqual(s,before);
  assert.equal(out.turn.actions,0);
  assert.equal(out.casters.hero.pools['slot-2'].remaining,s.casters.hero.pools['slot-2'].remaining-1);
  assert.deepEqual(out.last.rolls,[]);
  const n=turn(out,other),attack={actor:other,id:'scorching-ray'};
  assert.throws(()=>Attacks.validate(n,attack,{ids:['hero'],cover:[0]}));
  const sight={sees:true,reliesOnSight:true,seesThrough:false};
  n.attackModifiers={[other]:{hero:{illusion:sight}}};
  return {out,n,other,attack,sight};
}
// Isolate the attack consumer from grant and slot settlement.
function sequence({n,attack},count,tape){
  const result={ids:Array(count).fill('hero'),cover:Array(count).fill(0)};
  const effect={attack:4,hit:{type:'fire',sides:6,count:1}};
  Attacks.validate(n,attack,result);
  let i=0;
  const events=Attacks.apply(n,attack,effect,result,d=>{
    assert.equal(d,tape[i][0]);return tape[i++][1];
  });
  assert.equal(i,tape.length);
  return events;
}
function run(){
  const f=cast(h),{out,n,other,sight}=f;
  assert.equal(current(out,'hero').spell,h.id);
  assert.equal(h.disadvantage(n,other,'hero'),1);
  sight.reliesOnSight=false;
  assert.equal(h.disadvantage(n,other,'hero'),0);
  sight.reliesOnSight=true;sight.seesThrough=true;
  assert.equal(h.disadvantage(n,other,'hero'),0);
  sight.seesThrough=false;
  const off=Links.event(n,{kind:'suppress',source:n.effects[0],reviewed:true,revision:n.revision,
    by:'zone',until:n.clock+6},none);
  assert.equal(h.disadvantage(off,other,'hero'),0);
  assert.equal(h.disadvantage(Links.advance(off,6),other,'hero'),1);
  assert.deepEqual(Links.advance(off,60).effects,[]);
  const events=sequence(f,3,[[20,18],[20,2],[20,18],[20,19],[6,4],[20,1],[20,2]]);
  assert.deepEqual(events.map(e=>e.attack.die),[[18,2],[18,19],[2]]);
  assert.deepEqual(events.map(e=>e.attack.passes),[false,true,false]);
  assert(events[1].focus.ended);
  assert.equal(current(n,'hero'),null);
  assert.equal(n.units.hero.hp,out.units.hero.hp-4);
  console.log('Blur · Wizard paid replay, observer exceptions, suppression and expiry, focus broken before third attack');
}
if(require.main===module)run();
module.exports={cast,sequence,none,turn,follow};
