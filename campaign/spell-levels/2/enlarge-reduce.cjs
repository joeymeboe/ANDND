'use strict';
// PHB p. 237. Project proportions over the ordinary profile. The host must
// supply the measured fit and inventory, including items that leave the bearer.
const {ceremony,check,subject,Conditions}=require('../../dm-spell-ceremony.cjs');
const {stamp,sync}=require('../../spell-rulings/host.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const {save}=require('../../dm-spell-containment.cjs');
const {dice}=require('../../dm-spell-instant.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const {physical}=require('./immovable-object.cjs');
const id='enlarge-reduce',sizes=['tiny','small','medium','large','huge','gargantuan'];
function scale(u,o){
  const i=sizes.indexOf(u.size);
  check(i>=0&&Number.isFinite(u.weightLb)&&u.weightLb>=0&&o.spaceReviewed===true);
  if(o.mode==='reduce')return {factor:0.5,weightFactor:1/8,size:sizes[Math.max(0,i-1)]};
  check(o.mode==='enlarge'&&Number.isFinite(o.maxFactor)&&o.maxFactor>=1&&o.maxFactor<=2);
  const next=sizes[Math.min(sizes.length-1,i+1)];
  if(o.maxFactor===2)return {factor:2,weightFactor:8,size:next};
  // A constrained space does not imply a particular footprint or mass.
  check([u.size,next].includes(o.fitSize)&&Number.isFinite(o.fitWeightFactor)&&
    o.fitWeightFactor>=1&&o.fitWeightFactor<=8);
  return {factor:o.maxFactor,weightFactor:o.fitWeightFactor,size:o.fitSize};
}
const held=(u,k)=>u?.kind==='object'&&!u.destroyed&&[u.carriedBy,u.wornBy,u.heldBy].includes(k);
function inspect(s,q,o,scene,frame){
  const target=q.targets[0],u=subject(s,target),object=u.kind==='object';
  check(o.target===target&&scene.id===o.place&&u.place===o.place&&scene.revision===s.revision&&
    key(s.units[q.actor].position)===key(frame.positions[0])&&key(u.position)===key(frame.positions[1])&&
    !Conditions.traits(s,q.actor).blinded&&scene.entities.find(x=>x.id===target)?.kind===(object?'object':'creature')&&
    !s.effects.some(r=>r.spell===id&&r.target===target&&r.caster!==q.actor&&Conditions.inTime(s,r)));
  const gear=[];
  if(object)physical(s,target,o.objectInstance,Number.MAX_SAFE_INTEGER);
  else{
    check(!u.dead&&typeof u.willing==='boolean'&&o.gearReviewed===true&&
      scene.entities.find(x=>x.id===target).willing===u.willing);
    for(const [item,v] of Object.entries(s.units))if(held(v,target)){
      check(stamp(v.instance)&&!gear.some(x=>x.instance===v.instance));
      gear.push({item,instance:v.instance});
    }
  }
  const resist=!object&&!u.willing;
  const grants=s.casters[q.actor].grants.filter(g=>g.id===id&&g.rank===q.rank&&g.mode===q.mode&&g.provider===q.provider);
  check(grants.length===1&&Number.isSafeInteger(grants[0].dc)&&(!resist||Number.isSafeInteger(u.saves?.con)));
  const auras=resist&&Saves.hasAuras(s)?Saves.measure(s,{save:{ability:'con',half:false}},{ids:[target]},scene):null;
  return {mode:o.mode,positions:frame.positions,dc:grants[0].dc,auras,target,resist,
    serial:object?u.instance:null,gear,weightLb:u.weightLb,scale:scale(u,o)};
}
function apply(s,c,{mode,dc,target,resist,serial,gear,weightLb,scale},die,scene){
  const roll=resist?save(s,{...scene,revision:s.revision},target,'con',dc,0,die):null;
  s.last.events=[{id:target,save:roll}];
  if(roll?.passes)return;
  s.effects.push({spell:id,caster:c.actor,target,rank:c.rank,instance:c.instance,concentration:true,
    start:s.clock,until:s.clock+60,mode,scale,serial,gear,weightLb});
}
function active(s,k){
  return s.effects.find(r=>r.spell===id&&r.target===k&&!r.suppressed&&Conditions.inTime(s,r)&&
    (!r.serial||s.units[k]?.instance===r.serial&&!s.units[k].destroyed));
}
function projection(s,k){
  const r=active(s,k);
  return r?{...r.scale,weightLb:r.weightLb*r.scale.weightFactor}:null;
}
function modifiers(s,k,ability){
  const mode=ability==='str'&&s.units[k]?.kind!=='object'&&active(s,k)?.mode;
  return {advantage:Number(mode==='enlarge'),disadvantage:Number(mode==='reduce')};
}
function equipment(s,k,item){
  const r=active(s,k),u=s.units[item];
  return held(u,k)&&r?.gear.some(g=>g.item===item&&g.instance===u.instance)?r.scale.factor:1;
}
// Call after the physical transfer, even while suppressed. Picking it back
// up cannot renew the effect on a previously dropped item.
function dropped(s,e){
  sync(s,e);
  const u=subject(s,e.item);
  check(e.reviewed===true&&e.kind==='drop'&&u.instance===e.serial&&!held(u,e.actor));
  const n=structuredClone(s);
  const r=n.effects.find(x=>x.spell===id&&x.target===e.actor&&x.instance===e.instance&&Conditions.inTime(n,x));
  check(r&&r.gear.some(g=>g.item===e.item&&g.instance===e.serial));
  r.gear=r.gear.filter(g=>g.item!==e.item);
  n.revision++;
  return n;
}
// Apply to an authorized hit before resistance. No damage from the base
// packet is repeated, and a reduced packet cannot heal its recipient.
function damage(s,e,draw){
  sync(s,e);
  const r=active(s,e.actor);
  check(r&&r.instance===e.instance&&e.reviewed===true&&e.hit===true&&e.weaponAttack===true&&
    typeof e.critical==='boolean'&&Number.isSafeInteger(e.amount)&&e.amount>=0&&
    equipment(s,e.actor,e.item)!==1&&s.units[e.item].instance===e.serial);
  const {values,sum}=dice(draw,4,1,0,e.critical);
  return {values,amount:Math.max(0,e.amount+(r.mode==='reduce'?-sum:sum))};
}
module.exports=Object.freeze({...ceremony({id,level:2,casting:[1,'action'],material:'powdered-iron',
  range:['point','feet',30],target:{kind:'either',range:30,sight:true},focus:true,
  duration:['timed','minute',1],seconds:60,inspect,apply}),active,projection,modifiers,equipment,dropped,damage});
