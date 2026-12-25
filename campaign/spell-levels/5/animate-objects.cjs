'use strict';
// PHB p. 213. A spell instance overlays existing objects, preserving the
// host keys for placement. The shared engine owns initiative and attacks.
const {query}=require('../../../game/spell-targets.js');
const {distance}=require('../../spell-world/geometry.cjs');
const id='animate-objects',level=5;
const check=ok=>{if(!ok)throw Error('Invalid animation of objects.')};
// Cost, HP, AC, attack, damage count, sides, flat bonus, STR and DEX.
const stats={tiny:[1,20,18,8,1,4,4,4,18],small:[1,25,16,6,1,8,2,6,14],
  medium:[2,40,13,5,2,6,1,10,12],large:[4,50,10,6,2,10,2,14,10],huge:[8,80,10,8,2,12,4,18,6]};
function capacity(rank){
  check(Number.isInteger(rank)&&rank>=5&&rank<=7);
  return 10+2*(rank-5);
}
function begin(s,q,scene){
  check(s.revision===q.revision&&q.id===id&&['hero','ally'].includes(q.actor)&&Number.isSafeInteger(s.clock));
  const max=capacity(q.rank);
  query(scene,q.actor,{kind:'object',range:120,sight:false,max},q.targets);
  check(!s.animations?.[q.actor]);
  const next=structuredClone(s);
  const group={instance:s.revision+1,until:s.clock+60,originals:{},weight:0,commandTurn:-1};
  for(const target of q.targets){
    const o=s.units[target];
    check(o&&o.kind==='object'&&o.magical===false&&o.carried===false&&o.worn===false&&
      Object.hasOwn(stats,o.size)&&typeof o.fixed==='boolean'&&typeof o.legs==='boolean');
    const [cost,hp,ac,bonus,count,sides,flat,str,dex]=stats[o.size];
    group.weight+=cost;check(group.weight<=max);
    group.originals[target]=next.units[target];
    const type=o.strikeType??'bludgeoning';
    check(['slashing','piercing','bludgeoning'].includes(type));
    next.units[target]={kind:'creature',type:'construct',id:target,owner:q.actor,size:o.size,
      ...(o.place===undefined?{}:{place:o.place}),position:structuredClone(o.position),hp,maxHp:hp,ac,
      scores:{str,dex,con:10,int:3,wis:3,cha:1},blindsight:30,blindBeyond:true,
      speed:o.fixed?0:30,hover:!o.fixed&&!o.legs,mode:o.fixed?'fixed':o.legs?'walk':'fly',
      attack:{bonus,count,sides,flat,reach:5,type}};
  }
  next.animations??={};next.animations[q.actor]=group;next.revision++;
  return next;
}
// The host supplies an already adjudicated order and its own turn number.
// One bonus action can give the same instruction to several objects.
function command(s,{actor,instance,revision,turn,targets,order}){
  const g=s.animations?.[actor];
  check(g&&g.instance===instance&&revision===s.revision&&s.clock<g.until&&s.turn.active===actor&&s.turn.bonus);
  check(Number.isSafeInteger(turn)&&turn>g.commandTurn&&Array.isArray(targets)&&targets.length&&
    new Set(targets).size===targets.length&&order?.permitted===true&&['guard','move','attack'].includes(order.kind));
  const next=structuredClone(s),owner=s.units[actor];
  for(const k of targets){
    const u=s.units[k];
    check(Object.hasOwn(g.originals,k)&&u.owner===actor&&u.place===owner.place&&
      distance(u.position,owner.position)<=500);
    next.units[k].order=structuredClone(order);
  }
  next.turn.bonus=false;next.animations[actor].commandTurn=turn;next.revision++;
  return next;
}
function end(s,{actor,instance,revision,cause,target}){
  const g=s.animations?.[actor];
  check(s.revision===revision&&g&&g.instance===instance);
  check(cause==='expired'&&s.clock>=g.until||cause==='lost-focus'||cause==='dispelled'||
    cause==='zero'&&Object.hasOwn(g.originals,target)&&s.units[target].hp===0);
  const next=structuredClone(s),live=next.animations[actor];
  for(const k of cause==='zero'?[target]:Object.keys(live.originals)){
    const original=live.originals[k],u=next.units[k];original.position=u.position;
    if(Object.hasOwn(u,'place'))original.place=u.place;
    next.units[k]=original;delete live.originals[k];
  }
  if(!Object.keys(live.originals).length)delete next.animations[actor];
  if(!Object.keys(next.animations).length)delete next.animations;
  next.revision++;
  return next;
}
module.exports=Object.freeze({id,level,capacity,begin,command,end});
