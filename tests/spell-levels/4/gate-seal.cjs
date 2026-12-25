'use strict';
const assert=require('node:assert/strict'),eq=assert.deepEqual;
const {field,pay,event,cold,denied,p}=require('../3/magic-circle.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {hash}=require('../../../campaign/spell-world/surfaces.cjs');
const {advance}=require('../../../campaign/spell-engine/links.cjs');
const {current}=require('../../../campaign/spell-focus.cjs');
const {funding}=require('../../../campaign/spell-access.cjs');
const {describe}=require('../../../campaign/dm-spell-scaling.cjs');
const h=require('../../../campaign/spell-levels/4/gate-seal.cjs');
const here=(q,r=0,z=0)=>({place:'room',position:p(q,r,z)});
const hall=q=>({place:'hall',position:p(q,0)});
function circle(instance,from,to){
  return {spell:'teleportation-circle',instance,caster:'hero',rank:5,...from,cells:[from.position],
    to,openedTurn:1,open:true};
}
function test(actor,rank){
  const a={corner:p(12,0),surveyed:true,portalsComplete:true};
  const f=field(h,actor,rank,a,{width:21,height:8,seconds:60}),{s,other,q,engine}=f;
  s.places.room.cells.push(p(17,5,5),p(17,5,6));
  s.portals={'circle-1':circle(1,here(11),hall(0)),'circle-2':circle(2,hall(1),here(17,5,5)),
    'circle-3':circle(3,here(18),hall(2)),'circle-4':circle(4,here(12),hall(3))};
  s.portals['circle-1'].cells.push(p(12,0));
  const caster=s.casters[actor],stock=caster.components.items;
  const grant=funding(caster,h.id).find(g=>g.rank===rank&&g.mode==='slot');
  assert(grant);
  const scale=describe(library,caster,grant).values.duration;
  const seconds=scale==='until-dispelled'?null:scale;
  eq(engine.plan(s,q).parameters.seconds,seconds);
  a.corner=p(13,0);denied(f);a.corner=p(12,0);
  a.surveyed=false;denied(f);a.surveyed=true;
  a.portalsComplete=false;denied(f);a.portalsComplete=true;
  s.blocked=12;denied(f);delete s.blocked;
  stock[0].type='components';denied(f);stock[0].type='broken-portal-key';
  s.effects.push({spell:'arcane-gate',until:s.clock+600,surface:{place:'room',rings:[{cells:[p(12,0)]}]}});
  denied(f);s.effects.pop();
  s.portals['circle-1'].spell='unverified';denied(f);s.portals['circle-1'].spell='teleportation-circle';
  const hidden=f.local;
  const scene=require('../../spell-world/authority.cjs').scene(s,actor);
  assert.throws(()=>hidden.bind(s,q,{...scene,knownPoint:()=>false},{},grant,{pool:grant.pool}));
  const quote=engine.quote(s,q);
  assert(!JSON.stringify(quote).includes('circle-'));
  const stale=cold(s);stale.portals['circle-1'].open=false;
  assert.throws(()=>engine.commit(stale,q,quote,null,()=>1));
  const {n,report}=pay(f),instance=n.last.local.instance,row=n.wards['ward-'+instance];
  eq(row.start,n.clock);eq(row.until,rank>=6?null:n.clock+86400);
  eq(n.casters[actor].components.items[0].quantity,0);eq(current(n,actor),null);
  eq(n.units,s.units);
  const expected=cold(s.portals);
  for(const k of ['circle-1','circle-2','circle-4'])expected[k].open=false;
  eq(n.portals,expected);
  const restored=cold(n),before=cold(n);
  for(const x of [n,restored]){
    for(const cell of [here(12),here(17,5),here(17,5,5)])assert(h.sealed(x,cell));
    for(const cell of [here(11),here(18),here(12,6),here(17,5,6),hall(12)])assert(!h.sealed(x,cell));
    assert(h.blocks(x,{kind:'portal',from:here(12),to:hall(1)}));
    assert(h.blocks(x,{kind:'portal',from:hall(1),to:here(17,5)}));
    assert(!h.blocks(x,{kind:'portal',from:hall(1),to:here(18)}));
    assert(h.blocks(x,{kind:'portal',from:hall(1),to:here(18),portal:here(12)}));
    assert(!h.blocks(x,{kind:'teleport',from:hall(1),to:here(17,5)}));
    assert(!h.blocks(x,{kind:'walk',from:here(11),to:here(12)}));
    assert.throws(()=>h.blocks(x,{kind:'portal',from:here(25),to:hall(1)}));
    assert.throws(()=>h.blocks(x,{kind:'unsupported',from:here(1),to:hall(1)}));
  }
  eq(n,before);
  restored.units[actor].position=p(20,0);restored.places.hall.plane='other';
  assert(h.blocks(restored,{kind:'planar',from:here(12),to:hall(1)}));
  assert(h.blocks(restored,{kind:'teleport',from:hall(1),to:here(12)}));
  assert(!h.blocks(restored,{kind:'planar',from:here(18),to:hall(1)}));
  restored.wards['ward-'+instance].suppressed=true;
  assert(!h.sealed(restored,here(12)));eq(restored.portals,expected);
  const cmd=(x,kind)=>event(x,other,{instance,kind,caster:actor,place:'room',effect:'seal',succeeded:true});
  assert.throws(()=>h.expire(n,cmd(n,'expire')));
  const edge=advance(n,86399);assert(h.sealed(edge,here(12)));
  const day=advance(edge,1);
  eq(h.sealed(day,here(12)),rank>=6);
  if(rank>=6){
    assert(h.sealed(advance(day,86400),here(12)));assert.throws(()=>h.expire(day,cmd(day,'expire')));
  }else{
    const clean=h.expire(day,cmd(day,'expire'));eq(clean.wards,{});eq(clean.portals,expected);
  }
  const dispel=cmd(n,'dispel');
  assert.throws(()=>h.dispel(n,{...dispel,succeeded:false}));
  assert.throws(()=>h.dispel(n,{...dispel,instance:instance+1}));
  const off=h.dispel(n,dispel);eq(off.wards,{});eq(off.portals,expected);
  assert(!h.sealed(off,here(12)));assert.throws(()=>h.dispel(off,dispel));
  return {...report,scale,consumed:1,closed:3,portals:hash(expected),restored:hash(before),dispel:hash(off)};
}
module.exports={test};
if(require.main===module){
  const all=process.argv.includes('--all');
  console.log(JSON.stringify((all?['hero','ally']:['hero']).flatMap(actor=>
    (all?[4,5,6,7]:[4]).map(rank=>test(actor,rank))),null,2));
}
