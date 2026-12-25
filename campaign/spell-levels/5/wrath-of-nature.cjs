'use strict';
// XGE p. 171. No vegetation, creatures or loose rocks are created by the cast.
const {rule,check,unit,event,complete,owner,action,prone,once,active,survey,inside,save,
  has,distance,n,Conditions,athletics,damage,key}=require('../../dm-spell-nature.cjs');
const Attacks=require('../../spell-engine/attacks.cjs');
const {area}=require('../../spell-world/movement.cjs');
const id='wrath-of-nature',level=5;
function inspect(src,site,selection){
  check(selection.mode==='animate'&&[site.ground,site.trees,site.growth].every(cells=>
    Array.isArray(cells)&&new Set(cells.map(key)).size===cells.length&&cells.every(p=>inside(src,p))));
  check(site.growth.every(p=>has(site.ground,p))&&site.trees.every(p=>has(site.ground,p)));
}
function terrain(s,scene,instance,actor){
  const src=active(s,id,instance);
  if(!src)return null;
  const site=survey(s,scene,src);
  if(!site.growth.length)return null;
  unit(s,scene,actor);
  if(!scene.entities.some(e=>e.id===actor&&e.team==='enemy')||
    Conditions.active(s,actor,'freedom-of-movement'))return null;
  return {...area(site.growth,{difficult:true}),place:src.place,actor,source:{caster:src.caster,instance,spell:id}};
}
// Project the affected traveller separately. The shared movement owner
// must not apply an enemy's difficult terrain to an ally.
function difficult(s,scene,instance,actor,to){
  const projection=terrain(s,scene,instance,actor);
  return !!projection&&has(projection.cells,to);
}
function trees(s,e,scene,draw){
  const {next,link,site,die,events}=event(s,e,id,scene,draw);
  check(e.kind==='start'&&e.actor===link.caster&&e.actor===s.turn.active&&e.turn>link.created);
  once(link,'start',e.actor,e.turn);
  const ids=[],cover=[];
  for(const r of scene.entities){
    if(r.team!=='enemy'||r.kind!=='creature'||s.units[r.id]?.dead)continue;
    const u=unit(s,scene,r.id),rays=site.trees.filter(p=>distance(u.position,p)<=10)
      .map(p=>scene.ray(p,u.position,r.id));
    check(rays.every(x=>typeof x?.clear==='boolean'));
    const values=rays.filter(x=>x.clear).map(x=>x.cover);
    if(!values.length)continue;
    check(new Set(values).size===1);
    ids.push(r.id);cover.push(values[0]);
  }
  events.push(...damage(next,link,ids,cover,'dex',false,{type:'slashing',count:4,sides:6},die,scene));
  return complete(s,next);
}
function roots(s,e,scene,draw){
  const {next,link,site,die,events}=event(s,e,id,scene,draw);
  check(e.kind==='end'&&e.actor===link.caster&&e.actor===s.turn.active&&e.targetApproved===true);
  const u=unit(s,scene,e.target);
  check(!u.flying&&u.grounded===true&&has(site.ground,u.position)&&n(u.saves?.str)&&
    !s.effects.some(t=>t.instance===link.instance&&t.target===e.target&&t.condition==='restrained'));
  once(link,'end',e.actor,e.turn);
  const result=save(next,e.target,'str',link.dc,die,scene,false);
  const restrained=!result.save.passes&&!Conditions.immunities(s,e.target).has('restrained')&&
    !Conditions.prevents(s,e.target,'restrained',true);
  if(restrained){
    const {caster,instance,rank,start,until}=link;
    next.effects.push({spell:id,caster,instance,rank,start,until,concentration:true,target:e.target,
      condition:'restrained',conditionId:id+'-'+instance+'-'+e.target});
  }
  events.push({id:e.target,...result,restrained});
  return complete(s,next);
}
function escape(s,e,scene,draw){
  const {next,link,die,events}=event(s,e,id,scene,draw);
  const restraint=next.effects.find(x=>x.instance===link.instance&&x.spell===id&&
    x.target===e.actor&&x.condition==='restrained');
  check(e.kind==='escape'&&restraint&&Conditions.list(s,e.actor).some(c=>c.id===restraint.conditionId));
  action(next,e.actor);
  const roll=athletics(next,e,link,die);
  if(roll.passes)next.effects=next.effects.filter(x=>x!==restraint);
  events.push({id:e.actor,roll});
  return complete(s,next);
}
function rock(s,e,scene,draw){
  const {next,link,die,events}=event(s,e,id,scene,draw);
  owner(s,link,e);
  check(e.kind==='rock'&&s.turn.bonus===true&&e.landingReviewed===true&&scene.known(e.actor,e.target));
  const u=unit(s,scene,e.target),r=unit(s,scene,e.rock,true);
  check(r.type==='rock'&&r.loose===true&&!r.wornBy&&!r.carriedBy&&!r.attached&&r.authorized===true&&
    r.occupies===false&&inside(link,r.position)&&inside(link,u.position)&&n(u.saves?.str)&&
    scene.ray(s.units[e.actor].position,u.position,e.target).visible===true);
  const line=scene.ray(r.position,u.position,e.target);
  check(line.clear&&[0,2,5].includes(line.cover));
  once(link,'rock',e.actor,e.turn);
  next.turn.bonus=false;
  const q={id,rank:link.rank,actor:link.caster},selection={ids:[e.target],cover:[line.cover]};
  Attacks.validate(s,q,selection);
  const [hit]=Attacks.apply(next,q,{attack:link.attack,hit:{type:'bludgeoning',count:3,sides:8}},selection,die,scene);
  if(hit.attack.passes&&!next.units[e.target].dead){
    const result=save(next,e.target,'str',link.dc,die,scene,false);
    hit.save=result.save;
    hit.prone=!hit.save.passes&&prone(next,e.target,link);
  }
  // An expended missile is not a second loose stone. The host owns landing.
  next.units[e.rock].loose=false;
  events.push(hit);
  return complete(s,next);
}
module.exports=Object.freeze({...rule({id,level,source:'xge',page:171,range:120,side:60,
  duration:['timed','minute',1],seconds:60,inspect}),terrain,difficult,trees,roots,escape,rock});
