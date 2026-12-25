// PHB p. 264. No save at casting. Resisting is a separate action on
// the dancer's own turn, even if the target has another action available.
'use strict';
const {subject,check}=require('../../spell-rulings/host.cjs');
const H=require('../../spell-rulings/influence.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const Timing=require('../../../game/spell-timing.js');
const id='ottos-irresistible-dance',level=6;
function inspect(s,k){
  const immune=Conditions.immunities(s,k).has('charmed');
  check(immune||Number.isSafeInteger(subject(s,k).saves?.wis));
  return {immune};
}
function apply(s,r,{immune}){
  if(!immune)s.effects.push(r);
  return {id:r.target,immune};
}
function active(s,k){
  return !!H.live(s,id,k)&&!Conditions.immunities(s,k).has('charmed');
}
function constraints(s,k){
  return active(s,k)?{travel:0,attackDisadvantage:true,dexDisadvantage:true,advantageForOthers:true}:null;
}
function resist(s,e,draw){
  const {out,row}=H.stage(s,id,e);
  check(e.kind==='resist'&&active(s,e.actor)&&Conditions.traits(s,e.actor).canAct);
  out.turn=Timing.use(s.turn,e.actor,'action',0);
  H.repeat(out,row,'wis',draw);
  return out;
}
module.exports=Object.freeze({id,level,feet:30,components:'V',save:'wisdom',inspect,apply,active,constraints,resist});
