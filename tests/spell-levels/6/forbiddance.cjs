'use strict';
const assert=require('node:assert/strict');
const {field,pay,event,each,cold,none,denied,p}=require('../3/magic-circle.cjs');
const h=require('../../../campaign/spell-levels/6/forbiddance.cjs');
const W=require('../../../campaign/spell-world/wards.cjs');
const {key}=require('../../../campaign/spell-world/geometry.cjs');
function run(actor,rank){
  const a={floor:[p(0,0),p(1,0),p(2,0)],floorApproved:true,types:['fiend'],damage:'radiant',password:true};
  const f=field(h,actor,rank,a,{seconds:600}),{s,other}=f;
  s.units[other].type='fiend';s.wardCalendar={reviewed:true,day:1,yearDays:365,validThrough:86000};
  s.casters[actor].components.items[2].copper--;denied(f);s.casters[actor].components.items[2].copper++;
  const {n,report}=pay(f);
  assert.deepEqual(n.casters[actor].components,s.casters[actor].components);
  assert.deepEqual(Object.values(n.wardDays),[{day:1,count:1}]);
  for(const method of ['teleport','portal','ethereal','planar','astral','feywild','shadowfell']){
    assert(!h.permits(n,'room',p(1,0),method));assert(h.permits(n,'room',p(3,0),method));
  }
  assert(h.permits(n,'room',p(1,0),'walk'));
  const enter=(st,word=false)=>event(st,other,{reason:'enter',fromPlace:'room',from:p(3,0),verifiedWord:word});
  const hurt=h.contact(n,enter(n),()=>3);
  assert.equal(hurt.world.units[other].hp,85);assert.equal(hurt.event.part.type,'radiant');
  assert(!h.contact(hurt.world,enter(hurt.world),none).event);
  const mute=cold(n);mute.units[other].canSpeak=false;
  assert.throws(()=>h.contact(mute,enter(mute,true),none));
  const allowed=h.contact(n,enter(n,true),none).world;
  allowed.turn.active=other;allowed.turnNo++;
  assert(!h.contact(allowed,event(allowed,other,{reason:'start'}),none).event);
  const next=cold(hurt.world);next.turn.active=other;next.turnNo++;
  assert.equal(h.contact(next,event(next,other,{reason:'start'}),()=>3).world.units[other].hp,70);
  assert(h.permits({...n,clock:n.clock+86400},'room',p(1,0),'teleport'));
  s.wards=cold(n.wards);s.clock=n.clock;denied(f);
  if(rank===6){
    const ritual=pay(field(h,actor,rank,{...a,damage:'necrotic'},{seconds:1200,mode:'ritual'}));
    report.ritual=ritual.report.journal;assert.equal(ritual.report.slotSpent,0);
    const last=field(h,actor,rank,a,{seconds:600,variant:{final:true}});
    denied(last);
    last.s.wardCalendar={reviewed:true,day:30,yearDays:365,validThrough:86000};
    const seq=W.sequence(last.s,[h.id,actor,'room',a.floor.map(key).sort()],30);
    last.s.wardDays={[seq.name]:{day:29,count:29}};
    const completed=pay(last);report.final=completed.report.journal;
    assert.equal(completed.n.wards['ward-4'].until,null);
    assert(!completed.n.casters[actor].components.items.some(i=>i.quantity>0));
  }
  return {...report,entry:15,reentry:0,start:15};
}
if(require.main===module)each(h,run);
