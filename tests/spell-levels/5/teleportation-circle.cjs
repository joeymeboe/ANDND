'use strict';
const {run,site,commit,add,assert,point:p,cold,die}=require('../../dm-spell-ceremony.cjs');
const h=require('../../../campaign/spell-levels/5/teleportation-circle.cjs');
const eq=assert.deepStrictEqual,point=(q,r=0)=>({q,r,z:0});
function setup(f=site(h)){
  const {s,q,a,actor}=f,room=s.places.room;
  room.plane='material';room.landingComplete=true;room.landingOrder=[p(11),p(9),p(10),p(12)];
  const cells=[p(1),p(2),point(1,1),point(2,1)];
  room.cells.push(...cells.slice(2));
  s.circles=Object.fromEntries(['tower','farm','harbor'].map((token,i)=>[token,
    {approved:true,permanent:true,place:'room',position:p(i?20+i:10)}]));
  s.circleKnowledge={[actor]:['tower','farm']};
  q.point=p(1);
  Object.assign(a,{kind:'portal',aperturesComplete:true,ground:true,surveyed:true,sequence:'tower',
    to:{place:'room',position:p(10)},cells});
  add(f,'circle-chalk-ink',5000);
  return f;
}
function event(s,k,instance=s.last?.local?.instance){
  return {actor:k,turn:s.turnSerial,stamp:s.sceneStamp,revision:s.revision,instance,reviewed:true};
}
function enter(s,k){
  const stage=cold(s);
  stage.units[k].position=p(1);stage.revision++;
  const e={...event(stage,k),kind:'entry',edgeReviewed:true,arrivalReviewed:true,contactFree:true};
  return {stage,e};
}
const ink=(s,k)=>s.casters[k].components.items.find(t=>t.type==='circle-chalk-ink')?.quantity??0;
function verify({actor:k,s,other},out){
  eq(out.clock,60);eq(ink(s,k),1);eq(ink(out,k),0);
  const name='circle-'+out.revision;
  assert(out.portals[name].open);eq(out.units,s.units);
  const {stage,e}=enter(out,k),n=h.cross(out,stage,e);
  eq(n,h.cross(cold(out),cold(stage),cold(e)));eq(n.units[k].position,p(11));eq(n.revision,stage.revision);
  eq(out.casters,n.casters);
  assert.throws(()=>h.cross(stage,n,e));
  const next={...n,turnSerial:n.turnSerial+2},end={...event(next,k),kind:'end',nextCasterTurn:true};
  assert.throws(()=>h.end(next,{...end,actor:other}));assert.throws(()=>h.end(n,{...end,turn:n.turnSerial}));
  const closed=h.end(next,end);assert(!closed.portals[name].open);assert.throws(()=>h.end(closed,event(closed,k)));
  const x=enter(cold(closed),k);assert.throws(()=>h.cross(closed,x.stage,x.e));
}
function edges(){
  const f=setup(),{s,actor:k,other,engine,q}=f;
  const learn=cold(s);delete learn.circleKnowledge;
  const grant={...event(learn,k),kind:'first',firstAccess:true,authorized:true,tokens:['tower','farm']};
  assert.throws(()=>h.learn(learn,{...grant,tokens:['tower','tower']}));
  const a=h.learn(learn,grant);
  const study={...event(a,k),kind:'study',witness:k,authorized:true,started:0,uninterrupted:true,tokens:['harbor']};
  assert.throws(()=>h.learn({...a,clock:59},study));
  const b=h.learn({...a,clock:60},study);eq(b.circleKnowledge,{[k]:['tower','farm','harbor']});
  assert.throws(()=>h.learn(b,{...study,revision:b.revision}));
  for(const change of [x=>x.localChoice.aperturesComplete=false,x=>x.localChoice.cells.pop(),
    x=>x.localChoice.ground=false,x=>x.circleKnowledge[k]=[],x=>x.circles.tower.permanent=false,
    x=>x.circles.tower.position=p(11),x=>x.casters[k].components.items.at(-1).copper=4999,
    x=>x.casters[k].components.items.at(-1).owner=other,x=>x.localChoice.to.position=p(9)]){
    const bad=cold(s);change(bad);assert.throws(()=>engine.quote(bad,q));
  }
  const away=cold(s);away.places.hall={...cold(s.places.room),plane:'ethereal'};
  away.localChoice.to.place=away.circles.tower.place='hall';assert.throws(()=>engine.quote(away,q));
  const hold=engine.commit(s,q,engine.quote(s,q),null,die);
  hold.circles.tower.position=p(11);hold.localChoice.to.position=p(11);
  assert.throws(()=>engine.progress(hold,hold.revision,60,false,die));
  const v=commit(f),name='circle-'+v.revision;
  const seal=n=>({seal:{spell:'gate-seal',place:'room',corner:p(n),start:0,until:86400}});
  const use=(x,k)=>{const {stage,e}=enter(x,k);return h.cross(x,stage,e)};
  for(const n of [1,10]){
    const z=setup();z.s.wards=seal(n);const blocked=commit(z);
    assert(!blocked.portals[name]);eq(ink(blocked,k),0);
    assert.throws(()=>use({...v,wards:seal(n)},k));
  }
  const crowded=cold(v);crowded.units[other].position=p(11);
  crowded.units.visitor={...cold(crowded.units[other]),position:p(9)};
  eq(use(crowded,k).units[k].position,p(12));
  crowded.places.room.landingComplete=false;assert.throws(()=>use(crowded,k));
  const ally=cold(v);ally.units[other].position=p(0);ally.units[k].position=p(5);
  eq(use(ally,other).units[other].position,p(11));
  const prior=cold(v);prior.units[k].position=p(2);assert.throws(()=>use(prior,k));
  const remote=setup();
  remote.s.places.hall=cold(remote.s.places.room);
  remote.s.circles.tower.place=remote.a.to.place='hall';
  const arrived=use(commit(remote),k);eq(arrived.units[k].place,'hall');eq(arrived.units[k].position,p(10));
  function calendar(day){
    const z=setup();z.s.places.room.circlePlots={gate:{approved:true,position:p(1)}};
    z.s.circleCalendar={reviewed:true,day,yearThrough:day+364};
    Object.assign(z.a,{plot:'gate',day,yearThrough:day+364});
    z.s.circleProjects={gate:{day:364,yearThrough:365,caster:k,place:'room',cells:z.a.cells}};
    return commit(z);
  }
  const last=calendar(365);assert(last.circles.gate.permanent);assert(!last.circleProjects.gate);
  eq(calendar(364).circleProjects.gate.yearThrough,365);
  const gap=calendar(366);assert(!gap.circles.gate);eq(gap.circleProjects.gate.yearThrough,730);
}
run(h,setup,verify,edges);

