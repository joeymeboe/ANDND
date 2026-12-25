'use strict';
const {run,checkGeas,deny,assert,cast,event,view,C,absent,high,low}=require('../../dm-spell-minds.cjs');
const h=require('../../../campaign/spell-levels/5/geas.cjs');
run(h,checkGeas,build=>{
  for(const update of [f=>f.a.certainDeath=true,f=>f.a.heard=false,f=>f.s.units.guardian.languages=[],
    f=>f.s.units.guardian.conditionImmunities=['charmed']]){
    const f=build();update(f);
    assert.equal(cast(f,absent).effects.length,0);
  }
  assert.equal(cast(build(),high).effects.length,0);
  for(const change of [f=>f.a.calendarReviewed=false,f=>f.a.yearEnds=f.s.clock,
    f=>f.s.units.guardian.position.q=13,f=>f.s.units.guardian.hidden=true,
    f=>f.a.order='',f=>f.a.approvedOrder=false]){
    const g=build('hero',7);change(g);deny(()=>g.engine.quote(g.s,g.q));
  }
  const s=cast(build());
  const act=event(s,'violation',{actor:'guardian',order:'safe',direct:true,calendarReviewed:true,
    dayStarts:s.clock-60,dayEnds:s.clock+3600});
  for(const edit of [{actor:'ally'},{direct:false},{dayEnds:s.clock},{calendarReviewed:false},
    {instance:21},{order:'other'},{reviewed:false}]){
    deny(()=>h.violate(s,{...act,...edit},view(s),low));
  }
  s.units.guardian.resist=['psychic'];
  assert.equal(h.violate(s,act,view(s),high).units.guardian.hp,95);
  const t=event(s,'greater-restoration',{paid:true,resolved:true});
  deny(()=>h.end(s,{...t,paid:false}));assert(!C.active(h.end(s,t),'guardian',h.id));
  deny(()=>h.end(s,event(s,'dismiss',{actor:'ally'})));
});
