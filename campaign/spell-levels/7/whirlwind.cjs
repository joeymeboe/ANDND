'use strict';
// XGE p. 171. A stationary creature takes no additional damage for
// starting its turn inside. Only a creature restrained by this source rises.
const {isDeepStrictEqual:equal}=require('node:util');
const S=require('../../spell-world/surfaces.cjs');
const {graph,distance}=require('../../spell-world/geometry.cjs');
const {land}=require('../../spell-world/space.cjs');
const {check,stamp,subject}=require('../../spell-rulings/host.cjs');
const C=require('../../spell-engine/conditions.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const Links=require('../../spell-engine/links.cjs');
const {abilityCheck}=require('../../spell-support.cjs');
const {ledger}=require('../shared/bonus.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {save}=require('../../dm-spell-containment.cjs');
const Timing=require('../../../game/spell-timing.js');
const id='whirlwind',integer=Number.isSafeInteger;
const sizes=['tiny','small','medium','large','huge','gargantuan'];
const same=(r,link)=>r.spell===id&&r.instance===link.instance&&r.caster===link.caster;
const effect=dc=>({dc,save:{ability:'dex',half:true},damage:{type:'bludgeoning',count:10,sides:6}});
function mask(s,scene,place,center,caster){
  check(scene?.id===place&&scene.revision===s.revision);
  const cells=s.places[place].cells.filter(p=>{
    const z=(p.z??0)-center.z;
    if(z<0||z>=6||distance(center,{...p,z:center.z})>10)return false;
    const ray=scene.ray(center,p);
    check(typeof ray?.clear==='boolean');return ray.clear;
  }).map(S.point);
  check(S.has(cells,center)&&!s.effects.some(r=>r.spell===id&&r.surface?.place===place&&
    r.caster!==caster&&C.inTime(s,r)&&r.surface.cells.some(p=>S.has(cells,p))));
  return cells;
}
function held(s,link,k){
  return C.list(s,k).find(c=>c.kind==='restrained'&&c.caster===link.caster&&
    c.instance===link.instance&&c.id==='wind-'+link.instance+'-'+k);
}
function targets(s,scene,place,center,cells,prior=[],entered={}){
  const ids=[],cover=[],objects=[];
  for(const [k,u] of Object.entries(s.units)){
    if(u.place!==place||u.occupies===false||u.destroyed||u.dead)continue;
    check((u.width??1)===1);
    if(!S.has(cells,u.position)||S.has(prior,u.position))continue;
    check(sizes.includes(u.size));
    if(u.kind==='object'){
      if(sizes.indexOf(u.size)>2||u.wornBy||u.carriedBy||u.heldBy||u.anchored||u.secured||u.attached)continue;
      check(u.loose===true&&u.wornBy===null&&u.carriedBy===null);
      objects.push(k);continue;
    }
    if(entered[k]===s.turnNo)continue;
    const ray=scene.ray(center,u.position,k);
    check(ray?.clear===true&&[0,2,5].includes(ray.cover)&&
      (sizes.indexOf(u.size)>3||integer(u.saves?.str)));
    ids.push(k);cover.push(ray.cover);
  }
  const selection={ids,cover};
  Saves.validate(s,{id},effect(),selection);
  return {selection,objects};
}
function apply(s,link,{selection,objects},die,scene){
  const {caster,rank,instance,start,until,dc,surface:t}=link;
  for(const k of objects)if(!t.objects.includes(k))t.objects.push(k);
  for(const k of selection.ids)t.entered[k]=s.turnNo;
  if(!selection.ids.length)return [];
  const events=Saves.apply(s,{id,actor:caster,rank},effect(dc),selection,die,scene);
  for(const event of events){
    const k=event.id,u=s.units[k];
    if(event.save.passes||sizes.indexOf(u.size)>3||u.dead||
      !S.active(s,t.place).some(r=>same(r,link)))continue;
    event.strength=save(s,scene,k,'str',dc,0,die,['restrained']);
    if(event.strength.passes||C.immunities(s,k).has('restrained')||C.prevents(s,k,'restrained',true)||
      s.effects.some(r=>same(r,link)&&r.condition==='restrained'&&r.target===k))continue;
    event.conditionId='wind-'+instance+'-'+k;
    s.effects.push({spell:id,caster,instance,rank,start,until,concentration:true,target:k,
      condition:'restrained',conditionId:event.conditionId});
    check(C.unique(s,k,event.conditionId));
  }
  return events;
}
function handler(lookup){
  // The shared surface frame supplies the seal and source. This spell
  // requires verbal and material components only.
  function spec(row,grant){
    check(row.id===id&&row.level===7&&(!grant||grant.rank===7)&&equal(row.casting,[[1,'action']])&&
      row.tags.includes('concentration')&&equal(row.range,['point','feet',300])&&
      equal(row.duration,[['timed','minute',1]])&&equal(row.components,['V','M'])&&!row.consumes&&
      !row.costCp&&equal(row.saves,['dexterity','strength'])&&equal(row.damageTypes,['bludgeoning']));
    return {local:true,target:{kind:'local'},component:{verbal:true,somatic:false,material:{id:'straw'}},
      focus:true,seconds:60};
  }
  function read(scene){
    return S.rule({id,level:7,range:300,seconds:60,save:true,
      inspect(s,a,f){
        check(a.levelGround===true&&a.clearance===true&&a.contactFree===true&&
          integer(s.turnNo)&&s.turnNo>=0&&integer(s.clock+60));
        const center=f.aim(a.center,300,true),cells=mask(s,scene,f.place,center,a.actor);
        const first=targets(s,scene,f.place,center,cells);
        const auras=Saves.hasAuras(s)?Saves.measure(s,effect(),first.selection,scene):null;
        return {center,cells,first,auras,created:s.turnNo};
      },
      create(s,link,{center,cells,first,created},die){
        Object.assign(link.surface,{center,cells,created,entered:{},start:{},objects:[]});
        s.last.events=apply(s,link,first,die,{...scene,revision:s.revision});
      }}).handler(lookup);
  }
  return Object.freeze({id,level:7,kind:'local-effect',spec,
    bind:(s,q,scene,...rest)=>read(scene).bind(s,q,scene,...rest),
    finish:(s,n,scene,...rest)=>read(scene).finish(s,n,scene,...rest)});
}
// The shared movement reducer already marked this creature's first entry.
function onEnter(s,link,k,die,scene){
  const u=subject(s,k),t=link.surface;
  check(link.spell===id&&S.active(s,u.place).includes(link)&&t.entered[k]===s.turnNo&&
    u.kind!=='object'&&!u.dead&&sizes.includes(u.size)&&S.has(t.cells,u.position)&&
    (sizes.indexOf(u.size)>3||integer(u.saves?.str))&&scene?.revision===s.revision&&scene.id===t.place);
  const ray=scene.ray(t.center,u.position,k),selection={ids:[k],cover:[ray?.cover]};
  check(ray?.clear===true);
  Saves.validate(s,{id},effect(link.dc),selection);
  return apply(s,link,{selection,objects:[]},die,scene)[0];
}
function source(s,e,kind){
  const link=S.source(s,e,id);
  check(!s.pendingWhirlwindThrow&&!s.pendingWhirlwindFalls&&!s.pendingBlast&&!s.focusSave&&!s.spellPath&&
    e.kind===kind&&e.actor===s.turn.active&&e.turn>=link.surface.created);
  return link;
}
function carry(s,link,site,delta){
  const t=link.surface,arrivals=[];
  for(const [k,u] of Object.entries(s.units)){
    if(!t.objects.includes(k)&&!held(s,link,k))continue;
    const from=S.point(u.position),position=S.offset(from,delta.q,delta.r);
    check(u.place===t.place&&S.has(t.cells,from)&&site.edge(from,position)?.spread&&
      (u.kind!=='object'||u.loose===true&&!u.heldBy&&!u.wornBy&&!u.carriedBy&&!u.secured));
    arrivals.push({id:k,position});
  }
  if(!arrivals.length)return [];
  const moved=land(s,s.revision,t.place,arrivals);
  check(moved.arrived);s.units=moved.state.units;
  return arrivals.map(r=>r.position);
}
function move(s,e,sceneFor,draw){
  const src=source(s,e,'move'),{place}=src.surface;
  check(src.caster===e.actor&&C.traits(s,e.actor).canAct&&e.levelGround===true&&
    e.clearance===true&&e.contactFree===true&&Array.isArray(e.path)&&e.path.length&&e.path.length<=6);
  const n=structuredClone(s),site=graph(S.geometry(n,place)),{rolls,die}=ledger(draw),events=[];
  n.turn=Timing.use(n.turn,e.actor,'action',0);
  for(const p of e.path){
    const link=S.active(n,place).find(r=>same(r,src));
    if(!link)break; // Caster lost concentration during a previous step.
    const t=link.surface,from=t.center,center=S.point(site.position(p));
    check(from.z===center.z&&site.edge(from,center)?.spread);
    const carried=carry(n,link,site,{q:center.q-from.q,r:center.r-from.r});
    const scene=sceneFor(n,e.actor),cells=mask(n,scene,place,center,e.actor);
    // Carried subjects are moving with the area, never entering it.
    check(carried.every(p=>S.has(cells,p)));
    const due=targets(n,scene,place,center,cells,t.cells.concat(carried),t.entered);
    t.center=center;t.cells=cells;
    events.push(...apply(n,link,due,die,scene));
  }
  n.revision++;
  return {world:Links.reconcile(s,n),events,rolls};
}
function start(s,e){
  const src=source(s,e,'start'),k=e.actor,t=src.surface,u=subject(s,k);
  check(held(s,src,k)&&e.contactFree===true&&e.turn>t.created&&e.turn>(t.start[k]??-1)&&
    e.turn>(t.entered[k]??-1)&&S.has(t.cells,u.position));
  const n=structuredClone(s),from=S.point(u.position);
  S.source(n,e,id).surface.start[k]=e.turn;
  if(from.z<t.center.z+5){
    const position={...from,z:from.z+1};
    check(S.has(t.cells,position)&&graph(S.geometry(n,t.place)).edge(from,position)?.spread);
    const moved=land(n,n.revision,t.place,[{id:k,position}]);
    check(moved.arrived);n.units=moved.state.units;
  }
  n.revision++;return Links.reconcile(s,n);
}
function escape(s,e,draw){
  const link=source(s,e,'escape'),{actor,ability}=e,u=s.units[actor],condition=held(s,link,actor);
  check(condition&&C.traits(s,actor).canAct&&['str','dex'].includes(ability)&&
    integer(u.mods?.[ability])&&link.surface.start[actor]===e.turn&&e.compassReviewed===true);
  const n=structuredClone(s),{die,rolls}=ledger(draw);
  n.turn=Timing.use(n.turn,actor,'action',0);
  const {advantage,disadvantage}=u.checkModifiers?.[ability]??{};
  const result=abilityCheck(n,actor,{ability,mod:u.mods[ability],dc:link.dc,advantage,disadvantage,
    guidance:e.guidance,fearInSight:e.fearInSight},die);
  if(result.passes){
    C.remove(n,actor,condition.id);
    // The reviewed eight-direction grid roll binds the outcome, not a
    // guessed landing through walls, floors or overlapping contact areas.
    const feet=dice(die,6,3).sum*10,heading=die(8);
    n.pendingWhirlwindThrow={actor,instance:link.instance,place:u.place,from:S.point(u.position),
      center:link.surface.center,feet,heading,stamp:e.stamp,revision:s.revision+1};
  }
  n.revision++;return {world:Links.reconcile(s,n),result,rolls};
}
function reconcile(before,after){
  let n=after;
  for(const link of before.effects.filter(r=>r.spell===id&&r.surface)){
    const {center,place}=link.surface;
    for(const r of before.effects.filter(t=>same(t,link)&&t.condition==='restrained')){
      const k=r.target,u=after.units[k];
      if(!held(before,link,k)||held(after,link,k)||!u||u.place!==place||
        after.pendingWhirlwindThrow?.actor===k||u.anchored||require('../3/fly.cjs').airborne(after,k)||
        ['investiture-of-wind','draconic-transformation','gaseous-form'].some(x=>C.active(after,k,x)))continue;
      const from=S.point(u.position),landing={...from,z:center.z};
      if(from.z<=landing.z)continue;
      if(n===after)n=structuredClone(after);
      const event={id:'wind-'+link.instance+'-'+k,actor:k,from,landing,feet:distance(from,landing),
        whirlwind:link.instance};
      if(!n.pendingFall?.some(x=>x.actor===k)&&land(n,n.revision,place,[{id:k,position:landing}]).arrived)
        (n.pendingFall??=[]).push(event);
      else (n.pendingWhirlwindFalls??=[]).push(event);
    }
  }
  return n;
}
const direct=handler(s=>{
  const a=s.localChoice,prior=s.interrupt?.choice;
  check(a&&stamp(a.token));
  if(prior)check(prior.id===id&&prior.decision===a.token&&prior.revision===a.revision);
  return {[a.token]:prior?{...a,revision:s.revision}:a};
});
module.exports=Object.freeze({...direct,handler,onEnter,move,start,escape,reconcile,
  step:require('../../spell-engine/fields.cjs').step});
