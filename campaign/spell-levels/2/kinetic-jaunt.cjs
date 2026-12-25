'use strict';
// SCC 37. Only a willing walk may use an occupied creature square.
// Keep an exact return anchor even across consecutive occupied cells.
const {ceremony,check,Conditions,subject}=require('../../dm-spell-ceremony.cjs');
const {sync}=require('../../spell-rulings/host.cjs');
const {effect}=require('../../spell-rulings/routes.cjs');
const {placeAll,empty,measured}=require('../../spell-world/relocation.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const {dice,series}=require('../../dm-spell-instant.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const id='kinetic-jaunt',level=2;
function inspect(s,q,o){
  check(o.kind==='self'&&s.turn.active===q.actor&&!q.targets.length&&!s.jauntPassage&&!s.travelPending);
  return {actor:q.actor};
}
function apply(s,c){effect(s,c,c.actor,60,{concentration:true})}
function active(s,k){
  return s.effects.find(e=>e.spell===id&&e.caster===k&&e.target===k&&e.concentration&&
    !e.suppressed&&Conditions.inTime(s,e));
}
function mobility(s,k){
  const live=!!active(s,k);
  return {extra:live?10:0,preventsOpportunity:live};
}
function record(s,k,from,to,occupied){
  const u=subject(s,k),link=active(s,k),prior=s.jauntPassage;
  check(link&&s.turn.active===k&&Conditions.traits(s,k).canMove&&Number.isSafeInteger(s.turnNo)&&
    (u.width??1)===1&&u.kind!=='object'&&!s.travelPending&&!s.focusSave&&!s.turn.prompt);
  if(prior)check(prior.actor===k&&prior.place===u.place&&prior.turn===s.turnNo&&prior.stamp===s.sceneStamp&&
    prior.instance===link.instance&&key(prior.at)===key(from));
  if(!occupied){delete s.jauntPassage;return}
  const here=Object.values(s.units).filter(t=>t!==u&&!t.dead&&t.place===u.place&&t.occupies!==false&&
    key(t.position)===key(to));
  check(here.length===1&&here[0].kind!=='object'&&(here[0].width??1)===1&&here[0].hp>0);
  if(!prior)check(!Object.values(s.units).some(t=>t!==u&&!t.dead&&t.place===u.place&&
    t.occupies!==false&&key(t.position)===key(from)));
  s.jauntPassage={actor:k,turn:s.turnNo,stamp:s.sceneStamp,instance:link.instance,place:u.place,
    anchor:{...(prior?.anchor??from)},at:{...to}};
}
function end(s,e,draw,scene){
  sync(s,e);
  const a=s.jauntPassage,k=e.actor,u=subject(s,k);
  check(a&&a.actor===k&&a.turn===s.turnNo&&a.stamp===e.stamp&&a.place===u.place&&key(a.at)===key(u.position)&&
    e.turn===a.turn&&s.turn.active===k&&e.instance===a.instance&&active(s,k)?.instance===a.instance&&
    e.kind==='end'&&e.reviewed===true&&e.contactFree===true&&e.endConfirmed===true&&
    !s.pending&&!s.interrupt&&!s.turn.prompt&&!s.review&&!s.pendingFall&&!s.pendingContacts&&!s.focusSave&&!s.travelPending);
  const other=Object.values(s.units).filter(t=>t!==u&&!t.dead&&t.place===u.place&&t.occupies!==false&&
    key(t.position)===key(u.position));
  check(other.length<=1&&!other.some(t=>t.kind==='object'));
  const out=structuredClone(s),rolls=[];
  delete out.jauntPassage;
  if(other.length){
    const at=measured(s,a.place,a.anchor);
    check(empty(s,a.place,at));
    out.units=placeAll(s,a.place,[{id:k,position:at}]).units;
    const die=series(rolls,draw),event={id:k,instance:a.instance,rolls};
    const frame=scene?.(out,k);
    if(frame)check(frame.revision===out.revision&&frame.id===a.place);
    damage(out,event,{type:'force',...dice(die,8,1)},{magical:true,auraScene:frame},die);
    out.lastJaunt=event;
  }
  out.revision++;
  return require('../../spell-engine/links.cjs').reconcile(s,out);
}
module.exports=Object.freeze({...ceremony({id,level,casting:[1,'bonus'],range:['point','self',null],
  target:{kind:'self',range:0},duration:['timed','minute',1],focus:true,seconds:60,components:'S',inspect,apply}),
  active,mobility,record,end});

