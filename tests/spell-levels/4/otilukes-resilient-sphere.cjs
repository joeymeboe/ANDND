'use strict';
const {assert,configure,cast,clock,later,action,turn,p,cold,run,paid,no,pass,worlds,Focus}
  =require('../../dm-spell-containment.cjs');
const h=require('../../../campaign/spell-levels/4/otilukes-resilient-sphere.cjs');
const {begin}=require('../../../campaign/spell-world/stride.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
run(h,configure,({actor,other},out)=>{
  assert.equal(Focus.current(out,actor).instance,2);
  assert(!out.turn.actions);
  assert.equal(h.enclosed(out,'guardian').target,'guardian');
  assert(h.crosses(out,actor,'guardian')&&h.crosses(out,'guardian',other));
  assert(h.crosses(out,null,'guardian'));
  assert(!h.crosses(out,'guardian','guardian')&&!h.crosses(out,actor,other));
  assert(!h.crosses(clock(out,60),actor,'guardian'));
},()=>{
  const f=cast(h),saved=paid(f,pass);
  assert.equal(Focus.current(saved,f.actor),null);
  assert(!h.enclosed(saved,'guardian'));
  const willing=cast(h);
  willing.s.units.guardian.willing=willing.s.localChoice.willing=true;
  const globed=paid(willing,no);globed.areas={};
  assert(globed.last.events[0].enclosed);
  const start=begin(turn(globed,'guardian'),'guardian',30);
  const roll=(s,path)=>action(s,'roll',{path});
  const out=later(start,h.roll,roll(start,[p(6),p(7),p(8)]),no);
  assert.equal(out.turn.actions,0);
  assert.deepEqual(out.units.guardian.position,p(8));
  assert.equal(out.stride.spent,0);
  assert(h.crosses(out,'guardian',f.actor));
  for(const path of [[p(8)],[p(6),p(7),p(8),p(9)],[p(6),p(6)],[]])
    assert.throws(()=>h.roll(start,roll(start,path),worlds(start)));
  const wall=cold(start);
  wall.walls={door:{place:'room',edges:['5,0,0>6,0,0'],walk:true}};
  assert.throws(()=>h.roll(wall,roll(wall,[p(6)]),worlds(wall)));
  const off=cold(out);off.effects[0].suppressed=true;
  assert(!h.crosses(off,'guardian',f.actor));
  const object=cast(h);
  object.engine=create(library,worlds,[h]);
  Object.assign(object.s.units.guardian,{kind:'object',carriedBy:null,wornBy:null});
  object.s.localChoice.detached=true;
  const protectedObject=paid(object,no);
  assert(h.enclosed(protectedObject,'guardian').object);
  object.s.units.guardian.wornBy=f.actor;
  assert.throws(()=>object.engine.quote(object.s,object.q));
  const lifting=cold(globed);
  lifting.units[f.other].position=p(6);
  const carrier=begin(turn(lifting,f.other),f.other,30),moved=cold(carrier);
  moved.units[f.other].position=p(7);moved.stride.spent=5;moved.revision++;
  const receipt=action(carrier,'carry',{pickupPaid:true,target:'guardian',destination:p(6)});
  assert.deepEqual(h.carried(carrier,moved,receipt,worlds(carrier)).units.guardian.position,p(6));
  assert.throws(()=>h.carried(carrier,moved,{...receipt,pickupPaid:false},worlds(carrier)));
  assert.throws(()=>h.carried(carrier,moved,{...receipt,kind:'roll'},worlds(carrier)));
  const blast=action(out,'resolved',{instance:'resolved-one',actor:f.actor,spell:'disintegrate',rank:6,targets:[]});
  const line={actor:f.actor,stamp:out.sceneStamp,place:'room',revision:out.revision,instance:2,
    point:p(8),target:'guardian',authorized:true,visible:true,reviewed:true};
  const clear=h.disintegrate(out,blast,line,worlds(out));
  assert.deepEqual(clear.units,out.units);assert(!clear.effects.length);
  assert.throws(()=>h.disintegrate(out,{...blast,targets:['guardian']},line,worlds(out)));
  assert.throws(()=>h.disintegrate(out,blast,{...line,visible:false},worlds(out)));
  for(const bad of [s=>s.units.guardian.size='huge',s=>s.units.guardian.size='large',s=>s.localChoice.willing=true,
    s=>s.units.guardian.position=p(7),s=>s.blocked=true]){
    const invalid=cast(h);bad(invalid.s);
    assert.throws(()=>invalid.engine.quote(invalid.s,invalid.q));
  }
});
