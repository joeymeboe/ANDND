'use strict';
const assert=require('node:assert/strict');
const {field,pay,event,cold,denied,p,turn,none}=require('../3/magic-circle.cjs');
const {advance}=require('../../../campaign/spell-engine/links.cjs');
const {current}=require('../../../campaign/spell-focus.cjs');
const {begin}=require('../../../campaign/spell-world/stride.cjs');
const {hash}=require('../../../campaign/spell-world/surfaces.cjs');
const {area}=require('../../../campaign/spell-world/movement.cjs');
const h=require('../../../campaign/spell-levels/7/etherealness.cjs');
function fixture(actor){
  const a={self:actor,surveyed:true,ethereal:'hall'},f=field(h,actor,7,a,{height:3}),{s}=f;
  const room=s.places.room;
  room.plane='material';room.ethereal='hall';room.solidCells=[p(2,0)];
  const hall=s.places.hall={authorized:true,plane:'ethereal',cells:cold(room.cells),links:cold(room.links)};
  function connect(from,to){
    for(const [a,b] of [[from,to],[to,from]])hall.links.push({from:a,to:b,walk:true,feet:5,spread:true});
  }
  hall.cells.push(p(2,0,1));
  connect(p(2,0),p(2,0,1));connect(p(2,0),p(3,1));
  room.landingComplete=true;
  room.landingOrder=[p(2,1),...room.cells.filter(c=>!(c.q===2&&c.r===1))];
  s.units.gear={kind:'object',carriedBy:actor,place:'room',position:p(0,0),occupies:false};
  return f;
}
const veto=(place,clock=0)=>({'ward-9':{spell:'gate-seal',instance:9,place,corner:p(0,0),
  start:clock,until:clock+86400}});
