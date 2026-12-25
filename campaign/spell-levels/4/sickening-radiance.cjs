'use strict';
// XGE p. 164. The field does not damage its initial occupants. Each
// recipient's light and exhaustion travel with them until this source ends.
const {isDeepStrictEqual:equal}=require('node:util');
const S=require('../../spell-world/surfaces.cjs');
const Z=require('../../spell-world/zones.cjs');
const {graph}=require('../../spell-world/geometry.cjs');
const {check,subject,stamp}=require('../../spell-rulings/host.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const Focus=require('../../spell-focus.cjs');
const Links=require('../../spell-engine/links.cjs');
const id='sickening-radiance';
const field=S.rule({id,level:4,seconds:600,range:120,save:true,
  inspect(s,a,f){
    check(stamp(s.sceneStamp)&&Number.isSafeInteger(s.clock+600)&&Number.isSafeInteger(s.turnNo)&&s.turnNo>=0);
    const center=f.aim(a.center);
    // Spread around corners through measured openings. Do not use sight
    // rays from the origin or admit a cell across a sealed wall.
    const cells=graph(S.geometry(s,f.place)).burst(center,30).map(S.point);
    // Same-name overlapping fields need a ruling on precedence.
    check(!s.effects.some(r=>r.spell===id&&r.caster!==a.actor&&Conditions.inTime(s,r)&&
      r.surface.place===f.place&&r.surface.cells.some(p=>S.has(cells,p))));
    return {center,cells};
  },
  create(s,link,data){
    Object.assign(link.surface,data,{entered:{},start:{},recipients:{}});
  }
});
function spec(row,grant){
  check(equal(row.range,['point','feet',120])&&equal(row.duration,[['timed','minute',10]])&&
    equal(row.saves,['constitution'])&&equal(row.damageTypes,['radiant']));
  return field.spec(row,grant);
}
function handler(lookup){
  return Object.freeze({...field.handler(lookup),spec});
}
function live(s,row){
  return row.spell===id&&row.concentration&&!row.suppressed&&Conditions.inTime(s,row);
}
function contains(s,place,p){
  return s.effects.some(row=>live(s,row)&&row.surface.place===place&&S.has(row.surface.cells,p));
}
// An exhaustion-immune creature can still glow, even if it also resists
// or ignores the radiant damage. Losing the glow does not end invisibility.
function preventsInvisibility(s,k){
  return s.effects.some(row=>live(s,row)&&Object.hasOwn(row.surface.recipients,k));
}
function traits(s,k){
  const base=subject(s,k).exhaustion??0;
  check(Number.isSafeInteger(base)&&base>=0&&base<=6);
  let added=0;
  for(const row of s.effects)if(live(s,row)&&Object.hasOwn(row.surface.recipients,k))
    added+=row.surface.recipients[k];
  const glow=preventsInvisibility(s,k);
  return {exhaustion:Math.min(6,base+added),added,dimFeet:glow?5:0,preventsInvisibility:glow};
}
function expose(s,link,k,draw,sceneFor){
  const u=subject(s,k),prior=traits(s,k);
  check(!u.dead&&u.kind!=='object'&&(u.width??1)===1&&Number.isSafeInteger(u.saves?.con)&&
    Number.isSafeInteger(u.hp)&&Number.isSafeInteger(u.maxHp)&&u.hp>=0&&u.hp<=u.maxHp&&u.maxHp>0&&
    prior.exhaustion<6);
  const rolls=[],die=sides=>{
    const value=draw(sides,rolls.length);
    rolls.push({sides,value});return value;
  };
  const disadvantage=prior.exhaustion>=3;
  const auras=Saves.hasAuras(s);
  check(!auras||typeof sceneFor==='function');
  const save=auras?require('../5/circle-of-power.cjs').save(s,sceneFor(s,k),k,
    {key:'con',dc:link.dc,cover:0,magical:true,half:false,causes:['exhaustion'],disadvantage},die).save:
    Saves.save(s,k,'con',link.dc,0,die,disadvantage);
  const event={id:k,caster:link.caster,instance:link.instance,save,rolls};
  if(save.passes)return event;
  const immune=Conditions.immunities(s,k).has('exhaustion');
  damage(s,event,{type:'radiant',...dice(die,10,4)},{magical:true},die);
  // A concentration check can replace the entire effects array or end
  // this very field. Do not reattach a lost source or mutate the old copy.
  const retained=s.effects.find(row=>live(s,row)&&row.caster===link.caster&&row.instance===link.instance);
  if(!retained||u.dead)return event;
  const marks=retained.surface.recipients;
  marks[k]=(marks[k]??0)+Number(!immune);
  event.traits=traits(s,k);
  if(event.traits.exhaustion===6){
    u.hp=event.hp=0;u.dead=true;event.exhausted=true;
    if(s.casters[k])Focus.release(s,k);
  }
  return event;
}
// An ordinary turn start and the first entry on a turn have separate
// receipts. Merely remaining in the area or moving within it adds nothing.
function start(s,e,draw,sceneFor){
  const src=S.source(s,e,id),k=e.actor;
  check(!s.focusSave&&e.turn>(src.surface.start[k]??-1)&&e.turn>(src.surface.entered[k]??-1));
  const {world,link}=Z.boundary(s,e,id,'start');
  const event=expose(world,link,k,draw,sceneFor);
  return {world:Links.reconcile(s,world),events:[event]};
}
function step(s,e,draw,sceneFor){
  const k=e.actor,u=subject(s,k);
  check(!s.focusSave&&e.turn>=0);
  const result=Z.step(s,e,draw),{world,events}=result;
  if(!S.same(world.units[k].position,e.to))return result;
  const entries=S.active(world,u.place).filter(row=>row.spell===id&&
    !S.has(row.surface.cells,u.position)&&S.has(row.surface.cells,e.to)&&row.surface.entered[k]!==e.turn);
  if(!entries.length)return result;
  // Simultaneous pending hazards need an ordered ruling by the path owner.
  check(entries.length===1&&!events.length&&!world.pendingContacts);
  const [link]=entries;
  check((e.instance===undefined||e.instance===link.instance)&&
    e.turn>(link.surface.entered[k]??-1)&&e.turn>=(link.surface.start[k]??-1));
  link.surface.entered[k]=e.turn;
  events.push(expose(world,link,k,draw,sceneFor));
  return {world:Links.reconcile(s,world),events};
}
// The ordinary reader supplies a private stamped local choice. Measured
// surface hosts can instead inject their existing per-seat lookup.
const direct=handler(s=>{
  const a=s.localChoice,initial=s.interrupt?.choice;
  check(a&&stamp(a.token));
  // A response advances the decision revision. Retain only the original
  // approval and let the surface reader remeasure its sealed terms.
  if(initial){
    check(initial.id===id&&initial.decision===a.token&&initial.revision===a.revision);
    return {[a.token]:{...a,revision:s.revision}};
  }
  return {[a.token]:a};
});
module.exports=Object.freeze({...direct,handler,start,step,traits,contains,preventsInvisibility});
