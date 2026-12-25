'use strict';
// XGE p. 156. Count draws, including misses. The last shot drawn as
// part of an attack keeps its benefit. Ordinary ammunition is spent by the host.
const {linked,objectOffer}=require('../shared/linked.cjs');
const {check}=require('../../spell-rulings/host.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const id='flame-arrows';
const rule=linked({id,touch:true,minutes:60,
  select(s,q,target){
    const {u}=objectOffer(s,q,target,'quiver');
    return {quiver:u.instance,holder:u.carriedBy??null};
  },
  attach(s,e,{quiver}){Object.assign(e,{quiver,remaining:12+2*(e.rank-3)})}});
// The inventory writer supplies a strictly increasing draw ordinal.
function shot(s,caster,event,draw){
  const e=rule.active(s,caster);
  check(e&&e.remaining>0&&event.verified===true&&event.quiver===e.target&&
    s.units[e.target].instance===e.quiver&&!s.units[e.target].destroyed&&
    Number.isSafeInteger(event.ordinal)&&event.ordinal>(e.ordinal??-1)&&
    ['arrow','bolt'].includes(event.ammo)&&typeof event.hit==='boolean');
  check(!event.hit||s.units[event.target]);
  const part=event.hit&&s.units[event.target].kind!=='object'?
    {type:'fire',...dice(draw,6,1,0,event.critical===true)}:null;
  e.ordinal=event.ordinal;e.remaining--;
  if(!e.remaining)s.effects=s.effects.filter(x=>x!==e);
  return part;
}
module.exports=Object.freeze({...rule,shot});
