'use strict';
// PHB p. 272. Use the same trusted proof of a unique death and the same
// recovery ledger as Raise Dead. Only Resurrection replaces missing parts.
const {ceremony,subject,check}=require('../../dm-spell-ceremony.cjs');
const {sync}=require('../../spell-rulings/host.cjs');
const {raise,raiseResult,penalty,recover}=require('../../dm-spell-revival.cjs');
const id='resurrection';
function inspect(s,q,o,scene,frame){
  const d=raise(s,q,o,scene,frame),u=subject(s,d.target);
  check(q.rank===7&&Array.isArray(u.missingParts)&&o.restorationReviewed===true&&
    !s.resurrectionStrain?.[q.actor]&&subject(s,q.actor).mayCast!==false);
  return {...d,tax:o.end>=o.anniversaries.first,parts:structuredClone(u.missingParts),max:u.maxHp,
    anniversaries:structuredClone(o.anniversaries)};
}
function apply(s,c,d){
  if(!d.returns)return;
  raiseResult(s,c,d);
  const u=subject(s,d.target);
  u.vitalParts=true;u.missingParts=[];u.hp=u.maxHp;
  if(d.tax){
    const a=subject(s,c.actor);
    (s.resurrectionStrain??={})[c.actor]={at:s.clock,instance:c.instance,explicit:a.mayCast===true};
    a.mayCast=false;
  }
}
function disadvantage(s,k,kind){
  return !!s.resurrectionStrain?.[k]&&['attack','save','check','concentration'].includes(kind);
}
function clearStrain(s,e){
  sync(s,e);
  const row=s.resurrectionStrain?.[e.actor];
  check(row&&row.instance===e.instance&&e.kind==='long-rest'&&e.authorized===true&&e.completed===true&&
    e.start>=row.at&&Number.isSafeInteger(e.start)&&s.clock>e.start&&typeof e.otherCastingBlock==='boolean'&&
    !s.pending&&!s.interrupt&&!s.review&&!s.focusSave&&!subject(s,e.actor).dead);
  const out=structuredClone(s),u=out.units[e.actor];
  if(e.otherCastingBlock)u.mayCast=false;
  else if(row.explicit)u.mayCast=true;
  else delete u.mayCast;
  delete out.resurrectionStrain[e.actor];out.revision++;
  return out;
}
module.exports=Object.freeze({...ceremony({id,level:7,casting:[1,'hour'],range:['point','touch',null],
  target:{kind:'creature',range:5,sight:false},material:'diamond',copper:100000,consume:true,
  inspect,apply}),penalty,recover,disadvantage,clearStrain});
