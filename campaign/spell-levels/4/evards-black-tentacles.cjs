'use strict';
// PHB 2014 p. 238. A single measured square, with a separate restraint
// for each creature caught. Spell rank changes neither the area nor damage.
const S=require('../../spell-world/surfaces.cjs');
const Z=require('../../spell-world/zones.cjs');
const {check,subject}=require('../../spell-rulings/host.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const Links=require('../../spell-engine/links.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const {abilityCheck}=require('../../spell-support.cjs');
const {series,dice}=require('../../dm-spell-instant.cjs');
const Timing=require('../../../game/spell-timing.js');
const id='evards-black-tentacles';
function inspect(s,a,f){
  check(a.groundReviewed===true&&Number.isSafeInteger(s.clock+60)&&
    Number.isSafeInteger(s.turnNo)&&s.turnNo>=0);
  // The host attests the flat ground. Only a full, visible 4 × 4 patch of
  // measured five-foot cells is supported by this placement adapter.
  const corner=S.point(a.corner),cells=[];
  for(let r=0;r<4;r++)for(let q=0;q<4;q++)
    cells.push(f.aim(S.offset(corner,q,r),90,true));
  check(!s.effects.some(x=>x.spell===id&&x.surface?.place===f.place&&x.caster!==a.actor&&
    Conditions.inTime(s,x)&&x.surface.cells.some(p=>S.has(cells,p))));
  return {cells};
}
function create(s,link,{cells}){
  Object.assign(link.surface,{cells,entered:{},start:{},difficult:true});
}
const same=(row,link)=>row.spell===id&&row.caster===link.caster&&row.instance===link.instance;
function held(s,link,k){
  return Conditions.list(s,k).find(c=>c.kind==='restrained'&&c.caster===link.caster&&
    c.instance===link.instance&&c.id==='tentacles-'+link.instance+'-'+k);
}
function harm(s,event,die,scene){
  damage(s,event,{type:'bludgeoning',...dice(die,6,3)},{magical:true,auraScene:scene},die);
  return event;
}
function onEnter(s,link,k,die,scene){
  const u=subject(s,k);
  check(link.spell===id&&link.concentration&&!link.suppressed&&Conditions.inTime(s,link)&&
    link.surface.place===u.place&&S.has(link.surface.cells,u.position)&&
    u.kind!=='object'&&(u.width??1)===1&&!u.dead);
  Saves.validate(s,{id},{save:{ability:'dex'}},{ids:[k],cover:[0]});
  const dc=link.dc,auras=Saves.hasAuras(s);
  check(!auras||scene?.revision===s.revision);
  const save=auras?require('../5/circle-of-power.cjs').save(s,scene,k,
    {key:'dex',dc,cover:0,magical:true,half:false,causes:['restrained']},die).save:
    Saves.save(s,k,'dex',dc,0,die);
  const event={id:k,instance:link.instance,save};
  if(save.passes)return event;
  harm(s,event,die,scene);
  // Damage may itself break concentration and replace the live link array.
  if(u.dead||!S.active(s,u.place).some(x=>same(x,link))||
    Conditions.immunities(s,k).has('restrained')||Conditions.prevents(s,k,'restrained',true)||
    s.effects.some(x=>same(x,link)&&x.target===k&&x.condition==='restrained'))return event;
  const {caster,instance,rank,start,until}=link;
  event.conditionId='tentacles-'+instance+'-'+k;
  s.effects.push({spell:id,caster,instance,rank,start,until,target:k,concentration:true,
    condition:'restrained',conditionId:event.conditionId});
  check(Conditions.unique(s,k,event.conditionId));
  return event;
}
function start(s,e,draw,sceneFor){
  const k=e.actor,src=S.source(s,e,id);
  check(!s.focusSave&&e.turn>(src.surface.start[k]??-1)&&e.turn>(src.surface.entered[k]??-1));
  const {world,link}=Z.boundary(s,e,id,'start');
  const rolls=[],die=series(rolls,draw),scene=sceneFor?.(world,k);
  if(scene)check(scene.revision===world.revision&&scene.id===link.surface.place);
  // Only a restraint from this very field replaces the save with damage.
  const event=held(world,link,k)?
    harm(world,{id:k,instance:link.instance,alreadyRestrained:true},die,scene):
    onEnter(world,link,k,die,scene);
  event.rolls=rolls;
  return {world:Links.reconcile(s,world),events:[event]};
}
function escape(s,e,draw){
  const {actor:k,ability}=e,link=S.source(s,e,id),u=subject(s,k);
  const condition=held(s,link,k);
  check(e.kind==='escape'&&!s.focusSave&&k===s.turn.active&&Conditions.traits(s,k).canAct&&
    condition&&['str','dex'].includes(ability)&&Number.isSafeInteger(u.mods?.[ability]));
  const next=structuredClone(s),rolls=[];
  next.turn=Timing.use(s.turn,k,'action',0);
  const {advantage,disadvantage}=u.checkModifiers?.[ability]??{};
  const result=abilityCheck(next,k,{ability,dc:link.dc,mod:u.mods[ability],guidance:e.guidance,
    fearInSight:e.fearInSight,advantage,disadvantage},series(rolls,draw));
  if(result.passes)Conditions.remove(next,k,condition.id);
  next.revision++;
  const world=Links.reconcile(s,next);
  return {world:world.stride?.subject===k?require('../../spell-world/stride.cjs').refresh(world):world,
    result,rolls};
}
const step=(...args)=>require('../../spell-engine/fields.cjs').step(...args);
module.exports=Object.freeze({...Z.rule({id,level:4,range:90,material:'giant-cephalopod-tentacle',
  seconds:60,save:true,inspect,create}),onEnter,start,escape,step});
