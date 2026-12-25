'use strict';
const {assert,configure,cast,clock,later,action,turn,p,cold,run,paid,no,pass,worlds,Focus}
  =require('../../dm-spell-containment.cjs');
const h=require('../../../campaign/spell-levels/4/grasping-vine.cjs');
run(h,configure,({actor},out)=>{
  assert.equal(Focus.current(out,actor).instance,2);
  assert.deepEqual(out.last.events[0].moved,[p(9),p(8),p(7),p(6)]);
  assert.deepEqual(out.units.guardian.position,p(6));
  assert(!out.turn.bonus&&out.turn.bonusCast&&out.turn.actions===1);
  assert.equal(out.effects[0].until,60);
},()=>{
  const f=cast(h),nominal=paid(f,pass);
  assert.deepEqual(nominal.units.guardian.position,p(10));
  const aim={origin:p(5),target:'guardian'};
  const repeat=(s,patch={})=>action(s,'lash',{...aim,...patch});
  assert.throws(()=>h.direct(nominal,repeat(nominal),worlds(nominal),no));
  const next=turn(nominal,f.actor);
  const out=later(next,h.direct,repeat(next));
  assert.deepEqual(out.units.guardian.position,p(6));assert(!out.turn.bonus&&!out.turn.bonusCast);
  const fake=cold(out);fake.turn.bonus=true;
  assert.throws(()=>h.direct(fake,repeat(fake),worlds(fake),no));
  for(const bad of [s=>s.units.guardian.hidden=true,s=>s.blocked=true,s=>s.pendingContacts={},
    s=>s.effects[0].suppressed=true,s=>s.units.guardian.position=p(20),s=>s.effects=[]]){
    const invalid=cold(next);bad(invalid);
    assert.throws(()=>h.direct(invalid,repeat(invalid),worlds(invalid),no));
  }
  const exp=clock(next,60);
  assert.throws(()=>h.direct(exp,repeat(exp),worlds(exp),no));
  const blocked=cast(h);
  blocked.s.walls={door:{place:'room',edges:['7,0,0>8,0,0'],walk:true}};
  assert.deepEqual(paid(blocked).units.guardian.position,p(8));
  const noLash=cast(h);noLash.q.targets=[];noLash.s.localChoice.target=null;
  const waiting=paid(noLash,no);
  assert.deepEqual(waiting.last.events,[]);
  const change=turn(waiting,f.actor);change.units[f.other].position=p(9);
  const switched=later(change,h.direct,repeat(change,{target:f.other}));
  assert.deepEqual(switched.units[f.other].position,p(5));
  for(const bad of [s=>s.localChoice.ground=false,s=>s.localChoice.origin=p(0),
    s=>s.localChoice.origin=p(7),s=>s.units.guardian.position=p(12),s=>s.units.guardian.hidden=true]){
    const invalid=cast(h);bad(invalid.s);
    assert.throws(()=>invalid.engine.quote(invalid.s,invalid.q));
  }
});
