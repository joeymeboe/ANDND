// TCE p. 116. Either plane grants the same movement and attack options.
'use strict';
const {check}=require('../../spell-rulings/host.cjs');
const H=require('../../spell-rulings/influence.cjs');
const id='tashas-otherworldly-guise',level=6;
function inspect(s,q,a,auth){
  check(['lower','upper'].includes(a.plane));
  return {lower:a.plane==='lower',mod:auth.mod};
}
function apply(s,row,facts){
  s.effects.push({...row,...facts});
  return {id:row.target,lower:facts.lower};
}
function traits(s,k){
  const r=H.live(s,id,k);
  return r?{flight:40,ac:2,magical:true,optionalModifier:r.mod,
    damageImmunities:r.lower?['fire','poison']:['radiant','necrotic'],
    conditionImmunity:r.lower?'poisoned':'charmed'}:null;
}
function attacks(s,e){
  const t=traits(s,e.actor);
  check(t&&e.weapon===true&&e.kind==='attack'&&typeof e.replace==='boolean'&&
    typeof e.extraAttack==='boolean'&&Number.isSafeInteger(e.count)&&e.count>=1&&
    (e.extraAttack||e.count===1)&&(!e.replace||['str','dex'].includes(e.ability)));
  return {magical:true,count:e.extraAttack||e.actor!==s.turn.active?e.count:2,
    ...(e.replace?{attackModifier:t.optionalModifier,damageModifier:t.optionalModifier}:{})};
}
module.exports=Object.freeze({id,level,range:['point','self',null],casting:[1,'bonus'],seconds:60,focus:true,
  material:{id:'planar-emblem',minCopper:50000},inspect,apply,traits,attacks});
