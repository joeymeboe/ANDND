'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
const {library,pilot}=require('../../spell-engine/pilot.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {derive}=require('../../../campaign/spell-access.cjs');
const C=require('../../../campaign/spell-engine/conditions.cjs');
const Support=require('../../../campaign/spell-support.cjs');
const Focus=require('../../../campaign/spell-focus.cjs');
const T=require('../../../game/spell-timing.js');
const hold=require('../../../campaign/spell-levels/2/hold-person.cjs');
const handlers=[hold];
const cold=x=>JSON.parse(JSON.stringify(x));
const noRoll=()=>assert.fail('unearned die');
function scene(s){
  const entities=Object.entries(s.units).map(([id,u])=>({id,kind:'creature',team:'ally',position:u.position}));
  return {cells:entities.map(u=>u.position),entities,known:(a,id)=>!s.units[id].hidden,knownPoint:()=>true,
    ray:(a,b,id)=>({clear:true,visible:!s.units[id]?.blindSpot,cover:0})};
}
const engine=create(library,scene,handlers);
function setup(actor,rank){
  const {state:s,choice,other}=pilot(actor);
  const spells=['hold-person','lesser-restoration','bless'];
  const h=derive(library,{actor,level:13,cls:'cleric',mods:{wis:4},learned:spells,prepared:spells});
  s.casters[actor]={...h,components:s.casters[actor].components};
  const ids=[other,'guardian','three','four','five','six'];
  const sample=s.units.guardian;
  for(const [i,id] of ids.entries())s.units[id]={...structuredClone(sample),position:{q:i+1,r:0},saves:{wis:2}};
  s.turn=T.start(actor,[actor,...ids]);
  const q={...choice,id:hold.id,rank,targets:ids.slice(0,rank-1)};
  const offer=engine.quote(s,q);
  return {s,q,other,offer,command:{kind:'confirm',choice:q,quote:offer,replace:null}};
}
function checkRepeat(s,actor,turn,value){
  const prior=structuredClone(s);
  const event={kind:'repeat-save',revision:s.revision,actor,turn};
  const after=engine.repeat(s,event,die=>{assert.equal(die,20);return value});
  assert.deepEqual(prior,s);
  assert.throws(()=>engine.repeat(after,event,noRoll),/Invalid spell save/);
  assert.throws(()=>engine.repeat(after,{...event,revision:after.revision},noRoll),/Invalid spell save/);
  return after;
}
for(const actor of ['hero','ally']){
  for(let rank=2;rank<=7;rank++)test(actor+' · rank '+rank+' permits '+(rank-1)+' separate humanoids',()=>{
    const {s,q,other,offer,command}=setup(actor,rank);
    const spent=s.casters[actor].pools['slot-'+rank].remaining;
    const replay=segment(library,scene,s,handlers);
    const rec=replay.append(replay.begin(),command,()=>14); // DC 17, Wisdom +2, total 16
    const held=replay.restore(cold(rec));
    assert.equal(held.effects.length,rank-1);
    assert.equal(held.casters[actor].pools['slot-'+rank].remaining,spent-1);
    assert.equal(held.last.rolls.length,rank-1);
    assert(held.effects.every(e=>e.instance===2&&e.caster===actor));
    assert.throws(()=>engine.quote(s,{...q,targets:[...q.targets,actor]}));
    held.turn=T.next(held.turn,other);
    assert.equal(C.traits(held,other).canMove,false);
    assert.throws(()=>engine.quote(held,{...q,actor:other,revision:held.revision}),/caster/);
    const first=checkRepeat(held,other,1,14);
    assert.equal(first.lastRepeat.results[0].save.total,16);
    assert(C.traits(first,other).paralyzed);
    const freed=checkRepeat(cold(first),other,2,15);
    assert.equal(freed.lastRepeat.results[0].save.total,17);
    assert.equal(freed.effects.length,rank-2);
    assert.equal(C.traits(freed,other).paralyzed,false);
    assert.equal(!!Focus.current(freed,actor),rank>2);
    const allPass=engine.commit(s,q,offer,null,()=>15);
    assert.equal(allPass.effects.length,0);
    assert.equal(allPass.casters[actor].pools['slot-'+rank].remaining,spent-1);
  });
  test(actor+' · reject changed type, visibility, more than 30 feet between any two and beyond range',()=>{
    const {s,q,other,offer}=setup(actor,4);
    for(const mutate of [x=>x.units[other].type='beast',x=>x.units[other].hidden=true,
      x=>x.units[other].blindSpot=true,x=>x.units.three.position.q=8,
      x=>x.units.three.position.q=13]){
      const x=cold(s);mutate(x);const before=cold(x);
      let draws=0;
      assert.throws(()=>engine.commit(x,q,offer,null,()=>++draws));
      assert.equal(draws,0);assert.deepEqual(x,before);
    }
    const legal=cold(s);legal.units.three.position.q=7;
    assert(engine.quote(legal,q));
    const fan=cold(s);fan.units[other].position={q:5,r:1};fan.units.guardian.position.q=1;fan.units.three.position.q=9;
    assert.throws(()=>engine.quote(fan,q),/too far apart/);
  });
  test(actor+' · immunity, concentration break, suppression and expiry',()=>{
    const {s,q,other,offer}=setup(actor,4);
    s.units.guardian.conditionImmunities=['paralyzed'];
    s.effects=[{spell:'guidance',start:0,until:60,concentration:true,instance:1,caster:other,target:other}];
    const held=engine.commit(s,q,offer,null,()=>3);
    assert.equal(Focus.current(held,other),null);
    assert.equal(held.effects.length,2);
    assert(!C.traits(held,'guardian').paralyzed);
    const first=held.effects[0];
    first.suppressed=true;
    assert(!C.traits(held,other).paralyzed);
    first.suppressed=false;
    assert(C.traits(held,other).paralyzed);
    const earlier=cold(held);
    Support.advance(earlier,59);assert(C.traits(earlier,other).paralyzed);
    Support.advance(earlier,1);Support.advance(held,60);
    assert.deepEqual(earlier,held);
    assert.equal(held.effects.length,0);
  });
  test(actor+' · targeted restoration clears one link, not another, and refuses ambiguous IDs',()=>{
    const {s,q,other,offer}=setup(actor,3);
    const held=engine.commit(s,q,offer,null,()=>1);
    held.turn=T.next(held.turn,actor);
    const condition=held.effects[0].conditionId;
    const cure={...q,revision:held.revision,id:'lesser-restoration',rank:2,targets:[other],condition};
    const a=engine.quote(held,cure);
    const malformed=cold(held);
    malformed.units[other].conditions.push({id:condition,kind:'charmed',suppressed:true});
    assert.throws(()=>engine.commit(malformed,cure,a,null,noRoll));
    const free=engine.commit(held,cure,a,null,noRoll);
    assert.deepEqual(free.effects.map(e=>e.target),['guardian']);
    assert(!C.traits(free,other).paralyzed);
    assert(C.traits(free,'guardian').paralyzed);
    Focus.release(free,actor);
    assert(!C.traits(free,'guardian').paralyzed);
  });
}
