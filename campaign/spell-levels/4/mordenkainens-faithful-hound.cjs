'use strict';
// PHB 261. The projection has no damageable body or independent initiative.
// A host password reference identifies a reviewed utterance without storing it.
const {agent,check,integer,unit,place,stamp,follow,Roll,damage,distance,size,remove,Conditions}
  =require('../../dm-spell-agents.cjs');
const Support=require('../../spell-support.cjs');
const id='mordenkainens-faithful-hound';
function measure(s,q,scene,a,map){
  check(!q.targets.length&&stamp(a.passwordRef));
  return {origin:place(s,q,scene,a,map,30),passwordRef:a.passwordRef};
}
function apply(s,scene,r,d){
  Object.assign(r,d,{anchor:true,barking:false,lastCrossing:0});
  s.effects.push(r);
  return [];
}
function nearby(s,r){
  const u=s.units[r.caster];
  return u.place===r.place&&distance(u.position,r.origin)<=100;
}
function traits(s,caster,instance,observer){
  const r=s.effects.find(t=>t.caster===caster&&t.instance===instance&&t.spell===id&&
    !t.suppressed&&Conditions.inTime(s,t));
  if(!r||!nearby(s,r))return null;
  return {invisible:observer!==caster,canBeHarmed:false,seesInvisible:true,seesEthereal:true,
    ignoresIllusions:true,barking:r.barking};
}
// Feed every reviewed approach from the ordinary or Ethereal observation
// graph. Visibility to the caster is not a prerequisite or a disclosure.
function approach(s,e,scene){
  return follow(s,e,scene,id,'approach','event',null,(out,r,map)=>{
    const u=unit(out,scene,r.place,e.actor);
    check(nearby(out,r)&&integer(e.crossing)&&e.crossing>r.lastCrossing&&
      distance(map.position(e.from),r.origin)>30&&distance(u.position,r.origin)<=30&&
      (u.ethereal!==true||e.etherealReviewed===true)&&typeof e.spokenFirst==='boolean'&&
      (e.spokenFirst?stamp(e.passwordRef):e.passwordRef===undefined));
    const bark=size(u)>=1&&u.illusion!==true&&(!e.spokenFirst||e.passwordRef!==r.passwordRef);
    r.lastCrossing=e.crossing;
    if(bark)r.barking=true;
    return [{bark}];
  });
}
// The encounter reader supplies all reviewed hostility and pair modifiers.
// Sight into a different plane does not authorize a cross-plane attack.
function candidates(s,r,scene){
  const targets=[];
  for(const [k,u] of Object.entries(s.units)){
    if(k===r.caster||u.place!==r.place||u.dead||u.kind==='object'||u.ethereal||u.illusion||
        u.occupies===false||distance(r.origin,u.position)>5)continue;
    unit(s,scene,r.place,k);
    check(Array.isArray(u.hostileTo));
    if(!u.hostileTo.includes(r.caster))continue;
    const line=scene.ray(r.origin,u.position,k);
    if(line?.clear===false&&line.cover===Infinity)continue;
    check(line?.clear&&[0,2,5].includes(line.cover));
    targets.push({id:k,cover:line.cover});
  }
  return targets;
}
function start(s,e,scene,draw){
  return follow(s,e,scene,id,'start-turn',null,draw,(out,r,map,die)=>{
    check(e.actor===r.caster&&nearby(out,r)&&e.turn>r.turn);
    r.turn=e.turn;
    const eligible=candidates(out,r,scene);
    if(!eligible.length){check(e.target===null);return []}
    const t=eligible.find(x=>x.id===e.target),u=out.units[e.target];
    check(t&&integer(u.ac)&&e.defenseReviewed===true&&typeof e.seesHound==='boolean'&&
      [e.advantage,e.disadvantage].every(n=>integer(n)&&n>=0));
    const status=Conditions.traits(out,t.id);
    const ac=u.ac+t.cover+(Support.benefits(out,t.id,'ac').includes('shield-of-faith')?2:0)+
      (Conditions.active(out,t.id,'haste')?2:0)-(Conditions.active(out,t.id,'slow')?2:0)+
      (Conditions.guise(out,t.id)?.ac??0);
    const attack=Roll.attackRoll(out,null,t.id,false,{kind:'attack',dc:ac,mod:r.attack,
      advantage:e.advantage+Number(!e.seesHound)+Number(status.attackAdvantage||Conditions.dancing(out,t.id)),
      disadvantage:e.disadvantage},die,true);
    const event={id:t.id,attack};
    if(attack.passes){
      if(status.paralyzed)attack.crit=true;
      damage(out,scene,event,die,'piercing',8,4);
    }
    return [event];
  });
}
function dismiss(s,e,scene){
  return follow(s,e,scene,id,'dismiss','action',null,(out,r)=>{
    check(e.actor===r.caster&&nearby(out,r));remove(out,r);return [];
  });
}
function reconcile(s,e,scene){
  return follow(s,e,scene,id,'distance','event',null,(out,r)=>{
    check(e.actor===r.caster);
    const ended=!nearby(out,r);
    if(ended)remove(out,r);
    return [{ended}];
  });
}
module.exports=Object.freeze({...agent({id,level:4,range:30,material:'hound-kit',focus:false,measure,apply}),
  traits,approach,start,dismiss,reconcile});
