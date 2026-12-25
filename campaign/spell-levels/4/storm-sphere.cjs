'use strict';
// XGE p. 166. One fixed origin on the concentration link. The host supplies
// the current rays, an authorized turn end or a separate bonus-action choice.
const {action}=require('../5/destructive-wave.cjs');
const {ledger}=require('../shared/bonus.cjs');
const {check,named,World,Conditions}=require('../../dm-spell-instant.cjs');
const {sync,subject}=require('../../spell-rulings/host.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const {area}=require('../../spell-world/movement.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const Attacks=require('../../spell-engine/attacks.cjs');
const Links=require('../../spell-engine/links.cjs');
const id='storm-sphere',level=4;
const aim={kind:'point',range:150,sight:false,area:{shape:'sphere',size:20}};
const wind=(rank,dc)=>({dc,save:{ability:'str',half:false},
  damage:{type:'bludgeoning',count:rank-2,sides:6}});
function active(s,instance){
  return s.effects.find(e=>e.spell===id&&e.instance===instance&&!e.suppressed&&Conditions.inTime(s,e));
}
function frame(s,scene,place,point){
  check(scene.revision===s.revision&&scene.id===place&&typeof place==='string'&&place&&
    scene.cells.some(p=>key(point)===key(p)));
}
function creature(s,scene,place,who){
  const u=subject(s,who),row=scene.entities.find(x=>x.id===who);
  check(row?.kind==='creature'&&u.kind!=='object'&&u.place===place&&(u.width??1)===1&&
    key(row.position)===key(u.position));
  frame(s,scene,place,u.position);
  return u;
}
function measure(s,q,scene,target,dc){
  const proof=named(s,q),place=subject(s,q.actor).place;
  check(!q.targets.length&&Number.isSafeInteger(s.turnNo)&&s.turnNo>=0);
  creature(s,scene,place,q.actor);
  const b=World.bind(scene,q.actor,aim,[],proof.origin);
  // Do not guess precedence where another caster's storm overlaps this one.
  check(!s.effects.some(e=>e.spell===id&&e.place===place&&e.caster!==q.actor&&
    Conditions.inTime(s,e)&&distance(e.origin,b.point)<=40));
  const selection={ids:[],cover:[]};
  for(const [i,k] of b.result.ids.entries()){
    if(creature(s,scene,place,k).dead)continue;
    selection.ids.push(k);selection.cover.push(b.result.cover[i]);
  }
  const effect=wind(q.rank,dc);
  Saves.validate(s,q,effect,selection);
  return {place,origin:b.point,positions:b.positions,cells:b.result.cells,selection,
    auras:Saves.hasAuras(s)?Saves.measure(s,effect,selection,scene):null};
}
function apply(s,c,result,draw,link,scene){
  const {place,origin,selection}=result.detail;
  Object.assign(link,{place,origin,dc:result.dc,attack:result.attack});
  if(!selection.ids.length)return [];
  // Resolve one simultaneous packet against the measured prepayment frame.
  const staged={...s,revision:s.revision-1};
  const events=Saves.apply(staged,s.last.choice,wind(c.rank,link.dc),selection,draw,scene);
  Object.assign(s,staged,{revision:c.instance});
  return events;
}
// Project the mask only while the source exists. The host supplies it for a
// movement step and discards the projection, including on a loss of focus.
function terrain(s,scene,instance){
  const src=active(s,instance);
  if(!src)return null;
  frame(s,scene,src.place,src.origin);
  const cells=scene.cells.filter(p=>{
    if(distance(src.origin,p)>20)return false;
    const ray=scene.ray(src.origin,p);
    check(typeof ray?.clear==='boolean');return ray.clear;
  });
  return {...area(cells,{difficult:true}),place:src.place,source:{spell:id,caster:src.caster,instance}};
}
// Disadvantage applies to listening within 30 feet of the sphere's edge.
function listening(s,scene,instance,who){
  const src=active(s,instance);
  if(!src||subject(s,who).place!==src.place)return false;
  const u=creature(s,scene,src.place,who);
  return terrain(s,scene,instance).cells.some(p=>distance(p,u.position)<=30);
}
function source(s,e,scene,kind){
  sync(s,e);
  const src=active(s,e.instance);
  check(src&&e.reviewed===true&&e.kind===kind&&e.actor===s.turn.active&&
    Number.isSafeInteger(e.turn)&&e.turn===s.turnNo&&!s.turn.prompt&&!s.pending&&!s.interrupt&&
    !s.review&&!s.pendingFall&&!s.pendingContacts&&!s.focusSave);
  frame(s,scene,src.place,src.origin);
  return src;
}
function line(s,scene,src,who,limit){
  const u=creature(s,scene,src.place,who);
  if(u.dead||distance(src.origin,u.position)>limit)return null;
  const ray=scene.ray(src.origin,u.position,who);
  check(typeof ray?.clear==='boolean'&&(!ray.clear||[0,2,5].includes(ray.cover)));
  return ray.clear?ray:null;
}
function endTurn(s,e,scene,draw){
  const src=source(s,e,scene,'end-turn');
  check(e.turn>(src.lastEnd??-1));
  const ray=line(s,scene,src,e.actor,20);
  const next=structuredClone(s),{die,rolls}=ledger(draw);
  active(next,e.instance).lastEnd=e.turn;
  const events=[];
  if(ray){
    const selection={ids:[e.actor],cover:[ray.cover]},effect=wind(src.rank,src.dc);
    const q={id,rank:src.rank,actor:src.caster};
    Saves.validate(s,q,effect,selection);
    events.push(...Saves.apply(next,q,effect,selection,die,scene));
  }
  next.lastStorm={kind:e.kind,actor:e.actor,turn:e.turn,instance:e.instance,events,rolls};
  next.revision++;
  return Links.reconcile(s,next);
}
function bolt(s,e,scene,draw){
  const src=source(s,e,scene,'bolt');
  check(e.actor===src.caster&&s.turn.bonus===true&&Conditions.traits(s,e.actor).canAct&&
    e.turn>(src.lastBolt??-1)&&scene.known(e.actor,e.target));
  creature(s,scene,src.place,e.actor);
  const ray=line(s,scene,src,e.target,60);
  check(ray);
  const result={ids:[e.target],cover:[ray.cover]},q={id,actor:e.actor,rank:src.rank};
  Attacks.validate(s,q,result);
  const inside=distance(src.origin,s.units[e.target].position)<=20;
  const effect={attack:src.attack,hit:{type:'lightning',count:src.rank,sides:6}};
  const next=structuredClone(s),{die,rolls}=ledger(draw);
  // Using an existing effect spends a bonus action without casting again.
  next.turn.bonus=false;active(next,e.instance).lastBolt=e.turn;
  const events=Attacks.apply(next,q,effect,result,die,scene,inside);
  next.lastStorm={kind:e.kind,actor:e.actor,turn:e.turn,instance:e.instance,events,rolls};
  next.revision++;
  return Links.reconcile(s,next);
}
module.exports=Object.freeze({...action({id,level,components:'VS',range:['point','feet',150],
  duration:['timed','minute',1],seconds:60,focus:true,target:{kind:'local'},measure,apply}),
  terrain,listening,endTurn,bolt});
