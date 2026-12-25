'use strict';
const assert=require('node:assert/strict');
const {field,pay,event,each,turn,cold,denied,p,none}=require('../3/magic-circle.cjs');
const {traits}=require('../../../campaign/spell-engine/conditions.cjs');
const h=require('../../../campaign/spell-levels/6/guards-and-wards.cjs');
function run(actor,rank){
  const floor=Array.from({length:100},(_,i)=>p(i%10,Math.floor(i/10)));
  const corridors=[p(1,0),p(1,2),p(1,4),p(1,6)];
  const a={structure:true,surveyed:true,height:20,walkedApproved:true,access:[],floor,floorApproved:true,
    corridors,junctions:[p(1,0)],stairs:[p(2,0)],doors:[p(3,0)],hidden:[p(3,0)],friends:[actor],
    exempt:{fog:['watcher']},password:true,extra:{kind:'lights',programApproved:true,distinctCorridors:true,
      frames:[corridors]}};
  const build=extra=>field(h,actor,rank,{...a,extra},{seconds:600,height:10});
  const f=build(a.extra),{s,other}=f;
  f.a.height=21;denied(f);f.a.height=20;
  f.a.floor=[...floor,p(10,0)];denied(f);f.a.floor=floor;
  f.a.access=[p(9,9)];denied(f);f.a.access=[];
  const price=s.casters[actor].components.items[5];price.copper--;denied(f);price.copper++;
  s.units[other].mods={str:1};s.wardCalendar={day:3,yearDays:365,validThrough:86400,reviewed:true};
  const {n,report}=pay(f);
  assert.deepEqual(n.casters[actor].components,s.casters[actor].components);
  const t=turn(n,other);
  const terrain=(st,k,point)=>h.terrain(st,event(st,k,{point}));
  assert(terrain(t,other,p(1,0,3)).heavy);assert(!terrain(t,other,p(1,0,4)).heavy);
  assert(!terrain(t,'watcher',p(1,0)).heavy);assert(terrain(t,'watcher',p(1,0)).dim);
  const dir=(st,value)=>h.junction(st,event(st,other,{committed:true,crossing:1}),()=>value);
  assert(dir(t,1).misled);assert(!dir(t,2).misled);assert.throws(()=>dir(dir(t,1).world,1));
  const door=st=>h.door(st,event(st,other,{point:p(3,0)}));
  assert.deepEqual(door(t),{hidden:true,locked:true,forceOrPickIncrease:10});
  const found=h.interact(t,event(t,other,{kind:'touch',physical:true,point:p(3,0)}));
  assert(!door(found).hidden);assert(door(found).locked);
  const opened=h.interact(found,event(found,actor,{kind:'knock',resolved:true,paid:true,point:p(3,0)}));
  assert(!door(opened).locked);assert(door({...opened,clock:t.clock+600}).locked);
  const walk=(st,q,value=1,details={})=>h.step(st,event(st,other,{kind:'walk',to:p(q,0),...details}),()=>value);
  const web=walk(t,2).world;assert.equal(web.units[other].remaining,20);assert(!traits(web,other).canMove);
  assert.throws(()=>walk(web,3));
  const free=h.escape(web,event(web,other),()=>20).world;
  assert.equal(free.turn.actions,0);assert(traits(free,other).canMove);assert.throws(()=>walk(free,3));
  const word=h.speak(web,event(web,other,{verifiedWord:true}));
  assert(!door(word).locked);assert(!door(word).hidden);assert(traits(word,other).canMove);
  assert.equal(walk(word,3).world.units[other].remaining,15);
  const cut=(st,kind)=>h.clearWeb(st,event(st,other,{kind,resolved:true,point:p(2,0)}));
  const torn=cut(web,'tear');assert(traits(torn,other).canMove);
  assert(!terrain({...torn,clock:t.clock+599},other,p(2,0)).difficult);
  assert(terrain({...torn,clock:t.clock+600},other,p(2,0)).difficult);
  const fire=cut(web,'fire'),burn=h.start(fire,event(fire,other),d=>d===20?20:3);
  assert.equal(burn.world.units[other].hp,94);assert.throws(()=>h.start(burn.world,event(burn.world,other),none));
  assert(!terrain({...fire,clock:t.clock+6},other,p(2,0)).difficult);
  assert(terrain({...fire,clock:t.clock+606},other,p(2,0)).difficult);
  const ember=walk(cut(t,'fire'),2).world;
  assert(!traits(ember,other).canMove);assert(traits({...ember,clock:t.clock+6},other).canMove);
  const dispel=h.dispel(t,event(t,other,{effect:'locks',succeeded:true}));
  assert(!door(dispel).locked);assert(door(dispel).hidden);
  assert.throws(()=>door({...t,clock:t.clock+86400}));
  if(rank===6){
    const cloud=build({kind:'cloud',centers:[p(1,0),p(9,9)],whole:[[p(1,0)],[p(9,9)]],gasApproved:true});
    cloud.s.units[other].needsBreath=true;
    const gas=pay(cloud),start=turn(gas.n,other);report.cloud=gas.report.journal;
    const sick=h.start(start,event(start,other),()=>1);assert.equal(sick.world.turn.actions,0);
    start.clock+=6;
    const wind=h.disperse(start,event(start,actor,{index:0,mph:20,since:start.clock-6,sustained:true}));
    assert(!terrain(wind,other,p(2,1)).heavy);assert(terrain(wind,other,p(9,9)).heavy);
    assert(terrain({...wind,clock:wind.clock+600},other,p(2,1)).heavy);
    const gust=build({kind:'gust',lines:[{anchor:p(0,2),axis:'q',sign:1}]});
    const v=gust.s.units[other];v.position=p(1,2);v.saves.str=0;
    const blow=pay(gust),pushed=turn(blow.n,other);report.gust=blow.report.journal;
    assert.deepEqual(h.push(pushed,event(pushed,other,{phase:'start'}),()=>1).world.units[other].position,p(4,2));
    const order=build({kind:'suggestion',point:p(1,1),order:'rest',sentences:1,
      reviewed:true,reasonable:true,harmless:true});order.s.units[other].saves.wis=0;
    const mind=pay(order);report.order=mind.report.journal;
    const approach=turn(mind.n,other),cmd=event(approach,other,{kind:'walk',to:p(1,1),understands:true});
    assert.equal(h.step(approach,cmd,()=>1).events[0].order,'rest');
    assert(!h.step(approach,cmd,()=>20).events[0].order);
    const mouth=build({kind:'mouth',triggers:['bell','sign'].map(object=>({object,trigger:'ring',
      message:'warn',sense:'sound',words:5,seconds:4,reviewed:true,repeat:false}))});
    for(const [i,k] of ['bell','sign'].entries())mouth.s.units[k]={place:'room',position:p(3+i,4),kind:'object'};
    const say=pay(mouth);report.mouth=say.report.journal;
    const speak=st=>h.mouth(st,event(st,other,{confirmed:true,trigger:'ring',index:0,
      sense:'sound',place:'room',point:p(1,4)}));
    const heard=speak(say.n);assert.equal(heard.message,'warn');assert.throws(()=>speak(heard.world));
  }
  return {...report,lockedBonus:10,webFeet:10,fire:6};
}
if(require.main===module)each(h,run);
