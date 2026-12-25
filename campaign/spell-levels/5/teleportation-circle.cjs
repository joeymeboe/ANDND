'use strict';
// PHB 282. Registry keys stand for private sequences. A measured endpoint
// never grants knowledge of a sequence or permission to leave the scenario.
const {isDeepStrictEqual:same}=require('node:util');
const {ceremony,check,valid,subject}=require('../../dm-spell-ceremony.cjs');
const {choice,sync}=require('../../spell-rulings/host.cjs');
const {key,distance}=require('../../spell-world/geometry.cjs');
const {placeAll,location,measured,empty}=require('../../spell-world/relocation.cjs');
const gate=require('../4/gate-seal.cjs');
const sanctum=require('../4/mordenkainens-private-sanctum.cjs');
const ban=require('../6/forbiddance.cjs');
const id='teleportation-circle',level=5;
const count=x=>Number.isSafeInteger(x)&&x>=0;
function endpoint(s,token){
  const row=choice(s.circles,token),site=location(s,row.place);
  check(row.permanent===true&&row.approved===true&&valid(site.plane));
  return {place:row.place,position:measured(s,row.place,row.position)};
}
function clear(s){
  check(!s.pending&&!s.interrupt&&!s.review&&!s.focusSave&&!s.turn.prompt&&!s.travelPending&&
    !s.pendingFall&&!s.pendingContacts&&!s.spellPath&&!s.steelWind);
}
// The referee supplies the first two grants, then a witnessed uninterrupted
// minute of study for each later sequence. No player-facing raw strings.
function learn(s,e){
  sync(s,e);clear(s);
  const k=e.actor,known=s.circleKnowledge?.[k];
  check(e.reviewed===true&&e.authorized===true&&Array.isArray(e.tokens));
  if(e.kind==='first'){
    check(!known&&e.firstAccess===true&&e.tokens.length===2&&new Set(e.tokens).size===2);
    for(const token of e.tokens)check(location(s,endpoint(s,token).place).plane==='material');
  }else{
    check(e.kind==='study'&&Array.isArray(known)&&e.tokens.length===1&&!known.includes(e.tokens[0])&&
      e.witness===k&&e.uninterrupted===true&&count(e.started)&&s.clock-e.started>=60);
    endpoint(s,e.tokens[0]);
  }
  const out=structuredClone(s);
  (out.circleKnowledge??={})[k]=[...(known??[]),...e.tokens];
  out.revision++;return out;
}
function inspect(s,q,o){
  check(o.kind==='portal'&&o.ground===true&&o.surveyed===true&&o.aperturesComplete===true&&
    q.targets.length===0&&count(s.turnSerial)&&s.turn.active===q.actor&&
    Array.isArray(s.circleKnowledge?.[q.actor])&&s.circleKnowledge[q.actor].includes(o.sequence));
  const place=o.place,position=measured(s,place,q.point),to=endpoint(s,o.sequence);
  check(same(o.to,to)&&location(s,place).plane===location(s,to.place).plane&&
    distance(position,subject(s,q.actor).position)<=10);
  // A reviewed ten-foot diameter represented by a two-square footprint
  // along each horizontal axis. Decline irregular or unmeasured projections.
  const cells=o.cells;
  check(Array.isArray(cells)&&cells.length===4&&new Set(cells.map(key)).size===4&&cells.some(p=>key(p)===key(position)));
  for(const p of cells)check(same(p,measured(s,place,p))&&(p.z??0)===(position.z??0));
  for(const axis of ['q','r']){
    const ns=cells.map(p=>p[axis]);check(Math.max(...ns)-Math.min(...ns)===1);
  }
  check(!Object.values(s.portals??{}).some(x=>x.open&&x.place===place&&x.cells.some(p=>cells.some(c=>key(c)===key(p)))));
  const plot=o.plot;
  if(plot!==undefined){
    const calendar=s.circleCalendar;
    check(valid(plot)&&!Object.hasOwn(s.circles,plot)&&calendar?.reviewed===true&&
      calendar.day===o.day&&count(o.day)&&calendar.yearThrough===o.yearThrough&&count(o.yearThrough)&&
      o.yearThrough>o.day&&location(s,place).circlePlots?.[plot]?.approved===true&&
      same(location(s,place).circlePlots[plot].position,position));
    const job=s.circleProjects?.[plot];
    check(!job||job.caster===q.actor&&job.place===place&&same(job.cells,cells)&&job.day<=o.day);
  }
  return {place,position,cells,to,sequence:o.sequence,...plot?{plot,day:o.day,yearThrough:o.yearThrough}:{}};
}
function apply(s,c,d){
  const {place,position,cells,to,sequence,plot,day,yearThrough}=d,name='circle-'+c.instance;
  check(!Object.hasOwn(s.portals??={},name));
  // A hidden ward prevents the paid opening without giving a free probe.
  if(cells.some(p=>gate.blocks(s,{kind:'portal',from:{place,position:p},to})))return;
  s.portals[name]={spell:id,instance:c.instance,caster:c.actor,rank:c.rank,place,position,cells,
    to,sequence,openedTurn:s.turnSerial,open:true};
  if(!plot)return;
  const tasks=s.circleProjects??={},job=tasks[plot];
  if(!job||job.day<day-1)tasks[plot]={place,cells,caster:c.actor,day,yearThrough};
  else job.day=day;
  if(day===tasks[plot].yearThrough){
    s.circles[plot]={place,position,approved:true,permanent:true};
    delete tasks[plot];
  }
}
function portal(s,e){
  sync(s,e);clear(s);
  check(e.reviewed===true&&count(e.instance)&&count(e.turn)&&e.turn===s.turnSerial);
  const p=choice(s.portals,'circle-'+e.instance);
  check(p.open===true&&p.spell===id&&p.instance===e.instance&&count(p.openedTurn)&&p.openedTurn<=e.turn);
  return p;
}
// Accept only a newly entered cell on the immediately preceding approved
// movement edge. Fold the transfer into that same revision, with no new roll.
function cross(before,s,e){
  const p=portal(s,e),k=e.actor,u=subject(s,k),old=subject(before,k);
  check(e.kind==='entry'&&e.edgeReviewed===true&&e.contactFree===true&&e.arrivalReviewed===true&&
    e.revision===before.revision+1&&s.clock===before.clock&&s.sceneStamp===before.sceneStamp&&
    same(before.portals,s.portals)&&s.turnSerial===before.turnSerial&&u.instance===old.instance&&
    !u.dead&&(u.kind??'creature')==='creature'&&u.place===p.place&&old.place===p.place&&
    !p.cells.some(t=>key(t)===key(old.position))&&p.cells.some(t=>key(t)===key(u.position))&&
    !Object.values(s.units).some(t=>t.wornBy===k||t.carriedBy===k));
  const to=endpoint(s,p.sequence),site=location(s,to.place);
  check(same(to,p.to)&&location(s,p.place).plane===site.plane&&
    !p.cells.some(position=>gate.blocks(s,{kind:'portal',from:{place:p.place,position},to})));
  // Host order breaks ties. All legally usable landing cells are required.
  const order=site.landingOrder;
  check(site.landingComplete===true&&Array.isArray(order)&&order.length&&new Set(order.map(key)).size===order.length);
  const spots=order.map(x=>measured(s,to.place,x)).filter(x=>empty(s,to.place,x));
  check(spots.length);
  spots.sort((a,b)=>distance(a,to.position)-distance(b,to.position));
  const landing=spots[0];
  check(!gate.sealed(s,{place:to.place,position:landing})&&!Object.values(s.portals).some(x=>
    x.open&&x.place===to.place&&x.cells.some(c=>key(c)===key(landing))));
  // The portal may already be paid when a new arrival ward takes effect.
  // Never choose a farther empty cell merely to bypass an interdiction.
  check(ban.permits(s,to.place,landing,'portal')&&!(p.place===to.place?
    sanctum.blocks(s,p.place,'teleport',landing,u.position):
    sanctum.blocks(s,p.place,'teleport',u.position)||sanctum.blocks(s,to.place,'teleport',landing)));
  return placeAll(s,to.place,[{id:k,position:landing}]);
}
// Call on the first verified end of the caster's turn following completion.
// An intervening creature's turn or arbitrary elapsed seconds cannot close it.
function end(s,e){
  const p=portal(s,e);
  check(e.kind==='end'&&e.actor===p.caster&&s.turn.active===p.caster&&
    e.turn>p.openedTurn&&e.nextCasterTurn===true);
  const out=structuredClone(s);out.portals['circle-'+e.instance].open=false;out.revision++;
  return out;
}
module.exports=Object.freeze({...ceremony({id,level,casting:[1,'minute'],range:['point','feet',10],
  target:{kind:'point',range:10,sight:false},duration:['timed','round',1],components:'VM',
  material:'circle-chalk-ink',copper:5000,consume:true,seconds:6,inspect,apply}),learn,cross,end});

