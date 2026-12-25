'use strict';
const assert=require('node:assert/strict');
const {field,pay,event,each,turn,cold,denied,p,none}=require('../3/magic-circle.cjs');
const {graph,key}=require('../../../campaign/spell-world/geometry.cjs');
const {begin}=require('../../../campaign/spell-world/stride.cjs');
const {advance}=require('../../../campaign/spell-engine/links.cjs');
const h=require('../../../campaign/spell-levels/5/passwall.cjs');

function make(actor,rank,axis='q',sign=1){
  const a={surface:'panel',width:5,height:8,depth:20};
  const f=field(h,actor,rank,a),{s,other}=f,site=s.places.room;
  const face=p(6,0),far={...face,[axis]:face[axis]+5*sign};
  const proof={measured:true,material:['wood','plaster','stone'][rank-5],face,axis,sign,
    thickness:20,width:5,height:8,exitReviewed:true};
  site.passwallSurfaces={panel:proof};
  if(axis==='q'){
    const floor=p=>p.q<7||p.q>10;
    site.cells=site.cells.filter(floor);
    site.links=site.links.filter(x=>floor(x.from)&&floor(x.to));
  }else site.cells.push(far);
  site.landingComplete=true;
  const preferred=[p(6,1),p(5,1)];
  site.landingOrder=preferred.concat(site.cells.filter(x=>!preferred.some(y=>key(x)===key(y))));
  Object.assign(s.units[other],{position:face,passageSize:{width:3,height:6}});
  return {...f,proof,site,face,far};
}
function run(actor,rank){
  const f=make(actor,rank),{s,other,site,proof,face,far,a}=f;
  for(const patch of [{width:5.1},{height:9},{depth:25},{depth:0},{depth:7},
    {surface:'unknown'}]){
    const before=cold(a);Object.assign(a,patch);denied(f);Object.assign(a,before);
  }
  for(const patch of [{measured:false},{material:'metal'},{width:4},{height:7},
    {exitReviewed:false},{face:p(11,0)},{axis:'invalid'},{sign:0}]){
    const before=cold(proof);Object.assign(proof,patch);denied(f);Object.assign(proof,before);
  }
  site.cells.push(p(7,0));denied(f);site.cells.pop();
  s.blocked=6;denied(f);delete s.blocked;
  const quote=f.engine.quote(s,f.q);
  assert(!/panel|materialName|thickness|passwallSurfaces|interior/.test(JSON.stringify(quote)));
  const stale=cold(s);stale.places.room.passwallSurfaces.panel.height=10;
  assert.throws(()=>f.engine.commit(stale,f.q,quote,null,none));
  const {n,report}=pay(f);
  assert.deepEqual(n.casters[actor].components,s.casters[actor].components);
  assert.equal(n.wards['ward-2'].until,n.clock+3600);
  assert.deepEqual(n.places,s.places);assert.deepEqual(n.walls,s.walls);
  const project=t=>h.project(t,event(t,other));
  const m=graph(project(n));assert(m.edge(face,p(7,0)).walk&&m.edge(far,p(10,0)).spread);
  assert.throws(()=>graph(n.places.room).position(p(7,0)));
  const t=begin(turn(n,other),other,30);
  t.units.pack={kind:'object',carriedBy:other,occupies:false,place:'room',position:face};
  const walk=(st,to,extra={})=>h.step(st,event(st,other,{kind:'walk',to,...extra})).world;
  assert.throws(()=>walk(t,far));
  for(const patch of [{stamp:'stale'},{turn:0},{instance:1},{reviewed:false}])
    assert.throws(()=>walk(t,p(7,0),patch));
  const tall=cold(t);tall.units[other].passageSize.height=9;
  assert.throws(()=>walk(tall,p(7,0)));
  const stopped=cold(t);stopped.pendingContacts=[{reason:'enter'}];
  assert.throws(()=>walk(stopped,p(7,0)));
  const shifted=cold(t);shifted.places.room.passwallSurfaces.panel.sign=-1;
  assert.throws(()=>project(shifted));
  const prior=cold(t);
  let at=t;
  for(let q=7;q<=10;q++)at=walk(cold(at),p(q,0));
  assert.deepEqual(t,prior);assert.equal(at.stride.spent,20);
  assert.deepEqual(at.units.pack.position,p(10,0));assert.deepEqual(at.places,s.places);
  const occupied=cold(at);occupied.units.watcher.position=far;
  assert.throws(()=>walk(occupied,far));assert.deepEqual(occupied.units[other].position,p(10,0));
  const crossed=walk(at,far);assert.equal(crossed.units[other].remaining,5);
  let back=begin(turn(turn(crossed,actor),other),other,30);
  for(let q=10;q>=6;q--)back=walk(back,p(q,0));
  assert.deepEqual(back.units[other].position,face);assert.deepEqual(back.units.pack.position,face);
  assert.equal(back.stride.spent,25);assert.deepEqual(back.places,s.places);
  const expire=(st,order,patch={})=>h.expire(st,event(st,actor,{kind:'expiry',order,safeLandings:true,...patch}));
  assert.deepEqual(expire(advance(back,3600),[]).units,back.units);
  assert.throws(()=>expire(advance(at,3599),[other]));
  assert.throws(()=>expire(at,[other],{kind:'dispel',succeeded:false}));
  const early=expire(at,[other],{kind:'dispel',succeeded:true});
  assert.deepEqual(early.units[other].position,face);assert.throws(()=>project(early));
  const end=advance(at,3600);
  end.units.watcher.position=face;
  end.units.box={kind:'object',occupies:true,place:'room',position:p(7,0)};
  const copy=cold(end);
  assert.throws(()=>walk(end,far));assert.throws(()=>project(end));
  for(const ids of [[],[other],['box'],[other,other],[other,'pack','box']])assert.throws(()=>expire(end,ids));
  const ids=[other,'box'];
  assert.throws(()=>expire(end,ids,{safeLandings:false}));
  const unknown=cold(end);unknown.places.room.landingComplete=false;assert.throws(()=>expire(unknown,ids));
  const short=cold(end);short.places.room.landingOrder=[face,p(5,1)];assert.throws(()=>expire(short,ids));
  const safe=expire(end,ids);assert.deepEqual(safe,expire(cold(end),ids));assert.deepEqual(end,copy);
  assert.deepEqual(safe.units[other].position,p(6,1));assert.deepEqual(safe.units.box.position,p(5,1));
  assert.deepEqual(safe.units.pack.position,safe.units[other].position);
  assert.deepEqual(safe.units.watcher.position,face);assert.deepEqual(safe.places,n.places);
  assert.deepEqual(safe.casters,n.casters);assert.deepEqual(safe.wards,{});
  assert.throws(()=>expire(safe,ids));assert.throws(()=>project(safe));
  if(rank===5){
    const recess=make(actor,rank);
    Object.assign(recess.a,{depth:10,width:3,height:6});
    const blind=pay(recess);report.recess=blind.report.journal;
    assert.throws(()=>graph(project(blind.n)).position(p(9,0)));
    const tip=walk(walk(turn(blind.n,other),p(7,0)),p(8,0));assert.throws(()=>walk(tip,p(9,0)));
    const shaft=make(actor,rank,'z',actor==='hero'?1:-1);
    const raised=pay(shaft),active=turn(raised.n,other),first=p(6,0,shaft.proof.sign);
    assert.throws(()=>walk(active,first,{flightBudget:true}));
    active.units[other].otherFlight=true;assert.throws(()=>walk(active,first));
    let flying=active;
    for(let i=1;i<=5;i++)flying=walk(flying,p(6,0,i*shaft.proof.sign),{flightBudget:true});
    assert.deepEqual(flying.units[other].position,shaft.far);assert.equal(flying.units[other].remaining,5);
    report.vertical=raised.report.journal;
  }
  return {...report,material:proof.material,feetSpent:crossed.stride.spent,returnFeet:back.stride.spent,
    expirySeconds:3600,ejected:ids.length,carried:1};
}
if(require.main===module)each(h,run);
