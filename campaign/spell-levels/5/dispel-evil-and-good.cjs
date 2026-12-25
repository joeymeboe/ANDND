'use strict';
// PHB 2014 p. 233. Protective disadvantage is limited to these five types.
// Each special use spends a later action and ends only this source.
const {timed,action}=require('./mislead.cjs');
const {World,Conditions,check,save,series,creature}=require('../../dm-spell-instant.cjs');
const {attackRoll}=require('../../spell-engine/rolls.cjs');
const {location,nearest}=require('../../spell-world/relocation.cjs');
const {benefits}=require('../../spell-support.cjs');
const id='dispel-evil-and-good',types=['celestial','elemental','fey','fiend','undead'];
// Either unpriced recipe can be replaced by a permitted focus or pouch.
// The second identity denotes a host-verified combined powder.
function handler(material='holy-water'){
  check(['holy-water','powdered-silver-and-iron'].includes(material));
  return timed({id,components:'VSM',material,duration:['minute',1],seconds:60,
    target:{kind:'self',range:0},range:['self',null],
    measure:s=>({material}),apply(s,link,facts,{attack,dc}){s.effects.push({...link,attack,dc})}});
}
const rule=handler();
function disadvantage(s,attacker,target){
  return Number(types.includes(s.units[attacker]?.type)&&s.effects.some(e=>e.spell===id&&
    e.caster===target&&e.target===target&&Conditions.inTime(s,e)&&!e.suppressed));
}
function destination(s,target){
  const u=s.units[target],plane=location(s,u.place).plane;
  check(typeof plane==='string'&&plane&&typeof u.nativePlane==='string'&&u.nativePlane);
  const to=plane!==u.nativePlane?u.nativePlane:
    u.type==='undead'?'shadowfell':u.type==='fey'?'feywild':null;
  if(!to||to===plane)return null;
  const a=u.dismissalAnchor;
  check(a?.reviewed===true&&location(s,a.place).plane===to);
  return nearest(s,a.place,a.position,[target]).units[target];
}
function use(s,e,scene,draw){
  const {actor,instance,target,kind}=e;
  const out=action(s,e),link=rule.active(s,actor,instance),u=creature(s,target);
  check(link&&u.place===s.units[actor].place&&['break-enchantment','dismissal'].includes(kind));
  const frame=World.bind(scene,actor,{kind:'creature',range:5,sight:false},[target]);
  const result={actor,target,instance,kind,rolls:[]},die=series(result.rolls,draw);
  if(kind==='break-enchantment'){
    // A host with an external possession controller must first have an
    // approved handback, not just a generic sheet condition.
    const matches=Conditions.list(s,target).filter(c=>['charmed','frightened','possessed'].includes(c.kind)&&
      types.includes(c.sourceType??s.units[c.caster]?.type));
    check(matches.length&&matches.every(c=>c.kind!=='possessed'||c.sheetOnly===true));
    result.removed=matches.map(c=>c.id);
    for(const condition of result.removed)Conditions.remove(out,target,condition);
  }else{
    check(types.includes(u.type)&&Number.isSafeInteger(u.ac)&&Number.isSafeInteger(u.saves?.cha)&&
      !Conditions.list(s,actor).some(c=>c.kind==='charmed'&&c.caster===target));
    const endpoint=destination(s,target);
    const mods=s.attackModifiers?.[actor]?.[target];
    check(Number.isSafeInteger(mods?.advantage)&&Number.isSafeInteger(mods?.disadvantage));
    const dc=u.ac+frame.result.cover[0]+(benefits(s,target,'ac').includes('shield-of-faith')?2:0);
    result.attack=attackRoll(out,actor,target,false,{kind:'attack',mod:link.attack,dc,
      advantage:mods.advantage+Number(Conditions.traits(s,target).attackAdvantage),
      disadvantage:mods.disadvantage+Conditions.disadvantage(s,actor,mods.fearInSight),
      bonus:benefits(s,actor,'attack').includes('bless')?[4]:[]},die,true);
    result.moved=false;
    if(result.attack.passes){
      result.save=save(out,target,'cha',link.dc,die);
      if(!result.save.passes&&endpoint){out.units[target]=endpoint;result.moved=true}
    }
  }
  out.effects=out.effects.filter(x=>x.spell!==id||x.caster!==actor||x.instance!==instance);
  out.lastProtection=result;
  return out;
}
module.exports=Object.freeze({...rule,handler,disadvantage,use});
