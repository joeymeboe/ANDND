'use strict';
// XGE 161. Reaching, crushing and moving are distinct actions. The
// hand can remain in place after a creature escapes or resists the grab.
const {agent,check,frame,unit,place,Conditions,distance,key,ray,integer,Roll,Attacks}=require('../../dm-spell-agents.cjs');
const Circle=require('../5/circle-of-power.cjs');
const {reviewed}=require('../../spell-rulings/influence.cjs');
const {ledger}=require('../shared/bonus.cjs');
const Support=require('../../spell-support.cjs');
const Focus=require('../../spell-focus.cjs');
const Links=require('../../spell-engine/links.cjs');
const id='maximilians-earthen-grasp',level=2;
function ground(s,scene,caster,a,map){
  check(a.ground===true&&!Conditions.traits(s,caster).blinded);
  return place(s,{actor:caster},scene,a,map,30);
}
function reach(s,scene,r,k){
  const u=unit(s,scene,r.place,k),from=s.units[r.caster].position;
  check(u.kind!=='object'&&integer(u.saves?.str)&&distance(r.origin,u.position)<=5&&
    scene.known(r.caster,k)===true&&!Conditions.traits(s,r.caster).blinded&&
    ray(scene,from,u.position,k).visible===true);
  ray(scene,r.origin,u.position,k);
  return k;
}
function measure(s,q,scene,a,map){
  check(q.targets.length===1&&q.targets[0]===a.target);
  const origin=ground(s,scene,q.actor,a,map);
  return {origin,k:reach(s,scene,{origin,caster:q.actor,place:a.place},a.target)};
}
function grab(s,scene,r,k,die,crush=false){
  const event={id:k,...Circle.save(s,scene,k,{key:'str',dc:r.dc,cover:0,magical:true,
    half:crush,causes:crush?[]:['restrained']},die)},test=event.save;
  if(event.negated||!crush&&test.passes)return event;
  const part={type:'bludgeoning',...Roll.dice(die,6,2)};
  Attacks.damage(s,event,part,{magical:true,savedHalf:test.passes,auraScene:scene},die);
  if(!crush&&!s.units[k].dead&&Focus.current(s,r.caster)?.instance===r.instance&&
    !Conditions.immunities(s,k).has('restrained')&&!Conditions.prevents(s,k,'restrained',true)){
    const conditionId=id+'-'+r.instance+'-'+k;
    s.effects.push({spell:id,caster:r.caster,rank:r.rank,instance:r.instance,concentration:true,
      target:k,condition:'restrained',conditionId,start:s.clock,until:r.until});
    check(Conditions.unique(s,k,conditionId));
    event.conditionId=conditionId;
  }
  return event;
}
function apply(s,scene,r,d,die){
  Object.assign(r,{anchor:true,origin:d.origin});s.effects.push(r);
  return [grab(s,scene,r,d.k,die)];
}
function act(s,e,scene,draw){
  reviewed(s,e);
  const map=frame(s,scene,e.place),actor=unit(s,scene,e.place,e.actor);
  const same=t=>t.spell===id&&t.caster===e.caster&&t.instance===e.instance;
  const out=structuredClone(s),r=out.effects.find(t=>same(t)&&t.anchor);
  const held=out.effects.find(t=>same(t)&&t.condition==='restrained');
  check(r&&r.place===e.place&&!r.suppressed&&Conditions.inTime(s,r)&&key(r.origin)===key(e.from)&&
    Focus.current(s,r.caster)?.instance===r.instance&&!s.focusSave&&e.contactFree===true&&
    e.actor===s.turn.active&&s.turn.actions>0&&e.turn===s.turnNo&&Conditions.traits(s,e.actor).canAct);
  const {die,rolls}=ledger(draw);
  const release=()=>{if(held)out.effects.splice(out.effects.indexOf(held),1)};
  out.turn.actions--;
  let event;
  if(e.kind==='escape'||e.kind==='crush'){
    check(held&&held.target===e.target&&Conditions.list(s,e.target).some(c=>c.id===held.conditionId)&&
      distance(r.origin,unit(s,scene,e.place,e.target).position)<=5);
    if(e.kind==='escape'){
      check(e.actor===e.target&&integer(actor.mods?.str));
      const test=Support.abilityCheck(out,e.actor,{ability:'str',mod:actor.mods.str,dc:r.dc,
        guidance:e.guidance,fearInSight:e.fearInSight},die);
      if(test.passes)release();
      event={id:e.actor,test};
    }else{
      check(e.actor===r.caster);
      event=grab(out,scene,r,e.target,die,true);
    }
  }else{
    check(e.actor===r.caster);
    release();
    if(e.kind==='move'){
      check(key(e.origin)!==key(r.origin));
      r.origin=ground(out,scene,r.caster,e,map);event={origin:r.origin};
    }else{
      check(e.kind==='retarget'&&e.target!==held?.target);
      event=grab(out,scene,r,reach(out,scene,r,e.target),die);
    }
  }
  out.lastGrasp={kind:e.kind,instance:r.instance,event,rolls};
  out.revision++;
  return Links.reconcile(s,out);
}
module.exports=Object.freeze({...agent({id,level,range:30,material:'clay-hand',measure,apply}),act});
