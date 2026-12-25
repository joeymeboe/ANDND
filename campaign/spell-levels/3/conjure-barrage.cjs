'use strict';
// PHB p. 225. Match the physical nonmagical piece to the paid inventory
// plan. The spell does not say to consume the component.
const {check}=require('../../spell-rulings/host.cjs');
const {instant}=require('../../spell-rulings/instant.cjs');
const {directed,victims,hit}=require('../../spell-rulings/bursts.cjs');
const id='conjure-barrage',level=3;
const material={alternatives:['ammunition','thrown-weapon'].map(id=>[{id,quantity:1,minCopper:0,consume:false}])};
function inspect(s,q,scene,a,components){
  const piece=components.items[0];
  check(components.items.length===1&&piece.itemId===a.item&&a.magical===false&&a.canLaunch===true&&
    a.type===piece.type&&['piercing','slashing','bludgeoning'].includes(a.damageType));
  const cells=directed(s,q,scene,a,'cone',60);
  return {cells,type:a.damageType,ids:victims(s,scene,a,s.units[q.actor].position,cells,'dex')};
}
function apply(s,c,plan,dc,draw,scene){
  return {events:hit(s,c,plan.ids,'dex',plan.type,3,8,dc,draw,scene)};
}
const handler=lookup=>instant({id,level,components:'VSM',shape:'cone',range:60,material,save:true,inspect,apply},lookup);
module.exports=Object.freeze({id,level,handler});
