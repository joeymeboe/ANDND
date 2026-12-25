'use strict';
const {assert,point,setup,run,cold,view,paid}=require('../../dm-spell-instant.cjs');
const h=require('../../../campaign/spell-levels/5/telekinesis.cjs');
const C=require('../../../campaign/spell-engine/conditions.cjs');
const timing=require('../../../game/spell-timing.js');
const {create}=require('../../../campaign/spell-decision.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const no=()=>assert.fail('unexpected die');
function scene(s){
  const v=view(s);
  for(const u of v.entities)u.kind=s.units[u.id].kind??'creature';
  return v;
}
function aim(f){
  const {s,q,other}=f;q.decision='opaque';
  f.engine=create(library,scene,[h]);
  s.units[other].size='huge';s.units[other].mods={str:0};
  Object.assign(s.localChoice,{target:other,place:'room',mode:'move',contactFree:true,
    movementReviewed:true,path:[6,5,4,3,2,1].map(point),airborne:false});
  s.units.box={instance:'crate',kind:'object',type:'container',position:point(8),weightLb:1000,
    fixed:false,carriedBy:null,wornBy:null,place:'room',closable:true,closed:true,fasteners:[]};
  return f;
}
run(h,aim,({actor,other,q},out)=>{
  assert.equal(out.last.rolls.length,2);
  assert.deepEqual(out.last.events[0].totals,[5,1]);assert.equal(out.units[other].position.q,1);
  assert(!C.traits(out,other).canMove);
  const turn=cold(out);turn.turn=timing.next(turn.turn,actor);turn.turnSerial++;
  turn.localChoice.revision=turn.revision;turn.localChoice.path=[point(2)];
  const e={...q,instance:out.last.local.instance,revision:turn.revision,stamp:turn.sceneStamp};
  const moved=h.repeat(turn,e,scene(turn),()=>2);
  assert.equal(moved.units[other].position.q,2);assert.equal(moved.turn.actions,0);
  assert.deepEqual(moved.casters,out.casters);assert.throws(()=>h.repeat(moved,e,scene(moved),no));
  h.endTurn(moved,actor,moved.turnSerial);assert(!C.traits(moved,other).canMove);
  h.endTurn(turn,actor,turn.turnSerial);assert(C.traits(turn,other).canMove);
  const switched=cold(out);switched.turn=timing.next(switched.turn,actor);switched.turnSerial++;
  Object.assign(switched.localChoice,{target:'box',revision:switched.revision,path:[point(9)]});
  const box={...e,targets:['box']};
  const movedBox=h.repeat(switched,box,scene(switched),no);
  assert.equal(movedBox.units.box.position.q,9);assert(C.traits(movedBox,other).canMove);
  switched.localChoice.mode='open';assert.throws(()=>h.repeat(switched,box,scene(switched),no));
  switched.localChoice.openAllowed=true;assert.equal(h.repeat(switched,box,scene(switched),no).units.box.closed,false);
},()=>{
  const f=aim(setup(h)),{s,q,engine,other}=f;
  const approval=engine.quote(s,q);
  for(const change of [x=>x.units[other].size='gargantuan',x=>x.units[other].hidden=true,
    x=>x.localChoice.path.push(point(0)),x=>x.localChoice.stamp='wrong',x=>x.units[other].mods.str=2,
    x=>x.localChoice.contactFree=false,x=>x.localChoice.path=[point(2)]]){
    const bad=cold(s);change(bad);assert.throws(()=>engine.commit(bad,q,approval,null,no));
  }
  const lifted=aim(setup(h)),origin=point(7),high={...origin,z:1};
  lifted.s.places.room.cells.push(high);
  lifted.s.places.room.links.push({from:origin,to:high,feet:5,walk:true,spread:false});
  Object.assign(lifted.s.localChoice,{path:[high],airborne:true});
  const up=paid(lifted,()=>10);
  assert(up.effects[0].suspended);assert.deepEqual(up.units[lifted.other].position,high);
  const beyond=aim(setup(h));beyond.s.units[beyond.other].position=point(12);
  beyond.s.localChoice.path=[point(13)];
  assert.throws(()=>beyond.engine.quote(beyond.s,beyond.q));
  s.units[other].mods.str=4;
  const tie=paid(f,()=>10);
  assert.equal(tie.units[other].position.q,7);assert(C.traits(tie,other).canMove);
  q.targets=['box'];Object.assign(s.localChoice,{target:'box',path:[point(9)]});
  s.units.box.weightLb=1001;assert.throws(()=>engine.quote(s,q));
  Object.assign(s.units.box,{weightLb:1000,position:point(7),carriedBy:other});
  Object.assign(s.localChoice,{removalReviewed:true,path:[point(8),point(9)]});
  const held=paid(f,()=>10);assert.equal(held.units.box.carriedBy,other);
  const loose=paid(f,(_d,i)=>i?1:20);assert.equal(loose.units.box.carriedBy,null);
  assert.equal(loose.units.box.position.q,9);
});
