'use strict';
// Isolated same-action survey. The tactical grid owns every normal floor
// point, observer, ray and movement edge. Nothing here creates a step.
const {isDeepStrictEqual:eq}=require('node:util');
const {createHash}=require('node:crypto');
const {key,graph,distance}=require('../../spell-world/geometry.cjs');
const {valid,check}=require('../../spell-rulings/host.cjs');
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const ids=new Map([['levitate',2],['wall-of-stone',5],['bones-of-the-earth',6],
  ['fire-storm',7],['reverse-gravity',7],['plane-shift',7]]);
const has=id=>ids.has(id);
function permit(id,mode){
  check(has(id)&&(mode==='board'||id==='plane-shift'&&mode==='room'));
  return {[mode]:[ids.get(id),7]};
}
const set=ps=>new Set(ps.map(key));
const point=p=>p&&[p.q,p.r,p.z].every(Number.isSafeInteger);
function review(s,policy,read){
  const {actor:k,id,rank,context}=policy,site=s.places[s.units[k].place];
  const w=structuredClone(read(structuredClone(s),k,id,rank));
  check(w?.reviewed===true&&w.complete===true&&w.contactFree===true&&w.actor===k&&
    w.place===s.units[k].place&&w.stamp===s.sceneStamp&&w.revision===s.revision&&
    w.spell===id&&w.rank===rank&&w.context===context&&s.context===context&&
    w.turn===s.turnNo&&w.clock===s.clock&&s.turn.active===k&&site.authorized===true&&
    eq(w.positions,Object.fromEntries(Object.entries(s.units).map(([t,u])=>[t,u.position])))&&
    eq(w.cells,site.cells)&&eq(w.links,site.links)&&w.cells.every(point)&&
    (!s.encounter||s.encounter.instant?.survey===hash(w)));
  return w;
}
function pin(s,policy,read,v){
  const w=review(s,policy,read);
  expand(s,policy,w,v);
  return hash(w);
}
function receiver(s,w){
  const k=w.actor,j=k==='hero'?'ally':'hero',r=w.receiver;
  check(valid(r?.owner)&&valid(r.route)&&valid(r.receipt)&&r.reviewed===true&&r.closedSource===true&&
    r.contactFree===true&&r.arrivalApproved===true&&r.stamp!==s.sceneStamp&&valid(r.stamp)&&
    Number.isSafeInteger(r.revision)&&r.revision>=0&&eq(r.seats,[k,j]));
  const d=s.planeRoutes?.[k]?.[r.route],dest=s.places[r.place];
  check(d?.kind==='general'&&d.approved===true&&d.place===r.place&&d.place!==w.place&&
    d.plane===r.plane&&d.inOrNear===true&&dest?.authorized===true&&dest.plane===r.plane&&
    dest.landingComplete===true&&eq(dest.landingOrder,r.positions)&&eq(d.positions,r.positions)&&
    eq(r.cells,dest.cells)&&eq(r.links,dest.links)&&r.positions.length===2&&set(r.positions).size===2&&
    r.seats.every(t=>s.units[t].plane===s.places[w.place].plane&&s.units[t].willing&&s.units[t].canLinkHands)&&
    !Object.values(s.units).some(u=>u.place===d.place));
  const map=graph(dest);
  for(const p of r.positions)check(point(p)&&eq(map.position(p),p));
  return r;
}
function expand(s,policy,w,v){
  const ground=set(v.cells),site=set(w.cells),k=w.actor,id=w.spell;
  check(v.revision===s.revision&&v.id===w.place&&v.cells.every(p=>site.has(key(p)))&&
    site.size===w.cells.length&&Object.values(s.units).every(u=>ground.has(key(u.position))));
  const extra=w.cells.filter(p=>!ground.has(key(p)));
  if(id==='plane-shift'){
    check(!extra.length);receiver(s,w);return v;
  }
  check(policy.context==='board'&&v.cells.every(p=>p.z===0)&&w.unitsFeet===5);
  const links=graph(s.places[w.place]);
  if(id==='wall-of-stone'){
    // A joined, surveyed straight run outside the renderer tile. Require
    // one explicit cardinal crossing per half-panel. Never extend sight.
    const cuts=w.cuts;
    check(w.stone===true&&w.seamsReviewed===true&&cuts.length===20&&w.height===20&&
      eq(cuts[0][0],w.origin)&&w.axis==='r'&&w.origin.z===0&&v.knownPoint(k,w.origin));
    const covered=new Set();
    for(const [i,[p,q]] of cuts.entries()){
      check(eq(p,{...w.origin,q:w.origin.q+i})&&eq(q,{...p,r:p.r+1})&&
        links.edge(p,q)&&links.edge(q,p)&&distance(s.units[k].position,q)<=120);
      covered.add(key(p));covered.add(key(q));
    }
    check(extra.every(p=>covered.has(key(p)))&&
      w.links.every(e=>!e.walk||ground.has(key(e.from))&&ground.has(key(e.to))));
    return {...v,cells:w.cells};
  }
  const columns=new Map(),over=set(extra),observed=new Set(),rays=new Map();
  check(extra.length>0&&extra.length<=20&&Array.isArray(w.columns)&&w.columns.length<=10&&
    w.links.every(e=>!e.walk||ground.has(key(e.from))&&ground.has(key(e.to))));
  for(const c of w.columns){
    const {floor,top}=c;
    check(ground.has(key(floor))&&v.knownPoint(k,floor)&&c.clear===true&&c.seen===true&&
      floor.q===top.q&&floor.r===top.r&&floor.z===0&&top.z>0&&top.z<=20&&
      over.has(key(top))&&!columns.has(key(floor))&&c.feet===top.z*5);
    columns.set(key(floor),c);
    for(const p of extra)if(p.q===floor.q&&p.r===floor.r&&p.z>0&&p.z<=top.z)observed.add(key(p));
  }
  check(observed.size===over.size);
  if(id==='levitate'){
    const p=s.units[k].position,t=columns.get(key(p))?.top;
    check(t?.z===2&&columns.size===1&&extra.length===2);
    for(let z=0;z<2;z++){
      const l=links.edge({...p,z},{...p,z:z+1});check(l?.spread&&!l.walk);
    }
  }else if(id==='bones-of-the-earth'){
    check(columns.size===1&&extra.length===1&&extra[0].z===2&&w.stone===true);
  }else if(id==='reverse-gravity'){
    check(columns.size===3&&extra.length===3&&Object.values(s.units).every(u=>
      columns.get(key(u.position))?.top.z===20));
  }else{
    check(id==='fire-storm'&&columns.size===8&&extra.length===8&&w.rays.length===8);
    for(const l of w.rays){
      check(eq(l.from,w.origin)&&ground.has(key(l.from))&&l.to.z===1&&over.has(key(l.to))&&
        l.clear===true&&l.visible===true&&l.cover===0&&!rays.has(key(l.to))&&
        v.ray(l.from,{...l.to,z:0})?.clear===true);
      rays.set(key(l.to),l);
    }
  }
  return {...v,cells:w.cells,
    knownPoint:(a,p)=>v.knownPoint(a,p)||(a===k&&observed.has(key(p))),
    ray:(from,to,subject)=>{
      if(ground.has(key(from))&&ground.has(key(to)))return v.ray(from,to,subject);
      const row=rays.get(key(to));
      if(subject==null&&row&&eq(from,row.from))return {clear:true,visible:true,cover:0};
      return undefined;
    }};
}
function frame(s,options,v){
  const w=review(s,options.measuredInstant,options.surveyFor);
  return expand(s,options.measuredInstant,w,v);
}
function approval(s,policy,read,a){
  const w=review(s,policy,read);
  if(!eq(w.record,a))return false;
  switch(a.spell){
    case 'wall-of-stone':return eq(w.origin,a.origin)&&w.axis===a.axis&&a.width===10&&a.thickness===3&&
      eq(a.enclosed,[])&&eq(a.pushes,[]);
    case 'bones-of-the-earth':return a.pillars.length===1&&eq(a.pillars[0].point,w.columns[0].floor)&&
      a.pillars[0].height===10&&a.pillars[0].clearance===10&&!Object.values(s.units).some(u=>eq(u.position,a.pillars[0].point));
    case 'fire-storm':return eq(w.origin,a.origin)&&a.cubes.length===2;
    case 'levitate':return a.target===w.actor&&eq(a.subjects,[w.actor])&&a.rise===10;
    case 'reverse-gravity':return a.columns.length===3&&a.columns.every(x=>x.mode==='free'&&x.ceiling===false);
    case 'plane-shift':return a.destination===w.receiver.route&&a.authorized===true&&a.handsLinked===true&&
      eq(a.ring,w.receiver.seats)&&eq(a.subjects,a.ring.slice(1));
    default:return false;
  }
}
function wrap(h,policy,read){
  const opts={measuredInstant:policy,surveyFor:read};
  return Object.freeze({...h,bind(s,q,v,...rest){return h.bind(s,q,frame(s,opts,v),...rest)},
    finish(s,n,v,...rest){return h.finish(s,n,frame(s,opts,v),...rest)}});
}
module.exports={has,permit,pin,approval,wrap,frame,receiver,review};
// Keep the source and destination separate. The old battle has no more
// legal commands. Never put the receiving coordinates on its active grid.
function receive(s,n,f,options){
  const {actor:k,rank}=options.measuredInstant;
  const w=review(s,options.measuredInstant,options.surveyFor),r=receiver(s,w);
  check(rank===7&&n.last.local.id==='plane-shift'&&n.last.local.instance===n.revision&&
    typeof n.last.local.moved==='boolean'&&eq(s.places,n.places));
  if(!n.last.local.moved){check(eq(n.units,s.units));return null}
  const moved=structuredClone(n.units);
  for(const t of Object.keys(s.units)){
    const i=r.seats.indexOf(t),u=s.units[t];
    if(i<0){check(eq(u,n.units[t]));continue}
    check(eq(n.units[t],{...u,place:r.place,position:r.positions[i]}));
    moved[t].plane=r.plane;
  }
  const before=f.source;
  f.instant.done=true;
  f.instant.transfer={source:before,receiver:structuredClone(r),sourceRevision:s.revision,
    slots:require('../../spell-world/encounter.cjs').slots(n,k)};
  f.revision=n.revision;f.actions=n.turn.actions;
  f.slots=f.instant.transfer.slots.slice();
  return {...n,units:moved,encounter:f};
}
function held(s){
  const f=s.encounter,b=f.instant,t=b.transfer,r=t.receiver,k=f.actor;
  check(b.done&&b.policy.id==='plane-shift'&&s.last.local.moved===true&&t.source===f.source&&
    t.sourceRevision+1===s.revision&&s.revision===f.revision&&f.actions===0&&s.turn.actions===0&&
    eq(t.slots,f.slots)&&eq(t.slots,require('../../spell-world/encounter.cjs').slots(s,k))&&
    r.seats.every((x,i)=>s.units[x].place===r.place&&s.units[x].plane===r.plane&&eq(s.units[x].position,r.positions[i])));
  return {actor:k,held:true};
}
Object.assign(module.exports,{receive,held});
