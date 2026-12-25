'use strict';
// PHB 281. One ordinary paid cast, followed by one host decision per mishap.
// Unknown outcomes stay private until the referee supplies the measured site.
const {ceremony,check,valid}=require('../../dm-spell-ceremony.cjs');
const {sync,choice}=require('../../spell-rulings/host.cjs');
const {dice,series}=require('../../dm-spell-instant.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const {isDeepStrictEqual:equal}=require('node:util');
const {party,destination,arrive,unchanged}=require('../../spell-world/journey.cjs');
const {location}=require('../../spell-world/relocation.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const id='teleport',level=7;
const limits={circle:[0,0,0],object:[0,0,0],familiar:[5,13,24],casual:[33,43,53],
  once:[43,53,73],description:[43,53,73],false:[50,100,100]};
function outcome(familiarity,n){
  const [m,a,b]=choice(limits,familiarity);
  check(Number.isInteger(n)&&n>=1&&n<=100);
  return n<=m?'mishap':n<=a?'similar':n<=b?'off':'target';
}
function inspect(s,q,o){
  const r=choice(s.teleportRoutes,o.route),k=q.actor,plane=location(s,o.place).plane;
  check(o.kind==='journey'&&valid(plane)&&q.actor===s.turn.active&&r.actor===k&&r.authorized===true&&
    r.known===true&&r.plane===plane&&r.revision===o.routeRevision&&Number.isSafeInteger(r.revision)&&
    o.surveyed===true&&o.contactFree===true&&Object.hasOwn(limits,r.familiarity));
  const from=party(s,q,false),f=r.familiarity;
  const goal=f==='false'?null:destination(s,r);
  if(goal)check(goal.plane===plane);
  if(f==='circle'){
    const a=choice(s.circles,r.sequence);
    check(a.approved===true&&a.permanent===true&&s.circleKnowledge?.[k]?.includes(r.sequence)&&
      a.place===goal.place&&key(a.position)===key(goal.position));
  }else if(f==='object'){
    const item=choice(s.teleportObjects,r.item);
    check(item.holder===k&&item.from===o.route&&item.verified===true&&item.withinSixMonths===true&&
      s.casters[k].components.items.some(i=>i.id===r.item&&i.owner===k&&i.quantity>0));
  }else if(f!=='false')check(Number.isSafeInteger(r.feet)&&r.feet>0);
  return {from,goal,familiarity:f,feet:r.feet??null,route:o.route,authorization:structuredClone(r),plane};
}
function roll(s,row,die,scene){
  const n=die(100),result=outcome(row.familiarity,n);
  const event={n,result};
  if(result==='mishap'){
    const part={type:'force',...dice(die,10,3)};
    event.hits=row.from.map(({id})=>{
      const hit={id};damage(s,hit,part,{magical:true,auraScene:scene},die);return hit;
    });
  }else if(result==='off'){
    event.percent=die(10)*die(10);event.direction=die(8);
    event.feetTimes100=row.feet*event.percent;
    check(Number.isSafeInteger(event.feetTimes100));
  }
  row.attempts.push(event);
}
function apply(s,c,data,die,scene){
  const row=s.travelPending={spell:id,actor:c.actor,instance:c.instance,stamp:s.sceneStamp,clock:s.clock,
    ...data,attempts:[]};
  roll(s,row,die,scene);
}
function verify(s,e){
  sync(s,e);
  const r=s.travelPending;
  check(r?.spell===id&&r.instance===e.instance&&r.actor===e.actor&&r.clock===s.clock&&
    e.stamp===r.stamp&&e.reviewed===true&&r.attempts.length===e.attempt&&!s.review&&!s.interrupt&&
    !s.pending&&!s.focusSave&&!s.pendingContacts&&!s.pendingFall&&!s.turn.prompt&&
    equal(choice(s.teleportRoutes,r.route),r.authorization));
  unchanged(s,r.from);
  return r;
}
function reroll(s,e,draw,scene){
  const r=verify(s,e);
  check(e.kind==='reroll'&&r.attempts.at(-1).result==='mishap'&&scene?.revision===s.revision);
  const out=structuredClone(s),rolls=[];
  roll(out,out.travelPending,series(rolls,draw),scene);
  out.travelPending.attempts.at(-1).rolls=rolls;
  out.revision++;return out;
}
function land(s,e){
  const r=verify(s,e),last=r.attempts.at(-1),to=destination(s,e.to);
  check(e.kind==='arrival'&&e.approved===true&&e.contactFree===true&&to.plane===r.plane&&
    e.route===r.route&&last.result===e.result&&e.projectionVerified===true);
  if(last.result==='target')check(r.goal.place===to.place&&key(r.goal.position)===key(to.position));
  else if(last.result==='off')check(e.direction===last.direction&&e.feetTimes100===last.feetTimes100);
  else check(last.result==='similar'&&e.similarityApproved===true);
  const out=structuredClone(s);
  const arrived=arrive(out,r.from,to,e.positions);
  out.lastJourney={spell:id,instance:r.instance,attempts:out.travelPending.attempts,arrived};
  delete out.travelPending;out.revision++;return out;
}
module.exports=Object.freeze({...ceremony({id,level,casting:[1,'action'],range:['point','feet',10],
  target:{kind:'either',range:10,sight:true,min:1,max:9},components:'V',inspect,apply}),outcome,reroll,land});