function run(actor){
  const f=fixture(actor),{s,a,q,engine,other}=f;
  a.self=other;denied(f);a.self=actor;
  a.surveyed=false;denied(f);a.surveyed=true;
  a.ethereal='elsewhere';denied(f);a.ethereal='hall';
  const stale=cold(s),quote=engine.quote(s,q);
  assert(!/etherealTransit|gear|hall|materialPlane|portal/.test(JSON.stringify(quote)));
  stale.wards=veto('hall');
  assert.throws(()=>engine.commit(stale,q,quote,null,none));
  const {n,report}=pay(f),u=n.units[actor];
  assert.equal(u.place,'hall');assert.deepEqual(u.position,p(0,0));
  assert.equal(n.units.gear.place,'hall');assert.equal(n.turn.actions,0);assert.equal(current(n,actor),null);
  assert.equal(n.etherealTransit[actor].until,n.clock+28800);
  assert.deepEqual(h.senses(n,actor),{observe:'room',visionFeet:60,gray:true,hearing:true,interact:'hall'});
  const sight=(t,k,subject,extras={})=>h.observe(t,event(t,k,{subject,sight:true,sound:true,...extras}));
  const watched=cold(n);
  watched.units[other].position=p(12,0);
  assert.deepEqual(sight(watched,actor,other),{visible:true,audible:true,gray:true,interact:false});
  watched.units[other].position=p(13,0);
  assert.deepEqual(sight(watched,actor,other),{visible:false,audible:true,gray:true,interact:false});
  assert.deepEqual(sight(watched,other,actor),{visible:false,audible:false,gray:false,interact:false});
  watched.units.native={kind:'creature',place:'hall',position:p(1,0)};
  assert.deepEqual(sight(watched,actor,'native'),{visible:true,audible:true,gray:false,interact:true});
  assert.throws(()=>sight(watched,other,actor,{stamp:'old'}));
  const walk=(t,to,extras={})=>h.step(t,event(t,actor,{kind:'walk',to,contactFree:true,...extras}));
  assert.throws(()=>walk(watched,p(1,0)));assert.throws(()=>walk(n,p(1,0),{contactFree:false}));
  const start=begin(n,actor,30);
  start.areas.masonry=area([p(1,0)],{barrier:true});
  start.walls.wall={place:'room',edges:['0,0,0>1,0,0'],walk:true,ray:true,spread:true};
  const one=walk(start,p(1,0)),two=walk(one,p(2,0)),up=walk(two,p(2,0,1)),down=walk(up,p(2,0));
  assert.deepEqual([one,two,up,down].map(t=>t.stride.spent),[5,10,20,30]);
  assert.deepEqual(up.units.gear.position,p(2,0,1));assert.deepEqual(down.areas,start.areas);
  assert.throws(()=>walk(down,p(3,0)));assert.deepEqual(walk(cold(two),p(2,0,1)),up);
  const across=walk(two,p(3,1));assert.equal(across.stride.spent,15);
  const border=cold(n);border.areas.wall={...area([p(1,0)],{barrier:true}),place:'hall'};
  assert.throws(()=>walk(border,p(1,0)));
  const stone=cold(n);stone.places.hall.solidCells=[p(1,0)];
  assert.throws(()=>walk(stone,p(1,0)));
  const end=(t,kind='expire',extras={})=>h.arrive(t,event(t,actor,
    {kind,landingReviewed:true,contactFree:true,...extras}),none);
  assert.throws(()=>end(n,'dismiss'));assert.throws(()=>end(advance(n,28799)));
  const due=advance(n,28800),back=end(due);
  assert.equal(back.units[actor].place,'room');assert.equal(back.lastEthereal.feet,0);
  assert.equal(back.units.gear.place,'room');assert.equal(back.units[actor].hp,100);
  assert.equal(h.senses(back,actor),null);assert.throws(()=>end(back));assert.throws(()=>walk(due,p(1,0)));
  assert.throws(()=>end(advance(up,28800)));
  const buried=advance(down,28800),prior=cold(buried);
  const safe=end(buried);assert.deepEqual(end(cold(buried)),safe);assert.deepEqual(buried,prior);
  assert.deepEqual(safe.units[actor].position,p(2,1));assert.equal(safe.lastEthereal.feet,5);
  assert.equal(safe.units[actor].hp,90);assert.equal(safe.lastEthereal.part.type,'force');
  assert.deepEqual(safe.units.gear.position,p(2,1));
  const occupied=end(advance(walk(n,p(1,0)),28800));
  assert.equal(occupied.lastEthereal.feet,5);assert.equal(occupied.units[actor].hp,90);
  assert.deepEqual(occupied.units[other],n.units[other]);
  const resistant=cold(buried);resistant.units[actor].resist=['force'];
  assert.equal(end(resistant).units[actor].hp,95);
  const box=advance(across,28800);
  box.units.crate={place:'room',position:p(3,1),kind:'object',solid:true,occupies:false};
  const shoved=end(box);assert.equal(shoved.lastEthereal.feet,5);assert.equal(shoved.units[actor].hp,90);
  assert.deepEqual(shoved.units.crate,box.units.crate);
  const miss=cold(buried);miss.places.room.landingComplete=false;
  assert.throws(()=>end(miss));
  const vetoed=cold(buried);vetoed.wards=veto('room',vetoed.clock);
  assert.throws(()=>end(vetoed));assert(vetoed.etherealTransit[actor]);
  assert.throws(()=>end(buried,'expire',{contactFree:false}));
  const active=turn(turn(across,other),actor);
  const dismiss=end(active,'dismiss');
  assert.equal(dismiss.turn.actions,0);assert.deepEqual(dismiss.units[actor].position,p(3,1));
  assert.equal(dismiss.units[actor].hp,100);assert.deepEqual(dismiss.casters,n.casters);
  assert.throws(()=>end(active,'dispel'));assert.deepEqual(end(active,'dispel',{succeeded:true}).units,dismiss.units);
  const failed={};
  for(const reason of ['outer','ethereal','seal-from','seal-to','forbiddance']){
    const trial=fixture(actor),room=trial.s.places.room;
    if(reason==='outer'){room.plane='outer';room.bordersEthereal=false;delete room.ethereal}
    if(reason==='ethereal')room.plane='ethereal';
    if(reason.startsWith('seal'))trial.s.wards=veto(reason==='seal-from'?'room':'hall');
    if(reason==='forbiddance')trial.s.wards={'ward-9':{spell:'forbiddance',instance:9,start:0,
      until:86400,place:'hall',floor:[p(0,0)],height:30}};
    const out=pay(trial);
    assert(out.n.last.local.failed);assert(!out.n.etherealTransit);assert.equal(out.n.turn.actions,0);
    assert.deepEqual(out.n.units,trial.s.units);assert.deepEqual(out.n.effects,trial.s.effects);
    failed[reason]=out.report.journal;
  }
  return {...report,secondsActive:28800,failed,verticalSpent:down.stride.spent-two.stride.spent,
    dismissal:hash(dismiss),clear:hash(back),obstructed:hash(safe),force:safe.lastEthereal.part.sum};
}
if(require.main===module)console.log(JSON.stringify(['hero','ally'].map(run),null,2));
