'use strict';
const assert=require('node:assert/strict');
const {field,pay,event,each,cold,denied,p}=require('./magic-circle.cjs');
const h=require('../../../campaign/spell-levels/3/galders-tower.cjs');
function run(actor,rank){
  const stories=['bedroom','study','dining','lounge','washroom','observatory'].slice(0,rank-1);
  if(rank===3)stories[0]='empty';
  const a={floor:[p(3,1),p(4,1),p(3,2),p(4,2)],door:p(3,1),outside:p(2,1),stories,
    shape:rank%2?'round':'square',fabric:rank%2?'stone':'wood',volumeApproved:true,clearance:stories.length*10};
  const f=field(h,actor,rank,a,{seconds:600}),{s,other}=f;
  s.units[actor].position=a.outside;
  a.clearance--;denied(f);a.clearance++;
  stories.push('empty');denied(f);stories.pop();
  s.units[other].position=a.door;denied(f);s.units[other].position=p(1,0);
  s.wardCalendar={day:700,yearDays:365,validThrough:1000,reviewed:true};
  const {n,report}=pay(f),row=n.wards['ward-4'];
  assert.equal(row.height,10*stories.length);
  const step=(t,kind)=>h.cross(t,event(t,actor,{kind,paidMovement:true}));
  assert.throws(()=>step(n,'up'));
  const entry=step(n,'enter');assert.equal(entry.places[entry.units[actor].place].warm,true);
  assert.throws(()=>step(entry,'down'));
  const blocked=cold(entry);
  Object.assign(blocked.units[other],{position:row.levels[1].hatch,place:row.levels[1].place});
  assert.throws(()=>step(blocked,'up'));
  const study=step(entry,'up');
  const take=t=>h.remove(t,event(t,actor,{item:'books',outsideApproved:true}));
  const removed=take(study);assert.throws(()=>take(removed));
  assert.deepEqual(removed.casters,n.casters);
  let top=removed;
  for(let i=2;i<stories.length;i++)top=step(cold(top),'up');
  assert.throws(()=>step(top,'up'));
  let back=top;for(let i=1;i<stories.length;i++)back=step(back,'down');
  assert.deepEqual(step(back,'leave').units[actor],s.units[actor]);
  const end=(t,arrivals)=>h.expire(t,event(t,actor,{arrivals,groundApproved:true}));
  const arrivals=[{id:actor,position:a.outside}];assert.throws(()=>end(top,arrivals));
  top.clock=row.until;
  assert.throws(()=>step(top,'down'));assert.throws(()=>end(top,[]));
  assert.throws(()=>end(top,[{id:actor,position:p(1,0)}]));
  const ground=end(top,arrivals);
  assert.deepEqual(ground.units[actor],s.units[actor]);assert.deepEqual(ground.places,s.places);
  if(rank===3){
    const renew=field(h,actor,rank,{...a,maintain:4},{seconds:600});
    renew.q.revision=20;
    Object.assign(renew.s,{revision:20,wards:n.wards,places:n.places,clock:86000,wardDays:n.wardDays,wardCalendar:{
      ...s.wardCalendar,day:701,validThrough:87000}});
    renew.s.units[actor].position=a.outside;
    const out=pay(renew);assert.equal(out.n.wards['ward-4'].until,86600+86400);
    assert.equal(out.n.last.local.maintained,4);assert.equal(Object.keys(out.n.wards).length,1);
    report.renewal=out.report.journal;
    Object.values(renew.s.wardDays)[0].count=364;
    const last=pay(renew);assert.equal(last.n.wards['ward-4'].until,null);
    report.permanent=last.report.journal;
  }
  return {...report,levels:stories.length,roundTrip:true};
}
if(require.main===module)each(h,run);
