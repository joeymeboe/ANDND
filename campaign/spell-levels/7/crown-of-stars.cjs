'use strict';
// XGE p. 152. A cast creates light and seven motes. Only a later bonus
// action resolves an attack, even when the first launch is on the same turn.
const {action}=require('../5/destructive-wave.cjs');
const {named}=require('../../dm-spell-instant.cjs');
const {Attacks,Conditions,World,check,damage,follow,frame,integer,remove,unit}=require('../../dm-spell-agents.cjs');
const id='crown-of-stars';
function measure(s,q,scene){
  const {place,contactFree}=named(s,q);
  check(contactFree===true&&integer(s.turnNo)&&s.turnNo>=0);
  frame(s,scene,place);
  unit(s,scene,place,q.actor);
  const {positions}=World.bind(scene,q.actor,{kind:'self',range:0},q.targets);
  const grant=s.casters[q.actor].grants.find(g=>g.id===id&&g.mode===q.mode&&g.provider===q.provider&&g.rank===q.rank);
  return {place,positions,turn:s.turnNo,stat:grant.stat};
}
function apply(s,c,result,draw,link){
  const {place,turn,stat}=result.detail;
  Object.assign(link,{place,turn,stat,attack:result.attack,remaining:7});
  return [];
}
function active(s,actor){
  // Equal rank: use the most recent applicable instance during overlap.
  return s.effects.findLast(r=>r.spell===id&&r.caster===actor&&r.target===actor&&
    !r.suppressed&&Conditions.inTime(s,r)&&integer(r.remaining)&&r.remaining>=1&&r.remaining<=7);
}
function light(s,actor){
  const r=active(s,actor);
  return r?{brightFeet:r.remaining>=4?30:0,dimAdditionalFeet:30}:null;
}
function launch(s,e,scene,draw){
  const src=active(s,e.actor);
  check(src&&src.instance===e.instance&&e.actor===e.caster&&src.concentration===false&&
    e.turn>=src.turn&&e.turn>(src.lastLaunch??-1));
  // Unlike a placed effect, the orbit follows the caster across sites.
  // follow() checks the new site against the live caster and current scene.
  const base=src.place===e.place?s:{...s,effects:s.effects.map(r=>r===src?{...r,place:e.place}:r)};
  return follow(base,e,scene,id,'launch','bonus',draw,(out,r,map,die)=>{
    unit(out,scene,e.place,e.target);
    const {result}=World.bind(scene,e.actor,{kind:'either',range:120,sight:false},[e.target]);
    const hit=Attacks.attackOnly(out,{actor:e.actor},{attack:r.attack,ability:r.stat},result,die);
    r.lastLaunch=e.turn;
    if(!--r.remaining)remove(out,r);
    if(hit.attack.passes)damage(out,scene,hit,die,'radiant',12,4);
    return [hit];
  });
}
module.exports=Object.freeze({...action({id,level:7,components:'VS',range:['point','self',null],
  duration:['timed','hour',1],seconds:3600,target:{kind:'local'},measure,apply}),light,launch});
