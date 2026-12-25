'use strict';
const assert=require('node:assert/strict'),eq=assert.deepEqual;
const {field,pay,event,cold,none,p,turn,denied}=require('../3/magic-circle.cjs');
const W=require('../../../campaign/spell-world/wards.cjs');
const {hash}=require('../../../campaign/spell-world/surfaces.cjs');
const {key}=require('../../../campaign/spell-world/geometry.cjs');
const {advance}=require('../../../campaign/spell-engine/links.cjs');
const Roll=require('../../../campaign/spell-engine/rolls.cjs');
const h=require('../../../campaign/spell-levels/7/temple-of-the-gods.cjs');
const row=s=>s.wards['ward-4'];
function prepare(k,q=2,feet=10){
  const a={authorized:true,origin:p(q,0),feet,surveyed:true,visibleGround:true,unoccupied:true,
    openInterior:true,appearance:'cedar',light:'dim',dedication:'sun',symbol:'test-item-0',
    types:['fiend','undead'],feature:{kind:'altar',at:p(q+1,1)},windows:[p(q,1)],
    door:{inside:p(q,0),outside:p(q-1,0),reviewed:true,open:false}};
  const f=field(h,k,7,a,{width:q+feet/5+1,height:feet/5,seconds:3600}),{s,other}=f;
  a.keepers=[{id:other,instance:2}];
  s.units[k].instance=1;s.units[k].mods={wis:4};
  s.units[other].instance=2;s.units[other].type='fiend';s.units[other].saves.cha=0;
  s.units.watcher.instance=3;if(q===2)s.units.watcher.position=p(4,0);
  s.casters[k].components.items[0].dedication='sun';
  s.wardCalendar={day:1,reviewed:true,yearDays:365,validThrough:150000};
  return f;
}
function limits(k){
  const f=prepare(k),{a,s,other,engine,q}=f,stock=s.casters[k].components.items[0];
  for(const [record,name,value] of [[stock,'copper',499],[stock,'owner',other],
    [stock,'type','components'],[stock,'dedication','moon'],[a,'symbol','mismatch'],[a,'feet',125],
    [a,'types',[]],[a,'types',['humanoid']],[a,'types',['fey','fey']],[a,'keepers',[{id:other,instance:3}]],
    [a,'authorized',false],[a,'visibleGround',false],[a,'unoccupied',false],[a,'light','unknown'],
    [a,'openInterior',false],[a.door,'outside',p(0,0)],[a,'windows',[p(0,0)]],
    [s.units.watcher,'position',p(3,1)],[s.places.room,'authorized',false]]){
    const prior=record[name];record[name]=value;denied(f);record[name]=prior;
  }
  s.blocked=2;denied(f);delete s.blocked;
  for(const bad of [{point:a.origin},{rank:8},{rank:6},{mode:'ritual'}])assert.throws(()=>engine.quote(s,{...q,...bad}));
  const quote=engine.quote(s,q);assert(!/fiend|cedar|altar|sun|watcher|test-item/.test(JSON.stringify(quote)));
  const far=prepare(k,24,120);far.a.feature.at=p(47,23);
  eq(far.engine.quote(far.s,far.q).seconds,3600);
  const farther=prepare(k,25);denied(farther);
  const {n,report}=pay(f);eq(n.casters[k].components,s.casters[k].components);
  eq(n.places,s.places);eq(n.units,s.units);eq(row(n).until,n.clock+86400);
  eq(Object.values(n.wardDays),[{day:1,count:1}]);
  return {n,report,other};
}
function lifecycle(n,k,other){
  const ev=(s,actor,more={})=>event(s,actor,{caster:k,...more});
  const toggle=(s,open,actor=other)=>h.toggle(s,ev(s,actor,{open,permitted:true,reachable:true}));
  const step=(s,to,draw=none,actor=other)=>h.step(s,ev(s,actor,
    {kind:'walk',permitted:true,contactFree:true,to}),draw);
  const toward=(s,draw)=>step(s,p(2,0),draw);
  const observe=s=>h.view(s,ev(s,other,{perceived:true}));
  const start=turn(n,other);
  eq(observe(start),{appearance:'cedar',open:false,windows:1});
  assert.throws(()=>toward(start));assert.throws(()=>toggle(start,true,k));
  const stranger=cold(start);stranger.units[other].instance++;assert.throws(()=>toggle(stranger,true));
  const open=toggle(start,true);
  assert(!h.blocks(open,'room','physical',p(2,0),p(1,0)));
  assert(h.blocks(open,'room','sight',p(2,1),p(1,1)));
  assert(h.blocks(open,'room','physical',p(3,0),p(4,0)));
  for(const channel of ['divination','sensor','ethereal']){
    assert(h.blocks(open,'room',channel,p(2,0)));assert(!h.blocks(open,'room',channel,p(1,0)));
  }
  const occupied=cold(open);occupied.units.watcher.position=p(2,0);
  assert.throws(()=>toward(occupied));
  const attempt=(x,roll)=>toward(x,sides=>{eq(sides,20);return roll});
  const refused=attempt(open,1);assert(!refused.save.passes);eq(refused.world.units,open.units);
  eq(row(refused.world).barred[0].until,open.clock+86400);
  assert.throws(()=>toward(refused.world));
  const admitted=attempt(open,20);assert(admitted.save.passes);eq(admitted,attempt(cold(open),20));
  const inside=admitted.world;eq(inside.units[other].remaining,25);
  const caster=turn(inside,k);caster.units[k].position=p(1,0);
  assert(!row(toggle(caster,false,k)).door.open);
  eq(observe(inside),{appearance:'cedar',open:true,windows:1,dedication:'sun',feature:'altar',
    light:'dim',mild:true,incense:true});
  for(const kind of ['attack','check','save']){
    const test=Roll.resolve({kind,penalty:h.penalty(inside,other,kind,()=>1),dc:12,mod:0},
      sides=>sides===20?15:3);
    eq(test.penalty,4);eq(test.total,11);assert(!test.passes);
    eq(h.penalty(open,other,kind),undefined);
  }
  const shut=toggle(inside,false);assert.throws(()=>step(shut,p(1,0)));
  const out=step(toggle(shut,true),p(1,0)).world;eq(out.units[other].remaining,20);
  const neutral=cold(open);neutral.units[other].type='humanoid';
  const guest=toward(neutral).world;eq(h.penalty(guest,other,'save'),undefined);
  const hurt=cold(inside);hurt.units[other].hp=61;
  const healed=cold(hurt);healed.revision++;Roll.heal(healed.units[other],6);
  const healing=ev(hurt,k,{recipient:other,kind:'spell',rank:1,verified:true,regained:6});
  for(const bad of [{rank:0},{kind:'potion'},{verified:false},{regained:0}])
    assert.throws(()=>h.restore(hurt,healed,{...healing,...bad}));
  const restored=h.restore(hurt,healed,healing);eq(restored.bonus,4);eq(restored.world.units[other].hp,71);
  assert.throws(()=>h.restore(hurt,restored.world,healing));
  const finish=(s,kind)=>h.end(s,ev(s,k,{kind,safe:true,authorized:true,succeeded:true}));
  for(const kind of ['dispel-magic','antimagic-field'])assert(h.immune(inside,'room',4,kind));
  assert(!h.immune(inside,'room',4,'disintegrate'));
  for(const kind of ['dispel-magic','antimagic-field','expire'])assert.throws(()=>finish(inside,kind));
  const removed=finish(inside,'disintegrate');eq(removed.wards,{});eq(removed.units,inside.units);
  assert(!h.blocks(removed,'room','divination',p(2,0)));
  const last=advance(inside,86399);assert(h.blocks(last,'room','sensor',p(2,0)));
  const day=advance(last,1);assert(!h.blocks(day,'room','sensor',p(2,0)));assert.throws(()=>observe(day));
  const clean=finish(day,'expire');eq(clean.wards,{});eq(clean.places,n.places);
  return {barred:hash(refused.world),admitted:hash(inside),returned:hash(out),heal:restored.bonus,
    disintegrated:hash(removed),expired:hash(clean)};
}
function anniversary(k){
  const f=prepare(k),{s,a}=f;
  s.units[k].mods.wis=-1;
  s.wardCalendar.day=365;
  const seq=W.sequence(s,[h.id,k,'room',key(a.origin)]);
  s.wardDays={[seq.name]:{day:364,count:364}};
  const {n,report}=pay(f);
  eq(row(n).until,null);eq(row(n).healing,1);eq(n.wardDays[seq.name].count,365);
  assert(h.blocks(advance(n,172800),'room','sensor',p(2,0)));
  const who=f.other,start=turn(n,who);
  const open=h.toggle(start,event(start,who,{caster:k,open:true,reachable:true,permitted:true}));
  const attempt=(x,draw)=>h.step(x,event(x,who,{caster:k,kind:'walk',to:p(2,0),
    contactFree:true,permitted:true}),draw);
  const refused=attempt(open,()=>1).world;
  assert.throws(()=>attempt(advance(refused,86399),none));
  assert(attempt(advance(refused,86400),()=>20).save.passes);
  s.wardDays[seq.name]={day:363,count:363};
  const gap=pay(f);eq(row(gap.n).until,gap.n.clock+86400);eq(gap.n.wardDays[seq.name].count,1);
  return {finalDay:report.journal,missedDay:gap.report.journal};
}
function test(k){
  const {n,report,other}=limits(k);
  return {...report,...lifecycle(n,k,other),...anniversary(k)};
}
function run(){return ['hero','ally'].map(test)}
module.exports={prepare,test,run};
if(require.main===module)console.log(JSON.stringify(run()));
