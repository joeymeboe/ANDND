'use strict';
// PHB 254, XGE 157. Jump changes reach only. Gust is an instantaneous
// displacement or a reviewed harmless cue, never collision damage.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,subject}=require('../../spell-rulings/host.cjs');
const {text}=require('../../spell-rulings/knowledge.cjs');
const {instant}=require('../../spell-rulings/instant.cjs');
const {handler,effect}=require('../../spell-rulings/routes.cjs');
const {active,traits,inTime}=require('../../spell-engine/conditions.cjs');
const {save}=require('../../dm-spell-containment.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const {laneReady,force}=require('../../spell-rulings/bursts.cjs');
const {point,same,has}=require('../../spell-world/surfaces.cjs');
const {graph,distance}=require('../../spell-world/geometry.cjs');
const {restricted}=require('../../spell-world/space.cjs');
const {physical}=require('../../spell-levels/2/immovable-object.cjs');
const {projection}=require('../../spell-levels/2/enlarge-reduce.cjs');
const {selection,current}=require('./world-scene.cjs');
const int=Number.isSafeInteger;
const definitions=Object.freeze([
  Object.freeze({id:'gust',level:0,template:'air-push',source:'xge',page:157,range:30,
    components:'VS',creatureFeet:5,objectFeet:10,maxLb:5}),
  Object.freeze({id:'jump',level:1,template:'jump-reach',source:'phb',page:254,seconds:60,
    components:'VSM',material:'grasshopper-hind-leg',factor:3})
]);

function jump(d,lookup){
  return handler({id:d.id,level:d.level,casting:[[1,'action']],range:['point','touch',null],
    material:{id:d.material},duration:['timed','minute',1],seconds:d.seconds,
    inspect({s,q,scene,o}){
      check(q.targets.length===1&&o.complete===true&&o.touch===true);
      const [k]=q.targets;
      const b=selection(s,q.actor,scene,{kind:'creature',range:5,sight:false},[k]);
      const target=subject(s,k);
      check(target.kind!=='object'&&target.hp>0&&!target.dead);
      return {k,positions:b.positions};
    },
    apply(n,input,{k},c){effect(n,c,k,d.seconds,{jumpFactor:d.factor})}
  },lookup);
}
// The caller owns effective Strength and the measured approach. Round down
// once after applying the standing-jump half and the nonstacking multiplier.
function jumpReach(s,k,strength,runUp=0){
  subject(s,k);
  check(int(strength)&&strength>=1&&strength<=30&&int(runUp)&&runUp>=0);
  const factor=active(s,k,'jump')?3:1;
  const scale=factor/(runUp>=10?1:2);
  return {long:Math.floor(strength*scale),high:Math.floor(Math.max(0,3+Math.floor((strength-10)/2))*scale)};
}
// A host may ask whether the gap and the center-to-center movement fit.
// The answer never claims the destination is safe, or moves a token.
function fitsGap(s,k,{strength,runUp=0,span,feet}){
  const u=subject(s,k);
  check(int(span)&&span>0&&int(feet)&&feet>=span&&int(u.remaining));
  return traits(s,k).canMove&&u.remaining>=feet&&jumpReach(s,k,strength,runUp).long>=span;
}
function gear(s,k){
  const u=subject(s,k),ids=[];
  for(const [id,t] of Object.entries(s.units)){
    if(t.kind!=='object')continue;
    const owners=[t.heldBy,t.wornBy,t.carriedBy].filter(Boolean);
    if(!owners.includes(k))continue;
    check(new Set(owners).size===1&&t.place===u.place&&t.occupies===false&&same(t.position,u.position));
    ids.push(id);
  }
  return ids;
}
function move(s,m){
  const result=force(s,{moves:[m]},[{id:m.id,test:{passes:false}}]);
  const to=s.units[m.id].position;
  for(const k of m.gear)s.units[k].position={...to};
  return {to:point(to),changed:result.length>0&&!same(m.from,to)};
}
function inspect(d,s,q,scene,a){
  const u=current(s,q.actor,scene);
  check(q.rank===0&&a.complete===true);
  if(a.mode==='sensory'){
    check(!q.targets.length&&a.harmless===true&&a.sensoryReviewed===true&&
      ['sound','touch','look'].includes(a.channel));
    const at=point(a.at);
    selection(s,q.actor,scene,{kind:'point',range:d.range,sight:true},[],at);
    return {cue:text(a.cue),channel:a.channel,at};
  }
  const object=a.mode==='push-object';
  check((object||a.mode==='push-creature')&&q.targets.length===1&&q.targets[0]!==q.actor&&
    a.pathsReviewed===true&&a.contactFree===true&&Array.isArray(a.path)&&
    a.path.length*5<=(object?d.objectFeet:d.creatureFeet)&&int(s.turnNo)&&!s.travelPending&&!s.focusSave);
  const [id]=q.targets,t=subject(s,id);
  const from=point(t.position),origin=point(u.position),feet=distance(from,origin);
  const b=selection(s,q.actor,scene,{kind:object?'object':'creature',range:d.range,sight:true},[id]);
  check(scene.knownPoint(q.actor,from)&&feet>0&&origin.z===from.z&&(t.width??1)===1&&
    (t.kind==='object')===object&&t.place===a.place);
  let weight=null,auras=null;
  if(object){
    physical(s,id,a.objectInstance,Number.MAX_SAFE_INTEGER);
    weight=projection(s,id)?.weightLb??t.weightLb;
    check(Number.isFinite(weight)&&weight>=0&&weight<=d.maxLb&&t.secured===false&&
      !t.airborne&&!active(s,id,'immovable-object'));
  }else{
    check(['medium','small','tiny'].includes(t.size)&&t.hp>0&&int(t.saves?.str));
    if(Saves.hasAuras(s))auras=Saves.measure(s,{save:{ability:'str',half:false}},b.result,scene);
  }
  laneReady(s,a);
  const path=a.path.map(point),map=graph(restricted(s,a.place));
  let last=from;
  for(const p of path){
    check(p.z===from.z&&distance(last,p)===5&&map.edge(last,p)?.feet===5&&
      distance(origin,p)===distance(origin,last)+5&&
      ['q','r'].every(axis=>(p[axis]-last[axis])*feet===(from[axis]-origin[axis])*5));
    last=p;
  }
  // A push may not bypass an entry decision, tether, or terrain event.
  check(!s.effects.some(r=>!r.suppressed&&inTime(s,r)&&(
    r.spell==='alarm'&&r.place===t.place&&path.some(p=>has(r.cells,p))||
    r.caster===id&&['mage-hand','tensers-floating-disk'].includes(r.spell))));
  const motion={id,object,from,path,gear:gear(s,id)};
  const arrival=move(structuredClone(s),motion);
  return {motion,arrival,weight,auras,turn:s.turnNo};
}
function apply(s,c,plan,dc,draw,scene){
  if(plan.cue){
    const sensory={at:plan.at,[plan.channel]:plan.cue};
    s.last.events=[{instance:c.instance,place:scene.id,instant:true,mode:'sensory',...sensory}];
    return {sensory};
  }
  const {motion:m,arrival}=plan;
  const report={id:m.id,feet:0};
  if(!m.object){
    report.save=save(s,scene,m.id,'str',dc,0,draw);
    if(report.save.passes)return report;
  }
  const moved=move(s,m);
  check(equal(moved,arrival));
  report.feet=distance(m.from,moved.to);
  return report;
}
function build(d,lookup){
  if(d.id==='jump')return jump(d,lookup);
  check(d.id==='gust');
  const h=instant({...d,save:true,inspect:(...args)=>inspect(d,...args),apply},lookup);
  return Object.freeze({...h,spec(book){
    check(book.source===d.source&&book.page===d.page&&equal(book.saves,['strength']));
    return h.spec(book);
  }});
}
module.exports={definitions,build,jumpReach,fitsGap};
