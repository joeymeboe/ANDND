'use strict';
const assert=require('node:assert/strict');
const {fixture,commit,follow,denied,release,p,cold,none,turn,scene,each}=require('../3/call-lightning.cjs');
const h=require('../../../campaign/spell-levels/6/sunbeam.cjs');
const {list}=require('../../../campaign/spell-engine/conditions.cjs');
function run(actor,rank){
  const a={direction:{q:1,r:0}},f=fixture(h,actor,rank,a),{s,other}=f;
  s.units[other].type='ooze';s.units.watcher.type='undead';s.units.watcher.hidden=true;
  s.units.beyond={...cold(s.units.watcher),position:p(13,0)};
  s.units.friend={...cold(s.units.watcher),type:'humanoid',position:p(12,0)};
  s.units.behind={...cold(s.units.watcher),type:'humanoid',position:p(0,2)};
  a.direction.r=1;denied(f);a.direction.r=0;
  s.units.watcher.conditionImmunities=['blinded'];
  const {next:n,report}=commit(f,(d,i)=>d===8?3:i%2===0?20:1);
  assert.deepEqual(n.last.events.map(x=>x.save.die),[[20,1],[20,1],[20]]);
  assert.equal(n.units[other].hp,82);assert.equal(n.units.watcher.hp,82);
  assert.equal(n.units.friend.hp,91);assert.equal(n.units.beyond.hp,100);assert.equal(n.units[actor].hp,100);
  const blind=(s,k)=>list(s,k).some(x=>x.kind==='blinded');
  assert(blind(n,other));assert(!blind(n,'watcher'));assert(!n.units[other].saveModifiers);
  const light=(s,q)=>h.light(s,scene(s,actor),actor,p(q,0));
  assert.deepEqual(light(n,6),{light:'bright',sunlight:true});
  assert.deepEqual(light(n,7),{light:'dim',sunlight:true});
  assert.deepEqual(light(n,12),{light:'dim',sunlight:true});assert(!light(n,13).sunlight);
  const their=turn(n,other);assert(blind(their,other));
  const mine=turn(their,actor),command=t=>follow(t,actor,{kind:'start'});
  const cleared=h.start(cold(mine),command(mine));
  assert(!blind(cleared,other));assert.throws(()=>h.start(cleared,command(cleared)));
  const repeat=t=>h.repeat(t,follow(t,actor,{direction:{q:0,r:1}}),scene(t,actor),d=>d===8?3:1);
  assert.throws(()=>repeat(n));assert.throws(()=>repeat(mine));
  const again=repeat(cold(cleared));
  assert.equal(again.world.units.behind.hp,82);assert(blind(again.world,'behind'));
  assert.equal(again.world.turn.actions,0);assert.deepEqual(again.world.casters,n.casters);
  assert.throws(()=>repeat(again.world));
  for(const off of [release(cleared,actor),{...cleared,clock:160}]){
    assert(!light(off,1).sunlight);assert.throws(()=>repeat(off));
  }
  const data={...report,failed:18,saved:9,repeated:18,lightFeet:[30,60],repeatSlot:0};
  if(rank===6){
    s.effects.push({spell:'aura-of-purity',caster:other,target:other,concentration:true,
      rank:4,instance:1,start:50,until:440});
    const protectedCast=commit(f,d=>d===20?20:3);
    assert.deepEqual(protectedCast.next.last.events[0].save.die,[20]);
    assert(!blind(protectedCast.next,other));data.purity=protectedCast.report.journal;
  }
  return data;
}
if(require.main===module)each(h,run);
