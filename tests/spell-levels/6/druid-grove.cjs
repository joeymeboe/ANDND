'use strict';
const assert=require('node:assert/strict');
const {field,pay,event,each,turn,cold,denied,p,none}=require('../3/magic-circle.cjs');
const {traits}=require('../../../campaign/spell-engine/conditions.cjs');
const h=require('../../../campaign/spell-levels/6/druid-grove.cjs');
function run(actor,rank){
  const floor=Array.from({length:64},(_,i)=>p(i%8,Math.floor(i/8)));
  const a={surveyed:true,site:'outdoors',corner:p(0,0),side:40,floor,structures:[floor.pop()],
    floorApproved:true,trees:['oak'],friends:[actor],password:true,fog:[p(2,0)],vines:[p(5,0)],
    extra:{kind:'spikes',center:p(7,0),seen:[actor]}};
  const f=field(h,actor,rank,a,{seconds:600}),{s,other}=f;
  const oak={kind:'object',tree:true,approvedGuardian:'awakened-tree',place:'room',position:p(6,6)};
  s.units.oak=oak;s.units.watcher.saves.str=1;s.units.watcher.mods={str:2};s.units[other].perception=3;
  a.site='indoors';denied(f);a.site='underground';
  a.fog.push(p(5,0));denied(f);a.fog.pop();
  a.vines.push(a.structures[0]);denied(f);a.vines.pop();
  const {n,report}=pay(f,()=>1);
  assert(!n.casters[actor].components.items.some(x=>x.quantity>0));
  assert(!traits(n,'watcher').canMove);
  const trapped=cold(n);trapped.turn.active='watcher';trapped.turnNo++;trapped.revision++;
  const attempt=h.escape(trapped,event(trapped,'watcher'),()=>20);
  assert(traits(attempt.world,'watcher').canMove);assert.equal(attempt.world.turn.actions,0);
  const read=(t,k,point)=>h.terrain(t,event(t,k,{point}));
  assert(!read(n,actor,p(2,0)).obscured);assert(read(n,other,p(2,0,1)).obscured);
  assert(!read(n,other,p(2,0,2)).obscured);assert(!read(n,other,p(7,7)).magic);
  const go=turn(n,other),walk=(t,to)=>h.step(t,event(t,other,{kind:'walk',to}),()=>3).world;
  const fog=walk(go,p(2,0));assert.equal(fog.units[other].remaining,15);
  const check=h.recognize(fog,event(fog,other),()=>20);
  assert(check.result.passes);assert(h.recognize(check.world,event(check.world,other),none).result.automatic);
  const hurt=walk(check.world,p(3,0));assert.equal(hurt.units[other].hp,94);assert.equal(hurt.units[other].remaining,5);
  assert.throws(()=>walk(hurt,p(4,0)));
  const word=t=>h.speak(t,event(t,other,{verifiedWord:true}));
  const clear=walk(walk(word(go),p(2,0)),p(3,0));assert.equal(clear.units[other].hp,100);
  assert.equal(clear.units[other].remaining,20);
  const guardian=(t,extra)=>h.guardian(t,event(t,actor,{tree:'oak',...extra}));
  assert.equal(guardian(n).mode,'defend');assert.throws(()=>guardian(n,{to:p(7,7)}));
  assert.equal(guardian(n,{command:'return',heard:true}).command,'return');
  const dispel=(t,effect)=>h.dispel(t,event(t,actor,{succeeded:true,effect}));
  const free=dispel(n,'vines');assert(traits(free,'watcher').canMove);assert(read(free,other,p(2,0)).obscured);
  assert.throws(()=>dispel(free,'vines'));
  assert.deepEqual(dispel(dispel(dispel(free,'fog'),'guardians'),'spikes').wards,{});
  assert.throws(()=>read({...n,clock:n.clock+86400},other,p(2,0)));
  if(rank===6){
    const wind=field(h,actor,rank,{...a,vines:[],fog:[],trees:[],extra:{kind:'gust',
      lines:[0,3].map(r=>({anchor:p(0,r),axis:'q',sign:1}))}},{seconds:600});
    wind.s.units[other].saves.str=0;
    const gust=pay(wind),start=turn(gust.n,other),cmd=t=>event(t,other,{phase:'start'});
    const pushed=h.push(start,cmd(start),()=>1).world;assert.deepEqual(pushed.units[other].position,p(4,0));
    assert.throws(()=>h.push(pushed,cmd(pushed),none));report.gust=gust.report.journal;
    const walls=field(h,actor,rank,{...a,vines:[],fog:[],trees:[],extra:{kind:'wall',
      walls:[[p(5,0),p(5,1)],[p(2,0),p(2,1)]]}},{seconds:600});
    walls.s.units.watcher.saves.str=0;
    const wall=pay(walls,()=>2);assert.equal(wall.n.units.watcher.hp,94);report.wall=wall.report.journal;
    const bird=turn(wall.n,other);Object.assign(bird.units[other],{flying:true,size:'small',gaseous:false});
    assert.throws(()=>walk(bird,p(2,0)));
  }
  return {...report,fogFeet:15,piercing:6};
}
if(require.main===module)each(h,run);
