'use strict';
// PHB 2014 p. 230. Recompute aura coverage when each attack hits.
const {linked}=require('../shared/linked.cjs');
const {measured,inside}=require('../4/aura-of-life.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const rule=linked({id:'crusaders-mantle',aura:true,components:'V'});
function extra(s,scene,event,draw){
  if(!event.hit||!event.weaponAttack||s.units[event.target]?.kind==='object'||!s.units[event.target])return null;
  const unit=measured(s,scene,event.actor);
  if(unit.kind!=='creature'||!['ally','neutral'].includes(unit.team))return null;
  const applies=Object.keys(s.casters).some(k=>rule.active(s,k)&&
    inside(scene,measured(s,scene,k).position,unit.position,30));
  return applies?{type:'radiant',...dice(draw,4,1,0,event.critical===true)}:null;
}
module.exports=Object.freeze({...rule,extra});
