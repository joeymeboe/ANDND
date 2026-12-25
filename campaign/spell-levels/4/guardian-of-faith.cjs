'use strict';
// PHB 2014 p. 246. A Large occupied footprint, with no turn of its own.
// A creature must move to a nearby space. Neither appearance nor a turn
// starting in range is movement.
const {action}=require('../5/destructive-wave.cjs');
const {check,named,World,Conditions,series,creature}=require('../../dm-spell-instant.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const {measured}=require('../../spell-world/relocation.cjs');
const {land}=require('../../spell-world/space.cjs');
const {save}=require('../../spell-engine/saves.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const id='guardian-of-faith';
function present(s,e){return e.spell===id&&!e.suppressed&&Conditions.inTime(s,e)}
function occupies(s,place,point){
  return s.effects.some(e=>present(s,e)&&e.place===place&&e.cells.some(p=>key(p)===key(point)));
}
function measure(s,q,scene){
  const proof=named(s,q),place=s.units[q.actor].place,p=proof.position;
  check(!q.targets.length&&proof.kind==='guardian'&&proof.placementReviewed===true&&
    proof.place===place&&[undefined,'outgoing','actual'].includes(proof.accounting));
  const frame=World.bind(scene,q.actor,{kind:'point',range:30,sight:true},[],p);
  const cells=[0,1,2,3].map(i=>({q:p.q+i%2,r:p.r+Math.floor(i/2),z:p.z??0}));
  for(const point of cells){
    measured(s,place,point);
    check(!occupies(s,place,point));
  }
  // Reuse the shared width-aware collision check without adding a unit,
  // turn or destination to either live state or the player's menu.
  const marker='guardian-probe';
  check(!Object.hasOwn(s.units,marker));
  const test={...s,units:{...s.units,[marker]:{width:2,place,position:p}}};
  check(land(test,s.revision,place,[{id:marker,position:p}]).arrived);
  return {cells,place,accounting:proof.accounting??null,origin:frame.positions[0]};
}
function apply(s,c,result,draw,link){
  const {cells,place,accounting}=result.detail;
  Object.assign(link,{place,cells,dc:result.dc,spent:0,accounting,turns:{}});
  return [];
}
// The movement owner supplies consecutive measured host states per leg.
// The result belongs to the same staged move. No new turn or debit.
function contact(before,after,scene,subject,instance,draw){
  const turn=after.turnNo,unit=creature(after,subject),prev=before.units[subject];
  check(before.revision+1===after.revision&&Number.isSafeInteger(turn)&&before.turnNo===turn&&
    scene.revision===after.revision&&prev?.place===unit.place&&distance(prev.position,unit.position)===5);
  const source=after.effects.find(e=>e.instance===instance&&present(after,e));
  if(!source||source.place!==unit.place||source.turns[subject]===turn)return null;
  check((source.turns[subject]??-1)<turn&&!occupies(after,unit.place,unit.position));
  const row=scene.entities.find(u=>u.id===subject);
  check(row?.kind==='creature'&&key(row.position)===key(unit.position));
  if(row.team!=='enemy')return null;
  const lines=source.cells.filter(p=>distance(p,unit.position)<=10).map(p=>scene.ray(p,unit.position,subject));
  check(lines.every(line=>typeof line?.clear==='boolean'));
  const open=lines.filter(line=>line.clear);
  if(!open.length)return null;
  const cover=Math.min(...open.map(x=>x.cover));
  check([0,2,5].includes(cover));
  // The FAQ resolves a successful save. Conflicting public interpretations
  // about other mitigation require a reviewed table choice before any draw.
  if(!source.accounting)check(![Conditions.resistances(after,subject),Conditions.damageImmunities(after,subject),
    unit.vulnerable??[]].some(list=>list.includes('radiant'))&&
    !Conditions.list(after,subject).some(c=>c.kind==='petrified'));
  const event={id:subject,instance,turn,rolls:[]},die=series(event.rolls,draw);
  event.save=save(after,subject,'dex',source.dc,cover,die);
  damage(after,event,{type:'radiant',sum:20},{savedHalf:event.save.passes,magical:true},die);
  // A focus check can replace the effects array while dealing damage.
  const retained=after.effects.find(e=>e.spell===id&&e.instance===instance);
  check(retained);
  retained.turns[subject]=turn;
  retained.spent+=source.accounting==='actual'?event.delta.damage:(event.save.passes?10:20);
  event.spent=retained.spent;
  if(retained.spent>=60)after.effects=after.effects.filter(e=>e!==retained);
  return event;
}
module.exports=Object.freeze({...action({id,level:4,components:'V',range:['point','feet',30],
  duration:['timed','hour',8],seconds:28800,target:{kind:'local'},measure,apply}),occupies,contact});
