'use strict';
const assert=require('node:assert/strict');
const {fixture,commit,follow,denied,p,cold,none,turn,scene,each}=require('../3/call-lightning.cjs');
const h=require('../../../campaign/spell-levels/6/otilukes-freezing-sphere.cjs');
const {key}=require('../../../campaign/spell-world/geometry.cjs');
const {advance}=require('../../../campaign/spell-support.cjs');
function run(actor,rank){
  const a={mode:'burst',point:p(16,0),corner:p(14,0),contiguous:true};
  const f=fixture(h,actor,rank,a,62,6),{s,other}=f;
  const g=s.places.room;
  g.medium=Object.fromEntries(g.cells.map(x=>[key(x),x.q>=14&&x.q<=19?'mostly-water':'land']));
  s.units.watcher.position=p(15,0);s.units.watcher.swimming=s.units.watcher.atSurface=true;
  s.units[other].position=p(17,0);
  Object.assign(s.units[other],{swimming:true,atSurface:true,mods:{str:1}});
  s.units.below={...cold(s.units.watcher),atSurface:false,position:p(19,0)};
  a.corner=p(15,0);denied(f);a.corner=p(14,0);
  a.point=p(61,0);delete a.corner;denied(f);a.point=p(16,0);a.corner=p(14,0);
  const dice=rank===6?10:11;
  const {next:n,report}=commit(f,(d,i)=>d===20?(i===dice?20:1):3);
  assert.equal(n.units[other].hp,100-Math.floor(3*dice/2));assert.equal(n.units.watcher.hp,100-dice*3);
  assert.equal(n.units[actor].hp,100);assert.equal(n.last.rolls.length,dice+3);
  assert(h.trapped(n,other)&&h.trapped(n,'watcher')&&!h.trapped(n,'below'));
  const ice=n.surfaceIce['globe-2'];assert.equal(ice.depthInches,6);assert.equal(ice.cells.length,36);
  const now=turn(n,other),escape=t=>follow(t,other,{fearInSight:false});
  const failed=h.escape(cold(now),escape(now),()=>1);
  assert(h.trapped(failed.world,other));assert.equal(failed.world.turn.actions,0);
  assert.throws(()=>h.escape(failed.world,escape(failed.world),none));
  const later=turn(failed.world,other),released=h.escape(later,escape(later),()=>20);
  assert(!h.trapped(released.world,other)&&h.trapped(released.world,'watcher'));
  assert(h.trapped({...n,clock:159},'watcher'));assert(!h.trapped({...n,clock:160},'watcher'));
  assert.deepEqual(h.thaw({...n,clock:160}).surfaceIce,{});
  const hold={mode:'hold',freeHand:false};
  const b=fixture(h,actor,rank,hold);
  const place=b.s.places.room;
  place.medium=Object.fromEntries(place.cells.map(x=>[key(x),'land']));
  b.s.units[other].sling={normalRange:30};
  denied(b);hold.freeHand=true;
  const kept=commit(b),held=kept.next;
  assert(!held.last.events&&!held.effects.length);
  const give=follow(held,actor,{kind:'pass',authorized:true,accepted:true,freeHand:true,to:other});
  assert.throws(()=>h.handle(held,{...give,accepted:false}));
  const moved=h.handle(cold(held),give);assert.throws(()=>h.handle(moved,give));
  const launch=(kind,q)=>h.detonate(moved,follow(moved,other,{kind,point:p(q,0),
    authorized:true,impactApproved:true,paid:true}),scene(moved,other),d=>d===20?1:2);
  for(const [kind,max] of [['throw',9],['sling',7]]){
    assert.throws(()=>launch(kind,max+1));
    const thrown=launch(kind,max);
    assert.equal(thrown.world.units.watcher.hp,100-2*dice);
    assert.deepEqual(thrown.world.casters,held.casters);assert.deepEqual(thrown.world.coldGlobes,{});
  }
  const down=h.handle(moved,follow(moved,other,{kind:'set-down',point:p(1,0),authorized:true,supported:true}));
  assert.deepEqual(down.coldGlobes['globe-2'].position,p(1,0));
  const timeout=t=>h.detonate(t,follow(t,actor,{kind:'timeout'}),scene(t,actor),d=>d===20?1:2);
  advance(down,59);assert.throws(()=>timeout(down));
  advance(down,1);const after=timeout(cold(down));assert.deepEqual(after,timeout(down));
  assert.equal(after.world.units[actor].hp,100-2*dice);assert.throws(()=>timeout(after.world));
  return {...report,immediate:3*dice,saved:Math.floor(3*dice/2),delay:kept.report.journal,
    seconds:60,throwFeet:40,slingFeet:30,iceCells:36,escape:[false,true]};
}
if(require.main===module)each(h,run);
