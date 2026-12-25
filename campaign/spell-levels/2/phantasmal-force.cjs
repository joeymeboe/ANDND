'use strict';
// PHB 264. Only the failed subject perceives a private illusion. Its
// reviewed footprint never adds terrain, cover, a creature or a condition.
const {agent,World,unit,key,distance,check,valid,integer,save,damage,follow,remove,Conditions}
  =require('../../dm-spell-agents.cjs');
const {localSenses}=require('../../spell-rulings/knowledge.cjs');
const Support=require('../../spell-support.cjs');
const id='phantasmal-force',level=2;
function measure(s,q,scene,a,map){
  const k=a.target,o=a.illusion;
  check(q.targets.length===1&&q.targets[0]===k&&!localSenses(s,q.actor).blinded&&
    integer(s.round)&&s.round>0&&o?.reviewed===true&&o.stationary===true&&valid(o.id)&&
    Array.isArray(o.cells)&&o.cells.length>=1&&o.cells.length<=8&&
    new Set(o.cells.map(key)).size===o.cells.length&&typeof o.harmful==='boolean'&&
    typeof a.damage==='boolean'&&(!a.damage||o.harmful));
  World.bind(scene,q.actor,{kind:'creature',range:60,sight:true},q.targets);
  const u=unit(s,scene,a.place,k),immune=['undead','construct'].includes(u.type);
  check(Conditions.knownType(u.type)&&(immune||integer(u.saves?.int))&&
    !s.effects.some(t=>t.spell===id&&t.target===k&&t.caster!==q.actor&&Conditions.inTime(s,t)));
  const cells=o.cells.map(p=>map.position(p));
  check(cells.every(p=>cells.every(c=>distance(c,p)<=5))&&
    (!a.damage||cells.some(c=>distance(c,u.position)<=5)));
  return {target:k,illusion:o.id,cells,harmful:o.harmful,damage:a.damage,immune,round:s.round};
}
function perceived(s,k){
  const r=s.effects.find(r=>r.target===k&&r.spell===id&&!r.suppressed&&Conditions.inTime(s,r));
  return r&&!s.units[k].dead?r.illusion:null;
}
function hit(s,scene,r,die){
  const u=unit(s,scene,r.place,r.target);
  check(r.harmful&&r.cells.some(p=>distance(p,u.position)<=5)&&integer(s.round)&&s.round>r.lastHarm);
  r.lastHarm=s.round;
  return damage(s,scene,{id:r.target},die,'psychic',6,1);
}
function apply(s,scene,r,{immune,damage:now,...illusion},die){
  const k=illusion.target;
  if(immune)return [{id:k,immune:true}];
  const test=save(s,scene,k,'int',r.dc,0,die);
  if(test.passes)return [{id:k,save:test}];
  Object.assign(r,illusion,{lastHarm:0});
  s.effects.push(r);
  return [{id:k,save:test,...(now?hit(s,scene,r,die):{})}];
}
function harm(s,e,scene,draw){
  return follow(s,e,scene,id,'harm',null,draw,(out,r,map,die)=>{
    check(e.actor===r.caster&&e.illusion===r.illusion&&e.plausible===true&&e.round===s.round);
    return [hit(out,scene,r,die)];
  });
}
function investigate(s,e,scene,draw){
  return follow(s,e,scene,id,'investigate','action',draw,(out,r,map,die)=>{
    const mod=out.units[e.actor].skills?.investigation;
    check(e.actor===r.target&&e.illusion===r.illusion&&integer(mod));
    const test=Support.abilityCheck(out,e.actor,{ability:'int',mod,dc:r.dc,guidance:e.guidance,
      fearInSight:e.fearInSight},die);
    if(test.passes)remove(out,r);
    return [{id:e.actor,test}];
  });
}
module.exports=Object.freeze({...agent({id,level,range:60,material:'fleece',measure,apply}),perceived,harm,investigate});
