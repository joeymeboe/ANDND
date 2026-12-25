'use strict';
// XGE p. 171. The attack is chosen later, not at the self-only cast.
// The attack owner supplies one optional instance before rolling and settles
// the same choice with its hit result inside the original host transaction.
const {bonus}=require('../shared/bonus.cjs');
const {traits,active}=require('../../spell-engine/conditions.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {check}=require('../../spell-rulings/host.cjs');
const rule=bonus({id:'zephyr-strike',level:1,type:'force'});
function mobility(s,actor){
  const link=rule.active(s,actor);
  const boosted=link&&Number.isSafeInteger(link.usedTurn)&&link.usedTurn===s.turnNo&&s.turn.active===actor;
  return {extra:boosted?30:0,preventsOpportunity:!!link};
}
function selected(s,e){
  if(e.zephyr==null)return null;
  const link=rule.active(s,e.actor);
  check(link&&link.instance===e.zephyr&&link.usedTurn===undefined&&link.target===e.actor&&
    e.verified===true&&e.weaponAttack===true&&s.turn.active===e.actor&&
    Number.isSafeInteger(e.turn)&&e.turn>=0&&e.turn===s.turnNo&&
    (e.stamp===undefined||e.stamp===s.sceneStamp)&&(e.revision===undefined||e.revision===s.revision)&&
    traits(s,e.actor).canAct&&!active(s,e.actor,'gaseous-form'));
  return link;
}
function advantage(s,e){return Number(!!selected(s,e))}
function use(s,e,draw){
  const link=selected(s,e);
  if(!link)return null;
  check(typeof e.hit==='boolean'&&typeof e.critical==='boolean'&&(e.hit||!e.critical));
  const extra=e.hit?{type:'force',...dice(draw,8,1,0,e.critical)}:null;
  link.usedTurn=e.turn;
  return extra;
}
module.exports=Object.freeze({...rule,mobility,advantage,use});
