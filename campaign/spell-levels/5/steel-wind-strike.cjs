'use strict';
// XGE p. 166. Make the ordered melee spell attacks first. The optional
// arrival may be beside a missed target. It cannot create another attack.
const {action}=require('./destructive-wave.cjs');
const {check,named,World}=require('../../dm-spell-instant.cjs');
const Attacks=require('../../spell-engine/attacks.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const {measured,empty,placeAll}=require('../../spell-world/relocation.cjs');
const {occupies}=require('../4/guardian-of-faith.cjs');
const id='steel-wind-strike',target={kind:'creature',range:30,sight:true,max:5};
const material=Object.freeze({id:'melee-weapon',minCopper:10});
function measure(s,q,scene){
  const proof=named(s,q),place=s.units[q.actor].place;
  check(proof.kind==='strike'&&proof.place===place&&proof.attackVisibilityReviewed===true&&
    !s.steelWind&&q.targets.every(k=>s.units[k]?.place===place));
  const frame=World.bind(scene,q.actor,target,q.targets);
  Attacks.validate(s,q,frame.result);
  // Vanishing does not silently manufacture an attack modifier. Use only
  // the host's reviewed observer pairs and seal them through confirmation.
  return {place,positions:frame.positions,selection:frame.result,
    modifiers:q.targets.map(k=>s.attackModifiers?.[q.actor]?.[k]??null)};
}
function apply(s,c,result,draw){
  const hit={type:'force',count:6,sides:10};
  const events=Attacks.apply(s,s.last.choice,{attack:result.attack,hit},result.detail.selection,draw);
  s.steelWind={instance:c.instance,actor:c.actor,rank:c.rank,place:result.detail.place,stamp:result.stamp,
    targets:events.filter(e=>e.attack).map(e=>e.id)};
  return events;
}
// The field/encounter host must suspend ordinary actions while this choice
// is pending. A destination is a new reviewed private offer after the roll.
function arrive(s,scene,event){
  const pending=s.steelWind,{actor,revision,instance,kind}=event;
  check(pending&&revision===s.revision&&pending.instance===instance&&pending.actor===actor&&
    instance===revision&&s.turn.active===actor&&s.sceneStamp===pending.stamp&&
    !s.interrupt&&!s.review&&!s.pending&&s.last.local?.instance===instance&&s.last.local.id===id);
  const next=structuredClone(s),place=pending.place;
  if(kind==='teleport'){
    const proof=named(s,{id,actor,rank:pending.rank,revision,decision:event.decision});
    const point=proof.position,u=s.units[actor],anchor=s.units[proof.beside];
    check(proof.kind==='destination'&&proof.place===place&&proof.arrivalReviewed===true&&
      proof.landAllowed===true&&u.place===place&&pending.targets.includes(proof.beside)&&anchor?.place===place&&
      distance(point,anchor.position)===5&&scene.knownPoint(actor,point)&&
      scene.cells.some(p=>key(p)===key(point))&&scene.ray(u.position,point)?.visible===true);
    measured(s,place,point);
    check(empty(s,place,point)&&!occupies(s,place,point));
    next.units=placeAll(s,place,[{id:actor,position:point}]).units;
  }else check(kind==='stay'&&!Object.hasOwn(event,'decision'));
  delete next.steelWind;
  next.last.local.arrival=kind;next.revision++;
  return next;
}
module.exports=Object.freeze({...action({id,level:5,components:'SM',range:['point','feet',30],
  material,heldOnly:true,target,measure,apply}),material,arrive});
