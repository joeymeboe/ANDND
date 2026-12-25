'use strict';
// PHB 2014 p. 221. A successful save substitutes zero only when this
// particular spell or magical effect grants half damage on success.
const {aura}=require('../4/aura-of-life.cjs');
const purity=require('../4/aura-of-purity.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const rule=aura('circle-of-power',5,{friendly:true});
function advantage(s,scene,target,magical){
  return magical===true&&rule.covers(s,scene,target);
}
// The source adapter supplies classification before the save. Score this
// for all recipients before applying any simultaneous damage or focus loss.
function save(s,scene,target,{key,dc,cover,magical,half,causes,disadvantage=false},draw){
  if(typeof magical!=='boolean'||typeof half!=='boolean'||!Array.isArray(causes)||
    ![0,2,5].includes(cover))throw Error('Missing save facts.');
  const circle=advantage(s,scene,target,magical);
  const better=circle||purity.advantage(s,scene,target,causes);
  let state=s;
  if(better){
    const unit=s.units[target],prior=unit.saveModifiers?.[key];
    const modifier={...prior,advantage:(prior?.advantage??0)+1};
    const saveModifiers={...unit.saveModifiers,[key]:modifier};
    state={...s,units:{...s.units,[target]:{...unit,saveModifiers}}};
  }
  const save=Saves.save(state,target,key,dc,cover,draw,disadvantage);
  return {save,negated:circle&&half&&save.passes};
}
module.exports=Object.freeze({...rule,advantage,save});
